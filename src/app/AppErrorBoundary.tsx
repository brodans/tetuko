import React from 'react';

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: any) {
    return {
      hasError: true,
      message: String(error?.message || error || 'Terjadi kesalahan.'),
    };
  }
  componentDidCatch(error: any) {
    console.error('[AppErrorBoundary]', error);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
          <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="text-base font-bold">
              Aplikasi mengalami kendala
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 break-words">
              {this.state.message}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => window.location.reload()}
                className="px-3 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold"
              >
                Muat Ulang
              </button>
              <button
                onClick={() => {
                  try {
                    localStorage.removeItem('presensi_local_session_v1');
                    sessionStorage.clear();
                  } catch {}
                  window.location.href = window.location.pathname + '?reset=1';
                }}
                className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-sm font-semibold"
              >
                Reset &amp; Ke Login
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children as any;
  }
}
