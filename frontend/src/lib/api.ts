const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('sipb_token');
}

export function setAuthSession(token: string, user: unknown) {
  localStorage.setItem('sipb_token', token);
  localStorage.setItem('sipb_user', JSON.stringify(user));
}

export function clearAuthSession() {
  localStorage.removeItem('sipb_token');
  localStorage.removeItem('sipb_user');
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let errMsg = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      errMsg = data.message || errMsg;
    } catch {
      // ignore json parse failure
    }
    throw new Error(errMsg);
  }

  return res.json() as Promise<T>;
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  MENUNGGU_VERIFIKASI: {
    label: 'Menunggu Verifikasi',
    color: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  PERLU_PERBAIKAN: {
    label: 'Perlu Perbaikan',
    color: 'bg-orange-100 text-orange-800 border-orange-200',
  },
  TERVERIFIKASI: {
    label: 'Terverifikasi',
    color: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  DIREKOMENDASIKAN_SURVEI: {
    label: 'Rekomendasi Survei',
    color: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  },
  SURVEI_SELESAI: {
    label: 'Survei Selesai',
    color: 'bg-purple-100 text-purple-800 border-purple-200',
  },
  LAYAK: {
    label: 'Layak Menerima',
    color: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  TIDAK_LAYAK: {
    label: 'Tidak Layak',
    color: 'bg-rose-100 text-rose-800 border-rose-200',
  },
};

export const RECOMMENDATION_LABELS: Record<string, { label: string; color: string }> = {
  PRIORITAS_TINGGI: {
    label: 'Prioritas Tinggi',
    color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  DIPERTIMBANGKAN: {
    label: 'Dipertimbangkan',
    color: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  TIDAK_MEMENUHI: {
    label: 'Tidak Memenuhi',
    color: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};
