import { Input } from './Formulir';
import { ChevronDown, ChevronUp } from 'lucide-react';

/**
 * Input angka dengan tombol naik/turun.
 *
 * ## Kenapa bukan `<Input type="number">`
 *
 * `type="number"` bawaan browser punya tiga masalah yang langsung terasa di HP
 * yang jadi target utama aplikasi ini:
 *
 * 1. **Spinner-nya muncul sebagai teks** (`1.0e3`) saat nilainya belum diparse
 *    — terutama di perangkat dan iOS. `Number("1.0e3")` menghasilkan 1, bukan
 *    1000, jadi harga paket bisa tersimpan seribu kali lebih murah.
 * 2. **Formatnya mengikuti locale.** Ketik `25000` di perangkat yang memakai
 *    koma sebagai desimal, dan apa yang terkirim bisa jadi `25000` atau
 *    `25000.0` tergantung peramban. Karena harga disimpan sebagai **angka
 *    rupiah penuh** (tanpa pembatas ribuan), satu karakter yang salah = harga
 *    salah.
 * 3. **Spinners hanya di desktop.** Di layar sentuh tidak ada cara menaikkan
 *    nilai kecuali mengetik — padahal yang paling sering dipakai admin adalah
 *    menaikkan harga.
 *
 * Yang di sini: input `text` biasa dengan `inputMode="numeric"`, difilter
 * supaya hanya digit, ada tombol `+`/`-`, dan `min`/`max` ditegakkan di
 * tombol maupun saat mengetik. Tidak ada scrolling nilai, tidak ada `e`, tidak
 * ada spinner.
 */
export function NumberField({
  value,
  onChange,
  min,
  max,
  step = 1,
  disabled,
  placeholder,
  className = '',
  'aria-label': ariaLabel,
  prefix,
  format,
  hideSteppersBelowSm = false,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  'aria-label'?: string;
  /** Teks tetap di kiri input, mis. `"Rp"`. */
  prefix?: string;
  /** Sembunyikan tombol naik/turun pada layar sempit agar input tetap terbaca. */
  hideSteppersBelowSm?: boolean;
  /**
   * Format tampilan, mis. `formatRuang` untuk `100000` → `"100.000"`.
   *
   * ⚠️ **Hanya tampilan.** Nilai yang diketik dan disimpan tetap angka
   * polos: `onChange` menerima hasil `Number(bersih)` seperti biasa, dan
   * `dariTeks` tetap membuang semua yang bukan digit. Jadi menampilkan
   * titik ribuan tidak membuat "100.000" tersimpan sebagai seribu —
   * yang terjadi kalau orang mengetik titik dengan tangan.
   */
  format?: (value: number) => string;
}) {
  /** Jaga agar selalu di dalam [min, max] dan bulat. */
  const kunci = (n: number): number => {
    let hasil = Number.isFinite(n) ? n : (min ?? 0);
    if (Number.isInteger(step)) hasil = Math.round(hasil);
    if (min !== undefined) hasil = Math.max(min, hasil);
    if (max !== undefined) hasil = Math.min(max, hasil);
    return hasil;
  };

  /** Buang semua yang bukan digit. Satu-satunya tempat filter ini hidup. */
  const dariTeks = (teks: string) => {
    const bersih = teks.replace(/\D/g, '');
    if (bersih === '') {
      // Kosongkan = belum mengetik. Jangan dipaksa 0 — `min` sering 1, dan
      // menulis 0 di field "durasi" menghasilkan paket yang tidak bisa
      // dipakai tanpa disadari.
      onChange(min ?? 0);
      return;
    }
    onChange(kunci(Number(bersih)));
  };

  const naik = () => onChange(kunci(value + step));
  const turun = () => onChange(kunci(value - step));

  /**
   * Input-nya sama untuk kedua mode. Di mode ber-prefix ia dibiarkan tanpa
   * border/ring sendiri (`!` penting, supaya benar-benar mengalahkan
   * `FIELD_BASE` yang selalu memasang `focus:ring-2 focus:border-blue-500`).
   * Dengan begitu garis fokus hanya muncul di **kotak pembungkus** — sekolom
   * dengan `Rp` — bukan garis kedua di dalam input.
   */
  const inputEl = (
    <Input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      // `autoComplete="off"` supaya keyboard mobile tidak suggested
      // mengisi harga dengan nilai yang pernah diketik di form lain.
      autoComplete="off"
      value={
        Number.isFinite(value) && value > 0
          ? format
            ? format(Math.round(value))
            : String(Math.round(value))
          : ''
      }
      onChange={(event) => dariTeks(event.target.value)}
      onFocus={(event) => event.currentTarget.select()}
      onBlur={(event) => dariTeks(event.currentTarget.value)}
      onKeyDown={(event) => {
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          naik();
        } else if (event.key === 'ArrowDown') {
          event.preventDefault();
          turun();
        }
      }}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      className={`tabular-nums ${
        prefix
          ? 'min-w-0 flex-1 rounded-none !border-0 bg-transparent px-2 text-left shadow-none focus:!border-transparent focus:!ring-0 dark:bg-transparent'
          : 'text-center'
      }`}
    />
  );

  return (
    <div className={`flex min-w-0 items-stretch gap-1.5 ${className}`}>
      {/*
       * Mode ber-prefix: yang dibungkus border hanyalah `Rp` + input. Tombol
       * naik/turun ada **di luar** kotak (saudara dari kotak itu), sama seperti
       * di mode durasi — bukan menumpang di dalam border.
       */}
      {prefix ? (
        <div className="flex min-w-0 flex-1 items-stretch overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900/50">
          <span
            className="flex shrink-0 items-center px-3 text-xs font-semibold text-slate-500 dark:text-slate-400"
            aria-hidden="true"
          >
            {prefix}
          </span>
          {inputEl}
        </div>
      ) : (
        inputEl
      )}
      {!disabled && (
        <div
          className={`flex flex-col gap-1 shrink-0 ${hideSteppersBelowSm ? 'hidden sm:flex' : ''}`}
        >
          <StepButton
            onClick={naik}
            disabled={max !== undefined && value >= max}
            label={`Tambah ${step}`}
            dir="up"
          />
          <StepButton
            onClick={turun}
            disabled={min !== undefined && value <= min}
            label={`Kurangi ${step}`}
            dir="down"
          />
        </div>
      )}
    </div>
  );
}

function StepButton({
  onClick,
  disabled,
  label,
  dir,
}: {
  onClick: () => void;
  disabled: boolean;
  label: string;
  dir: 'up' | 'down';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="w-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-blue-400 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex-1 flex items-center justify-center"
    >
      {dir === 'up' ? (
        <ChevronUp className="w-3.5 h-3.5" />
      ) : (
        <ChevronDown className="w-3.5 h-3.5" />
      )}
    </button>
  );
}
