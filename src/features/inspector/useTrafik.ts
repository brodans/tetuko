import { useEffect, useMemo, useState } from 'react';
import {
  subscribeToApiTraffic,
  type ApiTrafficEntry,
} from '../../lib/devTraffic';

const BATAS_ENTRI = 120;

/** Merekam lalu lintas API hanya selama inspector menyala. */
export function useTrafik(aktif: boolean) {
  const [entries, setEntries] = useState<ApiTrafficEntry[]>([]);
  const [pilihanId, setPilihanId] = useState<number | null>(null);

  useEffect(() => {
    if (!aktif) return;
    setPilihanId(null);
    const berhenti = subscribeToApiTraffic((entry) =>
      setEntries((lama) => [...lama, entry].slice(-BATAS_ENTRI)),
    );
    return () => void berhenti();
  }, [aktif]);

  const jumlahGagal = useMemo(
    () => entries.filter((e) => e.error).length,
    [entries],
  );

  return {
    entries,
    pilihan:
      entries.find((e) => e.id === pilihanId) ?? entries[entries.length - 1],
    pilih: setPilihanId,
    bersihkan: () => setEntries([]),
    jumlahGagal,
    jumlahBerhasil: entries.length - jumlahGagal,
  };
}

export type Trafik = ReturnType<typeof useTrafik>;
