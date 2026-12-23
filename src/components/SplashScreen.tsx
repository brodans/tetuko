import { useEffect, useState } from 'react';

interface Props {
  onDone: () => void;
}

const STEPS = [
  [18, 'Menyiapkan aplikasi...'],
  [42, 'Memuat konfigurasi...'],
  [68, 'Menyiapkan layanan presensi...'],
  [88, 'Sinkronisasi modul...'],
  [100, 'Siap'],
] as const;

export default function SplashScreen({ onDone }: Props) {
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<string>(STEPS[0][1]);
  const [fadeOut, setFadeOut] = useState(false);
  const dark = typeof document !== 'undefined' && (
    document.documentElement.classList.contains('dark') ||
    (!document.documentElement.classList.contains('light') && window.matchMedia?.('(prefers-color-scheme: dark)').matches)
  );

  useEffect(() => {
    let i = 0;
    const timer = window.setInterval(() => {
      const step = STEPS[i];
      if (!step) {
        window.clearInterval(timer);
        setFadeOut(true);
        window.setTimeout(onDone, 220);
        return;
      }
      setProgress(step[0]);
      setStatus(step[1]);
      i += 1;
    }, 240);

    return () => window.clearInterval(timer);
  }, [onDone]);

  const bg = dark ? 'linear-gradient(180deg, #0b1220 0%, #111827 100%)' : 'linear-gradient(180deg, #f8fafc 0%, #eef2f7 100%)';
  const card = dark ? '#111827' : '#ffffff';
  const border = dark ? 'rgba(148,163,184,0.18)' : 'rgba(148,163,184,0.28)';
  const title = dark ? '#f8fafc' : '#0f172a';
  const sub = dark ? '#94a3b8' : '#64748b';
  const muted = dark ? '#94a3b8' : '#64748b';
  const pct = dark ? '#e2e8f0' : '#334155';
  const track = dark ? 'rgba(148,163,184,0.18)' : 'rgba(148,163,184,0.22)';
  const foot = dark ? '#64748b' : '#94a3b8';

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        background: bg,
        color: title,
        transition: 'opacity 220ms ease, transform 220ms ease',
        opacity: fadeOut ? 0 : 1,
        transform: fadeOut ? 'scale(0.985)' : 'scale(1)',
      }}
    >
      <div style={{ width: 'min(360px, 100%)', textAlign: 'center', position: 'relative' }}>
        <div
          style={{
            position: 'absolute',
            inset: '-40px -20px auto -20px',
            height: 180,
            background: dark
              ? 'radial-gradient(circle at 50% 40%, rgba(59,130,246,0.22), rgba(59,130,246,0) 70%)'
              : 'radial-gradient(circle at 50% 40%, rgba(59,130,246,0.16), rgba(59,130,246,0) 70%)',
            pointerEvents: 'none',
            filter: 'blur(2px)',
          }}
        />

        <div
          style={{
            width: 96,
            height: 96,
            margin: '0 auto 20px',
            borderRadius: 28,
            background: card,
            border: `1px solid ${border}`,
            boxShadow: dark ? '0 10px 30px rgba(0,0,0,0.28)' : '0 10px 30px rgba(15, 23, 42, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
          }}
        >
          <img
            src="/assets/icon-192.png"
            alt="TETUKO"
            width={64}
            height={64}
            style={{ width: 64, height: 64, objectFit: 'contain' }}
            draggable={false}
          />
        </div>

        <div style={{ position: 'relative' }}>
          <h1 style={{ margin: 0, fontSize: 34, lineHeight: 1.05, fontWeight: 800, letterSpacing: '0.12em', color: title }}>
            TETUKO
          </h1>
          <p style={{ margin: '10px 0 0', fontSize: 11, fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: sub }}>
            Teknologi Terpadu Komprehensif
          </p>
        </div>

        <div style={{ marginTop: 30 }}>
          <div style={{ width: '100%', height: 8, borderRadius: 999, background: track, overflow: 'hidden', border: `1px solid ${border}` }}>
            <div
              style={{
                height: '100%',
                width: `${progress}%`,
                borderRadius: 999,
                background: 'linear-gradient(90deg, #3b82f6 0%, #2563eb 100%)',
                transition: 'width 240ms ease',
              }}
            />
          </div>

          <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontSize: 12 }}>
            <span style={{ color: muted, fontWeight: 500, textAlign: 'left' }}>{status}</span>
            <span style={{ color: pct, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{progress}%</span>
          </div>
        </div>

        <p style={{ margin: '28px 0 0', fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: foot, fontWeight: 700 }}>
          Presensi Jatim & Madiun
        </p>
      </div>
    </div>
  );
}
