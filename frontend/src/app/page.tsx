'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  GraduationCap,
  ShieldCheck,
  Calculator,
  ClipboardCheck,
  Home,
  CheckCircle2,
  ArrowRight,
  UserCheck,
} from 'lucide-react';
import { apiFetch, setAuthSession } from '@/lib/api';
import { User } from '@/lib/types';

const DEMO_ACCOUNTS = [
  {
    label: 'Siswa Terdaftar',
    role: 'SISWA',
    email: 'siswa@sekolah.sch.id',
    desc: 'Lihat status pengajuan & rincian skor pribadi',
    badge: 'bg-sky-100 text-sky-800',
  },
  {
    label: 'Siswa Baru',
    role: 'SISWA',
    email: 'siswa.baru@sekolah.sch.id',
    desc: 'Uji formulir pengajuan bantuan & dokumen SKTM baru',
    badge: 'bg-cyan-100 text-cyan-800',
  },
  {
    label: 'Operator Sekolah',
    role: 'OPERATOR',
    email: 'operator@sekolah.sch.id',
    desc: 'Verifikasi dokumen, input manual & impor massal CSV',
    badge: 'bg-amber-100 text-amber-800',
  },
  {
    label: 'Asesor Penilai',
    role: 'ASESOR',
    email: 'asesor@sekolah.sch.id',
    desc: 'Ranking otomatis 1.050+ siswa & rekomendasi survei',
    badge: 'bg-indigo-100 text-indigo-800',
  },
  {
    label: 'Kepala Sekolah',
    role: 'KEPALA_SEKOLAH',
    email: 'kepsek@sekolah.sch.id',
    desc: 'Kelola bobot skoring, catat survei & keputusan akhir',
    badge: 'bg-emerald-100 text-emerald-800',
  },
];

export default function HomePage() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [nisn, setNisn] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAuthSession(res.token, res.user);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login gagal.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin(demoEmail: string) {
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: demoEmail, password: 'Demo1234!' }),
      });
      setAuthSession(res.token, res.user);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login gagal.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          full_name: fullName,
          nisn,
        }),
      });
      setAuthSession(res.token, res.user);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registrasi gagal.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-teal-50/40 to-indigo-50/40">
      <header className="border-b border-slate-200/80 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
              <GraduationCap className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">SIPB Sekolah</h1>
              <p className="text-xs text-slate-500">
                Sistem Informasi Pengajuan & Penilaian Bantuan Pendidikan
              </p>
            </div>
          </div>
          <span className="hidden rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 sm:inline-block">
            Tahun Ajaran 2026/2027 • Skala 1.000+ Siswa
          </span>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-10 px-6 py-10 lg:grid-cols-12 lg:items-start">
        <section className="space-y-8 lg:col-span-7">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200">
              Otomasi Seleksi Awal Bantuan Pendidikan
            </span>
            <h2 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Transformasi Pengajuan Bantuan Siswa dari Excel Manual ke Penilaian Terukur
            </h2>
            <p className="text-base leading-relaxed text-slate-600">
              Dirancang untuk sekolah dengan lebih dari 1.000 siswa agar pengumpulan berkas SKTM,
              validasi operator, pembobotan skor otomatis oleh sistem, hingga rekomendasi survei
              rumah berjalan cepat, akurat, dan bebas inkonsistensi.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {[
              {
                icon: ClipboardCheck,
                title: '1. Portal Siswa & Impor CSV',
                desc: 'Siswa mengajukan data + SKTM mandiri, atau Operator mengimpor rekap CSV tanpa duplikasi NISN.',
              },
              {
                icon: ShieldCheck,
                title: '2. Verifikasi Berkas Terpusat',
                desc: 'Operator memvalidasi keabsahan data dan dokumen pendukung serta meminta perbaikan bila kurang.',
              },
              {
                icon: Calculator,
                title: '3. Skoring Otomatis Berbobot',
                desc: 'Sistem menghitung skor 0–100 secara deterministik dari penghasilan, SKTM/KIP, tanggungan, rumah, dan rapor.',
              },
              {
                icon: Home,
                title: '4. Survei Rumah & Keputusan Akhir',
                desc: 'Asesor merekomendasikan prioritas survei; Kepala Sekolah menetapkan kelayakan dengan audit trail lengkap.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <item.icon className="mb-3 h-6 w-6 text-teal-700" />
                <h3 className="font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{item.desc}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-teal-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-teal-700" />
                <h3 className="font-bold text-slate-900">Akses Cepat Demo Multi-Peran</h3>
              </div>
              <span className="text-xs text-slate-500">Password semua demo: Demo1234!</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin(acc.email)}
                  data-testid={`demo-login-${acc.email}`}
                  className="group flex flex-col items-start rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-teal-500 hover:bg-teal-50/40 disabled:opacity-60"
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="font-semibold text-slate-900">{acc.label}</span>
                    <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${acc.badge}`}>
                      {acc.role}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{acc.desc}</p>
                  <span className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-teal-700 group-hover:underline">
                    Masuk sebagai {acc.label} <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-md">
            <div className="mb-6 flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Masuk Akun
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
                  mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Daftar Siswa Baru
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
              >
                {error}
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="contoh: operator@sekolah.sch.id"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">Password</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-60"
                >
                  {loading ? 'Memproses...' : 'Masuk ke Dashboard'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Nama Lengkap Siswa
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nama sesuai rapor"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">NISN</label>
                  <input
                    type="text"
                    required
                    value={nisn}
                    onChange={(e) => setNisn(e.target.value)}
                    placeholder="Contoh: 0081234567"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@siswa.sch.id"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Password (min. 6 karakter)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-60"
                >
                  {loading ? 'Mendaftar...' : 'Buat Akun Siswa'}
                </button>
              </form>
            )}

            <div className="mt-6 border-t border-slate-100 pt-4 text-xs text-slate-500">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                <span>
                  Database telah terisi <strong>1.050 data sintetis siswa</strong> untuk
                  mendemonstrasikan paginasi, pencarian, pemeringkatan otomatis, dan proses seleksi.
                </span>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
