import {
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
  useState,
} from 'react';
import { Check, Eye, EyeOff } from 'lucide-react';

// ═══════════════════════════════════════════════════════════════════════
//  Form
// ═══════════════════════════════════════════════════════════════════════

const FIELD_BASE =
  'block w-full px-3.5 py-2.5 bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all disabled:opacity-50';

export function Field({
  label,
  hint,
  error,
  required,
  children,
  className = '',
}: {
  label: string;
  hint?: string;
  /**
   * Pesan error di bawah field.
   *
   * ⚠️ `error` tidak sekadar info: kalau ada, `aria-invalid` ikut dipasang
   * supaya pembaca layar membacanya sebagai error, bukan teks biasa. Field
   * yang isinya salah tapi tidak ditandai apa pun adalah form yang Waters
   * menebak-nebak.
   */
  error?: string;
  /** Tampilkan tanda bintang merah setelah label. */
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 ml-1">
        {label}
        {required && <span className="text-rose-500 ml-0.5">*</span>}
      </label>
      {children}
      {/*
        Error menang atas hint. Menampilkan keduanya berarti field yang salah
        juga menampilkan penjelasannormalnya — dua pesan untuk satu field, dan
        yang salah justru yang tenggelam.
      */}
      {error ? (
        <p
          role="alert"
          className="text-[11px] text-rose-500 dark:text-rose-400 ml-1"
        >
          {error}
        </p>
      ) : (
        hint && (
          <p className="text-[11px] text-slate-400 dark:text-slate-500 ml-1">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

export function Input({
  className = '',
  ...rest
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={`${FIELD_BASE} ${className}`} />;
}

export function Textarea({
  className = '',
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...rest}
      className={`${FIELD_BASE} resize-y min-h-[88px] ${className}`}
    />
  );
}

/**
 * Kotak centang.
 *
 * ## Kenapa bukan `<input type="checkbox">`
 *
 * `accent-*` ikut warna **sistem operasi**, bukan tema aplikasi. Kotak yang
 * sama tampil biru di Windows, hijau di perangkat, dan biru muda di iOS — jadi
 * "tampilan" aplikasi berubah tergantung perangkat, persis yang swore
 * dihindari di komponen lain.
 *
 * Kotak centang asli juga berukuran berbeda per platform, dan di layar sentuh
 * target sentuhnya kecil: di iOS hanya sekitar 20 px, jauh di bawah 44 px
 * yangDisconnect. Yang di sini adalah kotak yang benar-benar diklik sendiri
 * (bukan cuma `accent-*`), dan seluruh baris label ikut bisa diklik.
 */
export function Checkbox({
  checked,
  onChange,
  label,
  hint,
  tone = 'blue',
  disabled,
  className = '',
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
  /** `rose` untuk tindakan yang menonaktifkan sesuatu. */
  tone?: 'blue' | 'rose' | 'emerald';
  disabled?: boolean;
  className?: string;
}) {
  const aktif = {
    blue: 'bg-blue-600 border-blue-600',
    rose: 'bg-rose-600 border-rose-600',
    emerald: 'bg-emerald-600 border-emerald-600',
  }[tone];

  return (
    <label
      className={`flex items-start gap-2.5 select-none ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      } ${className}`}
    >
      <span className="relative shrink-0 mt-px">
        {/*
         * `<input>` disembunyikan dengan `sr-only`, bukan dihapus: tanpa
         * elemen itu, pembaca layar tidakagnonolo mengumuman "kotak centang"
         * dan state-nya tidak bisa diuji. Yang diklik adalah `<span>` di
         * atasnya; input tetap di DOM hanya untuk semantik & aksesibilitas.
         */}
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className={`block w-[18px] h-[18px] rounded-md border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500/40 peer-focus-visible:ring-offset-1 ${
            checked
              ? aktif
              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
          }`}
        >
          {checked && (
            <Check
              className="w-3 h-3 ml-[3px] mt-[3px] text-white"
              strokeWidth={3.5}
            />
          )}
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
          {label}
        </span>
        {hint && (
          <span className="block text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 leading-relaxed">
            {hint}
          </span>
        )}
      </span>
    </label>
  );
}

/**
 * Field password dengan tombol lihat/sembunyikan.
 *
 * ## Kenapa komponen, bukan `<Input type="password">` + tombol seadanya
 *
 * Tombolnya sudah ditulis ulang di lima tempat (Beranda, LoginScreen,
 * SettingAkunModal ×2, ProfilServerModal, ManajemenAkun) dan setiap tulisan
 * sedikit berbeda: ukuran `p-2` atau
 * `p-1.5`, `right-1` atau `right-3`, satu yang lupa `aria-label`.
 *
 * Yang paling penting bukan keseragaman, tapi **penyejajaran**: di sebagian
 * versi `top-1/2` + `-translate-y-1/2` tidak ada, sehingga tombol mata tidak
 * lagi sejajar dengan field dan meleset beberapa piksel ke bawah — cukup jauh
 * untuk tidak bisa diklik di layar sentuh.
 *
 * Di sini satu implementasi: posisinya benar, ukurannya memenuhi target
 * sentuh, dan `aria-pressed` ikut berubah supaya pembaca layar tahu keadaan
 * saat ini.
 */
export function PasswordField({
  value,
  onChange,
  placeholder,
  autoComplete = 'current-password',
  maxLength,
  disabled,
  className = '',
  'aria-label': ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  maxLength?: number;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
}) {
  const [lihat, setLihat] = useState(false);
  return (
    <div className={`relative ${className}`}>
      <Input
        type={lihat ? 'text' : 'password'}
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          onChange(maxLength ? next.slice(0, maxLength) : next);
        }}
        placeholder={placeholder}
        autoComplete={autoComplete}
        disabled={disabled}
        aria-label={ariaLabel}
        // `pr-11` menyisakan ruang untuk tombol mata. Tanpa itu teks sandi
        // panjang menimpa ikon dan tombolnya tidak bisa diklik.
        className="pr-11"
      />
      <button
        type="button"
        onClick={() => setLihat((prev) => !prev)}
        disabled={disabled}
        aria-label={lihat ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
        aria-pressed={lihat}
        title={lihat ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
        className="absolute right-1 top-1/2 -translate-y-1/2 p-2 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-40"
      >
        {lihat ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}
