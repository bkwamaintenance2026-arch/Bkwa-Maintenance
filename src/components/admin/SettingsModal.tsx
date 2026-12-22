import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Sun,
  Moon,
  Smartphone,
  Tablet,
  Monitor,
  Sparkles,
  Image as ImageIcon,
  Upload,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Lock,
  Loader2,
  Share2,
  Sliders,
} from 'lucide-react';
import { UserAccount } from '../../types';
import { isDeveloper } from '../../utils/storage';
import {
  AppThemeMode,
  DeviceDisplayMode,
  DisplaySettings,
  detectDeviceSummary,
  getDisplaySettings,
  isStandalonePwa,
  resolveEffectiveDeviceMode,
  saveDisplaySettings,
} from '../../utils/displaySettings';
import {
  OFFICIAL_PRINT_LOGO_PATH,
  PRINT_LOGO_EVENT,
  PrintLogoConfig,
  compressImageFileForPrintLogo,
  getPrintLogoConfig,
  saveLocalPrintLogoConfig,
} from '../../utils/printLogo';
import { syncItemToFirestore } from '../../services/firestoreSync';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount;
}

type SettingsTab = 'theme' | 'device' | 'logo';

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  currentUser,
}) => {
  const isDev = isDeveloper(currentUser);
  const [activeTab, setActiveTab] = useState<SettingsTab>('theme');
  const [settings, setSettings] = useState<DisplaySettings>(() => getDisplaySettings());
  const [printLogo, setPrintLogo] = useState<PrintLogoConfig>(() => getPrintLogoConfig());
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const deviceSummary = detectDeviceSummary();
  const effectiveMode = resolveEffectiveDeviceMode(settings.deviceMode);
  const isInstalled = isStandalonePwa();

  useEffect(() => {
    if (!isOpen) return;
    setSettings(getDisplaySettings());
    setPrintLogo(getPrintLogoConfig());
    setFeedback(null);
  }, [isOpen]);

  useEffect(() => {
    const handleLogoUpdated = () => {
      setPrintLogo(getPrintLogoConfig());
    };
    window.addEventListener(PRINT_LOGO_EVENT, handleLogoUpdated);
    return () => window.removeEventListener(PRINT_LOGO_EVENT, handleLogoUpdated);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSelectTheme = (theme: AppThemeMode) => {
    const next: DisplaySettings = { ...settings, theme };
    setSettings(next);
    saveDisplaySettings(next);
    setFeedback({
      type: 'success',
      message:
        theme === 'day'
          ? 'Tema Day (Terang) aktif dan tersimpan di perangkat ini.'
          : 'Tema Night (Gelap) aktif dan tersimpan di perangkat ini.',
    });
  };

  const handleSelectDeviceMode = (deviceMode: DeviceDisplayMode) => {
    const next: DisplaySettings = { ...settings, deviceMode };
    setSettings(next);
    const resolved = saveDisplaySettings(next);
    const labelMap: Record<DeviceDisplayMode, string> = {
      auto: `Otomatis (${resolved === 'mobile-lite' ? 'HP Ringan' : resolved === 'tablet' ? 'Tablet' : 'Desktop'})`,
      'mobile-lite': 'HP Ringan (Anti-blur & Hemat Memori)',
      tablet: 'Tablet (Target Sentuh Lega)',
      desktop: 'Desktop (Tampilan Penuh)',
    };
    setFeedback({
      type: 'success',
      message: `Mode perangkat diatur ke ${labelMap[deviceMode]}.`,
    });
  };

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isDev) return;

    setIsUploadingLogo(true);
    setFeedback(null);
    try {
      const compressed = await compressImageFileForPrintLogo(file);
      const nextConfig: PrintLogoConfig = {
        dataUrl: compressed.dataUrl,
        aspectRatio: compressed.aspectRatio,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser.fullName || currentUser.username || 'Developer',
        fileName: file.name,
      };
      saveLocalPrintLogoConfig(nextConfig);
      setPrintLogo(nextConfig);
      await syncItemToFirestore('settings', 'print_logo_config', nextConfig);
      setFeedback({
        type: 'success',
        message: `Logo cetak berhasil diperbarui (${compressed.sizeKb} KB) dan disinkronkan ke seluruh perangkat.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal mengunggah logo cetak.',
      });
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleResetLogo = async () => {
    if (!isDev) return;
    setIsUploadingLogo(true);
    setFeedback(null);
    try {
      const resetConfig: PrintLogoConfig = {
        dataUrl: null,
        aspectRatio: 1.07,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser.fullName || currentUser.username || 'Developer',
        fileName: 'LOGO_BKWA_DEFAULT.png',
      };
      saveLocalPrintLogoConfig(resetConfig);
      setPrintLogo(resetConfig);
      await syncItemToFirestore('settings', 'print_logo_config', resetConfig);
      setFeedback({
        type: 'success',
        message: 'Logo cetak dikembalikan ke logo resmi bawaan PT BKWA.',
      });
    } catch {
      setFeedback({
        type: 'error',
        message: 'Logo lokal direset, tetapi gagal menyinkronkan ke Cloud.',
      });
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const activeLogoPreviewSrc = printLogo.dataUrl || OFFICIAL_PRINT_LOGO_PATH;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan Tampilan & Perangkat"
    >
      <div className="absolute inset-0" onClick={onClose} />

      <div className="relative z-10 w-full sm:max-w-2xl bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 border-t sm:border border-stone-200 dark:border-stone-800 rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden pb-safe">
        {/* Mobile grab indicator */}
        <div className="sm:hidden w-10 h-1.5 bg-stone-300 dark:bg-stone-700 rounded-full mx-auto mt-2.5 shrink-0" />

        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              <Sliders className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">
                Pengaturan Tampilan &amp; Cetak
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
                Tema Day/Night · Mode perangkat · Logo cetak dokumen
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 border border-stone-200 dark:border-stone-700 transition shrink-0"
            aria-label="Tutup Pengaturan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="px-5 pt-3.5 pb-2 shrink-0">
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-stone-100 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setActiveTab('theme');
                setFeedback(null);
              }}
              className={`min-h-[40px] flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                activeTab === 'theme'
                  ? 'bg-amber-500 text-stone-950 shadow-sm'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              {settings.theme === 'day' ? <Sun className="w-3.5 h-3.5 shrink-0" /> : <Moon className="w-3.5 h-3.5 shrink-0" />}
              <span>Tema</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('device');
                setFeedback(null);
              }}
              className={`min-h-[40px] flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                activeTab === 'device'
                  ? 'bg-amber-500 text-stone-950 shadow-sm'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span>Device</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('logo');
                setFeedback(null);
              }}
              className={`min-h-[40px] flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                activeTab === 'logo'
                  ? 'bg-amber-500 text-stone-950 shadow-sm'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5 shrink-0" />
              <span>Logo Cetak</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {feedback && (
            <div
              className={`flex items-start gap-2.5 p-3 rounded-xl text-xs font-medium border ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
                  : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          {/* TAB 1: TEMA DAY / NIGHT */}
          {activeTab === 'theme' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <h3 className="text-sm font-bold">Pilih Tema Tampilan</h3>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Disimpan lokal khusus pada perangkat ini. Hasil cetak dokumen tetap menggunakan kertas putih bersih.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleSelectTheme('day')}
                  className={`text-left p-4 rounded-2xl border transition min-h-[112px] flex flex-col justify-between ${
                    settings.theme === 'day'
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/10 ring-2 ring-amber-500/30'
                      : 'border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 hover:border-amber-400'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-white border border-stone-200 flex items-center justify-center text-amber-500 shadow-sm">
                      <Sun className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                      {settings.theme === 'day' ? 'Aktif' : 'Pilih'}
                    </span>
                  </div>
                  <div className="mt-3">
                    <p className="text-sm font-bold">Day Mode (Terang)</p>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                      Kontras tinggi untuk pemakaian siang hari di luar ruangan.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectTheme('night')}
                  className={`text-left p-4 rounded-2xl border transition min-h-[112px] flex flex-col justify-between ${
                    settings.theme === 'night'
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/10 ring-2 ring-amber-500/30'
                      : 'border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 hover:border-amber-400'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-stone-900 border border-stone-700 flex items-center justify-center text-amber-400 shadow-sm">
                      <Moon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                      {settings.theme === 'night' ? 'Aktif' : 'Pilih'}
                    </span>
                  </div>
                  <div className="mt-3">
                    <p className="text-sm font-bold">Night Mode (Gelap)</p>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                      Nyaman di mata untuk ruang kerja redup dan shift malam.
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: MODE PERANGKAT */}
          {activeTab === 'device' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-stone-100 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="text-stone-500 dark:text-stone-400 block">Perangkat Terdeteksi</span>
                  <span className="font-bold">{deviceSummary.label}</span>
                </div>
                <div className="text-right">
                  <span className="text-stone-500 dark:text-stone-400 block">Mode Aktif</span>
                  <span className="font-bold text-amber-600 dark:text-amber-400">
                    {effectiveMode === 'mobile-lite' ? 'HP Ringan' : effectiveMode === 'tablet' ? 'Tablet' : 'Desktop'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    id: 'auto' as DeviceDisplayMode,
                    title: 'Otomatis',
                    desc: 'Menyesuaikan layar & tipe perangkat secara otomatis.',
                    icon: Sparkles,
                  },
                  {
                    id: 'mobile-lite' as DeviceDisplayMode,
                    title: 'HP Ringan',
                    desc: 'Matikan blur berat & animasi agar lancar di iPhone & Android.',
                    icon: Smartphone,
                  },
                  {
                    id: 'tablet' as DeviceDisplayMode,
                    title: 'Tablet',
                    desc: 'Ukuran tombol & jarak sentuh lega untuk iPad & Tab.',
                    icon: Tablet,
                  },
                  {
                    id: 'desktop' as DeviceDisplayMode,
                    title: 'Desktop',
                    desc: 'Efek visual penuh & tata letak lebar untuk PC/Laptop.',
                    icon: Monitor,
                  },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = settings.deviceMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectDeviceMode(opt.id)}
                      className={`text-left p-4 rounded-2xl border transition min-h-[104px] flex flex-col justify-between ${
                        active
                          ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/10 ring-2 ring-amber-500/30'
                          : 'border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 hover:border-amber-400'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <Icon className={`w-5 h-5 ${active ? 'text-amber-600 dark:text-amber-400' : 'text-stone-500 dark:text-stone-400'}`} />
                        <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                          {active ? 'Dipilih' : 'Pilih'}
                        </span>
                      </div>
                      <div className="mt-2.5">
                        <p className="text-sm font-bold">{opt.title}</p>
                        <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-snug">
                          {opt.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {!isInstalled && deviceSummary.isIOS && (
                <div className="p-3.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/70 text-xs text-sky-900 dark:text-sky-200 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold">
                    <Share2 className="w-4 h-4 shrink-0 text-sky-600 dark:text-sky-400" />
                    <span>Tips Pasang di Layar Utama iPhone</span>
                  </div>
                  <p className="leading-relaxed opacity-90">
                    Ketuk ikon <strong>Bagikan (Share)</strong> di bilah bawah Safari, lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong> agar tampil penuh seperti aplikasi.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: LOGO CETAK DOKUMEN (UPLOAD KHUSUS DEVELOPER) */}
          {activeTab === 'logo' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <h3 className="text-sm font-bold">Logo Resmi Cetak Dokumen</h3>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Digunakan pada kop surat pratinjau cetak &amp; unduhan PDF. Perubahan otomatis disinkronkan ke seluruh perangkat.
                </p>
              </div>

              {/* Pratinjau di atas kertas putih */}
              <div className="p-5 rounded-2xl bg-white border border-stone-300 shadow-sm flex flex-col sm:flex-row items-center gap-4 text-stone-900">
                <div className="w-24 h-24 rounded-xl border border-stone-200 bg-white flex items-center justify-center p-2 shrink-0 overflow-hidden">
                  <img
                    src={activeLogoPreviewSrc}
                    alt="Pratinjau Logo Cetak Resmi"
                    referrerPolicy="no-referrer"
                    className="max-w-full max-h-full object-contain select-none"
                  />
                </div>
                <div className="text-center sm:text-left space-y-1 min-w-0 flex-1">
                  <p className="text-xs font-bold uppercase tracking-wide text-stone-900">
                    Pratinjau Kop Surat Dokumen
                  </p>
                  <p className="text-sm font-black text-stone-950 font-mono">
                    PT. BATU KALI WELANG AMPUH
                  </p>
                  <p className="text-xs text-stone-600">
                    Status:{' '}
                    <strong>{printLogo.dataUrl ? 'Logo Kustom Developer' : 'Logo Bawaan Sistem'}</strong>
                    {printLogo.fileName && printLogo.dataUrl ? ` · ${printLogo.fileName}` : ''}
                  </p>
                  {printLogo.updatedBy && printLogo.dataUrl && (
                    <p className="text-[11px] text-stone-500">
                      Diperbarui oleh {printLogo.updatedBy}
                    </p>
                  )}
                </div>
              </div>

              {isDev ? (
                <div className="space-y-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleLogoFileChange}
                    className="hidden"
                  />

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={isUploadingLogo}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[44px] flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-stone-950 transition disabled:opacity-60 whitespace-nowrap"
                    >
                      {isUploadingLogo ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                      <span>{isUploadingLogo ? 'Memproses...' : 'Upload Logo Baru'}</span>
                    </button>

                    {printLogo.dataUrl && (
                      <button
                        type="button"
                        disabled={isUploadingLogo}
                        onClick={handleResetLogo}
                        className="min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-stone-300 dark:border-stone-700 transition disabled:opacity-60 whitespace-nowrap"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Kembalikan Default</span>
                      </button>
                    )}
                  </div>

                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    Format didukung: PNG, JPG, atau WebP (maks. 5 MB). Gambar otomatis dikompresi agar ringan dimuat di iPhone &amp; Android.
                  </p>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-stone-100 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 flex items-start gap-2.5 text-xs text-stone-600 dark:text-stone-400">
                  <Lock className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <span>
                    Perubahan dan unggahan logo cetak dokumen hanya dapat dilakukan oleh akun <strong>Developer</strong>.
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/80 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 rounded-xl text-xs font-bold bg-stone-900 hover:bg-stone-800 text-white dark:bg-stone-100 dark:hover:bg-white dark:text-stone-950 transition"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};
