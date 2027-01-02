import React, { useRef, useState } from 'react';
import { useBackButton } from '../hooks/useBackButton';
import { CreditCard, Download, Server, Shield, Users, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { UsersTab } from '../features/manajemen/UsersTab';
import Langganan from '../pages/Langganan';
import { ServerCredsTab } from '../features/manajemen/ServerCredsTab';
import { AdminTab } from '../features/manajemen/AdminTab';
import TabPembaruan from '../features/update/TabPembaruan';

interface Props {
  onClose: () => void;
}

type Tab = 'users' | 'admin' | 'server-creds' | 'billing' | 'update';

export default function AppAccountManagementModal({ onClose }: Props) {
  const [tab, setTab] = useState<Tab>('users');
  useBackButton(true, () => {
    onClose();
    return true;
  });
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    {
      id: 'users',
      label: 'Pengguna & Akses',
      icon: <Users className="w-4 h-4" />,
    },
    {
      id: 'billing',
      label: 'Langganan & Pembayaran',
      icon: <CreditCard className="w-4 h-4" />,
    },
    {
      id: 'server-creds',
      label: 'Kredensial Server',
      icon: <Server className="w-4 h-4" />,
    },
    { id: 'admin', label: 'Akun Admin', icon: <Shield className="w-4 h-4" /> },
    {
      id: 'update',
      label: 'Pembaruan',
      icon: <Download className="w-4 h-4" />,
    },
  ];
  const tabIndex = Math.max(
    0,
    tabs.findIndex((t) => t.id === tab),
  );
  const goTab = (dir: -1 | 1) => {
    const next = tabs[tabIndex + dir];
    if (next) setTab(next.id);
  };
  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="modal-layer fixed inset-0 z-[2147483000] flex items-center justify-center bg-slate-950/60 p-3 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="modal-panel-enter w-full max-w-4xl h-[min(46rem,calc(100dvh-1.5rem))] bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden flex flex-col"
      >
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-700 shrink-0">
          <div>
            <div className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
              Manajemen Akun & Konfigurasi
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex border-b border-slate-200 dark:border-slate-700 shrink-0 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-4 py-3 text-xs font-bold whitespace-nowrap border-b-2 transition-colors ${tab === t.id ? 'border-blue-500 text-blue-600 dark:text-blue-400 bg-blue-50/40 dark:bg-blue-950/10' : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
        <div
          className="flex-1 overflow-y-auto p-4 sm:p-5 custom-scrollbar"
          onTouchStart={(e) => {
            const t0 = e.touches[0];
            if (t0) touchRef.current = { x: t0.clientX, y: t0.clientY };
          }}
          onTouchEnd={(e) => {
            const start = touchRef.current;
            touchRef.current = null;
            const t0 = e.changedTouches[0];
            if (!start || !t0) return;
            const dx = t0.clientX - start.x;
            const dy = t0.clientY - start.y;
            if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
            if (dx < 0) goTab(1);
            else goTab(-1);
          }}
        >
          <div className="mb-3 flex items-center justify-between gap-2 text-[11px] text-slate-400 dark:text-slate-500 sm:hidden">
            <span>Geser kiri/kanan untuk pindah tab</span>
            <span>
              {tabIndex + 1}/{tabs.length}
            </span>
          </div>
          {tab === 'users' && <UsersTab />}
          {tab === 'billing' && <Langganan />}
          {tab === 'server-creds' && <ServerCredsTab />}
          {tab === 'admin' && <AdminTab />}
          {tab === 'update' && <TabPembaruan />}
        </div>
        <div className="shrink-0 border-t border-slate-200 dark:border-slate-700 p-3 sm:p-4 bg-slate-50/60 dark:bg-slate-900/30">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
          >
            Tutup
          </button>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
