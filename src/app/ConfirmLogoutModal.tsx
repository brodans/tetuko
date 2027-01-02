import { useState } from 'react';
import { ConfirmDialog } from '../components/ui/Modal';

export function ConfirmLogoutModal({
  open,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <ConfirmDialog
      open={open}
      tone="warning"
      title="Keluar atau ganti server?"
      message="Sesi server saat ini berakhir dan Anda kembali ke pilihan server."
      confirmLabel="Ya, keluar"
      loading={busy}
      onCancel={() => {
        if (!busy) onCancel();
      }}
      onConfirm={async () => {
        setBusy(true);
        try {
          await onConfirm();
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}
