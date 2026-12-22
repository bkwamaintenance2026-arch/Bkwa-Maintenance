import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { isIOSDevice } from './displaySettings';

let workerConfigured = false;

function ensurePdfWorkerConfigured() {
  if (!workerConfigured) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    workerConfigured = true;
  }
}

export function buildJpgFilename(pdfFilename: string): string {
  const base = (pdfFilename || 'Dokumen_Laporan_Resmi').trim();
  if (/\.pdf$/i.test(base)) {
    return base.replace(/\.pdf$/i, '.jpg');
  }
  if (/\.jpe?g$/i.test(base)) {
    return base;
  }
  return `${base}.jpg`;
}

/**
 * Mengonversi seluruh halaman dari Blob URL PDF menjadi satu gambar JPG panjang (gabungan vertikal)
 * agar siap dibagikan maupun diarsipkan sebagai file .jpg.
 */
export async function exportPdfBlobUrlToMergedJpg(
  pdfBlobUrl: string,
  pdfFilename = 'Dokumen_Laporan_Resmi.pdf'
): Promise<{ filename: string; pageCount: number }> {
  if (!pdfBlobUrl) {
    throw new Error('Pratinjau PDF belum tersedia untuk dikonversi ke JPG.');
  }

  ensurePdfWorkerConfigured();

  const response = await fetch(pdfBlobUrl);
  if (!response.ok) {
    throw new Error('Gagal membaca data dokumen PDF.');
  }

  const arrayBuffer = await response.arrayBuffer();
  const data = new Uint8Array(arrayBuffer);

  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;

  try {
    const numPages = pdf.numPages;
    if (numPages < 1) {
      throw new Error('Dokumen PDF tidak memiliki halaman.');
    }

    const baseScale = 2;
    const pageGap = 10;

    // Hitung dimensi total pada baseScale agar aman dari limit kanvas browser
    const baseViewports = [];
    let rawMaxWidth = 0;
    let rawTotalHeight = 0;

    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const vp = page.getViewport({ scale: baseScale });
      baseViewports.push({ page, vp });
      if (vp.width > rawMaxWidth) rawMaxWidth = vp.width;
      rawTotalHeight += vp.height;
      if (pageNum < numPages) rawTotalHeight += pageGap;
    }

    // Batas aman kanvas lintas desktop & iOS Safari (Safari mobile memiliki limit memori kanvas lebih ketat)
    const ios = isIOSDevice();
    const MAX_CANVAS_HEIGHT = ios ? 11500 : 14000;
    const MAX_CANVAS_PIXELS = ios ? 15_000_000 : 22_000_000;

    const rawPixels = rawMaxWidth * rawTotalHeight;
    const heightRatio = rawTotalHeight > MAX_CANVAS_HEIGHT ? MAX_CANVAS_HEIGHT / rawTotalHeight : 1;
    const pixelRatio = rawPixels > MAX_CANVAS_PIXELS ? Math.sqrt(MAX_CANVAS_PIXELS / rawPixels) : 1;
    const scaleDown = Math.min(1, heightRatio, pixelRatio);
    const effectiveScale = Math.max(0.75, baseScale * scaleDown);
    const effectiveGap = Math.max(4, Math.round(pageGap * scaleDown));

    // Recompute exact final canvas dimensions
    const renderedPages: { canvas: HTMLCanvasElement; width: number; height: number }[] = [];
    let finalWidth = 0;
    let finalHeight = 0;

    for (let i = 0; i < baseViewports.length; i++) {
      const { page } = baseViewports[i];
      const viewport = page.getViewport({ scale: effectiveScale });
      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = Math.max(1, Math.floor(viewport.width));
      pageCanvas.height = Math.max(1, Math.floor(viewport.height));

      const pageCtx = pageCanvas.getContext('2d');
      if (!pageCtx) {
        throw new Error('Browser tidak mendukung kanvas 2D untuk ekspor JPG.');
      }

      pageCtx.fillStyle = '#ffffff';
      pageCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);

      await page.render({
        canvasContext: pageCtx,
        canvas: pageCanvas,
        viewport,
      }).promise;

      renderedPages.push({
        canvas: pageCanvas,
        width: pageCanvas.width,
        height: pageCanvas.height,
      });

      if (pageCanvas.width > finalWidth) finalWidth = pageCanvas.width;
      finalHeight += pageCanvas.height;
      if (i < baseViewports.length - 1) finalHeight += effectiveGap;
    }

    const masterCanvas = document.createElement('canvas');
    masterCanvas.width = Math.max(1, finalWidth);
    masterCanvas.height = Math.max(1, finalHeight);

    const masterCtx = masterCanvas.getContext('2d');
    if (!masterCtx) {
      throw new Error('Gagal membuat kanvas gabungan untuk file JPG.');
    }

    masterCtx.fillStyle = '#ffffff';
    masterCtx.fillRect(0, 0, masterCanvas.width, masterCanvas.height);

    let yOffset = 0;
    for (let i = 0; i < renderedPages.length; i++) {
      const item = renderedPages[i];
      const xOffset = Math.floor((masterCanvas.width - item.width) / 2);
      masterCtx.drawImage(item.canvas, xOffset, yOffset);
      yOffset += item.height;

      if (i < renderedPages.length - 1) {
        // Pemisah tipis antar halaman agar batas halaman tetap rapi
        masterCtx.fillStyle = '#e2e8f0';
        masterCtx.fillRect(0, yOffset, masterCanvas.width, effectiveGap);
        masterCtx.fillStyle = '#cbd5e1';
        masterCtx.fillRect(0, yOffset + Math.floor(effectiveGap / 2), masterCanvas.width, 1);
        yOffset += effectiveGap;
      }

      // Bebaskan memori kanvas halaman sementara
      item.canvas.width = 0;
      item.canvas.height = 0;
    }

    const jpgBlob = await new Promise<Blob>((resolve, reject) => {
      masterCanvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Gagal menghasilkan gambar JPG dari dokumen.'));
        },
        'image/jpeg',
        0.92
      );
    });

    masterCanvas.width = 0;
    masterCanvas.height = 0;

    const jpgFilename = buildJpgFilename(pdfFilename);
    const jpgUrl = URL.createObjectURL(jpgBlob);
    const link = document.createElement('a');
    link.href = jpgUrl;
    link.download = jpgFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(jpgUrl), 1500);

    return { filename: jpgFilename, pageCount: numPages };
  } finally {
    await loadingTask.destroy();
  }
}

export interface GeneratedPdfLike {
  blobUrl: string;
  filename: string;
  download?: () => void;
}

/**
 * Helper 1-klik dari hasil generator jsPDF ({ blobUrl, filename }) langsung ke file JPG gabungan,
 * sekaligus membersihkan Blob URL sementara setelah konversi selesai.
 */
export async function exportGeneratedPdfToJpg(
  generated: GeneratedPdfLike
): Promise<{ filename: string; pageCount: number }> {
  try {
    return await exportPdfBlobUrlToMergedJpg(generated.blobUrl, generated.filename);
  } finally {
    if (generated.blobUrl && generated.blobUrl.startsWith('blob:')) {
      setTimeout(() => URL.revokeObjectURL(generated.blobUrl), 2500);
    }
  }
}

/**
 * Helper mengunduh PDF dari hasil generator jsPDF dan membersihkan Blob URL sementara.
 */
export function downloadGeneratedPdf(generated: GeneratedPdfLike): void {
  if (typeof generated.download === 'function') {
    generated.download();
  } else if (generated.blobUrl) {
    const link = document.createElement('a');
    link.href = generated.blobUrl;
    link.download = generated.filename || 'Dokumen_Laporan_Resmi.pdf';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
  if (generated.blobUrl && generated.blobUrl.startsWith('blob:')) {
    setTimeout(() => URL.revokeObjectURL(generated.blobUrl), 2500);
  }
}

