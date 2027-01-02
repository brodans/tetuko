import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { useToast } from '../../components/ui/Toast';
import { saveBlobSmart } from '../../lib/nativeSave';
import { Pesan } from './bagian';
import { Modal } from '../../components/ui/Modal';
import { ActionButton } from '../../components/ui/Surface';
import ImageLightbox from '../../components/ui/ImageLightbox';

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

  if (isImage && berkas.url)
    return (
      <ImageLightbox src={berkas.url} title={berkas.nama} onClose={onTutup} />
    );

  const siap = !berkas.loading && !berkas.err && berkas.url;
  return (
    <Modal
      open
      onClose={onTutup}
      title={berkas.nama}
      size="xl"
      flush={Boolean(siap && isPdf)}
      footer={
        siap && (
          <ActionButton
            block
            icon={<Download className="h-4 w-4" />}
            loading={saving}
            onClick={() => void simpanBerkas()}
          >
            Simpan berkas
          </ActionButton>
        )
      }
    >
      {berkas.loading ? (
        <div className="grid place-items-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600 dark:text-blue-400" />
        </div>
      ) : berkas.err ? (
        <Pesan tipe="error">{berkas.err}</Pesan>
      ) : siap && isPdf ? (
        <iframe
          src={berkas.url!}
          title={berkas.nama}
          className="block h-[72dvh] w-full border-0"
        />
      ) : (
        <Pesan tipe="info">Berkas ini tidak bisa ditampilkan di sini.</Pesan>
      )}
    </Modal>
  );
}
