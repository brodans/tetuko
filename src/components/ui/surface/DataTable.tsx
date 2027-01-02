import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { EmptyState } from './Umpan';

// ═══════════════════════════════════════════════════════════════════════
//  Tabel
// ═══════════════════════════════════════════════════════════════════════

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T, index: number) => ReactNode;
  className?: string;
  /**
   * Kolom ini jadi **judul kartu** di layar sempit.
   *
   * Default: kolom pertama yang punya header. Judul tidak diberi label
   * "Pegawai:" di atasnya — nama orang sudah jelas tanpa kata sandaran.
   */
  mobileTitle?: boolean;
}

/**
 * Toleransi pembulatan piksel saat membandingkan min-content tabel dengan
 * lebar wadah. Tanpa ini tabel bisa tertukar ke kartu karena selisih
 * pecahan satu piksel dari `getBoundingClientRect`.
 */
const TOLERANSI_PX = 2;

/**
 * Min-content tabel, diukur dari DOM — bukan ditebak dari daftar breakpoint.
 *
 * `width: min-content` pada wadah pengukuran memaksa browser menyelesaikan
 * masalah intrinsik yang sama persis dengan yang terjadi saat tabel dipaksa
 * menggulir horizontal. Hasilnya adalah lebar tabel paling sempit yang masih
 * tidak memotong isi kolom mana pun.
 *
 * Tabel asli tidak bisa diukur begitu saja: ia diberi `w-full` supaya melebar
 * mengisi wadah, sehingga `offsetWidth`-nya selalu sebesar wadah, bukan
 * sebesar min-content-nya. Karena itu yang diukur adalah **klon** yang
 * dititipkan sebentar di luar layar lalu langsung dibuang.
 *
 * `width` pada klon sengaja ditimpa jadi `auto`: `w-full` bersifat relatif
 * terhadap wadahnya, dan di dalam wadah `min-content` itu membentuk
 * lingkaran. Dengan `auto`, min-content tabel ikut menentukan lebar wadah,
 * persis seperti saat tabel dirender sungguhan.
 */
function ukurMinContentTabel(tabel: HTMLElement): number {
  const wadah = document.createElement('div');
  wadah.setAttribute('aria-hidden', 'true');
  wadah.style.cssText =
    'position:fixed;left:-99999px;top:0;width:min-content;pointer-events:none;visibility:hidden;';
  const klon = tabel.cloneNode(true) as HTMLElement;
  /*
   * Klon hidup di luar React, jadi ia tidak punya `ownerDocument` yang
   * sama dengan event handler. Id pun disalin mentah; dua elemen ber-id sama
   * di satu dokumen bisa membuat `aria-controls` dan label melompat ke
   * klon yang akan dibuang sebentar lagi.
   */
  klon.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
  klon.style.width = 'auto';
  wadah.appendChild(klon);
  document.body.appendChild(wadah);
  const lebar = wadah.getBoundingClientRect().width;
  wadah.remove();
  return Math.ceil(lebar);
}

/**
 * Tabel data, dengan tampilan kartu untuk layar sempit.
 *
 * ## Kenapa bukan `overflow-x-auto` saja
 *
 * Semula satu-satunya penanganan layar sempit adalah `min-w-[640px]` di dalam
 * `overflow-x-auto`. Di HP 360 px tabel laporan lebar 692 px berada di dalam
 * wadah 316 px — jadi pengguna harus menggulir **horizontal** untuk melihat
 * kolom "Jarak" dan "Persetujuan", dan tidak ada satu pun petunjuk bahwa ada
 * kolom di luar layar. Kolom paling kanan justru yang paling sering dilewati,
 * dan itu kolom yang paling jarang dibaca.
 *
 * ## Kenapa diukur, bukan breakpoint
 *
 * Breakpoint viewport **tidak bisa** dijadikan penentu, karena dua alasan
 * yang keduanya terbukti dari pengukuran, bukan dari bulatan.
 *
 * **Satu. Min-content tiap tabel berbeda jauh.** Angka di bawah diukur di DOM
 * dengan `width: min-content`, memakai data terburuk (nama dan departemen
 * sepanjang), bukan satu baris contoh:
 *
 * | tabel            | min-content |
 * |------------------|-------------|
 * | Laporan          | 629 px      |
 * | Perizinan        | 817 px      |
 * | Riwayat Izin     | 994 px      |
 *
 * Ambang yang benar untuk Laporan membuat tabel Riwayat Izin tetap tergulir
 * horizontal di viewport yang sama. Dan begitu ada satu kolom baru, angka itu
 * basi — tidak ada cara memperbaruinya tanpa menyentuh `DataTable`.
 *
 * **Dua. Lebar wadah tidak monoton terhadap lebar viewport.** Sidebar melebar ke
 * `w-64` tepat pada `lg` (1024 px), jadi wadah justru **lebih sempit** di 1024
 * px daripada di 768 px:
 *
 * | viewport | sidebar | isi kartu | lebar wadah | min-content Laporan |
 * |----------|---------|-----------|-------------|---------------------|
 * | 640 px   | 84 px   | `p-5`     | 532 px      | 629 px → 97 px terpotong |
 * | 768 px   | 84 px   | `p-6`     | 660 px      | 629 px → pas         |
 * | 1024 px  | **256 px** | `p-6`  | **644 px**  | 629 px → pas         |
 *
 * Jendela peramban yang dikecilkan juga menggeser lebarnya tanpa menyentuh
 * breakpoint sama sekali. Keduanya mustahil dicek oleh CSS murni.
 *
 * Jadi `DataTable` mengukur sendiri: `useLayoutEffect` memuat min-content tabel
 * lewat klon tersembunyi, membandingkannya dengan lebar wadah sebenarnya, dan
 * `ResizeObserver` mengulang pengukuran tiap kali wadah berubah. Tabel tampil
 * kalau **muat**, kartu kalau tidak. Judul kartu dan isi tabel tetap dibangun
 * dari `columns` yang sama, jadi tidak ada daftar kolom kedua yang bisa
 * menyimpang — yang diukur hanyalah **kapan** tabel ditampilkan.
 *
 * Sisa ruang kolom "Pegawai" sengaja dibiarkan `truncate` — nama yang lebih
 * panjang dari ~30 huruf lebih baik terpotong elipsis daripada membuat seluruh
 * tabel bergeser ke kanan.
 *
 * ## Kolom teks panjang wajib punya plafon `max-width`
 *
 * `truncate` sendirian **tidak membatasi apa pun**. Di `table-layout: auto`,
 * min-content sebuah sel tetap sebesar teks penuhnya, karena `white-space:
 * nowrap` tidak pernah membungkus — jadi `overflow: hidden` +
 * `text-overflow: ellipsis` tidak punya apa pun untuk dipotong. Di Laporan,
 * nama + departemen sepanjang membuat kolom Pegawai melebar 277 px dan tabel
 * 686 px, melebihi wadah 644 px di 1024 px.
 *
 * Yang benar-benar menurunkan min-content hanyalah `max-width` pada
 * `Column.className`: `min-w-0` di dalam sel, begitu juga `max-w-0 w-full`,
 * keduanya tetap mengukur teks penuh. Karena itu setiap kolom ber-`truncate`
 * yang tidak dikunci lebarnya harus diberi plafon.
 *
 * Kartu dirender dari `columns` yang **sama** dengan tabelnya — tidak ada
 * daftar kolom kedua yang bisa menyimpang.
 *
 * ## Mengukur ulang
 *
 * Pengukuran dipicu ulang bukan hanya saat ukuran wadah berubah, tapi juga
 * saat `rows` atau `columns` berganti object — isi baris ikut menentukan
 * min-content, jadi tabel yang tadinya muat bisa tidak muat setelah disaring
 * lebih ketat. `ResizeObserver` saja tidak menangkap itu.
 *
 * ## Cetak
 *
 * `print:hidden` / `print:!block` ada karena keputusan kartu-versus-tabel di
 * atas mengevaluasi lebar *wadah layar*, sedangkan media query cetak
 * mengevaluasi lebar *kertas*. Tanpa itu, mencetak dari jendela browser yang
 * sempit akan mencetak kartu, bukan tabel.
 */
export function DataTable<T>({
  columns,
  rows,
  keyOf,
  emptyMessage = 'Belum ada data.',
}: {
  columns: Column<T>[];
  rows: T[];
  keyOf: (row: T, index: number) => string;
  emptyMessage?: string;
}) {
  const wadahRef = useRef<HTMLDivElement>(null);
  const tabelRef = useRef<HTMLTableElement>(null);
  const ukurRef = useRef<() => void>(() => {});
  const [muatTabel, setMuatTabel] = useState(false);

  /*
   * Tabel ditampilkan kalau min-content-nya benar-benar muat di wadah.
   * Default `false` (kartu) dipilih supaya render pertama di layar sempit
   * tidak sempat menampilkan tabel yang meluber; `useLayoutEffect` di bawah
   * membetulkan sebelum browser menggambar.
   */
  useLayoutEffect(() => {
    ukurRef.current = () => {
      const wadah = wadahRef.current;
      const tabel = tabelRef.current;
      if (!wadah || !tabel) return;
      /*
       * Wadah sedang disembunyikan (mis. tab lain yang aktif, atau belum
       * selesai transisi). `clientWidth` 0 bukan berarti tabel tidak muat,
       * jadi pengukuran ini diabaikan — bukan dianggap "tidak muat".
       */
      const tersedia = wadah.clientWidth;
      if (tersedia <= 0) return;
      setMuatTabel(ukurMinContentTabel(tabel) <= tersedia + TOLERANSI_PX);
    };
    ukurRef.current();
    const wadah = wadahRef.current;
    if (!wadah) return;
    const ro = new ResizeObserver(() => ukurRef.current());
    ro.observe(wadah);
    // Web font baru bisa mengubah min-content setelah tabel dirender.
    void document.fonts?.ready.then(() => ukurRef.current());
    return () => ro.disconnect();
  }, []);

  // Data atau susunan kolom berubah → angka min-content lamanya sudah basi.
  useLayoutEffect(() => {
    ukurRef.current();
  }, [rows, columns]);

  /*
   * Judul kartu: kolom yang ditandai `mobileTitle`, atau kolom pertama yang
   * punya header. Fallback "semua kolom punya label" dipakai supaya tabel
   * yang kolom pertamanya tidak bergelar (mis. kolom aksi di depan) tidak
   * kehilangan kolomnya di kartu.
   */
  const judulKey =
    columns.find((column) => column.mobileTitle && column.header)?.key ??
    columns.find((column) => column.header)?.key ??
    columns[0]?.key;
  const judul = columns.find((column) => column.key === judulKey);
  const sisa = columns.filter((column) => column.key !== judulKey);
  /** Kolom tanpa header = kolom aksi; di kartu tidak perlu label. */
  const aksi = sisa.filter((column) => !column.header);
  const berlabel = sisa.filter((column) => column.header);

  if (rows.length === 0) return <EmptyState message={emptyMessage} />;

  return (
    <div ref={wadahRef}>
      {/* ── Wadah sempit: kartu ────────────────────────────────────── */}
      <ul
        className={`${muatTabel ? 'hidden ' : ''}space-y-3 print:hidden`}
        aria-hidden={muatTabel}
      >
        {rows.map((row, index) => (
          <li
            key={keyOf(row, index)}
            className="rounded-xl border border-slate-200 dark:border-slate-700/70 bg-white dark:bg-slate-900/40 p-4 space-y-2"
          >
            {judul && (
              <div className="min-w-0 border-b border-slate-100 pb-2 text-sm font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-100">
                {judul.render(row, index)}
              </div>
            )}
            <dl className="divide-y divide-slate-100 dark:divide-slate-800">
              {berlabel.map((column) => (
                <div
                  key={column.key}
                  className="grid min-w-0 grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] items-start gap-3 py-2 first:pt-0 last:pb-0"
                >
                  <dt className="min-w-0 break-words pt-0.5 text-[11px] font-bold leading-relaxed text-slate-500 dark:text-slate-400">
                    {column.header}
                  </dt>
                  <dd className="min-w-0 text-right text-sm text-slate-600 dark:text-slate-300">
                    {column.render(row, index)}
                  </dd>
                </div>
              ))}
            </dl>
            {aksi.length > 0 && (
              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {aksi.map((column) => (
                  <span key={column.key} className="inline-flex">
                    {column.render(row, index)}
                  </span>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>

      {/* ── Wadah cukup lebar: tabel ───────────────────────────────── */}
      {/*
       * `print:!block` ikut meng-override visibility berbasis JS: media query
       * cetak mengevaluasi lebar kertas, sedangkan keputusan di atas
       * mengevaluasi lebar wadah layar. Tanpa override ini, mencetak dari
       * jendela sempit akan mencetak kartu, bukan tabel.
       */}
      <div
        className={`${muatTabel ? '' : 'hidden '}overflow-x-auto -mx-5 px-5 sm:-mx-6 sm:px-6 print:!block print:mx-0 print:px-0 custom-scrollbar`}
        aria-hidden={!muatTabel}
      >
        {/*
         * `min-w` **bukan** penentu lebar sebenarnya — hanya lantai. Yang
         * menentukan adalah jumlah `min-content` kolom, dan itu berbeda tiap
         * tabel (Laporan 629 px). Jadi lantai ini sengaja longgar: kalau
         * `min-w` ikut menentukan, setiap tabel harus menyetelnya sendiri dan
         * nilai itu cepat basi begitu ada satu kolom baru.
         */}
        <table ref={tabelRef} className="w-full min-w-[560px] border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-700">
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={`px-2.5 py-3 text-left text-[11px] font-bold text-slate-500 dark:text-slate-400 ${column.className ?? ''}`}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr
                key={keyOf(row, index)}
                className="border-b border-slate-100 dark:border-slate-800/70 last:border-0 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={`px-2.5 py-3 text-sm text-slate-600 dark:text-slate-300 align-top ${column.className ?? ''}`}
                  >
                    {column.render(row, index)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
