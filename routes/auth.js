/**
 * CloudCampus Storage — Auth Routes
 * POST /api/auth/register
 * POST /api/auth/login
 * POST /api/auth/logout
 * GET  /api/auth/me
 */
const express  = require('express');
const router   = express.Router();
const bcrypt   = require('bcryptjs');
const db       = require('../config/db');

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({ success: false, message: 'Semua field harus diisi.' });
    }

    // Cek apakah username sudah terdaftar
    const [userExists] = await db.execute(
      'SELECT id FROM users WHERE username = ? OR email = ?',
      [username, email]
    );

    if (userExists.length > 0) {
      return res.status(409).json({ success: false, message: 'Username atau Email sudah terdaftar.' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Simpan user baru
    await db.execute(
      'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
      [username, email, passwordHash]
    );

    res.status(201).json({
      success: true,
      message: 'Registrasi berhasil! Silakan login.'
    });
  } catch (err) {
    console.error('[Auth/Register]', err);
    res.status(500).json({ success: false, message: 'Gagal melakukan registrasi.' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'Username dan password harus diisi.' });
    }

    const [rows] = await db.execute(
      'SELECT * FROM users WHERE username = ?',
      [username]
    );

    if (rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Username atau password salah.' });
    }

    const user    = rows[0];
    const isMatch = await bcrypt.compare(password, user.password_hash);

    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Username atau password salah.' });
    }

    req.session.userId   = user.id;
    req.session.username = user.username;

    res.json({
      success: true,
      message: 'Login berhasil!',
      user: { id: user.id, username: user.username, email: user.email }
    });
  } catch (err) {
    console.error('[Auth/Login]', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ success: false, message: 'Gagal logout.' });
    }
    res.clearCookie('connect.sid');
    res.json({ success: true, message: 'Logout berhasil.' });
  });
});

// GET /api/auth/me
router.get('/me', (req, res) => {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ success: false, message: 'Tidak terautentikasi.' });
  }
  res.json({
    success: true,
    user: { id: req.session.userId, username: req.session.username }
  });
});

module.exports = router;
