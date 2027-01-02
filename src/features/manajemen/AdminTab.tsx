import { gantiSandiAdminCloud } from '../../lib/adminCloud';
import { useEffect, useState } from 'react';
import {
  getAdminAuth,
  setAdminPassword,
  setAdminUsername as setAdminUsernameApi,
  verifyAdminCredentials,
} from '../../lib/appUserManager';
import { Eye, EyeOff, KeyRound, Loader2, Save, Shield } from 'lucide-react';
import { Banner } from './bagian';

export function AdminTab() {
  const [adminUsername, setAdminUsernameState] = useState('admin');
  const [newU, setNewU] = useState('');
  const [verifyU, setVerifyU] = useState('');
  const [oldP, setOldP] = useState('');
  const [newP, setNewP] = useState('');
  const [confP, setConfP] = useState('');
  const [show, setShow] = useState(false);
  const [busyU, setBusyU] = useState(false);
  const [busyP, setBusyP] = useState(false);
  const [msgU, setMsgU] = useState('');
  const [errU, setErrU] = useState('');
  const [msgP, setMsgP] = useState('');
  const [errP, setErrP] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const a = await getAdminAuth();
        setAdminUsernameState(a.adminUsername || 'admin');
      } catch {}
    })();
  }, []);

  const saveUsername = async () => {
    setErrU('');
    setMsgU('');
    if (!newU.trim()) return setErrU('Username baru wajib diisi.');
    if (!/^[a-zA-Z0-9_.-]{2,32}$/.test(newU.trim()))
      return setErrU('Username hanya huruf, angka, _ . - (2-32).');
    if (!verifyU) return setErrU('Masukkan password verifikasi.');
    setBusyU(true);
    try {
      const auth = await getAdminAuth();
      const ok = await verifyAdminCredentials(
        auth.adminUsername || 'admin',
        verifyU,
      );
      const hasAny = !!(auth.passwordHash || auth.pinHash || auth.pinEncrypted);
      if (hasAny && !ok) {
        setErrU('Password verifikasi salah.');
        return;
      }
      await setAdminUsernameApi(newU.trim().toLowerCase(), verifyU);
      setAdminUsernameState(newU.trim().toLowerCase());
      setMsgU('Username admin berhasil diperbarui.');
      setNewU('');
      setVerifyU('');
    } catch (e: any) {
      setErrU(e?.message || 'Gagal menyimpan username.');
    } finally {
      setBusyU(false);
    }
  };

  const savePassword = async () => {
    setErrP('');
    setMsgP('');
    if (!oldP || !newP || !confP)
      return setErrP('Semua kolom password wajib diisi.');
    if (newP.length < 4) return setErrP('Password baru minimal 4 karakter.');
    if (newP !== confP) return setErrP('Konfirmasi password baru tidak cocok.');
    setBusyP(true);
    try {
      const auth = await getAdminAuth();
      const hasAny = !!(auth.passwordHash || auth.pinHash || auth.pinEncrypted);
      if (hasAny) {
        const ok = await verifyAdminCredentials(
          auth.adminUsername || 'admin',
          oldP,
        );
        if (!ok) {
          setErrP('Password lama salah.');
          return;
        }
      }
      // Akun server dulu: bila ditolak, kata sandi lama masih berlaku di kedua tempat.
      await gantiSandiAdminCloud(oldP, newP);
      await setAdminPassword(newP);
      setMsgP('Password admin berhasil diperbarui.');
      setOldP('');
      setNewP('');
      setConfP('');
    } catch (e: any) {
      setErrP(e?.message || 'Gagal menyimpan password.');
    } finally {
      setBusyP(false);
    }
  };

  const inp =
    'w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-slate-100 outline-none focus:border-blue-400';
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
        <div className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
          <Shield className="w-4 h-4 text-blue-500" /> Akun Admin Aplikasi
          (/masuk)
        </div>
        <div className="text-xs text-slate-500">
          Username saat ini:{' '}
          <span className="font-bold text-slate-700 dark:text-slate-200">
            @{adminUsername}
          </span>
        </div>
        <div className="grid gap-2">
          <label className="text-[11px] font-bold text-slate-500">
            Username Baru
          </label>
          <input
            value={newU}
            onChange={(e) => setNewU(e.target.value)}
            className={inp}
            placeholder="username admin baru"
          />
          <label className="text-[11px] font-bold text-slate-500">
            Password Verifikasi
          </label>
          <div className="relative">
            <input
              type={show ? 'text' : 'password'}
              value={verifyU}
              onChange={(e) => setVerifyU(e.target.value)}
              className={inp + ' pr-10'}
              placeholder="password saat ini"
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
            >
              {show ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
          {errU && <Banner type="error" text={errU} />}
          {msgU && <Banner type="success" text={msgU} />}
          <button
            type="button"
            onClick={saveUsername}
            disabled={busyU}
            className="inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold"
          >
            {busyU ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}{' '}
            Simpan Username Admin
          </button>
        </div>
      </div>
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
        <div className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-blue-500" /> Ganti Password Admin
        </div>
        <label className="text-[11px] font-bold text-slate-500">
          Password Lama
        </label>
        <div className="relative">
          <input
            type={show ? 'text' : 'password'}
            value={oldP}
            onChange={(e) => setOldP(e.target.value)}
            className={inp + ' pr-10'}
            placeholder="Password lama"
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
          >
            {show ? (
              <EyeOff className="w-4 h-4" />
            ) : (
              <Eye className="w-4 h-4" />
            )}
          </button>
        </div>
        <label className="text-[11px] font-bold text-slate-500">
          Password Baru
        </label>
        <input
          type={show ? 'text' : 'password'}
          value={newP}
          onChange={(e) => setNewP(e.target.value)}
          className={inp}
          placeholder="Min. 4 karakter"
        />
        <label className="text-[11px] font-bold text-slate-500">
          Konfirmasi Password Baru
        </label>
        <input
          type={show ? 'text' : 'password'}
          value={confP}
          onChange={(e) => setConfP(e.target.value)}
          className={inp}
          placeholder="Ulangi password baru"
        />
        {errP && <Banner type="error" text={errP} />}
        {msgP && <Banner type="success" text={msgP} />}
        <button
          type="button"
          onClick={savePassword}
          disabled={busyP}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold"
        >
          {busyP ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}{' '}
          Simpan Password Admin
        </button>
      </div>
    </div>
  );
}
