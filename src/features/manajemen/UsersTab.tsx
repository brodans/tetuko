import { useEffect, useState } from 'react';
import {
  DEFAULT_USER_APP_PERMISSIONS,
  createAppUser,
  deleteAppUser,
  fetchAllAppUsers,
  normalizeAppPermissions,
  type AppUserPermissions,
  type AppUserSafe,
  updateAppUser,
} from '../../lib/appUserManager';
import { Banner, Toggle, deepClone } from './bagian';
import {
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import { type ServerProfileId } from '../../lib/serverProfiles';
import { ProfileMenuEditor } from './ProfileMenuEditor';

export function UsersTab() {
  const [users, setUsers] = useState<AppUserSafe[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [mode, setMode] = useState<'idle' | 'create' | 'edit'>('idle');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showPass, setShowPass] = useState(false);
  const [form, setForm] = useState({
    username: '',
    password: '',
    confirm: '',
    permissions: deepClone(DEFAULT_USER_APP_PERMISSIONS) as AppUserPermissions,
  });
  const [confirmDel, setConfirmDel] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setErr('');
    try {
      setUsers(await fetchAllAppUsers());
    } catch (e: any) {
      setErr(e?.message || 'Gagal memuat pengguna.');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []);

  const reset = () => {
    setMode('idle');
    setEditingId(null);
    setShowPass(false);
    setForm({
      username: '',
      password: '',
      confirm: '',
      permissions: deepClone(DEFAULT_USER_APP_PERMISSIONS),
    });
  };
  const beginEdit = (u: AppUserSafe) => {
    setMode('edit');
    setEditingId(u.id);
    setMsg('');
    setErr('');
    setForm({
      username: u.username,
      password: '',
      confirm: '',
      permissions: deepClone(normalizeAppPermissions(u.permissions as any)),
    });
  };
  const save = async () => {
    setErr('');
    setMsg('');
    if (!form.username.trim()) return setErr('Username wajib diisi.');
    if (!/^[a-z0-9_.-]+$/i.test(form.username))
      return setErr('Username hanya huruf, angka, _ . -');
    if (mode === 'create' && !form.password)
      return setErr('Password wajib diisi.');
    if (form.password && form.password.length < 4)
      return setErr('Password minimal 4 karakter.');
    if ((mode === 'create' || form.password) && form.password !== form.confirm)
      return setErr('Konfirmasi password tidak cocok.');
    if (!form.permissions.profiles.jatim && !form.permissions.profiles.madiun)
      return setErr('Pilih minimal satu server (Jatim/Madiun).');
    setSaving(true);
    try {
      if (mode === 'create') {
        await createAppUser(form.username, form.password, form.permissions);
        setMsg('Pengguna berhasil dibuat.');
      } else if (editingId) {
        await updateAppUser(editingId, {
          username: form.username,
          password: form.password || undefined,
          permissions: form.permissions,
        });
        setMsg('Pengguna berhasil diperbarui.');
      }
      reset();
      await load();
    } catch (e: any) {
      setErr(e?.message || 'Gagal menyimpan.');
    } finally {
      setSaving(false);
    }
  };
  const remove = async (id: string) => {
    setSaving(true);
    setErr('');
    try {
      await deleteAppUser(id);
      setConfirmDel(null);
      setMsg('Pengguna dihapus.');
      await load();
    } catch (e: any) {
      setErr(e?.message || 'Gagal menghapus.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-500" /> Akun Pengguna (User)
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Atur akses server Jatim/Madiun, menu, dan kredensial server per
            akun.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
            />{' '}
            Muat
          </button>
          {mode === 'idle' && (
            <button
              type="button"
              onClick={() => {
                setMode('create');
                setErr('');
                setMsg('');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah User
            </button>
          )}
        </div>
      </div>
      {err && <Banner type="error" text={err} />}
      {msg && <Banner type="success" text={msg} />}

      {mode !== 'idle' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {mode === 'create' ? 'Tambah Pengguna' : 'Edit Pengguna'}
            </div>
            <button
              type="button"
              onClick={reset}
              className="text-xs font-semibold text-slate-500 hover:text-slate-700"
            >
              Batal
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Username
              </label>
              <input
                value={form.username}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    username: e.target.value.toLowerCase().replace(/\s/g, ''),
                  }))
                }
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-slate-100 outline-none focus:border-blue-400"
                placeholder="username"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                {mode === 'edit' ? 'Password Baru (opsional)' : 'Password'}
              </label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, password: e.target.value }))
                  }
                  className="w-full px-3 pr-10 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-slate-100 outline-none focus:border-blue-400"
                  placeholder={
                    mode === 'edit' ? 'Kosongkan jika tidak diubah' : 'Password'
                  }
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                >
                  {showPass ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
            {(mode === 'create' || form.password) && (
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Konfirmasi Password
                </label>
                <input
                  type={showPass ? 'text' : 'password'}
                  value={form.confirm}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, confirm: e.target.value }))
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-slate-100 outline-none focus:border-blue-400"
                  placeholder="Ulangi password"
                />
              </div>
            )}
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-white dark:bg-slate-800/60">
              <div>
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Izinkan user ubah kredensial server sendiri
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Jika nonaktif, user hanya bisa memakai kredensial yang
                  ditetapkan admin.
                </div>
              </div>
              <Toggle
                checked={form.permissions.allowEditServerCreds !== false}
                onChange={(v) =>
                  setForm((f) => ({
                    ...f,
                    permissions: { ...f.permissions, allowEditServerCreds: v },
                  }))
                }
              />
            </div>
            <div className="text-[11px] font-bold text-slate-500">
              Akses Server & Menu
            </div>
            <div className="space-y-3">
              {(['jatim', 'madiun'] as ServerProfileId[]).map((pid) => (
                <ProfileMenuEditor
                  key={pid}
                  profileId={pid}
                  perms={form.permissions}
                  onChange={(p) => setForm((f) => ({ ...f, permissions: p }))}
                />
              ))}
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}{' '}
              Simpan
            </button>
            <button
              type="button"
              onClick={reset}
              className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Memuat pengguna...
        </div>
      ) : users.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/30 py-8 px-4 text-center">
          <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Belum ada akun user
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Klik “Tambah User” untuk membuat akun, lalu atur akses Jatim/Madiun
            dan langganannya.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {users.map((u) => {
            const activeProfiles = (
              ['jatim', 'madiun'] as ServerProfileId[]
            ).filter((p) => (u.permissions as any)?.profiles?.[p]);
            return (
              <div
                key={u.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/40 flex items-center justify-center shrink-0">
                        <span className="text-xs font-black text-blue-700 dark:text-blue-300">
                          {String(u.username || '?')
                            .slice(0, 2)
                            .toUpperCase()}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                          @{u.username}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Role: user
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {activeProfiles.length > 0 ? (
                        activeProfiles.map((p) => (
                          <span
                            key={p}
                            className="px-2 py-1 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/40 text-[11px] font-bold uppercase"
                          >
                            {p}
                          </span>
                        ))
                      ) : (
                        <span className="px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40 text-[11px] font-bold">
                          Tanpa akses server
                        </span>
                      )}
                      <span
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold border ${(u.permissions as any)?.allowEditServerCreds === false ? 'bg-slate-50 dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-700' : 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/40'}`}
                      >
                        {(u.permissions as any)?.allowEditServerCreds === false
                          ? 'Kredensial dikunci'
                          : 'Kredensial boleh diubah'}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-2">
                  {!(mode === 'edit' && editingId === u.id) ? (
                    <button
                      type="button"
                      onClick={() => beginEdit(u)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-blue-200 dark:border-blue-800/50 bg-blue-50 dark:bg-blue-950/20 text-blue-700 dark:text-blue-300 text-xs font-bold hover:bg-blue-100 dark:hover:bg-blue-900/30"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Atur Akses
                    </button>
                  ) : (
                    <span className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold">
                      Sedang diedit...
                    </span>
                  )}
                  <div className="ml-auto">
                    {confirmDel === u.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void remove(u.id)}
                          className="px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold"
                        >
                          Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDel(null)}
                          className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDel(u.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/20 text-rose-700 dark:text-rose-300 text-xs font-bold hover:bg-rose-100 dark:hover:bg-rose-900/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Hapus
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
