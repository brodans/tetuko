import React, { useEffect, useRef, useState } from 'react';
import { CreditCard, Download, Server, Shield, Users } from 'lucide-react';
import { UsersTab } from '../features/manajemen/UsersTab';
import Langganan from '../pages/Langganan';
import { ServerCredsTab } from '../features/manajemen/ServerCredsTab';
import { AdminTab } from '../features/manajemen/AdminTab';
import { Modal } from './ui/Modal';
import TabPembaruan from '../features/update/TabPembaruan';

interface Props {
  onClose: () => void;
}

type Tab = 'users' | 'admin' | 'server-creds' | 'billing' | 'update';

export default function AppAccountManagementModal({ onClose }: Props) {
  const [tab, setTab] = useState<Tab>('users');
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    {
      id: 'users',
      label: 'Pengguna',
      icon: <Users className="w-4 h-4" />,
    },
    {
      id: 'billing',
      label: 'Langganan',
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
  const tabAktifRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    tabAktifRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [tab]);
  const tabIndex = Math.max(
    0,
    tabs.findIndex((t) => t.id === tab),
  );
  const goTab = (dir: -1 | 1) => {
    const next = tabs[tabIndex + dir];
    if (next) setTab(next.id);
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Manajemen"
      size="xl"
      tall
      toolbar={
        <div role="tablist" className="tab-gulir">
          {tabs.map((t) => (
            <button
              key={t.id}
              ref={tab === t.id ? tabAktifRef : undefined}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      }
    >
      <div
        key={tab}
        className="masuk-halus min-h-full pt-4"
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
          goTab(dx < 0 ? 1 : -1);
        }}
      >
        {tab === 'users' && <UsersTab />}
        {tab === 'billing' && <Langganan />}
        {tab === 'server-creds' && <ServerCredsTab />}
        {tab === 'admin' && <AdminTab />}
        {tab === 'update' && <TabPembaruan />}
      </div>
    </Modal>
  );
}
