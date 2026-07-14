/**
 * CloudCampus Storage — Activity Log Routes
 * GET /api/activity
 */
const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const { requireAuth } = require('../middleware/auth');

// GET /api/activity
router.get('/', requireAuth, async (req, res) => {
  try {
    const userId        = req.session.userId;
    const requestedLimit  = Number.parseInt(req.query.limit, 10);
    const requestedOffset = Number.parseInt(req.query.offset, 10);
    const limit           = Number.isInteger(requestedLimit) && requestedLimit > 0
      ? Math.min(requestedLimit, 200)
      : 50;
    const offset          = Number.isInteger(requestedOffset) && requestedOffset >= 0
      ? requestedOffset
      : 0;
    const filterAction  = req.query.action || '';

    let query  = 'SELECT * FROM activity_logs WHERE user_id = ?';
    let params = [userId];

    if (filterAction && filterAction !== 'all') {
      query  += ' AND action = ?';
      params.push(filterAction);
    }

    // LIMIT dan OFFSET dimasukkan sebagai integer tervalidasi. Pada sebagian
    // konfigurasi MySQL, placeholder prepared statement untuk klausa ini gagal.
    query += ` ORDER BY created_at DESC LIMIT ${limit} OFFSET ${offset}`;

    const [rows] = await db.execute(query, params);

    // Total count untuk pagination
    let countQuery  = 'SELECT COUNT(*) AS total FROM activity_logs WHERE user_id = ?';
    let countParams = [userId];
    if (filterAction && filterAction !== 'all') {
      countQuery  += ' AND action = ?';
      countParams.push(filterAction);
    }
    const [[{ total }]] = await db.execute(countQuery, countParams);

    res.json({ success: true, data: rows, total, limit, offset });
  } catch (err) {
    console.error('[Activity/List]', err);
    res.status(500).json({ success: false, message: 'Gagal mengambil riwayat aktivitas.' });
  }
});

module.exports = router;
