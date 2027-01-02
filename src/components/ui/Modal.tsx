import { useEffect, useId, useRef, type ReactNode } from 'react';
import { AlertTriangle, Info, X, XCircle } from 'lucide-react';
import { useBackButton } from '../../hooks/useBackButton';
import { createPortal } from 'react-dom';

/**
 * Satu kerangka untuk semua modal dan konfirmasi: lembar bawah di ponsel, dialog di layar lebar.
 * Gaya dan animasinya di `styles/modal.css`.
 */

/**
 * Kunci gulir halaman dengan penghitung.
 *
 * Diperlukan karena beberapa modal bisa bertumpuk (mis. dialog konfirmasi
 * di atas modal pemilih peta). Tanpa penghitung, modal yang menutup paling
 * dalam akan membuka gulir halaman padahal masih ada modal di atasnya.
 */
let kunciGulir = 0;
let overflowSebelum = '';

function kunciGulirHalaman(): void {
  if (kunciGulir === 0) {
    overflowSebelum = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  kunciGulir += 1;
}

function bukaGulirHalaman(): void {
  kunciGulir = Math.max(0, kunciGulir - 1);
  if (kunciGulir === 0) {
    document.body.style.overflow = overflowSebelum;
  }
}

// ═══════════════════════════════════════════════════════════════════════
//  Modal dasar
// ═══════════════════════════════════════════════════════════════════════

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  /** Tanpa judul, pemanggil menyediakan tombol tutupnya sendiri di `footer`. */
  title?: ReactNode;
  icon?: ReactNode;
  size?: keyof typeof SIZES;
  children: ReactNode;
  footer?: ReactNode;
  /** Baris di bawah judul yang tidak ikut tergulir, misalnya tab. */
  toolbar?: ReactNode;
  /** Isi menempel ke tepi, untuk peta dan pratinjau berkas. */
  flush?: boolean;
  /** Tinggi tetap, supaya panel tidak berubah ukuran saat tab berganti. */
  tall?: boolean;
}

const SIZES = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
};

export function Modal({
  open,
  onClose,
  title,
  icon,
  size = 'md',
  children,
  footer,
  toolbar,
  flush = false,
  tall = false,
}: ModalProps) {
  const judulId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  // `onClose` biasanya arrow function inline di pemanggil, jadi identitasnya
  // berubah tiap render. Kalau masuk ke dependensi `useEffect` di bawah,
  // efek akan berjalan ulang terus-menerus — setiap render memasang ulang
  // listener Escape, menulis ulang `overflow` body, dan memfokuskan panel
  // lagi. Itu penyebab modal terasa "nyangkut" saat dipakai.
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useBackButton(open, () => {
    onCloseRef.current();
    return true;
  });

  // Tutup dengan Escape, dan kunci gulir halaman di belakang.
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    kunciGulirHalaman();

    // Fokuskan panel supaya screen reader dan keyboard masuk ke dialog.
    // `preventScroll` mencegah halaman ikut ter-scroll ke panel.
    panelRef.current?.focus({ preventScroll: true });

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      bukaGulirHalaman();
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className="modal-layer modal-latar"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? judulId : undefined}
        className={`modal-panel ${SIZES[size]} ${tall ? 'tinggi' : ''} text-slate-800 dark:text-slate-100`}
      >
        {title && (
          <div className="modal-kepala">
            <h2 id={judulId}>
              {icon}
              <span className="truncate">{title}</span>
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="modal-tutup"
              aria-label="Tutup"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        )}
        {toolbar}
        <div className={`modal-isi custom-scrollbar ${flush ? 'rapat' : ''}`}>
          {children}
        </div>
        {footer && <div className="modal-kaki">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

// ═══════════════════════════════════════════════════════════════════════
//  Dialog konfirmasi
// ═══════════════════════════════════════════════════════════════════════

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  /** Isi pesan. Boleh ReactNode untuk paragraf tambahan. */
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** `danger` untuk aksi merusak (hapus, putuskan sesi). */
  tone?: 'default' | 'danger' | 'warning';
  onConfirm: () => void;
  onCancel: () => void;
  /** Tampilkan spinner di tombol konfirmasi. */
  loading?: boolean;
}

const CONFIRM_TONES = {
  default: {
    icon: <Info className="w-5 h-5" />,
    iconClass:
      'bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400',
    button: 'bg-blue-600 hover:bg-blue-700 focus-visible:ring-blue-500',
  },
  warning: {
    icon: <AlertTriangle className="w-5 h-5" />,
    iconClass:
      'bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400',
    button: 'bg-amber-600 hover:bg-amber-700 focus-visible:ring-amber-500',
  },
  danger: {
    icon: <XCircle className="w-5 h-5" />,
    iconClass:
      'bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400',
    button: 'bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-500',
  },
} as const;

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Ya, Lanjutkan',
  cancelLabel = 'Batal',
  tone = 'default',
  onConfirm,
  onCancel,
  loading = false,
}: ConfirmDialogProps) {
  const konf = CONFIRM_TONES[tone];

  return (
    <Modal
      open={open}
      onClose={onCancel}
      size="sm"
      footer={
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="flex-1 py-3 rounded-xl border border-slate-200 dark:border-slate-600 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`flex-1 py-3 rounded-xl text-white text-sm font-semibold transition-colors disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-800 ${konf.button}`}
          >
            {loading ? 'Memproses...' : confirmLabel}
          </button>
        </div>
      }
    >
      <div className="flex gap-3.5">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${konf.iconClass}`}
        >
          {konf.icon}
        </div>
        <div className="min-w-0 pt-0.5">
          <p className="text-base font-bold text-slate-800 dark:text-slate-100">
            {title}
          </p>
          <div className="mt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {message}
          </div>
        </div>
      </div>
    </Modal>
  );
}
