'use client';

import { useEffect, useState } from 'react';
import {
  X,
  FileText,
  CheckCircle,
  AlertTriangle,
  Clock,
  Home,
  Award,
  Eye,
} from 'lucide-react';
import { apiFetch, formatRupiah, RECOMMENDATION_LABELS, STATUS_LABELS } from '@/lib/api';
import { ApplicationDocument, ApplicationItem, AuditLog, User } from '@/lib/types';

interface Props {
  applicationId: number;
  currentUser: User;
  onClose: () => void;
  onUpdated: () => void;
}

export default function ApplicationModal({
  applicationId,
  currentUser,
  onClose,
  onUpdated,
}: Props) {
  const [app, setApp] = useState<ApplicationItem | null>(null);
  const [docs, setDocs] = useState<ApplicationDocument[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [previewDoc, setPreviewDoc] = useState<ApplicationDocument | null>(null);

  // Action states
  const [operatorNotes, setOperatorNotes] = useState('');
  const [assessorNotes, setAssessorNotes] = useState('');
  const [surveyDate, setSurveyDate] = useState('2026-12-15');
  const [surveyorName, setSurveyorName] = useState(currentUser.full_name);
  const [surveyMatch, setSurveyMatch] = useState<'SESUAI' | 'SEBAGIAN_SESUAI' | 'TIDAK_SESUAI'>('SESUAI');
  const [surveyScore, setSurveyScore] = useState('82');
  const [surveyNotes, setSurveyNotes] = useState('');
  const [decisionNotes, setDecisionNotes] = useState('');

  async function loadDetail() {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{
        application: ApplicationItem;
        documents: ApplicationDocument[];
        auditLogs: AuditLog[];
      }>(`/applications/${applicationId}`);
      setApp(res.application);
      setDocs(res.documents);
      setLogs(res.auditLogs);
      if (res.application.operator_notes) setOperatorNotes(res.application.operator_notes);
      if (res.application.assessor_notes) setAssessorNotes(res.application.assessor_notes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail pengajuan.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applicationId]);

  async function handleOperatorVerify(status: 'TERVERIFIKASI' | 'PERLU_PERBAIKAN') {
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`/applications/${applicationId}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          operator_notes:
            operatorNotes.trim() ||
            (status === 'TERVERIFIKASI'
              ? 'Data diri dan dokumen SKTM/KK telah diverifikasi lengkap.'
              : 'Mohon perbaiki kelengkapan data atau dokumen pendukung.'),
        }),
      });
      await loadDetail();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan verifikasi.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAssess(status: 'DIREKOMENDASIKAN_SURVEI' | 'TIDAK_LAYAK' | 'PERLU_PERBAIKAN') {
    if (assessorNotes.trim().length < 3) {
      setError('Catatan asesor wajib diisi (minimal 3 karakter).');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`/applications/${applicationId}/assess`, {
        method: 'PATCH',
        body: JSON.stringify({ status, assessor_notes: assessorNotes.trim() }),
      });
      await loadDetail();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan penilaian asesor.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSurveySubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`/applications/${applicationId}/survey`, {
        method: 'PATCH',
        body: JSON.stringify({
          survey_date: surveyDate,
          surveyor_name: surveyorName,
          survey_house_match: surveyMatch,
          survey_score: Number(surveyScore),
          survey_notes: surveyNotes,
        }),
      });
      await loadDetail();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan hasil survei.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFinalDecision(status: 'LAYAK' | 'TIDAK_LAYAK') {
    if (decisionNotes.trim().length < 3) {
      setError('Catatan keputusan akhir wajib diisi (minimal 3 karakter).');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`/applications/${applicationId}/decide`, {
        method: 'PATCH',
        body: JSON.stringify({ status, final_decision_notes: decisionNotes.trim() }),
      });
      await loadDetail();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan keputusan akhir.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              {app ? `${app.student_name} (${app.registration_code})` : 'Detail Pengajuan'}
            </h3>
            {app && (
              <p className="text-xs text-slate-500">
                NISN: {app.nisn} • Kelas {app.class_name} • Tahun Ajaran {app.academic_year}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          {loading && <p className="text-sm text-slate-500">Memuat rincian pengajuan...</p>}
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          {app && (
            <>
              {/* Top Badges & Scores */}
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-medium text-slate-500">Status Saat Ini</p>
                  <span
                    className={`mt-2 inline-block rounded-full border px-3 py-1 text-xs font-semibold ${
                      STATUS_LABELS[app.status]?.color || 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {STATUS_LABELS[app.status]?.label || app.status}
                  </span>
                </div>
                <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4">
                  <p className="text-xs font-medium text-teal-800">Skor Awal Otomatis</p>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-2xl font-extrabold text-teal-900">
                      {Number(app.initial_score).toFixed(1)}
                    </span>
                    <span className="text-xs text-teal-700">/ 100</span>
                  </div>
                  <span
                    className={`mt-1 inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${
                      RECOMMENDATION_LABELS[app.initial_recommendation]?.color || ''
                    }`}
                  >
                    {RECOMMENDATION_LABELS[app.initial_recommendation]?.label}
                  </span>
                </div>
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
                  <p className="text-xs font-medium text-indigo-800">Skor Akhir (Gabungan Survei)</p>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-2xl font-extrabold text-indigo-900">
                      {app.final_score !== null && app.final_score !== undefined
                        ? Number(app.final_score).toFixed(1)
                        : '—'}
                    </span>
                    {app.survey_score !== null && app.survey_score !== undefined && (
                      <span className="text-xs text-indigo-700">
                        (Survei: {Number(app.survey_score).toFixed(1)})
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Score Breakdown */}
              <div className="rounded-xl border border-slate-200 p-5">
                <h4 className="mb-4 text-sm font-bold text-slate-900">
                  Rincian Transparansi Skoring Otomatis
                </h4>
                <div className="space-y-3">
                  {[
                    { key: 'income', title: 'Penghasilan Orang Tua' },
                    { key: 'sktm', title: 'Kepemilikan SKTM / KIP / DTKS' },
                    { key: 'dependents', title: 'Jumlah Tanggungan Keluarga' },
                    { key: 'housing', title: 'Kondisi Tempat Tinggal & Listrik' },
                    { key: 'academic', title: 'Rapor & Presensi Kehadiran' },
                  ].map(({ key, title }) => {
                    const item = app.score_breakdown?.[key as keyof typeof app.score_breakdown];
                    if (!item) return null;
                    const pct = item.maxWeight > 0 ? Math.min(100, (item.weighted / item.maxWeight) * 100) : 0;
                    return (
                      <div key={key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-700">
                            {title} <span className="font-normal text-slate-500">({item.label})</span>
                          </span>
                          <span className="font-bold text-slate-900">
                            {item.weighted} / {item.maxWeight} poin
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-teal-600 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Biodata & Economic Info */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-4 text-sm">
                  <h4 className="mb-2 font-bold text-slate-900">Profil Siswa & Orang Tua</h4>
                  <dl className="space-y-1.5 text-xs text-slate-600">
                    <div className="flex justify-between">
                      <dt>Orang Tua / Wali:</dt>
                      <dd className="font-medium text-slate-900">{app.parent_name}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Pekerjaan:</dt>
                      <dd className="font-medium text-slate-900">{app.parent_job || '—'}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Penghasilan / Bulan:</dt>
                      <dd className="font-semibold text-slate-900">
                        {formatRupiah(app.monthly_income)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Jumlah Tanggungan:</dt>
                      <dd className="font-medium text-slate-900">{app.dependents_count} orang</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Telepon:</dt>
                      <dd className="font-medium text-slate-900">{app.phone || '—'}</dd>
                    </div>
                    <div className="pt-1">
                      <dt>Alamat:</dt>
                      <dd className="mt-0.5 text-slate-800">{app.address || '—'}</dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-xl border border-slate-200 p-4 text-sm">
                  <h4 className="mb-2 font-bold text-slate-900">Dokumen & Kondisi Pendukung</h4>
                  <dl className="space-y-1.5 text-xs text-slate-600">
                    <div className="flex justify-between">
                      <dt>Status SKTM:</dt>
                      <dd className="font-medium text-slate-900">
                        {app.has_sktm ? `Ada (${app.sktm_number || 'Simulasi'})` : 'Tidak Ada'}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Terdaftar KIP / DTKS:</dt>
                      <dd className="font-medium text-slate-900">
                        {app.has_kip_dtks ? 'Ya' : 'Tidak'}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Kondisi Rumah:</dt>
                      <dd className="font-medium text-slate-900">
                        {app.housing_condition.replace(/_/g, ' ')}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Daya Listrik:</dt>
                      <dd className="font-medium text-slate-900">{app.electricity_va} VA</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Nilai Rapor / Presensi:</dt>
                      <dd className="font-medium text-slate-900">
                        {app.average_grade} / {app.attendance_pct}%
                      </dd>
                    </div>
                    <div className="pt-1">
                      <dt>Alasan Pengajuan:</dt>
                      <dd className="mt-0.5 text-slate-800">{app.reason || '—'}</dd>
                    </div>
                  </dl>
                </div>
              </div>

              {/* Documents */}
              <div className="rounded-xl border border-slate-200 p-4">
                <h4 className="mb-3 text-sm font-bold text-slate-900">
                  Lampiran Dokumen Pendukung (Simulasi)
                </h4>
                {docs.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {app.has_sktm
                      ? `Tercatat memiliki SKTM (${app.sktm_number || 'Arsip Kolektif'}) dari data rekap.`
                      : 'Belum ada lampiran file terunggah.'}
                  </p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {docs.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                      >
                        <div className="flex items-center gap-2.5 overflow-hidden">
                          <FileText className="h-4 w-4 shrink-0 text-teal-700" />
                          <div className="truncate">
                            <p className="truncate text-xs font-semibold text-slate-800">
                              {doc.file_name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {doc.doc_type} •{' '}
                              {doc.is_valid === true
                                ? 'Terverifikasi'
                                : doc.is_valid === false
                                  ? 'Tidak Valid'
                                  : 'Menunggu Cek'}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(previewDoc?.id === doc.id ? null : doc)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="h-3 w-3" /> Pratinjau
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {previewDoc && (
                  <div className="mt-3 rounded-xl border border-teal-200 bg-teal-50/40 p-4 text-xs text-slate-700">
                    <div className="flex items-center justify-between font-semibold text-teal-900">
                      <span>Pratinjau Dokumen Simulasi: {previewDoc.file_name}</span>
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(null)}
                        className="text-teal-700 underline"
                      >
                        Tutup
                      </button>
                    </div>
                    <p className="mt-1">
                      Jenis: <strong>{previewDoc.doc_type}</strong> • Nomor Referensi:{' '}
                      <strong>{app.sktm_number || app.registration_code}</strong> • Atas Nama:{' '}
                      <strong>{app.student_name}</strong> (NISN {app.nisn}). Dokumen disimulasikan
                      secara internal sesuai panduan teknis tanpa integrasi Dukcapil/Kelurahan eksternal.
                    </p>
                  </div>
                )}
              </div>

              {/* Survey Summary if exists */}
              {app.survey_date && (
                <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-4 text-xs">
                  <h4 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-purple-900">
                    <Home className="h-4 w-4" /> Hasil Survei Rumah
                  </h4>
                  <p className="text-purple-900">
                    Tanggal: <strong>{String(app.survey_date).slice(0, 10)}</strong> • Surveyor:{' '}
                    <strong>{app.surveyor_name}</strong> • Kesesuaian Lapangan:{' '}
                    <strong>{app.survey_house_match}</strong> • Skor Survei:{' '}
                    <strong>{app.survey_score}</strong>
                  </p>
                  <p className="mt-1 text-purple-800">Catatan: {app.survey_notes}</p>
                </div>
              )}

              {/* Role Action Panels */}
              {currentUser.role === 'OPERATOR' &&
                ['MENUNGGU_VERIFIKASI', 'PERLU_PERBAIKAN'].includes(app.status) && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
                    <h4 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-amber-900">
                      <CheckCircle className="h-4 w-4" /> Tindakan Verifikasi Operator
                    </h4>
                    <textarea
                      rows={2}
                      value={operatorNotes}
                      onChange={(e) => setOperatorNotes(e.target.value)}
                      placeholder="Catatan pemeriksaan berkas SKTM / KK..."
                      className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs focus:outline-none"
                    />
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleOperatorVerify('TERVERIFIKASI')}
                        className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                      >
                        Verifikasi Valid (Teruskan ke Asesor)
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleOperatorVerify('PERLU_PERBAIKAN')}
                        className="rounded-lg border border-orange-300 bg-white px-4 py-2 text-xs font-semibold text-orange-700 hover:bg-orange-50 disabled:opacity-60"
                      >
                        Minta Perbaikan Siswa
                      </button>
                    </div>
                  </div>
                )}

              {currentUser.role === 'ASESOR' &&
                ['TERVERIFIKASI', 'PERLU_PERBAIKAN'].includes(app.status) && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
                    <h4 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-indigo-900">
                      <AlertTriangle className="h-4 w-4" /> Penilaian Asesor
                    </h4>
                    <textarea
                      rows={2}
                      value={assessorNotes}
                      onChange={(e) => setAssessorNotes(e.target.value)}
                      placeholder="Tuliskan pertimbangan asesor (wajib diisi)..."
                      className="w-full rounded-lg border border-indigo-300 bg-white px-3 py-2 text-xs focus:outline-none"
                    />
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleAssess('DIREKOMENDASIKAN_SURVEI')}
                        className="rounded-lg bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
                      >
                        Rekomendasikan ke Survei Rumah
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleAssess('TIDAK_LAYAK')}
                        className="rounded-lg border border-rose-300 bg-white px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                      >
                        Tolak (Tidak Layak)
                      </button>
                    </div>
                  </div>
                )}

              {(currentUser.role === 'ASESOR' || currentUser.role === 'KEPALA_SEKOLAH') &&
                app.status === 'DIREKOMENDASIKAN_SURVEI' && (
                  <form
                    onSubmit={handleSurveySubmit}
                    className="rounded-xl border border-purple-200 bg-purple-50/50 p-4"
                  >
                    <h4 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-purple-900">
                      <Home className="h-4 w-4" /> Input Hasil Survei Rumah
                    </h4>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Tanggal Survei
                        </label>
                        <input
                          type="date"
                          required
                          value={surveyDate}
                          onChange={(e) => setSurveyDate(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Nama Petugas Survei
                        </label>
                        <input
                          type="text"
                          required
                          value={surveyorName}
                          onChange={(e) => setSurveyorName(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Kesesuaian Fakta Lapangan
                        </label>
                        <select
                          value={surveyMatch}
                          onChange={(e) =>
                            setSurveyMatch(
                              e.target.value as 'SESUAI' | 'SEBAGIAN_SESUAI' | 'TIDAK_SESUAI'
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                        >
                          <option value="SESUAI">Sesuai Data Pengajuan</option>
                          <option value="SEBAGIAN_SESUAI">Sebagian Sesuai</option>
                          <option value="TIDAK_SESUAI">Tidak Sesuai</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Skor Hasil Survei (0–100)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          required
                          value={surveyScore}
                          onChange={(e) => setSurveyScore(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      required
                      value={surveyNotes}
                      onChange={(e) => setSurveyNotes(e.target.value)}
                      placeholder="Catatan kondisi riil rumah di lapangan..."
                      className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="mt-3 rounded-lg bg-purple-700 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-800 disabled:opacity-60"
                    >
                      Simpan Hasil Survei
                    </button>
                  </form>
                )}

              {currentUser.role === 'KEPALA_SEKOLAH' &&
                ['SURVEI_SELESAI', 'DIREKOMENDASIKAN_SURVEI'].includes(app.status) && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                    <h4 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-emerald-900">
                      <Award className="h-4 w-4" /> Keputusan Kelayakan Akhir (Kepala Sekolah)
                    </h4>
                    <textarea
                      rows={2}
                      value={decisionNotes}
                      onChange={(e) => setDecisionNotes(e.target.value)}
                      placeholder="Catatan keputusan akhir penerima bantuan..."
                      className="w-full rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs"
                    />
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleFinalDecision('LAYAK')}
                        className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                      >
                        Tetapkan LAYAK Menerima Bantuan
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleFinalDecision('TIDAK_LAYAK')}
                        className="rounded-lg border border-rose-300 bg-white px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                      >
                        Tetapkan TIDAK LAYAK
                      </button>
                    </div>
                  </div>
                )}

              {/* Audit Logs */}
              <div className="rounded-xl border border-slate-200 p-4">
                <h4 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Clock className="h-4 w-4 text-slate-600" /> Riwayat Audit Trail
                </h4>
                <div className="space-y-2.5">
                  {logs.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-start justify-between gap-4 border-l-2 border-teal-500 pl-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-800">
                          {log.action}{' '}
                          {log.to_status && (
                            <span className="font-normal text-slate-500">
                              ({log.from_status ? `${log.from_status} → ` : ''}
                              {log.to_status})
                            </span>
                          )}
                        </p>
                        <p className="text-slate-600">{log.notes}</p>
                        <p className="text-[11px] text-slate-400">
                          Oleh {log.actor_name} ({log.actor_role})
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {new Date(log.created_at).toLocaleString('id-ID')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
