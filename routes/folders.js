/**
 * CloudCampus Storage — Folders Routes
 * GET    /api/folders                 - list folder (per parent)
 * POST   /api/folders                 - buat folder
 * DELETE /api/folders/:id             - hapus folder (+ isinya)
 * GET    /api/folders/breadcrumb/:id  - path breadcrumb
 */
const express  = require('express');
const router   = express.Router();
const db       = require('../config/db');
const { minioClient, BUCKET } = require('../config/minio');
const { requireAuth } = require('../middleware/auth');

/* ============================================================
   GET /api/folders — list folder pada level parent tertentu
   ============================================================ */
router.get('/', requireAuth, async (req, res) => {
  try {
    const userId   = req.session.userId;
    const { parent_id, search } = req.query;

    let query  = 'SELECT * FROM folders WHERE user_id = ?';
    let params = [userId];

    if (parent_id && parent_id !== '' && parent_id !== 'null') {
      query += ' AND parent_id = ?';
      params.push(parseInt(parent_id));
    } else {
      query += ' AND parent_id IS NULL';
    }

    if (search && search.trim() !== '') {
      query += ' AND name LIKE ?';
      params.push(`%${search.trim()}%`);
    }

    query += ' ORDER BY name ASC';

    const [rows] = await db.execute(query, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('[Folders/List]', err);
    res.status(500).json({ success: false, message: 'Gagal mengambil daftar folder.' });
  }
});

/* ============================================================
   GET /api/folders/breadcrumb/:id — jalur lengkap folder
   ============================================================ */
router.get('/breadcrumb/:id', requireAuth, async (req, res) => {
  try {
    const userId  = req.session.userId;
    const crumbs  = [];
    let currentId = parseInt(req.params.id);

    while (currentId) {
      const [rows] = await db.execute(
        'SELECT id, name, parent_id FROM folders WHERE id = ? AND user_id = ?',
        [currentId, userId]
      );
      if (rows.length === 0) break;
      crumbs.unshift({ id: rows[0].id, name: rows[0].name });
      currentId = rows[0].parent_id;
    }

    res.json({ success: true, data: crumbs });
  } catch (err) {
    console.error('[Folders/Breadcrumb]', err);
    res.status(500).json({ success: false, message: 'Gagal mengambil breadcrumb.' });
  }
});

/* ============================================================
   POST /api/folders — buat folder baru
   ============================================================ */
router.post('/', requireAuth, async (req, res) => {
  try {
    const userId   = req.session.userId;
    const name     = (req.body.name || '').trim();
    const parentId = (req.body.parent_id && req.body.parent_id !== '') ? parseInt(req.body.parent_id) : null;

    if (!name) {
      return res.status(400).json({ success: false, message: 'Nama folder harus diisi.' });
    }

    // Cek duplikat di level yang sama
    let dupQuery  = 'SELECT id FROM folders WHERE user_id = ? AND name = ?';
    let dupParams = [userId, name];
    if (parentId) {
      dupQuery += ' AND parent_id = ?';
      dupParams.push(parentId);
    } else {
      dupQuery += ' AND parent_id IS NULL';
    }
    const [dup] = await db.execute(dupQuery, dupParams);
    if (dup.length > 0) {
      return res.status(409).json({ success: false, message: `Folder '${name}' sudah ada.` });
    }

    await db.execute(
      'INSERT INTO folders (user_id, name, parent_id) VALUES (?, ?, ?)',
      [userId, name, parentId]
    );

    await db.execute(
      'INSERT INTO activity_logs (user_id, action, file_name) VALUES (?, ?, ?)',
      [userId, 'create_folder', name]
    );

    res.json({ success: true, message: `Folder '${name}' berhasil dibuat.` });
  } catch (err) {
    console.error('[Folders/Create]', err);
    res.status(500).json({ success: false, message: 'Gagal membuat folder.' });
  }
});

/* ============================================================
   DELETE /api/folders/:id — hapus folder beserta file di dalamnya
   ============================================================ */
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const userId  = req.session.userId;
    const folderId = parseInt(req.params.id);

    const [rows] = await db.execute(
      'SELECT * FROM folders WHERE id = ? AND user_id = ?',
      [folderId, userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Folder tidak ditemukan.' });
    }

    const folderName = rows[0].name;

    // Kumpulkan semua file di folder ini (tidak rekursif, untuk kesederhanaan)
    const [files] = await db.execute(
      'SELECT minio_key FROM files WHERE folder_id = ?',
      [folderId]
    );

    // Hapus file dari MinIO
    for (const f of files) {
      try { await minioClient.removeObject(BUCKET, f.minio_key); } catch (_) {}
    }

    // Hapus folder (FK CASCADE akan hapus file dari DB)
    await db.execute('DELETE FROM folders WHERE id = ? AND user_id = ?', [folderId, userId]);

    await db.execute(
      'INSERT INTO activity_logs (user_id, action, file_name) VALUES (?, ?, ?)',
      [userId, 'delete_folder', folderName]
    );

    res.json({ success: true, message: `Folder '${folderName}' berhasil dihapus.` });
  } catch (err) {
    console.error('[Folders/Delete]', err);
    res.status(500).json({ success: false, message: 'Gagal menghapus folder.' });
  }
});

module.exports = router;
