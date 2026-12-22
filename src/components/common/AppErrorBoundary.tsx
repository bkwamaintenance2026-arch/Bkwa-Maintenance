import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Trash2 } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends Component<Props, State> {
  declare props: Props;
  declare setState: (state: Partial<State>) => void;

  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'Terjadi kendala saat menampilkan halaman.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    try {
      console.error('AppErrorBoundary caught error:', error, info?.componentStack);
    } catch {
      // Ignore logging failure on restricted browsers
    }
  }

  private handleReload = () => {
    try {
      window.location.reload();
    } catch {
      this.setState({ hasError: false, errorMessage: '' });
    }
  };

  private handleResetCacheAndReload = () => {
    try {
      // Bersihkan preferensi tampilan lokal yang berpotensi rusak tanpa menghapus data akun Cloud
      localStorage.removeItem('bkwa_display_settings_v1');
      localStorage.removeItem('bkwa_print_logo_config_v1');
      localStorage.removeItem('bkwa_company_custom_logo');
      sessionStorage.clear();
    } catch {
      // Abaikan jika browser membatasi akses storage (mis. Private Browsing iOS)
    }
    this.handleReload();
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen min-h-dvh w-full bg-stone-950 text-stone-100 flex items-center justify-center p-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="w-full max-w-md bg-stone-900 border border-stone-700 rounded-2xl p-6 shadow-2xl space-y-5 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="space-y-1.5">
              <h1 className="text-lg font-bold text-stone-100">
                Halaman Mengalami Kendala Tampilan
              </h1>
              <p className="text-sm text-stone-400 leading-relaxed">
                Sistem menahan error agar layar tidak blank. Silakan muat ulang halaman atau reset pengaturan tampilan lokal.
              </p>
            </div>

            {this.state.errorMessage && (
              <div className="text-left text-xs font-mono text-amber-300/90 bg-stone-950 border border-stone-800 rounded-xl p-3 break-words max-h-28 overflow-y-auto">
                {this.state.errorMessage}
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-amber-500 hover:bg-amber-400 text-stone-950 transition"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Muat Ulang Halaman</span>
              </button>
              <button
                type="button"
                onClick={this.handleResetCacheAndReload}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 transition"
              >
                <Trash2 className="w-4 h-4 text-rose-400" />
                <span>Reset Pengaturan Lokal &amp; Muat Ulang</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
