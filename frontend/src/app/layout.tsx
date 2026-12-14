import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'SIPB — Sistem Pengajuan & Penilaian Bantuan Pendidikan Sekolah',
  description:
    'Platform terintegrasi untuk otomasi pengajuan bantuan siswa, verifikasi dokumen SKTM, dan penilaian awal berbasis bobot sebelum survei rumah.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className={jakarta.className}>{children}</body>
    </html>
  );
}
