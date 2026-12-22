export const OFFICIAL_PRINT_LOGO_PATH = '/assets/aistudio/LOGO_BKWA_4400bb36.png';
export const PRINT_LOGO_STORAGE_KEY = 'bkwa_print_logo_config_v1';
export const PRINT_LOGO_EVENT = 'bkwa-print-logo-updated';

export interface PrintLogoConfig {
  dataUrl: string | null; // null berarti memakai logo resmi bawaan
  aspectRatio: number;
  updatedAt?: string;
  updatedBy?: string;
  fileName?: string;
}

export const DEFAULT_PRINT_LOGO_CONFIG: PrintLogoConfig = {
  dataUrl: null,
  aspectRatio: 1.07,
};

export function getPrintLogoConfig(): PrintLogoConfig {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_PRINT_LOGO_CONFIG;
    const raw = localStorage.getItem(PRINT_LOGO_STORAGE_KEY);
    if (!raw) return DEFAULT_PRINT_LOGO_CONFIG;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_PRINT_LOGO_CONFIG;
    const dataUrl =
      typeof parsed.dataUrl === 'string' && parsed.dataUrl.startsWith('data:image/')
        ? parsed.dataUrl
        : null;
    const aspectRatio =
      typeof parsed.aspectRatio === 'number' && parsed.aspectRatio > 0.1 && parsed.aspectRatio < 10
        ? parsed.aspectRatio
        : 1.07;
    return {
      dataUrl,
      aspectRatio,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
      updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : undefined,
      fileName: typeof parsed.fileName === 'string' ? parsed.fileName : undefined,
    };
  } catch {
    return DEFAULT_PRINT_LOGO_CONFIG;
  }
}

export function saveLocalPrintLogoConfig(config: PrintLogoConfig): void {
  try {
    localStorage.setItem(PRINT_LOGO_STORAGE_KEY, JSON.stringify(config));
  } catch (err) {
    console.warn('Gagal menyimpan cache logo cetak lokal:', err);
  }
  try {
    window.dispatchEvent(new CustomEvent(PRINT_LOGO_EVENT, { detail: config }));
  } catch {
    // Ignore on restricted environments
  }
}

export function getActivePrintLogoSrc(): string {
  const cfg = getPrintLogoConfig();
  return cfg.dataUrl || OFFICIAL_PRINT_LOGO_PATH;
}

/**
 * Mengonversi & mengompresi file gambar (PNG/JPG/WebP) menjadi dataUrl ringan
 * (maks 512px, target < 240KB) agar aman disimpan di Cloud Firestore & dicetak PDF.
 */
export async function compressImageFileForPrintLogo(
  file: File
): Promise<{ dataUrl: string; aspectRatio: number; sizeKb: number }> {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
  if (!allowedTypes.includes(file.type.toLowerCase())) {
    throw new Error('Format file harus PNG, JPG, atau WebP.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Ukuran file maksimal 5 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Gagal membaca file gambar.'));
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('File gambar tidak valid atau rusak.'));
    el.src = rawDataUrl;
  });

  const naturalW = img.naturalWidth || 512;
  const naturalH = img.naturalHeight || 512;
  const aspectRatio = Number((naturalW / naturalH).toFixed(3));

  const tryEncode = (maxDim: number, format: 'image/png' | 'image/jpeg', quality?: number): string => {
    const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
    const w = Math.max(1, Math.round(naturalW * scale));
    const h = Math.max(1, Math.round(naturalH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Browser tidak mendukung kanvas gambar.');
    if (format === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    const out = canvas.toDataURL(format, quality);
    canvas.width = 0;
    canvas.height = 0;
    return out;
  };

  // Utamakan PNG transparan bila ukurannya ringkas (< 220KB)
  let output = tryEncode(480, 'image/png');
  if (output.length > 220_000) {
    output = tryEncode(420, 'image/jpeg', 0.88);
  }
  if (output.length > 220_000) {
    output = tryEncode(320, 'image/jpeg', 0.82);
  }
  if (output.length > 350_000) {
    throw new Error('Logo terlalu besar setelah dikompresi. Gunakan gambar lebih sederhana.');
  }

  return {
    dataUrl: output,
    aspectRatio,
    sizeKb: Math.round((output.length * 0.75) / 1024),
  };
}

/**
 * Memuat logo cetak aktif (prioritas unggahan Developer di Cloud, fallback logo bawaan BKWA)
 * ke dalam DataURL PNG agar siap disematkan ke PDF & pratinjau cetak.
 */
export function preloadDefaultPrintLogoAsset(
  onLoaded: (asset: { dataUrl: string; aspectRatio: number }) => void
): () => void {
  let cancelled = false;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (cancelled) return;
    try {
      const w = img.naturalWidth || 1000;
      const h = img.naturalHeight || 934;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/png');
        canvas.width = 0;
        canvas.height = 0;
        onLoaded({ dataUrl, aspectRatio: w / h });
      }
    } catch (err) {
      console.warn('Gagal mengonversi logo print default ke DataURL:', err);
    }
  };
  img.src = OFFICIAL_PRINT_LOGO_PATH;
  return () => {
    cancelled = true;
  };
}
