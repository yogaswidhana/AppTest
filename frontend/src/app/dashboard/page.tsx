'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  GraduationCap,
  LogOut,
  Search,
  Download,
  Upload,
  Sliders,
  Users,
  CheckSquare,
  FileSpreadsheet,
  PlusCircle,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  ClipboardList,
} from 'lucide-react';
import {
  apiFetch,
  clearAuthSession,
  formatRupiah,
  getToken,
  RECOMMENDATION_LABELS,
  STATUS_LABELS,
} from '@/lib/api';
import { ApplicationItem, ScoringWeights, StatsResponse, User } from '@/lib/types';
import ApplicationModal from '@/components/ApplicationModal';
import ApplicationForm from '@/components/ApplicationForm';

const SAMPLE_CSV = `nisn,student_name,class_name,parent_name,parent_job,monthly_income,dependents_count,has_sktm,sktm_number,has_kip_dtks,housing_condition,electricity_va,average_grade,attendance_pct,phone,address,reason
0081770001,Bagus Santoso,XI IPA 2,Slamet Santoso,Buruh Tani,950000,4,Ya,470/7701/SKTM/2026,Ya,SEMI_PERMANEN,450,86.5,96,0812340001,Dusun Krajan RT 02,Penghasilan tidak menentu dan menanggung 3 adik sekolah
0081770002,Dewi Lestari,X IPS 1,Yanti Lestari,Penjahit Rumahan,1650000,3,Ya,470/7702/SKTM/2026,Tidak,SEDERHANA_LAYAK,900,88.0,98,0812340002,Jl. Melati No. 8,Orang tua tunggal membutuhkan bantuan biaya buku dan SPP`;

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  // Navigation tabs for staff
  const [activeTab, setActiveTab] = useState<'queue' | 'import' | 'manual' | 'weights'>('queue');

  // Data state
  const [items, setItems] = useState<ApplicationItem[]>([]);
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState('');

  // Query state
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRows, setTotalRows] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [recFilter, setRecFilter] = useState('');
  const [sktmFilter, setSktmFilter] = useState('');
  const [sortBy, setSortBy] = useState('score_desc');

  // Selection & Modal
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [editingStudentApp, setEditingStudentApp] = useState(false);

  // CSV Import state
  const [csvText, setCsvText] = useState('');
  const [importResult, setImportResult] = useState<{
    message: string;
    inserted: number;
    skipped: number;
    errors: { row: number; nisn?: string; error: string }[];
  } | null>(null);

  // Weights state
  const [weights, setWeights] = useState<ScoringWeights>({
    weight_income: 35,
    weight_sktm: 25,
    weight_dependents: 15,
    weight_housing: 15,
    weight_academic: 10,
    survey_threshold: 65,
  });

  useEffect(() => {
    const token = getToken();
    if (!token) {
      router.replace('/');
      return;
    }
    apiFetch<{ user: User }>('/auth/me')
      .then((res) => {
        setUser(res.user);
        setAuthReady(true);
      })
      .catch(() => {
        clearAuthSession();
        router.replace('/');
      });
  }, [router]);

  const loadApplications = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '15',
        sort: sortBy,
      });
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (recFilter) params.set('recommendation', recFilter);
      if (sktmFilter) params.set('has_sktm', sktmFilter);

      const res = await apiFetch<{
        data: ApplicationItem[];
        pagination: { page: number; total: number; totalPages: number };
      }>(`/applications?${params.toString()}`);

      setItems(res.data);
      setTotalRows(res.pagination.total);
      setTotalPages(res.pagination.totalPages);
      setSelectedIds([]);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Gagal memuat data.');
    } finally {
      setLoading(false);
    }
  }, [user, page, sortBy, search, statusFilter, recFilter, sktmFilter]);

  const loadStatsAndWeights = useCallback(async () => {
    if (!user || user.role === 'SISWA') return;
    try {
      const [statsRes, weightsRes] = await Promise.all([
        apiFetch<StatsResponse>('/applications/stats'),
        apiFetch<{ weights: ScoringWeights }>('/weights'),
      ]);
      setStats(statsRes);
      if (weightsRes.weights) setWeights(weightsRes.weights);
    } catch {
      // non-fatal
    }
  }, [user]);

  useEffect(() => {
    if (authReady && user) {
      loadApplications();
      loadStatsAndWeights();
    }
  }, [authReady, user, loadApplications, loadStatsAndWeights]);

  function handleLogout() {
    clearAuthSession();
    router.push('/');
  }

  async function handleExportCsv() {
    const token = getToken();
    const params = new URLSearchParams();
    if (statusFilter) params.set('status', statusFilter);
    if (recFilter) params.set('recommendation', recFilter);

    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
    const res = await fetch(`${apiUrl}/applications/export?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'data-bantuan-siswa.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleBulkRecommend() {
    if (selectedIds.length === 0) return;
    try {
      const res = await apiFetch<{ message: string }>('/applications/bulk-recommend', {
        method: 'PATCH',
        body: JSON.stringify({
          ids: selectedIds,
          notes: 'Direkomendasikan massal ke tahap survei rumah oleh asesor.',
        }),
      });
      setBanner(res.message);
      await loadApplications();
      await loadStatsAndWeights();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Gagal rekomendasi massal.');
    }
  }

  async function handleImportCsv(e: React.FormEvent) {
    e.preventDefault();
    setImportResult(null);
    try {
      const res = await apiFetch<{
        message: string;
        inserted: number;
        skipped: number;
        errors: { row: number; nisn?: string; error: string }[];
      }>('/applications/import-csv', {
        method: 'POST',
        body: JSON.stringify({ csvText }),
      });
      setImportResult(res);
      await loadApplications();
      await loadStatsAndWeights();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Gagal mengimpor CSV.');
    }
  }

  async function handleSaveWeights(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ message: string }>('/weights', {
        method: 'PUT',
        body: JSON.stringify(weights),
      });
      setBanner(res.message);
      await loadApplications();
      await loadStatsAndWeights();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Gagal menyimpan bobot.');
    }
  }

  if (!authReady || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        Memuat sesi pengguna...
      </div>
    );
  }

  const totalWeight =
    Number(weights.weight_income) +
    Number(weights.weight_sktm) +
    Number(weights.weight_dependents) +
    Number(weights.weight_housing) +
    Number(weights.weight_academic);

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900">SIPB Sekolah</h1>
              <p className="text-xs text-slate-500">Dashboard Pengelolaan Bantuan Pendidikan</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-sm font-semibold text-slate-900">{user.full_name}</p>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-700">
                Peran: {user.role.replace('_', ' ')}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <LogOut className="h-4 w-4" /> Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-6 py-6">
        {banner && (
          <div className="flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
            <span>{banner}</span>
            <button type="button" onClick={() => setBanner('')} className="text-xs font-bold underline">
              Tutup
            </button>
          </div>
        )}

        {/* STUDENT VIEW */}
        {user.role === 'SISWA' ? (
          <div className="space-y-6">
            {items.length === 0 || editingStudentApp ? (
              <div className="space-y-4">
                {editingStudentApp && (
                  <button
                    type="button"
                    onClick={() => setEditingStudentApp(false)}
                    className="text-xs font-semibold text-teal-700 underline"
                  >
                    ← Kembali ke ringkasan status pengajuan
                  </button>
                )}
                <ApplicationForm
                  initialData={editingStudentApp ? items[0] : null}
                  defaultNisn={user.nisn}
                  defaultName={user.full_name}
                  onSuccess={() => {
                    setEditingStudentApp(false);
                    setBanner('Pengajuan bantuan berhasil dikirim dan dinilai sistem.');
                    loadApplications();
                  }}
                />
              </div>
            ) : (
              items.map((myApp) => (
                <div key={myApp.id} className="space-y-6">
                  <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <span className="text-xs font-semibold text-teal-700">
                          {myApp.registration_code}
                        </span>
                        <h2 className="mt-1 text-2xl font-bold text-slate-900">
                          {myApp.student_name}
                        </h2>
                        <p className="text-sm text-slate-500">
                          NISN {myApp.nisn} • Kelas {myApp.class_name}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <span
                          className={`rounded-full border px-3.5 py-1.5 text-xs font-bold ${
                            STATUS_LABELS[myApp.status]?.color || ''
                          }`}
                        >
                          {STATUS_LABELS[myApp.status]?.label || myApp.status}
                        </span>
                        {['MENUNGGU_VERIFIKASI', 'PERLU_PERBAIKAN'].includes(myApp.status) && (
                          <button
                            type="button"
                            onClick={() => setEditingStudentApp(true)}
                            className="rounded-xl border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Edit / Perbaiki Data
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDetailId(myApp.id)}
                          className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                        >
                          Lihat Rincian & Audit Trail
                        </button>
                      </div>
                    </div>

                    {/* Progress Steps */}
                    <div className="mt-6 grid gap-3 sm:grid-cols-5">
                      {[
                        { label: '1. Diajukan', active: true },
                        {
                          label: '2. Verifikasi Operator',
                          active: !['MENUNGGU_VERIFIKASI', 'PERLU_PERBAIKAN'].includes(myApp.status),
                        },
                        {
                          label: '3. Rekomendasi Survei',
                          active: ['DIREKOMENDASIKAN_SURVEI', 'SURVEI_SELESAI', 'LAYAK'].includes(
                            myApp.status
                          ),
                        },
                        {
                          label: '4. Survei Rumah',
                          active: ['SURVEI_SELESAI', 'LAYAK'].includes(myApp.status),
                        },
                        {
                          label: '5. Keputusan Akhir',
                          active: ['LAYAK', 'TIDAK_LAYAK'].includes(myApp.status),
                        },
                      ].map((step) => (
                        <div
                          key={step.label}
                          className={`flex items-center gap-2 rounded-xl border p-3 text-xs font-semibold ${
                            step.active
                              ? 'border-teal-300 bg-teal-50 text-teal-900'
                              : 'border-slate-200 bg-slate-50 text-slate-400'
                          }`}
                        >
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>{step.label}</span>
                        </div>
                      ))}
                    </div>

                    <div className="mt-6 grid gap-4 sm:grid-cols-3">
                      <div className="rounded-xl bg-slate-50 p-4">
                        <p className="text-xs text-slate-500">Skor Penilaian Awal</p>
                        <p className="mt-1 text-2xl font-extrabold text-slate-900">
                          {Number(myApp.initial_score).toFixed(1)} / 100
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-4">
                        <p className="text-xs text-slate-500">Kategori Awal Sistem</p>
                        <p className="mt-1 text-base font-bold text-teal-800">
                          {RECOMMENDATION_LABELS[myApp.initial_recommendation]?.label}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-4">
                        <p className="text-xs text-slate-500">Penghasilan Tercatat</p>
                        <p className="mt-1 text-base font-bold text-slate-900">
                          {formatRupiah(myApp.monthly_income)} / bulan
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          /* STAFF VIEW (OPERATOR, ASESOR, KEPALA SEKOLAH) */
          <>
            {/* Stats Cards */}
            {stats && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span>Total Pengajuan Masuk</span>
                    <Users className="h-4 w-4 text-teal-700" />
                  </div>
                  <p className="mt-2 text-2xl font-extrabold text-slate-900">
                    {stats.summary.total.toLocaleString('id-ID')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    SKTM Valid: {stats.summary.sktm_count} • KIP/DTKS: {stats.summary.kip_count}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span>Antrean Verifikasi & Asesmen</span>
                    <ClipboardList className="h-4 w-4 text-amber-600" />
                  </div>
                  <p className="mt-2 text-2xl font-extrabold text-slate-900">
                    {(
                      (stats.statusCounts.MENUNGGU_VERIFIKASI || 0) +
                      (stats.statusCounts.TERVERIFIKASI || 0)
                    ).toLocaleString('id-ID')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Tunggu Verif: {stats.statusCounts.MENUNGGU_VERIFIKASI || 0} • Siap Asesor:{' '}
                    {stats.statusCounts.TERVERIFIKASI || 0}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span>Tahap Survei & Prioritas Tinggi</span>
                    <CheckSquare className="h-4 w-4 text-indigo-600" />
                  </div>
                  <p className="mt-2 text-2xl font-extrabold text-slate-900">
                    {(stats.statusCounts.DIREKOMENDASIKAN_SURVEI || 0).toLocaleString('id-ID')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Prioritas Tinggi Sistem: {stats.recommendationCounts.PRIORITAS_TINGGI || 0} siswa
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span>Keputusan Akhir & Rata-rata Skor</span>
                    <GraduationCap className="h-4 w-4 text-emerald-700" />
                  </div>
                  <p className="mt-2 text-2xl font-extrabold text-emerald-700">
                    {stats.statusCounts.LAYAK || 0} Layak
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Rata-rata Skor Awal: {stats.summary.avg_initial_score} / 100
                  </p>
                </div>
              </div>
            )}

            {/* Navigation Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('queue')}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                    activeTab === 'queue'
                      ? 'bg-teal-700 text-white'
                      : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Daftar Pengajuan & Pemeringkatan
                </button>
                {user.role === 'OPERATOR' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setActiveTab('import')}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                        activeTab === 'import'
                          ? 'bg-teal-700 text-white'
                          : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <Upload className="h-3.5 w-3.5" /> Impor CSV Excel
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('manual')}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                        activeTab === 'manual'
                          ? 'bg-teal-700 text-white'
                          : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <PlusCircle className="h-3.5 w-3.5" /> Input Manual Siswa
                    </button>
                  </>
                )}
                {(user.role === 'ASESOR' || user.role === 'KEPALA_SEKOLAH') && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('weights')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                      activeTab === 'weights'
                        ? 'bg-teal-700 text-white'
                        : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Sliders className="h-3.5 w-3.5" /> Pengaturan Bobot Skoring
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" /> Ekspor CSV
              </button>
            </div>

            {/* TAB 1: QUEUE TABLE */}
            {activeTab === 'queue' && (
              <div className="space-y-4">
                <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
                  <div className="relative lg:col-span-2">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setPage(1);
                      }}
                      placeholder="Cari NISN, nama siswa, kode registrasi..."
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <select
                    aria-label="Filter Status"
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setPage(1);
                    }}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">Semua Status</option>
                    {Object.entries(STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter Rekomendasi"
                    value={recFilter}
                    onChange={(e) => {
                      setRecFilter(e.target.value);
                      setPage(1);
                    }}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">Semua Rekomendasi</option>
                    {Object.entries(RECOMMENDATION_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <select
                      aria-label="Filter SKTM"
                      value={sktmFilter}
                      onChange={(e) => {
                        setSktmFilter(e.target.value);
                        setPage(1);
                      }}
                      className="w-1/2 rounded-xl border border-slate-300 px-2 py-2 text-xs"
                    >
                      <option value="">SKTM: Semua</option>
                      <option value="1">Ada SKTM</option>
                      <option value="0">Tanpa SKTM</option>
                    </select>
                    <select
                      aria-label="Urutkan"
                      value={sortBy}
                      onChange={(e) => {
                        setSortBy(e.target.value);
                        setPage(1);
                      }}
                      className="w-1/2 rounded-xl border border-slate-300 px-2 py-2 text-xs"
                    >
                      <option value="score_desc">Skor Tertinggi</option>
                      <option value="score_asc">Skor Terendah</option>
                      <option value="newest">Terbaru</option>
                    </select>
                  </div>
                </div>

                {/* Bulk action bar for Asesor / Kepsek */}
                {selectedIds.length > 0 &&
                  (user.role === 'ASESOR' || user.role === 'KEPALA_SEKOLAH') && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3">
                      <span className="text-xs font-semibold text-indigo-900">
                        {selectedIds.length} pengajuan dipilih (hanya status Terverifikasi yang akan
                        diproses ke Survei Rumah)
                      </span>
                      <button
                        type="button"
                        onClick={handleBulkRecommend}
                        className="rounded-lg bg-indigo-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800"
                      >
                        Rekomendasikan Terpilih ke Survei Rumah
                      </button>
                    </div>
                  )}

                <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-600">
                      <tr>
                        {(user.role === 'ASESOR' || user.role === 'KEPALA_SEKOLAH') && (
                          <th className="px-4 py-3">
                            <input
                              type="checkbox"
                              aria-label="Pilih semua di halaman ini"
                              checked={
                                items.length > 0 && selectedIds.length === items.length
                              }
                              onChange={(e) =>
                                setSelectedIds(
                                  e.target.checked ? items.map((i) => i.id) : []
                                )
                              }
                            />
                          </th>
                        )}
                        <th className="px-4 py-3">Siswa & NISN</th>
                        <th className="px-4 py-3">Kelas</th>
                        <th className="px-4 py-3">Penghasilan</th>
                        <th className="px-4 py-3">SKTM / KIP</th>
                        <th className="px-4 py-3">Skor Awal</th>
                        <th className="px-4 py-3">Rekomendasi</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loading ? (
                        <tr>
                          <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                            Memuat data siswa...
                          </td>
                        </tr>
                      ) : items.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                            Tidak ada pengajuan yang sesuai filter.
                          </td>
                        </tr>
                      ) : (
                        items.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50/80">
                            {(user.role === 'ASESOR' || user.role === 'KEPALA_SEKOLAH') && (
                              <td className="px-4 py-3">
                                <input
                                  type="checkbox"
                                  aria-label={`Pilih ${item.student_name}`}
                                  checked={selectedIds.includes(item.id)}
                                  onChange={(e) =>
                                    setSelectedIds((prev) =>
                                      e.target.checked
                                        ? [...prev, item.id]
                                        : prev.filter((x) => x !== item.id)
                                    )
                                  }
                                />
                              </td>
                            )}
                            <td className="px-4 py-3">
                              <p className="font-bold text-slate-900">{item.student_name}</p>
                              <p className="text-[11px] text-slate-500">
                                {item.nisn} • {item.registration_code}
                              </p>
                            </td>
                            <td className="px-4 py-3 font-medium text-slate-700">
                              {item.class_name}
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              {formatRupiah(item.monthly_income)}
                              <span className="block text-[11px] text-slate-400">
                                {item.dependents_count} tanggungan
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-block rounded px-2 py-0.5 text-[11px] font-semibold ${
                                  item.has_sktm
                                    ? 'bg-teal-50 text-teal-800'
                                    : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {item.has_sktm ? 'SKTM Ada' : 'Non-SKTM'}
                              </span>
                              {item.has_kip_dtks && (
                                <span className="ml-1 inline-block rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                  KIP
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span className="text-sm font-extrabold text-slate-900">
                                {Number(item.initial_score).toFixed(1)}
                              </span>
                              {item.final_score !== null && item.final_score !== undefined && (
                                <span className="block text-[10px] font-semibold text-indigo-700">
                                  Akhir: {Number(item.final_score).toFixed(1)}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${
                                  RECOMMENDATION_LABELS[item.initial_recommendation]?.color || ''
                                }`}
                              >
                                {RECOMMENDATION_LABELS[item.initial_recommendation]?.label}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                  STATUS_LABELS[item.status]?.color || ''
                                }`}
                              >
                                {STATUS_LABELS[item.status]?.label || item.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => setDetailId(item.id)}
                                className="rounded-lg border border-teal-600 px-3 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-50"
                              >
                                Detail / Proses
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>

                  {/* Pagination */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
                    <span>
                      Menampilkan halaman <strong>{page}</strong> dari <strong>{totalPages}</strong>{' '}
                      (Total {totalRows.toLocaleString('id-ID')} pengajuan)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 font-medium disabled:opacity-40"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" /> Sebelumnya
                      </button>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 font-medium disabled:opacity-40"
                      >
                        Berikutnya <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: CSV IMPORT */}
            {activeTab === 'import' && user.role === 'OPERATOR' && (
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                      <FileSpreadsheet className="h-5 w-5 text-teal-700" /> Impor Massal Data CSV
                      (Pengganti Rekap Excel)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Sistem memvalidasi setiap baris, menolak duplikat NISN, dan langsung
                      menghitung skor awal otomatis.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCsvText(SAMPLE_CSV)}
                    className="rounded-xl border border-teal-600 px-3.5 py-2 text-xs font-semibold text-teal-700 hover:bg-teal-50"
                  >
                    Muat Contoh CSV (2 Siswa)
                  </button>
                </div>

                <form onSubmit={handleImportCsv} className="space-y-4">
                  <textarea
                    rows={7}
                    required
                    value={csvText}
                    onChange={(e) => setCsvText(e.target.value)}
                    placeholder="Tempel konten CSV dengan header: nisn,student_name,class_name,parent_name,..."
                    className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    Proses & Impor ke MySQL
                  </button>
                </form>

                {importResult && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                    <p className="font-bold text-slate-900">{importResult.message}</p>
                    {importResult.errors.length > 0 && (
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-rose-700">
                        {importResult.errors.map((err, idx) => (
                          <li key={idx}>
                            Baris {err.row} (NISN: {err.nisn || '-'}): {err.error}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: MANUAL ENTRY */}
            {activeTab === 'manual' && user.role === 'OPERATOR' && (
              <ApplicationForm
                onSuccess={() => {
                  setActiveTab('queue');
                  setBanner('Data pengajuan siswa berhasil ditambahkan oleh operator.');
                  loadApplications();
                  loadStatsAndWeights();
                }}
              />
            )}

            {/* TAB 4: SCORING WEIGHTS */}
            {activeTab === 'weights' &&
              (user.role === 'ASESOR' || user.role === 'KEPALA_SEKOLAH') && (
                <form
                  onSubmit={handleSaveWeights}
                  className="max-w-2xl space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                >
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Konfigurasi Bobot Kriteria Penilaian Awal
                    </h3>
                    <p className="text-xs text-slate-500">
                      Menyimpan bobot baru akan menghitung ulang seluruh 1.000+ pengajuan secara
                      seragam agar penilaian bebas subjektivitas.
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    {[
                      { key: 'weight_income', label: 'Bobot Penghasilan Orang Tua (%)' },
                      { key: 'weight_sktm', label: 'Bobot SKTM & KIP/DTKS (%)' },
                      { key: 'weight_dependents', label: 'Bobot Jumlah Tanggungan (%)' },
                      { key: 'weight_housing', label: 'Bobot Kondisi Rumah & Listrik (%)' },
                      { key: 'weight_academic', label: 'Bobot Nilai Rapor & Presensi (%)' },
                      { key: 'survey_threshold', label: 'Ambang Batas Skor Survei (0-100)' },
                    ].map(({ key, label }) => (
                      <div key={key}>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          {label}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          required
                          value={weights[key as keyof ScoringWeights]}
                          onChange={(e) =>
                            setWeights((prev) => ({
                              ...prev,
                              [key]: Number(e.target.value),
                            }))
                          }
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    ))}
                  </div>

                  <div
                    className={`rounded-xl px-4 py-2.5 text-xs font-semibold ${
                      totalWeight === 100
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    Total Bobot Saat Ini: {totalWeight}%{' '}
                    {totalWeight === 100 ? '(Valid)' : '(Harus tepat 100%)'}
                  </div>

                  <button
                    type="submit"
                    disabled={totalWeight !== 100}
                    className="rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    Simpan Bobot & Hitung Ulang Semua Pengajuan
                  </button>
                </form>
              )}
          </>
        )}
      </main>

      {detailId !== null && (
        <ApplicationModal
          applicationId={detailId}
          currentUser={user}
          onClose={() => setDetailId(null)}
          onUpdated={() => {
            loadApplications();
            loadStatsAndWeights();
          }}
        />
      )}
    </div>
  );
}
