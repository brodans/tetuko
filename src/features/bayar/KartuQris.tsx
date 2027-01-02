import { lazy } from 'react';
import { Loader2 } from 'lucide-react';

/**
 * Kartu QRIS di-bundle terpisah.
 *
 * `qrcode-generator` berukuran ~50 KB dan HANYA dibutuhkan saat dialog
 * pembayaran terbuka. Kalau diimpor langsung, itu masuk ke chunk `vendor`
 * yang dimuat di setiap halaman — termasuk halaman yang tidak pernah
 * membayar. `lazy()` menundanya sampai benar-benar dipakai.
 */
export const KartuQris = lazy(() => import('../../components/KartuQris'));

/**
 * Placeholder selagi bundel `KartuQris` diunduh.
 *
 * ⚠️ Ini HANYA untuk `lazy()` — saat modulnya belum sampai. Setelah modul
 * Loaded, `KartuQris` sendiri yang menampilkan placeholder-nya (lihat
 * `RangkaKartu` di sana).
 *
 * Gelap dan datar karena memang belum ada yang bisa digambar, tapi tetap
 * memakai siluet kartu yang sama supaya transisinya dari "belum ada" ke "sedang
 * digambar" tidak melompat. Spin pucat di kotak putih polos — yang dulu
 * dipakai di sini — terbaca sebagai gambar gagal dimuat, dan pengguna menekan
 * "Periksa lagi" berulang kali.
 *
 * `aspectRatio`, bukan tinggi piksel: di layar 320 px ruang dialog hanya
 * ~248 px, dan skeleton yang dipaksa 383 px membuat layout melompat begitu QR
 * benar-benar muncul.
 */
export function KartuQrisSkeleton({ lebar }: { lebar: number }) {
  return (
    <div
      className="flex flex-col items-center justify-center overflow-hidden rounded-[20px] bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 h-auto"
      style={{ width: lebar, maxWidth: '100%', aspectRatio: '400 / 580' }}
      role="status"
      aria-live="polite"
    >
      {/*
       * Spinner tunggal, sama persis dengan `RangkaKartu` di `KartuQris.tsx`.
       *
       * Skeleton 5×5 modul QR pernah dipakai di sini juga, dan placeholder-nya
       * dibiarkan sama dengan placeholder "memuat" di `KartuQris` — jadi
       * `KartuQrisSkeleton` (saat `lazy()` belum selesai) dan `RangkaKartu`
       * (saat QR sedang digambar) tampil berbeda padahal keduanya menjawab
       * pertanyaan yang sama: "sedang memuat, tunggu". Dua bentuk untuk satu
       * keadaan berarti ada momen saat tampilan melompat dari satu ke yang lain.
       *
       * Bentuk 5×5 juga punya masalah yang sama seperti di `KartuQris`: kotak
       * berkedip berdenyut terbaca seperti QR yang rusak, dan tidak ada yang
       * mau memindai QR setengah jadi.
       */}
      <Loader2
        className="w-7 h-7 text-slate-400 dark:text-slate-500 motion-safe:animate-spin"
        strokeWidth={2}
        aria-hidden="true"
      />
      <p className="mt-3 px-4 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">
        Memuat QR pembayaran…
      </p>
    </div>
  );
}
