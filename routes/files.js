/**
 * CloudCampus Storage — Files Routes
 * GET    /api/files             - list files
 * POST   /api/files/upload      - upload file
 * GET    /api/files/download/:id - presigned download URL
 * GET    /api/files/preview/:id  - presigned preview URL
 * DELETE /api/files/:id          - hapus file
 * PUT    /api/files/:id/rename   - rename file
 */
const express  = require('express');
const router   = express.Router();
const multer   = require('multer');
const path     = require('path');
const fs       = require('fs');
const { v4: uuidv4 } = require('uuid');
const db       = require('../config/db');
const { minioClient, BUCKET } = require('../config/minio');
const { requireAuth } = require('../middleware/auth');

// Multer — simpan sementara di disk
const tempDir = path.join(__dirname, '..', 'uploads', 'temp');
fs.mkdirSync(tempDir, { recursive: true });

const upload = multer({
  dest: tempDir,
  limits: { fileSize: 100 * 1024 * 1024 } // 100 MB
});

/* ============================================================
   GET /api/files — list file (per folder / search)
   ============================================================ */
router.get('/', requireAuth, async (req, res) => {
  try {
    const userId   = req.session.userId;
    const { folder_id, search } = req.query;

    let query  = 'SELECT * FROM files WHERE user_id = ?';
    let params = [userId];

    if (folder_id && folder_id !== '' && folder_id !== 'null') {
      query += ' AND folder_id = ?';
      params.push(parseInt(folder_id));
    } else {
      query += ' AND folder_id IS NULL';
    }

    if (search && search.trim() !== '') {
      query += ' AND original_name LIKE ?';
      params.push(`%${search.trim()}%`);
      query += ' ORDER BY CASE WHEN original_name LIKE ? THEN 0 ELSE 1 END, original_name ASC';
      params.push(`${search.trim()}%`);
    } else {
      query += ' ORDER BY created_at DESC';
    }

    const [rows] = await db.execute(query, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('[Files/List]', err);
    res.status(500).json({ success: false, message: 'Gagal mengambil daftar file.' });
  }
});

/* ============================================================
   POST /api/files/upload — upload file ke MinIO
   ============================================================ */
router.post('/upload', requireAuth, upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Tidak ada file yang diupload.' });
  }

  const userId    = req.session.userId;
  const folderId  = (req.body.folder_id && req.body.folder_id !== '') ? parseInt(req.body.folder_id) : null;
  const ext       = path.extname(req.file.originalname);
  const minioKey  = `user-${userId}/${uuidv4()}${ext}`;
  const filePath  = req.file.path;

  try {
    // Upload ke MinIO
    await minioClient.fPutObject(BUCKET, minioKey, filePath, {
      'Content-Type': req.file.mimetype
    });

    // Simpan metadata ke DB
    await db.execute(
      'INSERT INTO files (user_id, folder_id, original_name, minio_key, size, mime_type) VALUES (?, ?, ?, ?, ?, ?)',
      [userId, folderId, req.file.originalname, minioKey, req.file.size, req.file.mimetype]
    );

    // Log aktivitas
    await db.execute(
      'INSERT INTO activity_logs (user_id, action, file_name) VALUES (?, ?, ?)',
      [userId, 'upload', req.file.originalname]
    );

    res.json({ success: true, message: `File '${req.file.originalname}' berhasil diupload.` });
  } catch (err) {
    console.error('[Files/Upload]', err);
    res.status(500).json({ success: false, message: 'Gagal mengupload file ke storage.' });
  } finally {
    fs.unlink(filePath, () => {}); // hapus file temp
  }
});

/* ============================================================
   GET /api/files/download/:id — presigned download URL
   ============================================================ */
async function findUserFile(fileId, userId) {
  const [rows] = await db.execute(
    'SELECT * FROM files WHERE id = ? AND user_id = ?',
    [fileId, userId]
  );
  return rows[0];
}

async function sendMinioFile(res, file, download) {
  const stream = await minioClient.getObject(BUCKET, file.minio_key);
  res.setHeader('Content-Type', file.mime_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(file.original_name)}`);
  stream.on('error', (err) => {
    console.error('[Files/Stream]', err);
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: 'Gagal mengambil file dari storage.' });
    } else {
      res.destroy(err);
    }
  });
  stream.pipe(res);
}

// GET /api/files/download/:id
router.get('/download/:id', requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId;
    const file = await findUserFile(req.params.id, userId);
    if (!file) {
      return res.status(404).json({ success: false, message: 'File tidak ditemukan.' });
    }

    await db.execute(
      'INSERT INTO activity_logs (user_id, action, file_name) VALUES (?, ?, ?)',
      [userId, 'download', file.original_name]
    );
    await sendMinioFile(res, file, true);
  } catch (err) {
    console.error('[Files/Download]', err);
    if (!res.headersSent) res.status(500).json({ success: false, message: 'Gagal mengunduh file.' });
  }
});

// GET /api/files/preview/:id
router.get('/preview/:id', requireAuth, async (req, res) => {
  try {
    const file = await findUserFile(req.params.id, req.session.userId);
    if (!file) {
      return res.status(404).json({ success: false, message: 'File tidak ditemukan.' });
    }
    await sendMinioFile(res, file, false);
  } catch (err) {
    console.error('[Files/Preview]', err);
    if (!res.headersSent) res.status(500).json({ success: false, message: 'Gagal memuat preview.' });
  }
});

/* ============================================================
   DELETE /api/files/:id — hapus file dari MinIO + DB
   ============================================================ */
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId;
    const [rows] = await db.execute(
      'SELECT * FROM files WHERE id = ? AND user_id = ?',
      [req.params.id, userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'File tidak ditemukan.' });
    }

    const file = rows[0];

    // Hapus dari MinIO
    await minioClient.removeObject(BUCKET, file.minio_key);

    // Hapus dari DB
    await db.execute('DELETE FROM files WHERE id = ?', [req.params.id]);

    // Log aktivitas
    await db.execute(
      'INSERT INTO activity_logs (user_id, action, file_name) VALUES (?, ?, ?)',
      [userId, 'delete', file.original_name]
    );

    res.json({ success: true, message: `File '${file.original_name}' berhasil dihapus.` });
  } catch (err) {
    console.error('[Files/Delete]', err);
    res.status(500).json({ success: false, message: 'Gagal menghapus file.' });
  }
});

/* ============================================================
   PUT /api/files/:id/rename — ubah nama file (di DB saja)
   ============================================================ */
router.put('/:id/rename', requireAuth, async (req, res) => {
  try {
    const userId   = req.session.userId;
    const newName  = (req.body.new_name || '').trim();

    if (!newName) {
      return res.status(400).json({ success: false, message: 'Nama baru harus diisi.' });
    }

    const [rows] = await db.execute(
      'SELECT * FROM files WHERE id = ? AND user_id = ?',
      [req.params.id, userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'File tidak ditemukan.' });
    }

    const oldName = rows[0].original_name;

    await db.execute(
      'UPDATE files SET original_name = ? WHERE id = ? AND user_id = ?',
      [newName, req.params.id, userId]
    );

    // Log aktivitas
    await db.execute(
      'INSERT INTO activity_logs (user_id, action, file_name) VALUES (?, ?, ?)',
      [userId, 'rename', `${oldName} → ${newName}`]
    );

    res.json({ success: true, message: 'Nama file berhasil diubah.' });
  } catch (err) {
    console.error('[Files/Rename]', err);
    res.status(500).json({ success: false, message: 'Gagal mengubah nama file.' });
  }
});

module.exports = router;
