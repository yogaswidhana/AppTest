'use client';

import { useState } from 'react';
import { Send, FileCheck2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { ApplicationItem, HousingCondition } from '@/lib/types';

interface Props {
  initialData?: ApplicationItem | null;
  defaultNisn?: string | null;
  defaultName?: string;
  onSuccess: () => void;
}

const CLASSES = [
  'X IPA 1', 'X IPA 2', 'X IPS 1', 'X IPS 2',
  'XI IPA 1', 'XI IPA 2', 'XI IPS 1', 'XI IPS 2',
  'XII IPA 1', 'XII IPA 2', 'XII IPS 1', 'XII IPS 2',
];

export default function ApplicationForm({
  initialData,
  defaultNisn,
  defaultName,
  onSuccess,
}: Props) {
  const isEdit = Boolean(initialData);
  const [nisn, setNisn] = useState(initialData?.nisn || defaultNisn || '');
  const [studentName, setStudentName] = useState(
    initialData?.student_name || defaultName?.replace(' (Siswa Baru)', '') || ''
  );
  const [className, setClassName] = useState(initialData?.class_name || 'XI IPA 1');
  const [phone, setPhone] = useState(initialData?.phone || '081234567890');
  const [address, setAddress] = useState(initialData?.address || '');
  const [parentName, setParentName] = useState(initialData?.parent_name || '');
  const [parentJob, setParentJob] = useState(initialData?.parent_job || 'Buruh Harian Lepas');
  const [monthlyIncome, setMonthlyIncome] = useState(
    String(initialData?.monthly_income ?? 1200000)
  );
  const [dependentsCount, setDependentsCount] = useState(
    String(initialData?.dependents_count ?? 3)
  );
  const [hasSktm, setHasSktm] = useState(initialData?.has_sktm ?? true);
  const [sktmNumber, setSktmNumber] = useState(initialData?.sktm_number || '');
  const [hasKipDtks, setHasKipDtks] = useState(initialData?.has_kip_dtks ?? false);
  const [housingCondition, setHousingCondition] = useState<HousingCondition>(
    initialData?.housing_condition || 'SEMI_PERMANEN'
  );
  const [electricityVa, setElectricityVa] = useState(String(initialData?.electricity_va ?? 900));
  const [averageGrade, setAverageGrade] = useState(String(initialData?.average_grade ?? 85));
  const [attendancePct, setAttendancePct] = useState(String(initialData?.attendance_pct ?? 95));
  const [reason, setReason] = useState(initialData?.reason || '');
  const [simDocSktm, setSimDocSktm] = useState(`SKTM_${nisn || 'siswa'}.pdf`);
  const [simDocKk, setSimDocKk] = useState(`KK_${nisn || 'siswa'}.pdf`);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    const payload = {
      nisn,
      student_name: studentName,
      class_name: className,
      academic_year: '2026/2027',
      phone,
      address,
      parent_name: parentName,
      parent_job: parentJob,
      monthly_income: Number(monthlyIncome),
      dependents_count: Number(dependentsCount),
      has_sktm: hasSktm,
      sktm_number: hasSktm ? sktmNumber || `470/${nisn}/SKTM/2026` : null,
      has_kip_dtks: hasKipDtks,
      housing_condition: housingCondition,
      electricity_va: Number(electricityVa),
      average_grade: Number(averageGrade),
      attendance_pct: Number(attendancePct),
      reason,
      simulated_docs: [
        ...(hasSktm ? [{ doc_type: 'SKTM' as const, file_name: simDocSktm || `SKTM_${nisn}.pdf` }] : []),
        { doc_type: 'KARTU_KELUARGA' as const, file_name: simDocKk || `KK_${nisn}.pdf` },
      ],
    };

    try {
      if (isEdit && initialData) {
        await apiFetch(`/applications/${initialData.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/applications', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengajuan.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div>
        <h3 className="text-lg font-bold text-slate-900">
          {isEdit ? 'Perbarui Data Pengajuan Bantuan' : 'Formulir Pengajuan Bantuan Pendidikan'}
        </h3>
        <p className="text-xs text-slate-500">
          Sistem akan menghitung skor awal secara otomatis dan objektif segera setelah formulir dikirim.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">NISN</label>
          <input
            type="text"
            required
            disabled={isEdit}
            value={nisn}
            onChange={(e) => setNisn(e.target.value)}
            placeholder="0081xxxxxx"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Nama Lengkap Siswa</label>
          <input
            type="text"
            required
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="Nama lengkap siswa"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Kelas</label>
          <select
            value={className}
            onChange={(e) => setClassName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            {CLASSES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">No. HP / WhatsApp</label>
          <input
            type="text"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Nama Orang Tua / Wali</label>
          <input
            type="text"
            required
            value={parentName}
            onChange={(e) => setParentName(e.target.value)}
            placeholder="Nama ayah/ibu/wali"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Pekerjaan Orang Tua</label>
          <input
            type="text"
            required
            value={parentJob}
            onChange={(e) => setParentJob(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Penghasilan Orang Tua / Bulan (Rp)
          </label>
          <input
            type="number"
            required
            min={0}
            value={monthlyIncome}
            onChange={(e) => setMonthlyIncome(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Jumlah Tanggungan Keluarga
          </label>
          <input
            type="number"
            required
            min={1}
            max={20}
            value={dependentsCount}
            onChange={(e) => setDependentsCount(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Kondisi Tempat Tinggal</label>
          <select
            value={housingCondition}
            onChange={(e) => setHousingCondition(e.target.value as HousingCondition)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="TIDAK_LAYAK_SEWA">Menumpang / Sewa Tidak Layak</option>
            <option value="SEMI_PERMANEN">Semi Permanen</option>
            <option value="SEDERHANA_LAYAK">Sederhana Layak Huni</option>
            <option value="MILIK_SENDIRI_BAIK">Milik Sendiri Kondisi Baik</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Daya Listrik Rumah (VA)</label>
          <select
            value={electricityVa}
            onChange={(e) => setElectricityVa(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="450">450 VA (Subsidi)</option>
            <option value="900">900 VA</option>
            <option value="1300">1300 VA</option>
            <option value="2200">2200 VA+</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Rata-Rata Nilai Rapor</label>
          <input
            type="number"
            step="0.1"
            min={0}
            max={100}
            required
            value={averageGrade}
            onChange={(e) => setAverageGrade(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Persentase Kehadiran (%)</label>
          <input
            type="number"
            step="0.1"
            min={0}
            max={100}
            required
            value={attendancePct}
            onChange={(e) => setAttendancePct(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700">Alamat Lengkap</label>
        <input
          type="text"
          required
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Jl. Melati No. 12, RT 02/03, Kel. Sukamaju"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="mb-3 flex items-center gap-2 text-xs font-bold text-slate-800">
          <FileCheck2 className="h-4 w-4 text-teal-700" /> Dokumen Pendukung (Simulasi SKTM & KK)
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex items-center gap-2.5 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={hasSktm}
              onChange={(e) => setHasSktm(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-700"
            />
            Memiliki Surat Keterangan Tidak Mampu (SKTM)
          </label>
          <label className="flex items-center gap-2.5 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={hasKipDtks}
              onChange={(e) => setHasKipDtks(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-700"
            />
            Terdaftar KIP / DTKS Kemensos
          </label>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {hasSktm && (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Nomor SKTM</label>
                <input
                  type="text"
                  value={sktmNumber}
                  onChange={(e) => setSktmNumber(e.target.value)}
                  placeholder="470/0123/SKTM/2026"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Lampiran Simulasi SKTM
                </label>
                <input
                  type="text"
                  value={simDocSktm}
                  onChange={(e) => setSimDocSktm(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>
            </>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Lampiran Simulasi Kartu Keluarga
            </label>
            <input
              type="text"
              value={simDocKk}
              onChange={(e) => setSimDocKk(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
          </div>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700">
          Alasan Pengajuan Bantuan
        </label>
        <textarea
          rows={3}
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Jelaskan kondisi ekonomi keluarga dan kebutuhan biaya pendidikan..."
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-60"
      >
        <Send className="h-4 w-4" />
        {submitting
          ? 'Menyimpan...'
          : isEdit
            ? 'Simpan Perubahan & Kirim Ulang'
            : 'Kirim Pengajuan Bantuan'}
      </button>
    </form>
  );
}
