import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Loader2, X } from 'lucide-react';
import { useToast } from '../../components/ui/Toast';
import { saveBlobSmart } from '../../lib/nativeSave';
import { Pesan } from './bagian';
import ImageLightbox from '../../components/ui/ImageLightbox';

type ModalProps = {
  judul: string;
  onTutup: () => void;
  children: React.ReactNode;
  lebar?: boolean;
  kotak?: boolean;
  mediaMod?: boolean;
};
export function Modal({
  judul,
  onTutup,
  children,
  lebar = false,
  kotak = false,
  mediaMod = false,
}: ModalProps) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(t);
  }, []);
  function tutup() {
    setVisible(false);
    setTimeout(onTutup, 180);
  }
  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (e.key === 'Escape') tutup();
    }
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const maxW = lebar ? 'max-w-4xl' : kotak ? 'max-w-sm' : 'max-w-lg';
  return createPortal(
    <div
      className={`modal-layer fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 transition-all duration-150 ${visible ? 'bg-black/40' : 'bg-black/0'}`}
      onClick={tutup}
      role="presentation"
    >
      <div
        className={`relative bg-white dark:bg-slate-900 rounded-2xl flex flex-col max-h-[92vh] w-full ${maxW} border border-slate-200/80 dark:border-slate-700/80 shadow-2xl shadow-black/20 dark:shadow-black/60 transition-all duration-200 ease-out ${visible ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-[0.97] translate-y-2'}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={judul}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate pr-4">
            {judul}
          </h3>
          <button
            type="button"
            onClick={tutup}
            className="shrink-0 rounded-lg p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className={`overflow-y-auto flex-1 ${mediaMod ? 'p-0' : 'p-5'}`}>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export type BerkasState = {
  nama: string;
  url: string | null;
  tipe: string;
  loading: boolean;
  err: string;
};
export function ViewerBerkas({
  berkas,
  onTutup,
}: {
  berkas: BerkasState;
  onTutup: () => void;
}) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const isPdf = /pdf/i.test(berkas.tipe);
  const isImage = /^image\//i.test(berkas.tipe);

  const simpanBerkas = async () => {
    if (!berkas.url) return;
    setSaving(true);
    try {
      const res = await fetch(berkas.url);
      if (!res.ok) throw new Error(`Gagal membaca berkas (HTTP ${res.status})`);
      const blob = await res.blob();
      await saveBlobSmart({
        blob,
        filename: berkas.nama || 'berkas',
        mimeHint: berkas.tipe || blob.type,
        showToast: (message, opts) => toast.success(message, opts),
        successMessage: 'Berkas berhasil disimpan.',
      });
    } catch (e: any) {
      toast.error(e?.message || 'Gagal menyimpan berkas.');
    } finally {
      setSaving(false);
    }
  };

  if (berkas.loading || berkas.err || !berkas.url) {
    return (
      <Modal judul={berkas.nama} onTutup={onTutup} lebar>
        {berkas.loading && (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
            <span className="text-sm">Memuat berkas...</span>
          </div>
        )}
        {berkas.err && (
          <div className="p-5">
            <Pesan tipe="error">{berkas.err}</Pesan>
          </div>
        )}
      </Modal>
    );
  }

  if (isImage) {
    // ImageLightbox sudah memiliki tombol simpan native-aware; tetap sediakan fallback aksi via long-press UI di sana.
    return (
      <ImageLightbox src={berkas.url} title={berkas.nama} onClose={onTutup} />
    );
  }

  if (isPdf) {
    return (
      <Modal judul={berkas.nama} onTutup={onTutup} lebar mediaMod>
        <div className="flex items-center justify-end gap-2 px-3 py-2 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
          <button
            type="button"
            onClick={() => void simpanBerkas()}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white px-3 py-1.5 text-xs font-semibold transition-colors"
          >
            <Download className={`w-4 h-4 ${saving ? 'animate-pulse' : ''}`} />
            {saving ? 'Menyimpan...' : 'Simpan'}
          </button>
        </div>
        <iframe
          src={berkas.url}
          title={berkas.nama}
          className="w-full rounded-b-2xl"
          style={{ height: '78vh', border: 'none' }}
        />
      </Modal>
    );
  }

  return (
    <Modal judul={berkas.nama} onTutup={onTutup} lebar>
      <div className="p-5 space-y-3">
        <Pesan tipe="info">
          Pratinjau tidak tersedia untuk tipe:{' '}
          {berkas.tipe || 'tidak diketahui'}.
        </Pesan>
        <button
          type="button"
          onClick={() => void simpanBerkas()}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors"
        >
          <Download className={`w-4 h-4 ${saving ? 'animate-pulse' : ''}`} />
          {saving ? 'Menyimpan...' : 'Simpan berkas'}
        </button>
      </div>
    </Modal>
  );
}
