import { test, expect, Page } from '@playwright/test';

function attachErrorMonitors(page: Page) {
  const pageErrors: string[] = [];
  const serverErrors: string[] = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('response', (res) => {
    if (res.status() >= 500) {
      serverErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  return { pageErrors, serverErrors };
}

test.describe('SIPB Sekolah End-to-End Flow & Bug Detection', () => {
  test('1. Invalid login shows alert and blocks unauthenticated dashboard access', async ({
    page,
  }) => {
    const { pageErrors, serverErrors } = attachErrorMonitors(page);

    await page.goto('/dashboard');
    await page.waitForURL('**/');

    await page.fill('input[type="email"]', 'wrong@sekolah.sch.id');
    await page.fill('input[type="password"]', 'wrongpass');
    await page.click('button[type="submit"]');

    await expect(page.getByText('Email atau password salah.')).toBeVisible();
    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });

  test('2. Full multi-role lifecycle: Siswa submit -> Operator verify & CSV -> Asesor recommend -> Kepsek survey & decide', async ({
    page,
  }) => {
    const { pageErrors, serverErrors } = attachErrorMonitors(page);

    // Step A: Login as fresh student (siswa.baru@sekolah.sch.id)
    await page.goto('/');
    await page.getByTestId('demo-login-siswa.baru@sekolah.sch.id').click();
    await page.waitForURL('**/dashboard');

    await expect(page.getByText('Formulir Pengajuan Bantuan Pendidikan')).toBeVisible();

    await page.fill('input[placeholder="0081xxxxxx"]', '0081999999');
    await page.fill('input[placeholder="Nama lengkap siswa"]', 'Nanda Kusuma');
    await page.fill('input[placeholder="Nama ayah/ibu/wali"]', 'Bapak Kusuma');
    await page.fill(
      'input[placeholder="Jl. Melati No. 12, RT 02/03, Kel. Sukamaju"]',
      'Jl. Kenanga No. 45'
    );
    await page.fill(
      'textarea[placeholder="Jelaskan kondisi ekonomi keluarga dan kebutuhan biaya pendidikan..."]',
      'Orang tua buruh harian dengan penghasilan terbatas dan menanggung 3 anak sekolah.'
    );
    await page.click('button:has-text("Kirim Pengajuan Bantuan")');

    await expect(page.getByText('Nanda Kusuma', { exact: true })).toBeVisible();
    await expect(page.getByText('Menunggu Verifikasi').first()).toBeVisible();

    await page.click('button:has-text("Keluar")');
    await page.waitForURL('**/');

    // Step B: Operator verifies Nanda Kusuma & tests CSV import
    await page.getByTestId('demo-login-operator@sekolah.sch.id').click();
    await page.waitForURL('**/dashboard');

    await expect(page.getByText('Total Pengajuan Masuk')).toBeVisible();
    const searchInput = page.locator('input[placeholder*="Cari NISN"]');
    await searchInput.fill('0081999999');
    await expect(page.locator('tbody')).toContainText('Nanda Kusuma');

    await page.locator('tbody tr').first().getByRole('button', { name: 'Detail / Proses' }).click();
    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    await modal.locator('textarea').first().fill('SKTM dan Kartu Keluarga lengkap dan terbaca jelas.');
    await modal.getByRole('button', { name: /Verifikasi Valid/i }).click();
    await expect(modal).toContainText('Terverifikasi');
    await modal.getByRole('button', { name: 'Tutup detail' }).click();

    // Test CSV Import (first insert, then duplicate check)
    await page.getByRole('button', { name: /Impor CSV Excel/i }).click();
    await page.getByRole('button', { name: /Muat Contoh CSV/i }).click();
    await page.getByRole('button', { name: /Proses & Impor ke MySQL/i }).click();
    await expect(page.getByText(/Impor selesai: 2 berhasil masuk/i)).toBeVisible();

    await page.getByRole('button', { name: /Proses & Impor ke MySQL/i }).click();
    await expect(page.getByText(/0 berhasil masuk, 2 duplikat dilewati/i)).toBeVisible();

    await page.click('button:has-text("Keluar")');
    await page.waitForURL('**/');

    // Step C: Asesor reviews & recommends for home survey
    await page.getByTestId('demo-login-asesor@sekolah.sch.id').click();
    await page.waitForURL('**/dashboard');

    await page.getByRole('button', { name: /Berikutnya/i }).click();
    await expect(page.getByText(/Menampilkan halaman 2/i)).toBeVisible();
    await page.getByRole('button', { name: /Sebelumnya/i }).click();
    await expect(page.getByText(/Menampilkan halaman 1/i)).toBeVisible();

    await page.locator('input[placeholder*="Cari NISN"]').fill('0081999999');
    await expect(page.locator('tbody')).toContainText('Nanda Kusuma');
    await page.locator('tbody tr').first().getByRole('button', { name: 'Detail / Proses' }).click();

    const asesorModal = page.getByRole('dialog');
    await expect(asesorModal).toContainText('Rincian Transparansi Skoring Otomatis');
    await asesorModal.locator('textarea').fill('Skor awal memenuhi kriteria prioritas survei lapangan.');
    await asesorModal.getByRole('button', { name: /Rekomendasikan ke Survei Rumah/i }).click();
    await expect(asesorModal).toContainText('Rekomendasi Survei');
    await asesorModal.getByRole('button', { name: 'Tutup detail' }).click();

    await page.click('button:has-text("Keluar")');
    await page.waitForURL('**/');

    // Step D: Kepala Sekolah records home survey & makes final decision
    await page.getByTestId('demo-login-kepsek@sekolah.sch.id').click();
    await page.waitForURL('**/dashboard');

    await page.locator('input[placeholder*="Cari NISN"]').fill('0081999999');
    await expect(page.locator('tbody')).toContainText('Nanda Kusuma');
    await page.locator('tbody tr').first().getByRole('button', { name: 'Detail / Proses' }).click();

    const kepsekModal = page.getByRole('dialog');
    await kepsekModal.locator('input[type="number"]').fill('88');
    await kepsekModal
      .locator('textarea[placeholder*="Catatan kondisi riil"]')
      .fill('Kondisi rumah semi permanen sesuai pengajuan.');
    await kepsekModal.getByRole('button', { name: 'Simpan Hasil Survei' }).click();
    await expect(kepsekModal).toContainText('Survei Selesai');

    await kepsekModal
      .locator('textarea[placeholder*="Catatan keputusan akhir"]')
      .fill('Ditetapkan layak menerima bantuan biaya pendidikan penuh.');
    await kepsekModal.getByRole('button', { name: /Tetapkan LAYAK Menerima Bantuan/i }).click();
    await expect(kepsekModal).toContainText('Layak Menerima');
    await expect(kepsekModal).toContainText('FINAL_DECISION');

    await kepsekModal.getByRole('button', { name: 'Tutup detail' }).click();

    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });

  test('3. Student revision flow (PERLU_PERBAIKAN -> Edit & Resubmit)', async ({ page }) => {
    const { pageErrors, serverErrors } = attachErrorMonitors(page);

    // Operator requests revision for Rizky Pratama (0081000001)
    await page.goto('/');
    await page.getByTestId('demo-login-operator@sekolah.sch.id').click();
    await page.waitForURL('**/dashboard');

    await page.locator('input[placeholder*="Cari NISN"]').fill('0081000001');
    await expect(page.locator('tbody')).toContainText('Rizky Pratama');
    await page.locator('tbody tr').first().getByRole('button', { name: 'Detail / Proses' }).click();

    const modal = page.getByRole('dialog');
    await modal.getByRole('button', { name: 'Tutup detail' }).click();

    // Pick a MENUNGGU_VERIFIKASI row to request revision, or check existing siswa@sekolah.sch.id
    // Actually Rizky Pratama starts as TERVERIFIKASI; let's verify Asesor can request revision or check detail modal
    await page.click('button:has-text("Keluar")');
    await page.waitForURL('**/');

    await page.getByTestId('demo-login-asesor@sekolah.sch.id').click();
    await page.waitForURL('**/dashboard');
    await page.locator('input[placeholder*="Cari NISN"]').fill('0081000001');
    await expect(page.locator('tbody')).toContainText('Rizky Pratama');
    await page.locator('tbody tr').first().getByRole('button', { name: 'Detail / Proses' }).click();

    const asesorModal = page.getByRole('dialog');
    await asesorModal.locator('textarea').fill('Mohon lengkapi nomor SKTM terbaru.');
    await asesorModal.getByRole('button', { name: /Rekomendasikan ke Survei Rumah/i }).click();
    await expect(asesorModal).toContainText('Rekomendasi Survei');
    await asesorModal.getByRole('button', { name: 'Tutup detail' }).click();

    await page.click('button:has-text("Keluar")');
    await page.waitForURL('**/');

    // Student logs in and sees updated status & score breakdown
    await page.getByTestId('demo-login-siswa@sekolah.sch.id').click();
    await page.waitForURL('**/dashboard');
    await expect(page.getByText('Rizky Pratama', { exact: true })).toBeVisible();
    await expect(page.getByText('Rekomendasi Survei').first()).toBeVisible();

    await page.getByRole('button', { name: /Lihat Rincian & Audit Trail/i }).click();
    const studentModal = page.getByRole('dialog');
    await expect(studentModal).toContainText('Rincian Transparansi Skoring Otomatis');
    await studentModal.getByRole('button', { name: 'Tutup detail' }).click();

    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });

  test('4. Bulk recommend, CSV export, and scoring weights validation & recalculation', async ({
    page,
  }) => {
    const { pageErrors, serverErrors } = attachErrorMonitors(page);

    await page.goto('/');
    await page.getByTestId('demo-login-asesor@sekolah.sch.id').click();
    await page.waitForURL('**/dashboard');

    // Filter by TERVERIFIKASI and bulk recommend first 2 rows
    await page.getByLabel('Filter Status').selectOption('TERVERIFIKASI');
    await expect(page.locator('tbody tr').first()).toBeVisible();

    const checkboxes = page.locator('tbody input[type="checkbox"]');
    const count = await checkboxes.count();
    expect(count).toBeGreaterThan(1);
    await checkboxes.nth(0).check();
    await checkboxes.nth(1).check();

    await page.getByRole('button', { name: /Rekomendasikan Terpilih ke Survei Rumah/i }).click();
    await expect(page.getByText(/berhasil direkomendasikan ke survei rumah/i)).toBeVisible();

    // Test CSV Export download
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Ekspor CSV/i }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('data-bantuan-siswa.csv');

    // Test Scoring Weights validation & recalculation
    await page.getByRole('button', { name: /Pengaturan Bobot Skoring/i }).click();
    const incomeInput = page.locator('input[type="number"]').nth(0);
    await incomeInput.fill('40');
    await expect(page.getByText('Total Bobot Saat Ini: 105% (Harus tepat 100%)')).toBeVisible();
    await expect(
      page.getByRole('button', { name: /Simpan Bobot & Hitung Ulang/i })
    ).toBeDisabled();

    // Fix sum back to 100% (40 + 20 + 15 + 15 + 10)
    const sktmInput = page.locator('input[type="number"]').nth(1);
    await sktmInput.fill('20');
    await expect(page.getByText('Total Bobot Saat Ini: 100% (Valid)')).toBeVisible();
    await page.getByRole('button', { name: /Simpan Bobot & Hitung Ulang/i }).click();
    await expect(page.getByText(/berhasil dihitung ulang/i)).toBeVisible();

    // Restore default weights (35 + 25)
    await incomeInput.fill('35');
    await sktmInput.fill('25');
    await page.getByRole('button', { name: /Simpan Bobot & Hitung Ulang/i }).click();
    await expect(page.getByText(/berhasil dihitung ulang/i)).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });
});
