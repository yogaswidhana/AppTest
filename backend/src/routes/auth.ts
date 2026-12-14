import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { pool } from '../db/pool.js';
import { authenticate, AuthRequest, signToken, UserRole } from '../middleware/auth.js';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  full_name: z.string().min(2).max(120),
  nisn: z.string().min(5).max(20),
});

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Email dan password wajib diisi dengan format benar.' });
    return;
  }

  const { email, password } = parsed.data;
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT id, email, password_hash, full_name, role, nisn FROM users WHERE email = ? LIMIT 1',
      [email]
    );
    if (rows.length === 0) {
      res.status(401).json({ message: 'Email atau password salah.' });
      return;
    }

    const userRow = rows[0];
    const valid = await bcrypt.compare(password, userRow.password_hash);
    if (!valid) {
      res.status(401).json({ message: 'Email atau password salah.' });
      return;
    }

    const user = {
      id: Number(userRow.id),
      email: String(userRow.email),
      full_name: String(userRow.full_name),
      role: userRow.role as UserRole,
      nisn: userRow.nisn ? String(userRow.nisn) : null,
    };

    const token = signToken(user);
    res.json({ token, user });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ message: 'Terjadi kesalahan saat login.' });
  }
});

router.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Data registrasi tidak valid.', errors: parsed.error.flatten() });
    return;
  }

  const { email, password, full_name, nisn } = parsed.data;
  try {
    const [existing] = await pool.query<RowDataPacket[]>(
      'SELECT id FROM users WHERE email = ? OR nisn = ? LIMIT 1',
      [email, nisn]
    );
    if (existing.length > 0) {
      res.status(409).json({ message: 'Email atau NISN sudah terdaftar.' });
      return;
    }

    const hash = await bcrypt.hash(password, 10);
    const [result] = await pool.query<ResultSetHeader>(
      'INSERT INTO users (email, password_hash, full_name, role, nisn) VALUES (?, ?, ?, ?, ?)',
      [email, hash, full_name, 'SISWA', nisn]
    );

    const user = {
      id: result.insertId,
      email,
      full_name,
      role: 'SISWA' as UserRole,
      nisn,
    };
    const token = signToken(user);
    res.status(201).json({ token, user });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ message: 'Gagal mendaftarkan akun siswa.' });
  }
});

router.get('/me', authenticate, (req: AuthRequest, res) => {
  res.json({ user: req.user });
});

export default router;
