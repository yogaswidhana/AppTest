import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export type UserRole = 'SISWA' | 'OPERATOR' | 'ASESOR' | 'KEPALA_SEKOLAH';

export interface AuthUser {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  nisn: string | null;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

const JWT_SECRET = process.env.JWT_SECRET || 'sipb_dev_secret_key_change_in_production_2026';

export function signToken(user: AuthUser): string {
  return jwt.sign(user, JWT_SECRET, { expiresIn: '7d' });
}

export function authenticate(req: AuthRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ message: 'Sesi tidak valid. Silakan login terlebih dahulu.' });
    return;
  }

  const token = header.slice(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthUser;
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ message: 'Token kedaluwarsa atau tidak valid.' });
  }
}

export function authorize(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ message: 'Tidak terautentikasi.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        message: `Akses ditolak. Fitur ini hanya untuk peran: ${roles.join(', ')}.`,
      });
      return;
    }
    next();
  };
}
