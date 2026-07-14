/**
 * CloudCampus Storage — Dashboard Routes
 * GET /api/dashboard/stats
 */
const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const { requireAuth } = require('../middleware/auth');

// GET /api/dashboard/stats
router.get('/stats', requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId;

    // Total file milik user
    const [[{ totalFiles }]] = await db.execute(
      'SELECT COUNT(*) AS totalFiles FROM files WHERE user_id = ?',
      [userId]
    );

    // Total storage terpakai
    const [[{ totalSize }]] = await db.execute(
      'SELECT COALESCE(SUM(size), 0) AS totalSize FROM files WHERE user_id = ?',
      [userId]
    );

    // Total pengguna terdaftar
    const [[{ totalUsers }]] = await db.execute(
      'SELECT COUNT(*) AS totalUsers FROM users'
    );

    // Upload hari ini
    const [[{ todayUploads }]] = await db.execute(
      `SELECT COUNT(*) AS todayUploads
       FROM activity_logs
       WHERE user_id = ? AND action = 'upload' AND DATE(created_at) = CURDATE()`,
      [userId]
    );

    // Trend upload 7 hari terakhir
    const [uploadTrend] = await db.execute(
      `SELECT DATE(created_at) AS date, COUNT(*) AS count
       FROM activity_logs
       WHERE user_id = ? AND action = 'upload'
         AND created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
       GROUP BY DATE(created_at)
       ORDER BY date ASC`,
      [userId]
    );

    // 5 file terbaru
    const [recentFiles] = await db.execute(
      'SELECT id, original_name, size, mime_type, created_at FROM files WHERE user_id = ? ORDER BY created_at DESC LIMIT 5',
      [userId]
    );

    // Total folder
    const [[{ totalFolders }]] = await db.execute(
      'SELECT COUNT(*) AS totalFolders FROM folders WHERE user_id = ?',
      [userId]
    );

    res.json({
      success: true,
      data: {
        totalFiles,
        totalSize,
        totalUsers,
        todayUploads,
        totalFolders,
        uploadTrend,
        recentFiles
      }
    });
  } catch (err) {
    console.error('[Dashboard/Stats]', err);
    res.status(500).json({ success: false, message: 'Gagal mengambil statistik.' });
  }
});

module.exports = router;
