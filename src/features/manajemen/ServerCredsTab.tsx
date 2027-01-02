import { useEffect, useRef, useState } from 'react';
import {
  deleteServerCreds,
  loadAllServerCreds,
  saveServerCreds,
  type SavedServerCreds,
} from '../../lib/loginCredsStore';
import {
  SERVER_PROFILES,
  type ServerProfileId,
} from '../../lib/serverProfiles';
import { fetchAllAppUsers, getAdminAuth } from '../../lib/appUserManager';
import {
  ambilImei,
  login as webLogin,
  muatCaptcha,
  setWebPresensiEpBase,
} from '../../lib/webPresensi';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Server,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { Banner, CustomSelect, PROFILE_LABELS } from './bagian';

type ImeiState = {
  open: boolean;
  loading: boolean;
  busy: boolean;
  url: string | null;
  text: string;
  info: string;
  error: string;
};

export function ServerCredsTab() {
  const [forms, setForms] = useState<
    Record<string, { nip: string; password: string; imei: string }>
  >({});
  const [show, setShow] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Record<string, string>>({});
  const [err, setErr] = useState<Record<string, string>>({});
  const [targetUser, setTargetUser] = useState<string>('admin');
  const [userList, setUserList] = useState<string[]>(['admin']);
  const [imei, setImei] = useState<Record<string, ImeiState>>({});
  const [accountsByProfile, setAccountsByProfile] = useState<
    Record<string, SavedServerCreds[]>
  >({});
  const [selectedNipByProfile, setSelectedNipByProfile] = useState<
    Record<string, string>
  >({});
  const captchaBlobRef = useRef<Record<string, Blob | null>>({});

  const load = async (account = targetUser) => {
    const entries = await Promise.all(
      SERVER_PROFILES.map(
        async (p) =>
          [
            p.id,
            await loadAllServerCreds(p.id as ServerProfileId, account),
          ] as const,
      ),
    );
    const nextAccounts: Record<string, SavedServerCreds[]> = {};
    const nextForms: Record<
      string,
      { nip: string; password: string; imei: string }
    > = {};
    const nextSel: Record<string, string> = {};
    for (const [id, list] of entries) {
      nextAccounts[id] = list;
      const sel = selectedNipByProfile[id];
      const picked =
        (sel && list.find((a) => a.nip === sel)) || list[0] || null;
      nextSel[id] = picked?.nip || '';
      nextForms[id] = {
        nip: picked?.nip || '',
        password: picked?.password || '',
        imei: picked?.imei || '',
      };
    }
    setAccountsByProfile(nextAccounts);
    setSelectedNipByProfile((prev) => ({ ...prev, ...nextSel }));
    setForms(nextForms);
  };

  useEffect(() => {
    (async () => {
      try {
        const u = await fetchAllAppUsers();
        const a = await getAdminAuth();
        setUserList([a.adminUsername || 'admin', ...u.map((x) => x.username)]);
      } catch {}
    })();
  }, []);
  useEffect(() => {
    void load(targetUser);
  }, [targetUser]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      Object.values(imei).forEach((st) => {
        if (st?.url?.startsWith('blob:')) {
          try {
            URL.revokeObjectURL(st.url);
          } catch {}
        }
      });
    },
    [imei],
  );

  const setF = (
    id: string,
    patch: Partial<{ nip: string; password: string; imei: string }>,
  ) =>
    setForms((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || { nip: '', password: '', imei: '' }), ...patch },
    }));
  const setI = (id: string, patch: Partial<ImeiState>) =>
    setImei((prev) => ({
      ...prev,
      [id]: {
        ...(prev[id] || {
          open: false,
          loading: false,
          busy: false,
          url: null,
          text: '',
          info: '',
          error: '',
        }),
        ...patch,
      },
    }));

  const closeImei = (id: string) => {
    const st = imei[id];
    if (st?.url?.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(st.url);
      } catch {}
    }
    captchaBlobRef.current[id] = null;
    setImei((prev) => ({
      ...prev,
      [id]: {
        open: false,
        loading: false,
        busy: false,
        url: null,
        text: '',
        info: '',
        error: '',
      },
    }));
  };

  const pickAccount = (id: string, nip: string) => {
    setSelectedNipByProfile((prev) => ({ ...prev, [id]: nip }));
    const list = accountsByProfile[id] || [];
    const picked = list.find((a) => a.nip === nip);
    if (picked)
      setForms((prev) => ({
        ...prev,
        [id]: {
          nip: picked.nip,
          password: picked.password,
          imei: picked.imei || '',
        },
      }));
    else
      setForms((prev) => ({
        ...prev,
        [id]: { nip: '', password: '', imei: '' },
      }));
    closeImei(id);
    setErr((e) => ({ ...e, [id]: '' }));
    setMsg((m) => ({ ...m, [id]: '' }));
  };

  const save = async (id: ServerProfileId) => {
    setBusy(id);
    setMsg((m) => ({ ...m, [id]: '' }));
    setErr((e) => ({ ...e, [id]: '' }));
    try {
      const f = forms[id] || { nip: '', password: '', imei: '' };
      if (!f.nip.trim() || !f.password) {
        setErr((e) => ({
          ...e,
          [id]: 'NIP/username dan password wajib diisi.',
        }));
        return;
      }
      await saveServerCreds(
        id,
        {
          nip: f.nip.trim(),
          password: f.password,
          imei: f.imei?.trim() || undefined,
        },
        targetUser,
      );
      setSelectedNipByProfile((prev) => ({ ...prev, [id]: f.nip.trim() }));
      await load(targetUser);
      setMsg((m) => ({
        ...m,
        [id]: `Kredensial tersimpan (terenkripsi) untuk @${targetUser}.`,
      }));
    } catch (e: any) {
      setErr((er) => ({ ...er, [id]: e?.message || 'Gagal menyimpan.' }));
    } finally {
      setBusy(null);
    }
  };
  const del = async (id: ServerProfileId) => {
    setBusy(id);
    setMsg((m) => ({ ...m, [id]: '' }));
    setErr((e) => ({ ...e, [id]: '' }));
    try {
      const f = forms[id] || { nip: '', password: '', imei: '' };
      const nip = f.nip.trim();
      if (nip) await deleteServerCreds(id, targetUser, nip);
      else await deleteServerCreds(id, targetUser);
      closeImei(id);
      await load(targetUser);
      setMsg((m) => ({
        ...m,
        [id]: `Kredensial dihapus untuk @${targetUser}.`,
      }));
    } catch (e: any) {
      setErr((er) => ({ ...er, [id]: e?.message || 'Gagal menghapus.' }));
    } finally {
      setBusy(null);
    }
  };

  const loadCaptcha = async (id: ServerProfileId) => {
    const prevUrl = imei[id]?.url;
    if (prevUrl?.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(prevUrl);
      } catch {}
    }
    setI(id, {
      open: true,
      loading: true,
      error: '',
      info: 'Memuat captcha…',
      url: null,
    });
    try {
      const profile = SERVER_PROFILES.find((p) => p.id === id);
      if (profile?.epBaseUrl) setWebPresensiEpBase(profile.epBaseUrl);
      else setWebPresensiEpBase(null);
      const cap = await muatCaptcha();
      captchaBlobRef.current[id] = cap.blob;
      setI(id, {
        loading: false,
        url: cap.url,
        info: 'Ketik kode captcha, lalu klik Verifikasi & Ambil IMEI.',
      });
    } catch (e: any) {
      setI(id, {
        loading: false,
        error: e?.message || 'Gagal memuat captcha.',
        info: '',
      });
    }
  };

  const openImei = async (id: ServerProfileId) => {
    const f = forms[id] || { nip: '', password: '', imei: '' };
    if (!f.nip.trim() || !f.password) {
      setErr((e) => ({
        ...e,
        [id]: 'Isi NIP/Username dan Password terlebih dahulu untuk mengambil IMEI.',
      }));
      return;
    }
    setErr((e) => ({ ...e, [id]: '' }));
    setMsg((m) => ({ ...m, [id]: '' }));
    await loadCaptcha(id);
  };

  const verifyAndFetchImei = async (id: ServerProfileId) => {
    const f = forms[id] || { nip: '', password: '', imei: '' };
    const st = imei[id];
    const captcha = (st?.text || '').trim();
    if (!f.nip.trim() || !f.password) {
      setI(id, { error: 'NIP/Username dan Password wajib diisi.' });
      return;
    }
    if (!captcha) {
      setI(id, { error: 'Isi teks captcha terlebih dahulu.' });
      return;
    }
    setI(id, { busy: true, error: '', info: 'Memverifikasi captcha & login…' });
    try {
      const profile = SERVER_PROFILES.find((p) => p.id === id);
      if (profile?.epBaseUrl) setWebPresensiEpBase(profile.epBaseUrl);
      else setWebPresensiEpBase(null);
      await webLogin({ nip: f.nip.trim(), password: f.password, captcha });
      setI(id, { info: 'Login berhasil, mengambil IMEI…' });
      const res = await ambilImei();
      const got = String(
        (res as any)?.imei ||
          (res as any)?.data?.imei ||
          (res as any)?.device_id ||
          '',
      ).trim();
      if (!got)
        throw new Error(
          'IMEI tidak ditemukan dari server. Pastikan akun/perangkat terdaftar lalu coba lagi.',
        );
      setF(id, { imei: got });
      await saveServerCreds(
        id,
        { nip: f.nip.trim(), password: f.password, imei: got },
        targetUser,
      );
      setSelectedNipByProfile((prev) => ({ ...prev, [id]: f.nip.trim() }));
      await load(targetUser);
      setI(id, {
        busy: false,
        info: 'IMEI berhasil diambil dan disimpan (terenkripsi).',
      });
      setMsg((m) => ({
        ...m,
        [id]: `IMEI berhasil diambil & tersimpan untuk @${targetUser}.`,
      }));
    } catch (e: any) {
      const msgErr = e?.message || 'Gagal verifikasi/mengambil IMEI.';
      const perlu = /captcha|verifikasi|gagal login|salah/i.test(msgErr);
      setI(id, {
        busy: false,
        error: msgErr,
        info: perlu ? 'Memuat captcha baru…' : '',
      });
      if (perlu) {
        try {
          await loadCaptcha(id);
        } catch {}
      }
    }
  };

  const inp =
    'w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-slate-100 outline-none focus:border-blue-400';
  const accountOptions = userList.map((u) => ({
    value: u,
    label: `@${u}${u === userList[0] ? ' (admin)' : ''}`,
  }));

  return (
    <div className="space-y-4">
      <div>
        <div className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
          <Server className="w-4 h-4 text-blue-500" /> Kredensial Server
          Presensi
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
          Simpan kredensial per server (Jatim, Madiun). Anda bisa menambah
          beberapa akun per server.
        </p>
      </div>
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
        <label className="text-xs font-bold text-slate-600 dark:text-slate-300 shrink-0">
          Akun Aplikasi:
        </label>
        <CustomSelect
          value={targetUser}
          options={accountOptions}
          onChange={(v) => {
            setTargetUser(v);
            setSelectedNipByProfile({});
          }}
        />
      </div>
      <div className="grid grid-cols-1 gap-3">
        {SERVER_PROFILES.map((p) => {
          const f = forms[p.id] || { nip: '', password: '', imei: '' };
          const isBkd = p.mode === 'bkd-rpc';
          const im = imei[p.id] || {
            open: false,
            loading: false,
            busy: false,
            url: null,
            text: '',
            info: '',
            error: '',
          };
          const savedList = accountsByProfile[p.id] || [];
          const selectedNip = selectedNipByProfile[p.id] || '';
          return (
            <div
              key={p.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 bg-slate-50/60 dark:bg-slate-900/30"
            >
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                <div>
                  <div className="font-bold text-sm text-slate-800 dark:text-slate-100">
                    {PROFILE_LABELS[p.id as ServerProfileId]}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {savedList.length} akun tersimpan
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isBkd && (
                    <button
                      type="button"
                      onClick={() =>
                        im.open
                          ? closeImei(p.id)
                          : void openImei(p.id as ServerProfileId)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-800/50 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 text-xs font-bold hover:bg-blue-100 dark:hover:bg-blue-900/40"
                    >
                      <Smartphone className="w-3.5 h-3.5" />{' '}
                      {im.open ? 'Tutup Ambil IMEI' : 'Ambil IMEI'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => pickAccount(p.id, '')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-700"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Akun
                  </button>
                </div>
              </div>

              {savedList.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {savedList.map((acc) => {
                    const active = acc.nip === selectedNip;
                    return (
                      <button
                        key={acc.nip}
                        type="button"
                        onClick={() => pickAccount(p.id, acc.nip)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${active ? 'bg-blue-600 text-white border-blue-600' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                      >
                        {acc.nip}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    NIP / Username
                  </label>
                  <input
                    value={f.nip}
                    onChange={(e) => setF(p.id, { nip: e.target.value })}
                    className={inp}
                    placeholder="NIP/username"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type={show[p.id] ? 'text' : 'password'}
                      value={f.password}
                      onChange={(e) => setF(p.id, { password: e.target.value })}
                      className={inp + ' pr-10'}
                      placeholder="Password"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShow((s) => ({ ...s, [p.id]: !s[p.id] }))
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                    >
                      {show[p.id] ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
                {isBkd && (
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      IMEI / Device ID (BKD)
                    </label>
                    <input
                      value={f.imei}
                      onChange={(e) => setF(p.id, { imei: e.target.value })}
                      className={inp}
                      placeholder="IMEI/Device ID (bisa diisi manual atau Ambil IMEI)"
                    />
                  </div>
                )}
              </div>

              {isBkd && im.open && (
                <div className="rounded-xl border border-blue-200 dark:border-blue-800/50 bg-white dark:bg-slate-900/60 p-3 sm:p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      Verifikasi Captcha & Ambil IMEI
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadCaptcha(p.id as ServerProfileId)}
                      disabled={im.loading || im.busy}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${im.loading ? 'animate-spin' : ''}`}
                      />{' '}
                      Muat Ulang
                    </button>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3 items-start">
                    <div className="w-full sm:w-[220px] h-[72px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center overflow-hidden shrink-0">
                      {im.loading ? (
                        <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
                      ) : im.url ? (
                        <img
                          src={im.url}
                          alt="Captcha"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          Captcha
                        </span>
                      )}
                    </div>
                    <div className="flex-1 w-full space-y-2">
                      <label className="block text-[11px] font-bold text-slate-500">
                        Teks Captcha (otomatis, bisa dikoreksi)
                      </label>
                      <input
                        value={im.text}
                        onChange={(e) => setI(p.id, { text: e.target.value })}
                        className={inp}
                        placeholder="Masukkan teks captcha"
                      />
                      {im.info && (
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                          {im.busy || im.loading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 text-blue-500" />
                          )}
                          <span>{im.info}</span>
                        </div>
                      )}
                      {im.error && (
                        <div className="text-[11px] text-red-600 dark:text-red-400 flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>{im.error}</span>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void verifyAndFetchImei(p.id as ServerProfileId)
                        }
                        disabled={im.busy || im.loading}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold w-full sm:w-auto"
                      >
                        {im.busy ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Smartphone className="w-4 h-4" />
                        )}{' '}
                        Verifikasi & Ambil IMEI
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {err[p.id] && <Banner type="error" text={err[p.id]} />}
              {msg[p.id] && <Banner type="success" text={msg[p.id]} />}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void save(p.id as ServerProfileId)}
                  disabled={busy === p.id}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold"
                >
                  {busy === p.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}{' '}
                  Simpan
                </button>
                <button
                  type="button"
                  onClick={() => void del(p.id as ServerProfileId)}
                  disabled={busy === p.id}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-900/40 text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/20 text-xs font-bold"
                >
                  <Trash2 className="w-4 h-4" /> Hapus
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
