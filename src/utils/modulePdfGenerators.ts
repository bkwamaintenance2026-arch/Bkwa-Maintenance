import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AssetUnit,
  BreakdownPartJasaItem,
  BreakdownRecord,
  BreakdownUpdateEntry,
  CatatanHarianManpowerRecord,
  FleetSettingRecord,
  NonUnitPurchaseRequest,
  P2HRecord,
  PartSupplyItemTracking,
  SupplyFulfillmentStatus,
  UserAccount,
} from '../types';
import { EmployeeAnnualPerformance } from './holidayAndPerformance';
import {
  BottleneckUpdateRecordRef,
  BreakdownWithComputed,
  MaintenanceAnalyticsResult,
} from './maintenanceAnalytics';
import { GeneratedPDFResult } from './pdfGenerator';

const PRIMARY_AMBER: [number, number, number] = [180, 83, 9];
const DARK_SLATE: [number, number, number] = [30, 41, 59];
const MUTED_GRAY: [number, number, number] = [100, 116, 139];

function finalizePdf(doc: jsPDF, filename: string, footerLabel: string): GeneratedPDFResult {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.line(14, pageHeight - 10, pageWidth - 14, pageHeight - 10);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...MUTED_GRAY);
    doc.text(
      `PT BATU KALI WELANG AMPUH (ETIKA09) • ${footerLabel} • Halaman ${i} dari ${totalPages}`,
      pageWidth / 2,
      pageHeight - 6,
      { align: 'center' }
    );
  }

  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const download = () => doc.save(filename);
  return { doc, blob, blobUrl, filename, download };
}

function drawThreeSignatories(
  doc: jsPDF,
  startY: number,
  cols: [
    { title: string; name: string; role: string },
    { title: string; name: string; role: string },
    { title: string; name: string; role: string }
  ]
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const usable = pageWidth - 28;
  const colW = usable / 3;

  cols.forEach((col, idx) => {
    const cx = 14 + colW * idx + colW / 2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...DARK_SLATE);
    doc.text(col.title, cx, startY, { align: 'center' });

    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED_GRAY);
    doc.text(col.role, cx, startY + 4, { align: 'center' });

    doc.setDrawColor(100, 116, 139);
    doc.line(cx - 24, startY + 20, cx + 24, startY + 20);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...DARK_SLATE);
    doc.text(col.name, cx, startY + 24.5, { align: 'center' });
  });
}

// ============================================================================
// 1. MODUL 1: ExportModal Daftar Asset Unit
// ============================================================================
export function generateModul1ExportModalPDF({
  units,
  currentUser,
}: {
  units: AssetUnit[];
  currentUser: UserAccount;
}): GeneratedPDFResult {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
  const dateStr = new Date().toISOString().split('T')[0];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED_GRAY);
  doc.text('MINING, QUARRY STONE CRUSHER & HEAVY EQUIPMENT MAINTENANCE', 14, 12);
  doc.setTextColor(190, 18, 60);
  doc.text('DOKUMEN REGISTER ASSET', 283, 12, { align: 'right' });

  doc.setFontSize(15.5);
  doc.setTextColor(...PRIMARY_AMBER);
  doc.text('PT BATU KALI WELANG AMPUH (ETIKA09)', 148.5, 18.5, { align: 'center' });

  doc.setFontSize(11);
  doc.setTextColor(...DARK_SLATE);
  doc.text('LAPORAN REGISTRASI ASSET FLEET ALAT BERAT', 148.5, 24, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED_GRAY);
  doc.text(
    `Dicetak Oleh: ${currentUser.fullName || currentUser.username} (${currentUser.role})   |   Total Armada: ${units.length} Unit   |   Tanggal: ${nowStr}`,
    148.5,
    29,
    { align: 'center' }
  );
  doc.setDrawColor(203, 213, 225);
  doc.line(14, 32, 283, 32);

  const rows = units.map((u: any, i) => [
    String(i + 1),
    u.cnNew || u.kodeUnit || '-',
    u.namaAlat || u.namaUnit || '-',
    u.jenis || u.kategori || '-',
    u.brandMerk || u.merkModel || '-',
    u.snUnit || u.noSeriRangka || '-',
    u.status || u.statusOperasional || '-',
    u.loc || u.lokasiKerja || '-',
    u.operatorName || u.picOperator || '-',
  ]);

  autoTable(doc, {
    startY: 36,
    head: [['No', 'Kode / CN New', 'Nama Alat', 'Jenis / Kategori', 'Merk / Model', 'SN Unit', 'Status', 'Lokasi', 'Operator / PIC']],
    body: rows,
    theme: 'grid',
    headStyles: { fillColor: DARK_SLATE, textColor: [255, 255, 255], fontSize: 7.5, halign: 'center' },
    bodyStyles: { fontSize: 7.2, textColor: DARK_SLATE, cellPadding: 1.8 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { fontStyle: 'bold', textColor: PRIMARY_AMBER, cellWidth: 26 },
      2: { fontStyle: 'bold', cellWidth: 42 },
      6: { halign: 'center', fontStyle: 'bold', cellWidth: 28 },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  let finalY = (doc as any).lastAutoTable?.finalY || 140;
  if (finalY > 158) {
    doc.addPage();
    finalY = 22;
  } else {
    finalY += 10;
  }

  drawThreeSignatories(doc, finalY, [
    {
      title: 'Petugas Input / Admin Lapangan:',
      name: currentUser.fullName || currentUser.username,
      role: 'PT Batu Kali Welang Ampuh',
    },
    {
      title: 'Diperiksa Oleh:',
      name: 'Staff Administrasi Workshop',
      role: 'Administrasi',
    },
    {
      title: 'Kepala Mekanik / Penanggung Jawab:',
      name: 'Dodik Mariyadi',
      role: 'Kabag Workshop PT BKWA',
    },
  ]);

  return finalizePdf(doc, `Laporan_Asset_Unit_PT_BKWA_${dateStr}.pdf`, 'Daftar Asset Fleet Alat Berat');
}

// ============================================================================
// 2. MODUL 2: Surat Perintah Lembur (CatatanHarianManpowerSubView)
// ============================================================================
export function generateSuratPerintahLemburPDF({
  selectedDate,
  formattedDate,
  items,
  lemburCount,
  totalLemburHoursDecimal,
  totalHoursDecimal,
  documentTitle = 'SURAT PERINTAH LEMBUR',
  filterLabel = 'Semua Status',
  periodLabel,
  isOvertimeOnly = true,
  signatories,
  defaultAdminName,
  kabagWorkshopName,
  calculateDuration,
  logoDataUrl,
  logoAspectRatio = 1.07,
}: {
  selectedDate: string;
  formattedDate: string;
  items: CatatanHarianManpowerRecord[];
  lemburCount: number;
  totalLemburHoursDecimal: number | string;
  totalHoursDecimal?: number | string;
  documentTitle?: string;
  filterLabel?: string;
  periodLabel?: string;
  isOvertimeOnly?: boolean;
  signatories: {
    pembuatName?: string;
    pembuatJabatan?: string;
    diperiksaName?: string;
    diperiksaJabatan?: string;
    menyetujuiName?: string;
    menyetujuiJabatan?: string;
  };
  defaultAdminName: string;
  kabagWorkshopName: string;
  calculateDuration: (start?: string, stop?: string, ist?: string) => { formatted: string };
  logoDataUrl?: string | null;
  logoAspectRatio?: number;
}): GeneratedPDFResult {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
  const effectivePeriod = periodLabel || selectedDate;
  const effectiveHours = totalHoursDecimal ?? totalLemburHoursDecimal;

  // Kop Surat Resmi Monokrom (serasi dengan logo hitam-putih BKWA-ET atau logo unggahan Developer)
  if (logoDataUrl) {
    try {
      const logoH = 16.5;
      const logoW = Math.min(26, Math.max(12, logoH * (logoAspectRatio || 1.07)));
      const imgFormat = logoDataUrl.startsWith('data:image/jpeg') || logoDataUrl.startsWith('data:image/jpg')
        ? 'JPEG'
        : logoDataUrl.startsWith('data:image/webp')
        ? 'WEBP'
        : 'PNG';
      doc.addImage(logoDataUrl, imgFormat, 14, 7.5, logoW, logoH, undefined, 'FAST');
    } catch (err) {
      console.warn('Gagal menyisipkan logo resmi pada PDF lembur:', err);
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(17, 24, 39);
  doc.text('PT. BATU KALI WELANG AMPUH (ETIKA09)', 148.5, 13.5, { align: 'center' });

  doc.setFontSize(11);
  doc.setTextColor(17, 24, 39);
  doc.text(documentTitle, 148.5, 19.2, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `DIVISI OPERATION & WORKSHOP — QUARRY PURWOSARI, PASURUAN  •  Tanggal: ${formattedDate} (${effectivePeriod})  •  Filter: ${filterLabel}  •  Dicetak: ${nowStr}`,
    148.5,
    24.2,
    { align: 'center' }
  );

  // Garis ganda kop surat resmi monokrom
  doc.setDrawColor(17, 24, 39);
  doc.setLineWidth(0.75);
  doc.line(14, 26.8, 283, 26.8);
  doc.setLineWidth(0.25);
  doc.line(14, 27.8, 283, 27.8);

  const truncatedFilter = filterLabel.length > 26 ? `${filterLabel.slice(0, 23)}...` : filterLabel;
  const cards = [
    { label: 'PERIODE / TANGGAL', val: effectivePeriod },
    { label: 'FILTER STATUS', val: truncatedFilter },
    { label: 'PERSONIL DICETAK', val: `${items.length} Orang` },
    {
      label: isOvertimeOnly ? 'TOTAL JAM LEMBUR' : 'TOTAL DURASI',
      val: isOvertimeOnly ? `${effectiveHours} Jam` : `${effectiveHours} Jam (${lemburCount} Lembur)`,
    },
  ];
  cards.forEach((c, idx) => {
    const x = 14 + idx * 68;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, 30, 64, 11, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...MUTED_GRAY);
    doc.text(c.label, x + 32, 34, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...DARK_SLATE);
    doc.text(c.val, x + 32, 39, { align: 'center' });
  });

  const body =
    items.length > 0
      ? items.map((item, idx) => {
          const dur = calculateDuration(item.jamStart, item.jamStop, item.istirahat);
          const dateSuffix = periodLabel === 'Semua Tanggal' && item.tanggal ? ` • ${item.tanggal}` : '';
          return [
            String(idx + 1),
            `${item.nama}\n${item.jabatan || 'Workshop'}${item.nik ? ` • NIK: ${item.nik}` : ''}${dateSuffix}`,
            item.jamStart || '07:00',
            item.jamStop || '16:00',
            item.istirahat || '-',
            item.durasiLembur || dur.formatted,
            `${item.keterangan || 'Lembur'}${item.catatan ? `\n${item.catatan}` : ''}`,
            `Paraf (${idx + 1})`,
          ];
        })
      : [['-', `Tidak ada catatan (${filterLabel}) untuk periode ${effectivePeriod}`, '-', '-', '-', '-', '-', '-']];

  autoTable(doc, {
    startY: 44,
    head: [['NO', 'NAMA KARYAWAN', 'JAM MULAI', 'JAM SELESAI', 'ISTIRAHAT', 'DURASI', 'KETERANGAN / PEKERJAAN', 'TANDATANGAN']],
    body,
    theme: 'grid',
    headStyles: { fillColor: DARK_SLATE, textColor: [255, 255, 255], fontSize: 7.5, halign: 'center' },
    bodyStyles: { fontSize: 7.5, textColor: DARK_SLATE, cellPadding: 2, valign: 'middle' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { fontStyle: 'bold', cellWidth: 52 },
      2: { halign: 'center', cellWidth: 20 },
      3: { halign: 'center', cellWidth: 22 },
      4: { halign: 'center', cellWidth: 20 },
      5: { halign: 'center', fontStyle: 'bold', cellWidth: 24 },
      6: { cellWidth: 'auto' },
      7: { halign: 'center', cellWidth: 30, textColor: MUTED_GRAY },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  let finalY = (doc as any).lastAutoTable?.finalY || 140;
  if (finalY > 158) {
    doc.addPage();
    finalY = 22;
  } else {
    finalY += 10;
  }

  drawThreeSignatories(doc, finalY, [
    {
      title: 'Dibuat Oleh:',
      name: signatories.pembuatName || defaultAdminName,
      role: signatories.pembuatJabatan || 'Administrasi Workshop',
    },
    {
      title: 'Diperiksa Oleh:',
      name: signatories.diperiksaName || kabagWorkshopName,
      role: signatories.diperiksaJabatan || 'Kabag Workshop',
    },
    {
      title: 'Menyetujui:',
      name: signatories.menyetujuiName || 'HRD & GA',
      role: signatories.menyetujuiJabatan || 'HRD / Management',
    },
  ]);

  const dateTag = selectedDate || new Date().toISOString().split('T')[0];
  const safeFilterSlug =
    filterLabel && filterLabel !== 'Semua Status'
      ? `_${filterLabel.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32)}`
      : '';
  const filePrefix = isOvertimeOnly ? 'Surat_Perintah_Lembur_PT_BKWA' : `Catatan_Harian_Manpower_PT_BKWA${safeFilterSlug}`;

  return finalizePdf(
    doc,
    `${filePrefix}_${dateTag}.pdf`,
    isOvertimeOnly ? 'Surat Perintah Lembur Karyawan' : `Catatan Harian Manpower (${filterLabel})`
  );
}

// ============================================================================
// 3. MODUL 3: Dashboard Maintenance, PA, MTBF, MTTR & Top 10 Pareto/Bottleneck
// ============================================================================
export function generateDashboardMaintenancePDF({
  analytics,
  filterSummaryLabel,
  currentUser,
}: {
  analytics: MaintenanceAnalyticsResult;
  filterSummaryLabel: string;
  currentUser?: UserAccount | null;
}): GeneratedPDFResult {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
  const dateStr = new Date().toISOString().split('T')[0];
  const exporterName = currentUser?.fullName || currentUser?.username || 'Admin Workshop';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED_GRAY);
  doc.text('DIVISI ALAT BERAT & PERAWATAN ARMADA (MAINTENANCE)', 14, 11);
  doc.setTextColor(190, 18, 60);
  doc.text('PARETO & ANALISIS PA / MTBF / MTTR (TOP 10)', 283, 11, { align: 'right' });

  doc.setFontSize(15);
  doc.setTextColor(...PRIMARY_AMBER);
  doc.text('PT BATU KALI WELANG AMPUH (ETIKA09)', 148.5, 17, { align: 'center' });

  doc.setFontSize(11);
  doc.setTextColor(...DARK_SLATE);
  doc.text('LAPORAN EKSEKUTIF PA, MTBF, MTTR, BOTTLENECK & PARETO TOP 10', 148.5, 22.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED_GRAY);
  doc.text(
    `${filterSummaryLabel}   |   ${analytics.workingDaysCount} Hari Kerja Sen-Jum (${analytics.holidayWeekdaysCount} Tgl Merah) × 8 Jam   |   Dicetak: ${nowStr}`,
    148.5,
    27.5,
    { align: 'center' }
  );
  doc.setDrawColor(203, 213, 225);
  doc.line(14, 30, 283, 30);

  const cards = [
    {
      label: 'PA FLEET (SEN-JUM 8 JAM)',
      val: `${analytics.paPercentage}%`,
      sub: `${analytics.totalOperatingHours} / ${analytics.totalWorkingHours} Jam`,
    },
    {
      label: 'MTBF (JAM OP / NOTIF)',
      val: analytics.uniqueNotifCount > 0 ? `${analytics.mtbfHours} Jam` : `${analytics.totalOperatingHours} Jam`,
      sub: `${analytics.uniqueNotifCount} No Notifikasi`,
    },
    {
      label: 'MTTR (OPERASI VS BD)',
      val: `${analytics.mttrOperatingPct}% Op`,
      sub: `Op ${analytics.mttrOperatingPct}% | BD ${analytics.totalBreakdownHours}j`,
    },
    {
      label: 'STATUS UNIT (LIMIT=READY)',
      val: `${analytics.readyUnitsCount} Ready`,
      sub: `${analytics.breakdownUnitsCount} BD | ${analytics.limitOperasiUnitsCount} Limit Ops`,
    },
  ];
  cards.forEach((c, idx) => {
    const x = 14 + idx * 68;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, 32.5, 64, 13.5, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(...MUTED_GRAY);
    doc.text(c.label, x + 32, 36.2, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...DARK_SLATE);
    doc.text(c.val, x + 32, 40.7, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(...PRIMARY_AMBER);
    doc.text(c.sub, x + 32, 44.3, { align: 'center' });
  });

  // Tabel 1: Top 10 PA per Unit
  autoTable(doc, {
    startY: 48.5,
    head: [['Top', 'No Unit', 'Nama Alat', 'Jenis', 'Notif', 'Jam Kerja', 'Jam Operasi', 'Breakdown', 'PA (%)', 'Status Efektif']],
    body: analytics.top10UnitPa.map((u, idx) => [
      String(idx + 1),
      u.cn,
      u.nama || '-',
      u.jenis || '-',
      `${u.breakdownCount}x`,
      `${u.workingHours} j`,
      `${u.operatingHours} j`,
      `${u.downtimeHours} j`,
      `${u.pa}%`,
      u.isBreakdownNow ? 'BREAKDOWN' : u.isLimitOperasi ? 'READY (LIMIT OPS)' : 'READY',
    ]),
    theme: 'grid',
    headStyles: { fillColor: DARK_SLATE, textColor: [255, 255, 255], fontSize: 7, halign: 'center' },
    bodyStyles: { fontSize: 6.8, textColor: DARK_SLATE, cellPadding: 1.4 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { fontStyle: 'bold', textColor: PRIMARY_AMBER, cellWidth: 23 },
      4: { halign: 'center', cellWidth: 14 },
      5: { halign: 'right', cellWidth: 19 },
      6: { halign: 'right', cellWidth: 21 },
      7: { halign: 'right', cellWidth: 20 },
      8: { halign: 'center', fontStyle: 'bold', cellWidth: 16 },
      9: { halign: 'center', fontStyle: 'bold', cellWidth: 32 },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  // Tabel 2: Top 10 Pareto Komponen & Top 10 Bottleneck Riwayat Update
  let nextY = ((doc as any).lastAutoTable?.finalY || 95) + 6;
  if (analytics.top10ParetoComponent.length > 0 || analytics.top10BottleneckProgress.length > 0) {
    autoTable(doc, {
      startY: nextY,
      head: [['Top 10 Komponen Rusak', 'Kasus', 'Jam BD', '%']],
      body: analytics.top10ParetoComponent.map((p) => [
        p.component,
        `${p.count}`,
        `${p.totalHours} j`,
        `${p.percentage}%`,
      ]),
      theme: 'grid',
      headStyles: { fillColor: [180, 83, 9], textColor: [255, 255, 255], fontSize: 7, halign: 'center' },
      bodyStyles: { fontSize: 6.8, textColor: DARK_SLATE, cellPadding: 1.4 },
      columnStyles: {
        1: { halign: 'center', cellWidth: 18 },
        2: { halign: 'right', cellWidth: 20 },
        3: { halign: 'center', cellWidth: 18 },
      },
      margin: { left: 14, right: 152 },
    });
    const paretoEndY = (doc as any).lastAutoTable?.finalY || nextY;

    autoTable(doc, {
      startY: nextY,
      head: [['Top 10 Bottleneck (Riwayat Update)', 'Frekuensi', 'Porsi (%)']],
      body: analytics.top10BottleneckProgress.map((b) => [
        b.progress,
        `${b.count} Kali`,
        `${b.percentage}%`,
      ]),
      theme: 'grid',
      headStyles: { fillColor: [190, 18, 60], textColor: [255, 255, 255], fontSize: 7, halign: 'center' },
      bodyStyles: { fontSize: 6.8, textColor: DARK_SLATE, cellPadding: 1.4 },
      columnStyles: {
        1: { halign: 'center', cellWidth: 28 },
        2: { halign: 'center', cellWidth: 24 },
      },
      margin: { left: 154, right: 14 },
    });
    nextY = Math.max(paretoEndY, (doc as any).lastAutoTable?.finalY || nextY) + 6;
  }

  // Tabel 3: Top 10 Jenis & Top 10 No Unit Sering Breakdown
  if (analytics.top10RusakByJenis.length > 0 || analytics.top10RusakByNoUnit.length > 0) {
    autoTable(doc, {
      startY: nextY,
      head: [['Top 10 Jenis Unit', 'Kasus', 'Total Jam BD']],
      body: analytics.top10RusakByJenis.map((j) => [j.jenis, `${j.count} Kali`, `${j.totalHours} Jam`]),
      theme: 'grid',
      headStyles: { fillColor: [37, 99, 235], textColor: [255, 255, 255], fontSize: 7, halign: 'center' },
      bodyStyles: { fontSize: 6.8, textColor: DARK_SLATE, cellPadding: 1.4 },
      columnStyles: { 1: { halign: 'center', cellWidth: 24 }, 2: { halign: 'right', cellWidth: 26 } },
      margin: { left: 14, right: 152 },
    });
    const jenisEndY = (doc as any).lastAutoTable?.finalY || nextY;

    autoTable(doc, {
      startY: nextY,
      head: [['Top 10 No Unit Sering BD', 'Jenis', 'Frekuensi', 'Jam BD']],
      body: analytics.top10RusakByNoUnit.map((u) => [
        u.noUnit,
        u.jenis,
        `${u.count} Kali`,
        `${u.totalHours} j`,
      ]),
      theme: 'grid',
      headStyles: { fillColor: [109, 40, 217], textColor: [255, 255, 255], fontSize: 7, halign: 'center' },
      bodyStyles: { fontSize: 6.8, textColor: DARK_SLATE, cellPadding: 1.4 },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 26 },
        2: { halign: 'center', cellWidth: 22 },
        3: { halign: 'right', cellWidth: 20 },
      },
      margin: { left: 154, right: 14 },
    });
    nextY = Math.max(jenisEndY, (doc as any).lastAutoTable?.finalY || nextY) + 6;
  }

  // Tabel 4: Detail Breakdown Terfilter
  if (analytics.filteredBreakdowns.length > 0) {
    autoTable(doc, {
      startY: nextY,
      head: [['No', 'No Notif', 'Tanggal', 'No Unit', 'Jenis', 'Komponen', 'Durasi BD', 'Status Efektif', 'Progress Terkini']],
      body: analytics.filteredBreakdowns.map((b, i) => [
        String(i + 1),
        b.noNotifikasi || b.noMaintenanceOrder || '-',
        `${b.tanggal} ${b.jamBreakdown || ''}`.trim(),
        b.noUnit,
        b.jenis || '-',
        b.component || '-',
        `${b.periodBreakdownHours} Jam`,
        b.isLimitOperasi ? 'READY (LIMIT OPS)' : b.isReadyEquivalent ? 'READY' : 'BREAKDOWN',
        b.progress || '-',
      ]),
      theme: 'grid',
      headStyles: { fillColor: DARK_SLATE, textColor: [255, 255, 255], fontSize: 7, halign: 'center' },
      bodyStyles: { fontSize: 6.6, textColor: DARK_SLATE, cellPadding: 1.4 },
      columnStyles: {
        0: { halign: 'center', cellWidth: 9 },
        1: { fontStyle: 'bold', textColor: PRIMARY_AMBER, cellWidth: 22 },
        3: { fontStyle: 'bold', cellWidth: 22 },
        6: { halign: 'right', cellWidth: 20 },
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 14, right: 14 },
    });
  }

  let finalY = (doc as any).lastAutoTable?.finalY || 140;
  if (finalY > 158) {
    doc.addPage();
    finalY = 22;
  } else {
    finalY += 10;
  }

  drawThreeSignatories(doc, finalY, [
    { title: 'Dibuat Oleh:', name: exporterName, role: 'Administrasi Workshop' },
    { title: 'Diperiksa Oleh:', name: 'Staff Administrasi', role: 'Administrasi Workshop' },
    { title: 'Disetujui Oleh:', name: 'Dodik Mariyadi', role: 'Kabag Workshop PT BKWA' },
  ]);

  return finalizePdf(doc, `Laporan_Pareto_Analisis_Maintenance_PT_BKWA_${dateStr}.pdf`, 'Pareto Analisis PA, MTBF, MTTR & Bottleneck');
}

// ============================================================================
// 4. MODUL 3: Monitoring Breakdown & Single MO Progress
// ============================================================================
export function generateMonitoringBreakdownPDF({
  sortedBreakdowns,
  stats,
  expandedMoIds,
  getLatestUpdate,
  calculateDowntimeFn,
  getDowntimeForRecordFn,
  getSortedUpdatesFn,
  extractPartsFn,
  draftPartsById,
  signatories,
  currentTimeStr,
  monitoringMode = 'EXISTING',
  planningStats,
}: {
  sortedBreakdowns: BreakdownRecord[];
  stats: { total: number; criticalCount: number; severeCount: number; avgHours: string | number };
  expandedMoIds: Set<string>;
  getLatestUpdate: (b: BreakdownRecord) => BreakdownUpdateEntry | null;
  calculateDowntimeFn: (tanggal: string, jamBreakdown?: string) => { formatted: string };
  getDowntimeForRecordFn?: (b: BreakdownRecord) => { formatted: string };
  getSortedUpdatesFn: (b: BreakdownRecord) => BreakdownUpdateEntry[];
  extractPartsFn: (b: BreakdownRecord) => Array<{
    no: number;
    jenis: 'Part' | 'Jasa';
    namaPart: string;
    partNumber: string;
    qty: number;
    satuan: string;
    tanggalRequest?: string;
  }>;
  draftPartsById: Record<string, BreakdownPartJasaItem[]>;
  signatories: {
    pembuatName?: string;
    pembuatJabatan?: string;
    diperiksaName?: string;
    diperiksaJabatan?: string;
    disetujuiName?: string;
    disetujuiJabatan?: string;
  };
  currentTimeStr: string;
  monitoringMode?: 'EXISTING' | 'PLANNING';
  planningStats?: { total: number; scheduledCount: number; unscheduledCount: number };
}): GeneratedPDFResult {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const dateStr = new Date().toISOString().split('T')[0];
  const todayText = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const isPlanningMode = monitoringMode === 'PLANNING';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...PRIMARY_AMBER);
  doc.text('PT. BATU KALI WELANG AMPUH (ETIKA09)', 148.5, 14, { align: 'center' });

  doc.setFontSize(11);
  doc.setTextColor(...DARK_SLATE);
  doc.text(
    isPlanningMode
      ? 'LAPORAN MONITORING PLANNING BACKLOG MAINTENANCE ALAT BERAT'
      : 'LAPORAN MONITORING UNIT BREAKDOWN & REALTIME DOWNTIME ALAT BERAT',
    148.5,
    19.5,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED_GRAY);
  doc.text(`Quarry Purwosari, Pasuruan - Jawa Timur • Dicetak: ${todayText} pk ${currentTimeStr} WIB`, 148.5, 24.5, {
    align: 'center',
  });
  doc.setDrawColor(30, 41, 59);
  doc.line(14, 27, 283, 27);

  const cards = isPlanningMode
    ? [
        { label: 'TOTAL PLANNING BACKLOG', val: `${planningStats?.total ?? sortedBreakdowns.length} Item` },
        { label: 'SUDAH DIJADWALKAN', val: `${planningStats?.scheduledCount ?? 0} Item` },
        { label: 'BELUM DIJADWALKAN', val: `${planningStats?.unscheduledCount ?? 0} Item` },
        { label: 'DAMPAK DOWNTIME & PA', val: '0 Jam (Non-BD)' },
      ]
    : [
        { label: 'TOTAL UNIT BD', val: `${stats.total} Unit` },
        { label: '> 24 JAM', val: `${stats.criticalCount} Unit` },
        { label: 'KRITIS (> 72 JAM)', val: `${stats.severeCount} Unit` },
        { label: 'RATA-RATA DOWNTIME', val: `${stats.avgHours} Jam` },
      ];
  cards.forEach((c, idx) => {
    const x = 14 + idx * 68;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, 29.5, 64, 10.5, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...MUTED_GRAY);
    doc.text(c.label, x + 32, 33.5, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...DARK_SLATE);
    doc.text(c.val, x + 32, 38.2, { align: 'center' });
  });

  const bodyRows: any[] = [];
  sortedBreakdowns.forEach((b, idx) => {
    const dt = getDowntimeForRecordFn
      ? getDowntimeForRecordFn(b)
      : calculateDowntimeFn(b.executionStartDate || b.tanggal, b.executionStartTime || b.jamBreakdown);
    const latest = getLatestUpdate(b);
    const tipeRaw = (b.breakdownType || 'UNSCHEDULE').toUpperCase().trim();
    const tipe = tipeRaw === 'SCHEDULE' ? 'SC' : tipeRaw === 'ACCIDENT' ? 'Acc' : tipeRaw === 'BACKLOG' ? 'BL' : 'Uns';
    const startDateDisplay = isPlanningMode ? b.tanggal : b.executionStartDate || b.tanggal;
    const startTimeDisplay = isPlanningMode ? b.jamBreakdown || '-' : b.executionStartTime || b.jamBreakdown || '-';
    const col9Display = isPlanningMode
      ? b.plannedExecutionDate
        ? b.plannedExecutionDate
        : 'Belum Dijadwalkan'
      : dt.formatted;

    bodyRows.push([
      String(idx + 1),
      `${b.noUnit} (${b.namaAlat || '-'})`,
      tipe,
      b.noMaintenanceOrder || b.noNotifikasi,
      `${startDateDisplay} pk ${startTimeDisplay}`,
      `[${b.component || 'Other'}] ${b.detailProblem || '-'}`,
      latest?.detailKerusakan || latest?.detailPekerjaan || b.detailKerusakan || '-',
      [latest?.pic1, latest?.pic2, latest?.pic3].filter(Boolean).join(', ') || '-',
      col9Display,
      latest?.statusUnit || b.statusUnit || 'BREAKDOWN',
    ]);

    if (expandedMoIds.has(b.id)) {
      const updates = getSortedUpdatesFn(b);
      const savedParts = extractPartsFn(b);
      const draftParts = (draftPartsById[b.id] || []).filter((dp) => {
        const dn = (dp.namaPart || '').trim().toLowerCase();
        const dpn = (dp.partNumber || '').trim().toLowerCase();
        return !savedParts.some(
          (sp) => sp.namaPart.trim().toLowerCase() === dn && (sp.partNumber === '-' ? '' : sp.partNumber).trim().toLowerCase() === dpn
        );
      });
      const detailLines: string[] = [];
      if (updates.length > 0) {
        detailLines.push(
          'Log Update: ' +
            updates
              .slice(0, 6)
              .map(
                (u, ui) =>
                  `${ui === 0 ? '#Terbaru' : `#${updates.length - ui}`} (${u.tanggal} ${u.jamStart || ''}): ${u.detailKerusakan || u.detailPekerjaan || '-'} [${u.progress || '-'}]`
              )
              .join(' | ')
        );
      }
      if (savedParts.length > 0 || draftParts.length > 0) {
        const allParts = [
          ...savedParts.map((p) => `[${p.jenis}] ${p.namaPart} (${p.partNumber || '-'}) x${p.qty} ${p.satuan}`),
          ...draftParts.map((p) => `[${p.jenis || 'Part'}] ${p.namaPart} (${p.partNumber || '-'}) x${p.qty} ${p.satuan} [Draft]`),
        ];
        detailLines.push('Kebutuhan Part & Jasa: ' + allParts.join('; '));
      }
      if (detailLines.length > 0) {
        bodyRows.push([
          {
            content: detailLines.join('\n'),
            colSpan: 10,
            styles: { fillColor: [255, 251, 235], fontSize: 6.5, textColor: [71, 85, 105] },
          },
        ]);
      }
    }
  });

  autoTable(doc, {
    startY: 43,
    head: [
      [
        'No',
        'Unit Alat',
        'Tipe',
        'No. MO',
        isPlanningMode ? 'Tgl Temuan' : 'Mulai Breakdown',
        'Komponen & Problem',
        'Pekerjaan Terakhir',
        'PIC Mekanik',
        isPlanningMode ? 'Rencana Eksekusi' : 'Downtime',
        'Status',
      ],
    ],
    body: bodyRows,
    theme: 'grid',
    headStyles: { fillColor: DARK_SLATE, textColor: [255, 255, 255], fontSize: 7, halign: 'center' },
    bodyStyles: { fontSize: 6.8, textColor: DARK_SLATE, cellPadding: 1.6 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { fontStyle: 'bold', cellWidth: 28 },
      2: { halign: 'center', cellWidth: 11 },
      3: { fontStyle: 'bold', cellWidth: 20 },
      8: { fontStyle: 'bold', cellWidth: 24 },
      9: { halign: 'center', fontStyle: 'bold', cellWidth: 22 },
    },
    margin: { left: 14, right: 14 },
  });

  let finalY = (doc as any).lastAutoTable?.finalY || 140;
  if (finalY > 158) {
    doc.addPage();
    finalY = 22;
  } else {
    finalY += 10;
  }

  drawThreeSignatories(doc, finalY, [
    {
      title: 'Dibuat Oleh:',
      name: signatories.pembuatName || '....................',
      role: signatories.pembuatJabatan || 'Administrasi',
    },
    {
      title: 'Diperiksa Oleh:',
      name: signatories.diperiksaName || '....................',
      role: signatories.diperiksaJabatan || 'Supervisor Maintenance',
    },
    {
      title: 'Disetujui Oleh:',
      name: signatories.disetujuiName || 'DODIK MARIYADI',
      role: signatories.disetujuiJabatan || 'Kabag Workshop',
    },
  ]);

  return finalizePdf(
    doc,
    isPlanningMode
      ? `Laporan_Planning_Backlog_PT_BKWA_${dateStr}.pdf`
      : `Laporan_Monitoring_Breakdown_PT_BKWA_${dateStr}.pdf`,
    isPlanningMode ? 'Monitoring Planning Backlog Maintenance' : 'Monitoring Unit Breakdown & Realtime Downtime'
  );
}

export function generateSingleMoProgressPDF({
  record,
  moRef,
  mergedParts,
  sortedUpdates,
  downtimeFormatted,
  signatories,
  currentTimeStr,
}: {
  record: BreakdownRecord;
  moRef: string;
  mergedParts: Array<{
    jenis: string;
    namaPart: string;
    partNumber: string;
    qty: number;
    satuan: string;
    tanggalRequest?: string;
    supplyStatus: string;
    tanggalSupply?: string;
    isDraft?: boolean;
  }>;
  sortedUpdates: BreakdownUpdateEntry[];
  downtimeFormatted: string;
  signatories: {
    pembuatName?: string;
    pembuatJabatan?: string;
    diperiksaName?: string;
    diperiksaJabatan?: string;
    disetujuiName?: string;
    disetujuiJabatan?: string;
  };
  currentTimeStr: string;
}): GeneratedPDFResult {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const todayText = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...PRIMARY_AMBER);
  doc.text('PT. BATU KALI WELANG AMPUH (ETIKA09)', 148.5, 13, { align: 'center' });

  doc.setFontSize(11);
  doc.setTextColor(...DARK_SLATE);
  doc.text('LEMBAR UPDATE PROGRES PERBAIKAN, KEBUTUHAN PART & SPK UNIT', 148.5, 18.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED_GRAY);
  doc.text(`Quarry Purwosari, Pasuruan - Jawa Timur • Dicetak: ${todayText} pk ${currentTimeStr} WIB`, 148.5, 23.5, {
    align: 'center',
  });
  doc.setDrawColor(30, 41, 59);
  doc.line(14, 26, 283, 26);

  const infoBody: string[][] = [
    ['No. Reff MO', moRef, 'Unit Alat', `${record.noUnit} (${record.namaAlat || '-'})`],
    [
      'Tipe & Status',
      `${record.breakdownType || 'UNSCHEDULE'} • ${record.statusUnit || 'BREAKDOWN'}`,
      record.statusUnit === 'PLANNING' ? 'Tanggal Temuan' : 'Waktu Breakdown',
      `${record.executionStartDate || record.tanggal} pk ${record.executionStartTime || record.jamBreakdown || '-'}`,
    ],
    ['Komponen & Problem', `[${record.component || 'Other'}] ${record.detailProblem || '-'}`, 'Downtime Berjalan', downtimeFormatted],
  ];
  if (record.breakdownType === 'BACKLOG' || record.plannedExecutionDate) {
    infoBody.push([
      'Rencana Tgl Eksekusi',
      record.plannedExecutionDate || 'Belum Dijadwalkan',
      'Tgl Temuan Backlog',
      `${record.tanggal} pk ${record.jamBreakdown || '-'}`,
    ]);
  }

  autoTable(doc, {
    startY: 29,
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 1.6, textColor: DARK_SLATE },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 34, fillColor: [248, 250, 252] },
      1: { cellWidth: 100 },
      2: { fontStyle: 'bold', cellWidth: 34, fillColor: [248, 250, 252] },
      3: { cellWidth: 'auto' },
    },
    body: infoBody,
    margin: { left: 14, right: 14 },
  });

  let curY = ((doc as any).lastAutoTable?.finalY || 50) + 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...DARK_SLATE);
  doc.text(`DAFTAR KEBUTUHAN SPARE PART & JASA PERBAIKAN (${mergedParts.length} Item):`, 14, curY);

  autoTable(doc, {
    startY: curY + 2,
    head: [['No', 'Jenis', 'Nama Spare Part / Jasa', 'Part Number', 'Qty', 'Satuan', 'Tgl Req', 'Status Supply']],
    body:
      mergedParts.length > 0
        ? mergedParts.map((it, idx) => [
            String(idx + 1),
            it.jenis,
            `${it.namaPart}${it.isDraft ? ' [Draft Form]' : ''}`,
            it.partNumber || '-',
            String(it.qty),
            it.satuan,
            it.tanggalRequest || '-',
            it.supplyStatus === 'TERPENUHI'
              ? `TERPENUHI${it.tanggalSupply ? ` (${it.tanggalSupply})` : ''}`
              : it.supplyStatus === 'PARSIAL'
              ? 'PARSIAL'
              : it.supplyStatus === 'DRAFT'
              ? 'DRAFT'
              : 'OUTSTANDING',
          ])
        : [['-', '-', 'Belum ada kebutuhan Spare Part / Jasa yang dicatat.', '-', '-', '-', '-', '-']],
    theme: 'grid',
    headStyles: { fillColor: DARK_SLATE, textColor: [255, 255, 255], fontSize: 7.2, halign: 'center' },
    bodyStyles: { fontSize: 7, textColor: DARK_SLATE, cellPadding: 1.5 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { halign: 'center', fontStyle: 'bold', cellWidth: 16 },
      4: { halign: 'right', fontStyle: 'bold', cellWidth: 14 },
      5: { halign: 'center', cellWidth: 18 },
      6: { halign: 'center', cellWidth: 22 },
      7: { halign: 'center', fontStyle: 'bold', cellWidth: 34 },
    },
    margin: { left: 14, right: 14 },
  });

  curY = ((doc as any).lastAutoTable?.finalY || 95) + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...DARK_SLATE);
  doc.text('RUNTUTAN TINDAKAN & LOG PERBAIKAN MEKANIK (Terbaru di Atas):', 14, curY);

  autoTable(doc, {
    startY: curY + 2,
    head: [['Urutan', 'Waktu Pengerjaan', 'Tindakan / Uraian Pekerjaan', 'Progress', 'Status', 'Teknisi / PIC', 'Kebutuhan Part / Remark']],
    body:
      sortedUpdates.length > 0
        ? sortedUpdates.map((upd, idx) => {
            const partsStr =
              upd.partsJasa && upd.partsJasa.length > 0
                ? upd.partsJasa
                    .map((p) => `[${p.jenis || 'Part'}] ${p.namaPart}${p.partNumber ? ` (PN: ${p.partNumber})` : ''} — ${p.qty} ${p.satuan}`)
                    .join('; ') + (upd.remark ? ` | Remark: ${upd.remark}` : '')
                : upd.remark || '-';
            return [
              idx === 0 ? '#Terbaru' : `#${sortedUpdates.length - idx}`,
              `${upd.tanggal} pk ${upd.jamStart || '-'} ${upd.jamFinish ? `s/d ${upd.jamFinish}` : ''}`.trim(),
              upd.detailKerusakan || upd.detailPekerjaan || '-',
              upd.progress || '-',
              upd.statusUnit || '-',
              [upd.pic1, upd.pic2, upd.pic3].filter(Boolean).join(', ') || '-',
              partsStr,
            ];
          })
        : [['-', '-', 'Belum ada catatan update perbaikan.', '-', '-', '-', '-']],
    theme: 'grid',
    headStyles: { fillColor: DARK_SLATE, textColor: [255, 255, 255], fontSize: 7.2, halign: 'center' },
    bodyStyles: { fontSize: 7, textColor: DARK_SLATE, cellPadding: 1.5 },
    columnStyles: {
      0: { halign: 'center', fontStyle: 'bold', cellWidth: 16 },
      1: { cellWidth: 36 },
      3: { halign: 'center', cellWidth: 22 },
      4: { halign: 'center', fontStyle: 'bold', cellWidth: 22 },
      5: { cellWidth: 32 },
    },
    margin: { left: 14, right: 14 },
  });

  let finalY = (doc as any).lastAutoTable?.finalY || 140;
  if (finalY > 158) {
    doc.addPage();
    finalY = 22;
  } else {
    finalY += 10;
  }

  drawThreeSignatories(doc, finalY, [
    {
      title: 'Dibuat Oleh:',
      name: signatories.pembuatName || '....................',
      role: signatories.pembuatJabatan || 'Administrasi',
    },
    {
      title: 'Diperiksa Oleh:',
      name: signatories.diperiksaName || '....................',
      role: signatories.diperiksaJabatan || 'Supervisor Maintenance',
    },
    {
      title: 'Disetujui Oleh:',
      name: signatories.disetujuiName || 'DODIK MARIYADI',
      role: signatories.disetujuiJabatan || 'Kabag Workshop',
    },
  ]);

  const cleanMo = (moRef || 'MO').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanUnit = (record.noUnit || 'UNIT').replace(/[^a-zA-Z0-9_-]/g, '_');
  return finalizePdf(doc, `SPK_Progres_Part_MO_${cleanMo}_Unit_${cleanUnit}_PT_BKWA.pdf`, `SPK Progres Perbaikan MO ${moRef}`);
}

// ============================================================================
// 5. MODUL 5: Setting Fleet & Lembar Checker Ritase
// ============================================================================
export function generateSettingFleetPDF({
  mode,
  filterDate,
  filterShift,
  filterLokasi,
  fleetList,
  ritaseMetrics,
  validatorChecker,
  validatorKTT,
}: {
  mode: 'FLEET' | 'CHECKER';
  filterDate: string;
  filterShift: string;
  filterLokasi?: string;
  fleetList: FleetSettingRecord[];
  ritaseMetrics: {
    totalBatuBaik: number;
    totalBatuPecelan: number;
    totalImbalPlant: number;
    totalImbalTanah: number;
    totalLokasian: number;
    totalRitase: number;
  };
  validatorChecker: string;
  validatorKTT: string;
}): GeneratedPDFResult {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...DARK_SLATE);
  doc.text('PT BATU KALI WELANG AMPUH (ETIKA)', 14, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED_GRAY);
  doc.text('DIVISI OPERATION • QUARRY & MINING PURWOSARI', 14, 19);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...PRIMARY_AMBER);
  doc.text(
    mode === 'CHECKER'
      ? 'LAPORAN HASIL KEGIATAN & RITASE CHECKER TAMBANG'
      : 'LAPORAN SETTING FLEET & HASIL KEGIATAN TAMBANG',
    14,
    25
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...DARK_SLATE);
  doc.text(`Tanggal: ${filterDate}   |   Shift: ${filterShift}`, 283, 15, { align: 'right' });
  if (mode === 'CHECKER' && filterLokasi) {
    doc.text(`Pos Lokasi: ${filterLokasi === 'ALL' ? 'Seluruh Pos Tambang' : filterLokasi}`, 283, 20, { align: 'right' });
  }
  doc.setTextColor(...MUTED_GRAY);
  doc.text(`Waktu Cetak: ${nowStr}`, 283, 25, { align: 'right' });

  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.6);
  doc.line(14, 28, 283, 28);

  const rows = fleetList.map((f, i) => [
    String(i + 1),
    f.noUnit,
    f.namaAlat || f.jenisAlat || '-',
    f.namaOperator,
    f.lokasiKerja,
    String(f.ritaseBatuBaik || 0),
    String(f.ritaseBatuPecelan || 0),
    String(f.ritaseImbalPlant || 0),
    String(f.ritaseImbalTanah || 0),
    String(f.ritaseLokasian || 0),
    String(f.totalRitase || 0),
    f.catatanChecker || f.catatan || '-',
  ]);

  autoTable(doc, {
    startY: 32,
    head: [[
      'No',
      'No Unit (CN_NEW)',
      'Nama Unit',
      'Operator/Sopir',
      'Lokasi Kerja',
      'Batu Baik',
      'Pecelan',
      'Imbal Plant',
      'Imbal Tanah',
      'Lokasian',
      'Total Rit',
      'Catatan',
    ]],
    body: rows,
    foot: [[
      { content: mode === 'CHECKER' ? 'TOTAL HASIL PEKERJAAN:' : 'TOTAL HASIL RITASE:', colSpan: 5, styles: { halign: 'right' } },
      String(ritaseMetrics.totalBatuBaik),
      String(ritaseMetrics.totalBatuPecelan),
      String(ritaseMetrics.totalImbalPlant),
      String(ritaseMetrics.totalImbalTanah),
      String(ritaseMetrics.totalLokasian),
      `${ritaseMetrics.totalRitase} Rit`,
      `(${fleetList.length} ${mode === 'CHECKER' ? 'Armada' : 'Unit'})`,
    ]],
    theme: 'grid',
    headStyles: { fillColor: DARK_SLATE, textColor: [255, 255, 255], fontSize: 7.2, halign: 'center' },
    bodyStyles: { fontSize: 7.2, textColor: DARK_SLATE, cellPadding: 1.7 },
    footStyles: { fillColor: [241, 245, 249], textColor: DARK_SLATE, fontStyle: 'bold', fontSize: 7.5 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { fontStyle: 'bold', cellWidth: 24 },
      5: { halign: 'right', cellWidth: 16 },
      6: { halign: 'right', cellWidth: 15 },
      7: { halign: 'right', cellWidth: 18 },
      8: { halign: 'right', cellWidth: 18 },
      9: { halign: 'right', cellWidth: 16 },
      10: { halign: 'right', fontStyle: 'bold', cellWidth: 18 },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  let finalY = (doc as any).lastAutoTable?.finalY || 140;
  if (finalY > 158) {
    doc.addPage();
    finalY = 24;
  } else {
    finalY += 12;
  }

  // 2-party manual validator signatures
  const leftCenter = 75;
  const rightCenter = 222;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...DARK_SLATE);
  doc.text('Petugas Checker Tambang:', leftCenter, finalY, { align: 'center' });
  doc.text('Mengetahui & Menyetujui:', rightCenter, finalY, { align: 'center' });

  doc.setDrawColor(100, 116, 139);
  doc.line(leftCenter - 30, finalY + 18, leftCenter + 30, finalY + 18);
  doc.line(rightCenter - 30, finalY + 18, rightCenter + 30, finalY + 18);

  doc.setFont('helvetica', 'bold');
  doc.text((validatorChecker.trim() || '....................................').toUpperCase(), leftCenter, finalY + 23, { align: 'center' });
  doc.text((validatorKTT.trim() || '....................................').toUpperCase(), rightCenter, finalY + 23, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED_GRAY);
  doc.text('Checker Lapangan / Tallyman', leftCenter, finalY + 27, { align: 'center' });
  doc.text('Kepala Tehnik Tambang (KTT)', rightCenter, finalY + 27, { align: 'center' });

  const cleanDate = (filterDate || new Date().toISOString().split('T')[0]).replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename =
    mode === 'CHECKER'
      ? `Laporan_Ritase_Checker_PT_BKWA_${cleanDate}.pdf`
      : `Laporan_Setting_Fleet_PT_BKWA_${cleanDate}.pdf`;

  return finalizePdf(doc, filename, mode === 'CHECKER' ? 'Laporan Hasil Ritase Checker Tambang' : 'Laporan Setting Fleet Operasional');
}

// ============================================================================
// 6. MODUL 5: Form P2H Record (P2HView)
// ============================================================================
export function generateP2HRecordPDF(record: P2HRecord): GeneratedPDFResult {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const waItems = (record.items || []).filter((i) => i.category === 'WALKAROUND');
  const kbItems = (record.items || []).filter((i) => i.category === 'KABIN_OPERASIONAL');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...PRIMARY_AMBER);
  doc.text('PT BATU KALI WELANG AMPUH (ETIKA)', 105, 14, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED_GRAY);
  doc.text('DIVISI MAINTENANCE, QUARRY & ALAT BERAT', 105, 19, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...DARK_SLATE);
  doc.text('LEMBAR PEMERIKSAAN HARIAN (P2H) UNIT', 105, 25, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`No. Dokumen: ${record.noP2H}   |   Tanggal: ${record.tanggal} ${record.jam} WIB`, 105, 30, { align: 'center' });

  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.5);
  doc.line(14, 33, 196, 33);

  autoTable(doc, {
    startY: 36,
    theme: 'plain',
    styles: { fontSize: 8.5, cellPadding: 1.4, textColor: DARK_SLATE },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 34, textColor: MUTED_GRAY },
      1: { cellWidth: 57 },
      2: { fontStyle: 'bold', cellWidth: 32, textColor: MUTED_GRAY },
      3: { cellWidth: 59 },
    },
    body: [
      ['Nama Operator', `${record.operatorName} (${record.operatorJabatan || 'Operator'})`, 'Jenis Unit', record.jenisAlat || '-'],
      ['No Unit (CN_NEW)', record.noUnit || '-', 'Nama Alat', record.namaAlat || '-'],
      ['Brand & Model', `${record.brandMerk || '-'} / ${record.modelUnit || '-'}`, 'HM / KM', String(record.hmKm ?? '-')],
    ],
    margin: { left: 14, right: 14 },
  });

  const formatStatus = (status: string) =>
    status === 'OK' ? 'OK' : status === 'RUSAK_ABNORMAL' ? 'RUSAK / ABNORMAL' : 'TIDAK ADA';

  let curY = ((doc as any).lastAutoTable?.finalY || 56) + 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...DARK_SLATE);
  doc.text('I. WALKAROUND CHECK (SEKELILING UNIT)', 14, curY);

  autoTable(doc, {
    startY: curY + 2,
    head: [['No', 'Item Pemeriksaan', 'Hasil Cek', 'Catatan Kerusakan / Abnormalitas']],
    body: waItems.map((it, idx) => [
      String(idx + 1),
      `${it.title}\n${it.description}`,
      formatStatus(it.status),
      it.catatanKerusakan || '-',
    ]),
    theme: 'grid',
    headStyles: { fillColor: DARK_SLATE, textColor: [255, 255, 255], fontSize: 8, halign: 'center' },
    bodyStyles: { fontSize: 7.5, textColor: DARK_SLATE, cellPadding: 1.8 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { cellWidth: 74 },
      2: { halign: 'center', fontStyle: 'bold', cellWidth: 32 },
      3: { cellWidth: 'auto' },
    },
    margin: { left: 14, right: 14 },
  });

  curY = ((doc as any).lastAutoTable?.finalY || 120) + 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...DARK_SLATE);
  doc.text('II. PEMERIKSAAN KABIN & OPERASIONAL', 14, curY);

  autoTable(doc, {
    startY: curY + 2,
    head: [['No', 'Item Pemeriksaan', 'Hasil Cek', 'Catatan Kerusakan / Abnormalitas']],
    body: kbItems.map((it, idx) => [
      String(idx + 1),
      `${it.title}\n${it.description}`,
      formatStatus(it.status),
      it.catatanKerusakan || '-',
    ]),
    theme: 'grid',
    headStyles: { fillColor: DARK_SLATE, textColor: [255, 255, 255], fontSize: 8, halign: 'center' },
    bodyStyles: { fontSize: 7.5, textColor: DARK_SLATE, cellPadding: 1.8 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { cellWidth: 74 },
      2: { halign: 'center', fontStyle: 'bold', cellWidth: 32 },
      3: { cellWidth: 'auto' },
    },
    margin: { left: 14, right: 14 },
  });

  let finalY = ((doc as any).lastAutoTable?.finalY || 190) + 5;
  if (finalY > 235) {
    doc.addPage();
    finalY = 20;
  }

  doc.setFillColor(
    record.statusKelayakan === 'LAYAK_OPERASI' ? 236 : 254,
    record.statusKelayakan === 'LAYAK_OPERASI' ? 253 : 242,
    record.statusKelayakan === 'LAYAK_OPERASI' ? 245 : 242
  );
  doc.setDrawColor(148, 163, 184);
  doc.roundedRect(14, finalY, 182, record.catatanUmum ? 20 : 14, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(
    record.statusKelayakan === 'LAYAK_OPERASI' ? 4 : 185,
    record.statusKelayakan === 'LAYAK_OPERASI' ? 120 : 28,
    record.statusKelayakan === 'LAYAK_OPERASI' ? 87 : 28
  );
  doc.text(
    `STATUS KELAYAKAN AKHIR: ${
      record.statusKelayakan === 'LAYAK_OPERASI'
        ? 'LAYAK OPERASI (SAFE TO OPERATE)'
        : 'TIDAK LAYAK / PERLU PERBAIKAN (UNSAFE)'
    }`,
    18,
    finalY + 5.5
  );
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(...DARK_SLATE);
  doc.text('Konfirmasi Digital: "Pengecekan telah dilakukan dengan jujur sesuai kondisi aktual unit di lapangan."', 18, finalY + 10.5);
  if (record.catatanUmum) {
    doc.setFont('helvetica', 'normal');
    doc.text(`Catatan Umum: ${record.catatanUmum}`, 18, finalY + 15.5);
  }

  const sigY = finalY + (record.catatanUmum ? 28 : 22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...DARK_SLATE);
  doc.text('Operator Lapangan', 52, sigY, { align: 'center' });
  doc.text('Pengawas / Foreman Maintenance', 158, sigY, { align: 'center' });
  doc.line(24, sigY + 16, 80, sigY + 16);
  doc.line(130, sigY + 16, 186, sigY + 16);
  doc.setFont('helvetica', 'bold');
  doc.text(`(${record.operatorSignatureName || record.operatorName})`, 52, sigY + 21, { align: 'center' });
  doc.text('( ..................................... )', 158, sigY + 21, { align: 'center' });

  const cleanNo = (record.noP2H || 'P2H').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanUnit = (record.noUnit || 'UNIT').replace(/[^a-zA-Z0-9_-]/g, '_');
  return finalizePdf(doc, `Form_P2H_${cleanNo}_${cleanUnit}.pdf`, `Lembar Pemeriksaan Harian P2H ${record.noP2H}`);
}

// ============================================================================
// 7. MODUL 6: Monitoring Supply Part & Jasa Per Unit
// ============================================================================
export interface SupplyPrintGroup {
  groupKey: string;
  refNumber: string;
  noUnit: string;
  namaAlat: string;
  items: PartSupplyItemTracking[];
  completedCount: number;
  overallStatus: SupplyFulfillmentStatus;
}

export function generateMonitoringSupplyPDF({
  groupedUnits,
}: {
  groupedUnits: SupplyPrintGroup[];
}): GeneratedPDFResult {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const dateStr = new Date().toISOString().split('T')[0];
  const todayText = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...PRIMARY_AMBER);
  doc.text('PT. BATU KALI WELANG AMPUH (ETIKA09)', 148.5, 13, { align: 'center' });

  doc.setFontSize(10.5);
  doc.setTextColor(...DARK_SLATE);
  doc.text('LAPORAN MONITORING SUPPLY & OUTSTANDING PART / JASA PER UNIT', 148.5, 19, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED_GRAY);
  doc.text(`Total Kelompok Unit / SPB: ${groupedUnits.length}   •   Dicetak: ${todayText}`, 148.5, 24, { align: 'center' });
  doc.setDrawColor(30, 41, 59);
  doc.line(14, 26.5, 283, 26.5);

  const bodyRows: any[] = [];
  groupedUnits.forEach((group) => {
    bodyRows.push([
      {
        content: `UNIT: ${group.noUnit} (${group.namaAlat}) — REFF: ${group.refNumber}   |   ${group.completedCount}/${group.items.length} TERPENUHI (${group.overallStatus})`,
        colSpan: 10,
        styles: { fillColor: [241, 245, 249], fontStyle: 'bold', textColor: DARK_SLATE, fontSize: 7.5 },
      },
    ]);
    group.items.forEach((it, idx) => {
      bodyRows.push([
        String(idx + 1),
        it.jenis || 'Part',
        it.namaPart,
        it.partNumber || '-',
        `${it.qtyDiminta} ${it.satuan}`,
        `${it.qtyDiterima || 0} ${it.satuan}`,
        it.tanggalRequest || '-',
        it.tanggalSupply || '-',
        it.noSuratJalanMalang || '-',
        it.status === 'TERPENUHI' ? 'TERPENUHI' : it.status === 'PARSIAL' ? 'PARSIAL' : 'OUTSTANDING',
      ]);
    });
  });

  if (bodyRows.length === 0) {
    bodyRows.push([
      { content: 'Tidak ada data monitoring supply yang sesuai dengan filter.', colSpan: 10, styles: { halign: 'center' } },
    ]);
  }

  autoTable(doc, {
    startY: 30,
    head: [['No', 'Jenis', 'Nama Part / Jasa', 'Part Number', 'Diminta', 'Supply', 'Tgl Req', 'Tgl Datang', 'No SJ', 'Status']],
    body: bodyRows,
    theme: 'grid',
    headStyles: { fillColor: DARK_SLATE, textColor: [255, 255, 255], fontSize: 7.2, halign: 'center' },
    bodyStyles: { fontSize: 7, textColor: DARK_SLATE, cellPadding: 1.5 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { halign: 'center', fontStyle: 'bold', cellWidth: 15 },
      3: { cellWidth: 28 },
      4: { halign: 'right', cellWidth: 18 },
      5: { halign: 'right', fontStyle: 'bold', cellWidth: 18 },
      6: { halign: 'center', cellWidth: 22 },
      7: { halign: 'center', cellWidth: 22 },
      8: { cellWidth: 28 },
      9: { halign: 'center', fontStyle: 'bold', cellWidth: 24 },
    },
    margin: { left: 14, right: 14 },
  });

  return finalizePdf(doc, `Monitoring_Supply_Part_PT_BKWA_${dateStr}.pdf`, 'Monitoring Supply Part & Jasa Per Unit');
}

// ============================================================================
// 8. MODUL 6: SPB Non-Unit (NonUnitRequestModal)
// ============================================================================
export function generateNonUnitSpbPDF({
  pr,
  currentUser,
}: {
  pr: NonUnitPurchaseRequest;
  currentUser: UserAccount;
}): GeneratedPDFResult {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED_GRAY);
  doc.text('DIVISI MAINTENANCE & LOGISTIK WORKSHOP • QUARRY PURWOSARI', 14, 13);
  doc.setTextColor(190, 18, 60);
  doc.text(`SPB NON-UNIT • ${pr.urgensi}`, 196, 13, { align: 'right' });

  doc.setFontSize(15);
  doc.setTextColor(...PRIMARY_AMBER);
  doc.text('PT BATU KALI WELANG AMPUH (ETIKA09)', 105, 20, { align: 'center' });

  doc.setFontSize(11);
  doc.setTextColor(...DARK_SLATE);
  doc.text(`SURAT PERMINTAAN BARANG NON-UNIT — ${pr.noPermintaan}`, 105, 26, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED_GRAY);
  doc.text(`Tanggal: ${pr.tanggal} ${pr.jam || ''}  |  Status Supply: ${pr.statusSupply}  |  Dicetak: ${nowStr}`, 105, 31, {
    align: 'center',
  });
  doc.setDrawColor(203, 213, 225);
  doc.line(14, 34, 196, 34);

  autoTable(doc, {
    startY: 38,
    theme: 'plain',
    styles: { fontSize: 8.5, cellPadding: 1.5, textColor: DARK_SLATE },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 36, textColor: MUTED_GRAY },
      1: { cellWidth: 55 },
      2: { fontStyle: 'bold', cellWidth: 36, textColor: MUTED_GRAY },
      3: { cellWidth: 55 },
    },
    body: [
      ['No. Form SPB', pr.noPermintaan, 'Kategori Kebutuhan', pr.kategori.replace(/_/g, ' ')],
      ['Pemohon', `${pr.pemohon} (${pr.jabatanPemohon || '-'})`, 'Urgensi', pr.urgensi],
      ['Alasan / Keperluan', pr.alasanPermintaan || '-', 'Dicetak Oleh', currentUser.fullName || currentUser.username],
    ],
    margin: { left: 14, right: 14 },
  });

  const startTableY = ((doc as any).lastAutoTable?.finalY || 62) + 4;
  autoTable(doc, {
    startY: startTableY,
    head: [['No', 'Nama Barang / Tools', 'Spesifikasi / Ukuran', 'Qty', 'Satuan', 'Keterangan']],
    body: pr.items.map((it, idx) => [
      String(it.no || idx + 1),
      it.namaBarang || '-',
      it.spesifikasi || '-',
      String(it.qtyDiminta || 0),
      it.satuan || 'Pcs',
      it.keterangan || '-',
    ]),
    theme: 'grid',
    headStyles: { fillColor: DARK_SLATE, textColor: [255, 255, 255], fontSize: 8, halign: 'center' },
    bodyStyles: { fontSize: 8, textColor: DARK_SLATE, cellPadding: 2 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { fontStyle: 'bold', cellWidth: 52 },
      3: { halign: 'center', fontStyle: 'bold', cellWidth: 16 },
      4: { halign: 'center', cellWidth: 18 },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  let finalY = (doc as any).lastAutoTable?.finalY || 140;
  if (finalY > 235) {
    doc.addPage();
    finalY = 24;
  } else {
    finalY += 12;
  }

  drawThreeSignatories(doc, finalY, [
    { title: 'Dibuat Oleh:', name: pr.dibuatOleh || pr.pemohon, role: 'Administrasi Modul 2' },
    { title: 'Diperiksa Oleh:', name: pr.diperiksaOleh || 'Administrasi Workshop', role: 'Administrasi Modul 2' },
    { title: 'Disetujui Oleh:', name: pr.disetujuiOleh || 'Dodik Mariyadi', role: 'Kabag Workshop' },
  ]);

  const cleanNo = (pr.noPermintaan || 'SPB_NU').replace(/[^a-zA-Z0-9_-]/g, '_');
  return finalizePdf(doc, `${cleanNo}_${pr.tanggal || new Date().toISOString().split('T')[0]}.pdf`, `SPB Non-Unit ${pr.noPermintaan}`);
}

// ============================================================================
// 9. MODUL 7: Dashboard Monitoring Keausan Tyre
// ============================================================================
export function generateTyreDashboardPDF({
  items,
  unitNamesByCn,
  stats,
  filterInfo,
  currentUser,
}: {
  items: Array<{
    kodeTyre: string;
    currentUnit?: string;
    currentPosisi?: string;
    merkTyre: string;
    ukuranTyre: string;
    initialDepth: number;
    currentDepth: number;
    remainingPercent: number;
    wearPercent: number;
    urgencyLabel: string;
    lastInstallDate?: string;
  }>;
  unitNamesByCn: Record<string, string>;
  stats: {
    criticalCount: number;
    warningCount: number;
    safeCount: number;
    availableStockCount: number;
  };
  filterInfo: string;
  currentUser: UserAccount;
}): GeneratedPDFResult {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
  const dateStr = new Date().toISOString().split('T')[0];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED_GRAY);
  doc.text('DIVISI TYRE MANAGEMENT & WORKSHOP • QUARRY PURWOSARI', 14, 11);
  doc.setTextColor(190, 18, 60);
  doc.text('RADAR MONITORING KEAUSAN TYRE', 283, 11, { align: 'right' });

  doc.setFontSize(15);
  doc.setTextColor(...PRIMARY_AMBER);
  doc.text('PT BATU KALI WELANG AMPUH (ETIKA09)', 148.5, 17, { align: 'center' });

  doc.setFontSize(11);
  doc.setTextColor(...DARK_SLATE);
  doc.text('LAPORAN DASHBOARD MONITORING & PREDIKSI PENGGANTIAN TYRE ARMADA', 148.5, 22.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...MUTED_GRAY);
  doc.text(
    `Filter: ${filterInfo}   |   Total Tampil: ${items.length} Ban   |   Dicetak: ${nowStr}   |   Oleh: ${currentUser.fullName || currentUser.username}`,
    148.5,
    27.5,
    { align: 'center' }
  );
  doc.setDrawColor(203, 213, 225);
  doc.line(14, 30, 283, 30);

  const cards = [
    { label: 'SEGERA GANTI (<= 25%)', val: `${stats.criticalCount} Ban` },
    { label: 'SIAPKAN PENGGANTI (26-40%)', val: `${stats.warningCount} Ban` },
    { label: 'KONDISI AMAN (> 40%)', val: `${stats.safeCount} Ban` },
    { label: 'STOK GUDANG (AVAILABLE)', val: `${stats.availableStockCount} Ban` },
  ];
  cards.forEach((c, idx) => {
    const x = 14 + idx * 68;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, 32.5, 64, 10.5, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...MUTED_GRAY);
    doc.text(c.label, x + 32, 36.5, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...DARK_SLATE);
    doc.text(c.val, x + 32, 41.2, { align: 'center' });
  });

  autoTable(doc, {
    startY: 46,
    head: [[
      'No',
      'Kode Tyre',
      'Unit (CN New)',
      'Nama Alat',
      'Posisi',
      'Merk Tyre',
      'Ukuran',
      'Awal (mm)',
      'Sisa (mm)',
      'Sisa (%)',
      'Aus (%)',
      'Status Urgensi',
      'Tgl Pasang',
    ]],
    body: items.map((t, idx) => [
      String(idx + 1),
      t.kodeTyre,
      t.currentUnit || '-',
      (t.currentUnit && unitNamesByCn[t.currentUnit]) || '-',
      t.currentPosisi || '-',
      t.merkTyre,
      t.ukuranTyre,
      `${t.initialDepth} mm`,
      `${t.currentDepth} mm`,
      `${t.remainingPercent}%`,
      `${t.wearPercent}%`,
      t.urgencyLabel,
      t.lastInstallDate || '-',
    ]),
    theme: 'grid',
    headStyles: { fillColor: DARK_SLATE, textColor: [255, 255, 255], fontSize: 7, halign: 'center' },
    bodyStyles: { fontSize: 7, textColor: DARK_SLATE, cellPadding: 1.5 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { fontStyle: 'bold', textColor: PRIMARY_AMBER, cellWidth: 24 },
      2: { fontStyle: 'bold', cellWidth: 20 },
      4: { halign: 'center', cellWidth: 16 },
      7: { halign: 'right', cellWidth: 17 },
      8: { halign: 'right', cellWidth: 17 },
      9: { halign: 'center', fontStyle: 'bold', cellWidth: 16 },
      10: { halign: 'center', cellWidth: 15 },
      11: { halign: 'center', fontStyle: 'bold', cellWidth: 32 },
      12: { halign: 'center', cellWidth: 21 },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  let finalY = (doc as any).lastAutoTable?.finalY || 140;
  if (finalY > 158) {
    doc.addPage();
    finalY = 22;
  } else {
    finalY += 10;
  }

  drawThreeSignatories(doc, finalY, [
    {
      title: 'Dibuat Oleh:',
      name: currentUser.fullName || currentUser.username,
      role: 'Tyreman / Administrasi',
    },
    {
      title: 'Diperiksa Oleh:',
      name: 'Supervisor Maintenance',
      role: 'Pengawas Tyre & Unit',
    },
    {
      title: 'Disetujui Oleh:',
      name: 'Dodik Mariyadi',
      role: 'Kabag Workshop PT BKWA',
    },
  ]);

  return finalizePdf(doc, `Monitoring_Tyre_PT_BKWA_${dateStr}.pdf`, 'Dashboard Monitoring Keausan Tyre');
}

// ============================================================================
// 10. MODUL 7 (REBUILD): Tab 1 - Monitoring Check Pressure Tyre
// ============================================================================
export function generateTyrePressureCheckPDF({
  records,
  stats,
  filterInfo,
  currentUser,
}: {
  records: Array<{
    tanggal: string;
    cnNew: string;
    namaAlat: string;
    hmKm: number;
    wheelLayoutLabel: string;
    readingsSummary: string;
    worstDeltaLabel: string;
  }>;
  stats: {
    totalChecks: number;
    totalUnits: number;
    dropCount: number;
    sharpDropCount: number;
  };
  filterInfo: string;
  currentUser: UserAccount;
}): GeneratedPDFResult {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
  const dateStr = new Date().toISOString().split('T')[0];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED_GRAY);
  doc.text('DIVISI TYRE MANAGEMENT & WORKSHOP • QUARRY PURWOSARI', 14, 11);
  doc.setTextColor(5, 150, 105);
  doc.text('MODUL 7 — TAB 1: CHECK PRESSURE', 283, 11, { align: 'right' });

  doc.setFontSize(15);
  doc.setTextColor(...PRIMARY_AMBER);
  doc.text('PT BATU KALI WELANG AMPUH (ETIKA09)', 148.5, 17, { align: 'center' });

  doc.setFontSize(11);
  doc.setTextColor(...DARK_SLATE);
  doc.text('LAPORAN MONITORING CHECK PRESSURE BAN (PERBANDINGAN PSI SEBELUMNYA)', 148.5, 22.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...MUTED_GRAY);
  doc.text(
    `Filter: ${filterInfo}   |   Total Baris: ${records.length}   |   Dicetak: ${nowStr}   |   Oleh: ${currentUser.fullName || currentUser.username}`,
    148.5,
    27.5,
    { align: 'center' }
  );
  doc.setDrawColor(203, 213, 225);
  doc.line(14, 30, 283, 30);

  const cards = [
    { label: 'TOTAL PENGECEKAN', val: `${stats.totalChecks} Sesi` },
    { label: 'UNIT TERPANTAU', val: `${stats.totalUnits} Unit` },
    { label: 'BAN TURUN TEKANAN', val: `${stats.dropCount} Posisi` },
    { label: 'TURUN TAJAM (>= 10 PSI)', val: `${stats.sharpDropCount} Posisi` },
  ];
  cards.forEach((c, idx) => {
    const x = 14 + idx * 68;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, 32.5, 64, 10.5, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...MUTED_GRAY);
    doc.text(c.label, x + 32, 36.5, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...DARK_SLATE);
    doc.text(c.val, x + 32, 41.2, { align: 'center' });
  });

  autoTable(doc, {
    startY: 46,
    head: [[
      'No',
      'Tanggal',
      'Unit (CN)',
      'Nama Alat',
      'HM / KM',
      'Layout',
      'Hasil Ukur PSI (Posisi : Sekarang [Selisih vs Sebelumnya])',
      'Catatan Selisih',
    ]],
    body: records.map((r, idx) => [
      String(idx + 1),
      r.tanggal,
      r.cnNew,
      r.namaAlat || '-',
      r.hmKm.toLocaleString('id-ID'),
      r.wheelLayoutLabel,
      r.readingsSummary,
      r.worstDeltaLabel,
    ]),
    theme: 'grid',
    headStyles: { fillColor: DARK_SLATE, textColor: [255, 255, 255], fontSize: 7.2, halign: 'center' },
    bodyStyles: { fontSize: 7, textColor: DARK_SLATE, cellPadding: 1.8, valign: 'middle' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { halign: 'center', cellWidth: 21 },
      2: { fontStyle: 'bold', cellWidth: 20 },
      3: { cellWidth: 34 },
      4: { halign: 'right', cellWidth: 20 },
      5: { halign: 'center', cellWidth: 18 },
      6: { cellWidth: 118 },
      7: { halign: 'center', fontStyle: 'bold', cellWidth: 30 },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  let finalY = (doc as any).lastAutoTable?.finalY || 140;
  if (finalY > 158) {
    doc.addPage();
    finalY = 22;
  } else {
    finalY += 10;
  }

  drawThreeSignatories(doc, finalY, [
    {
      title: 'Dibuat Oleh:',
      name: currentUser.fullName || currentUser.username,
      role: 'Tyreman / Administrasi',
    },
    {
      title: 'Diperiksa Oleh:',
      name: 'Supervisor Maintenance',
      role: 'Pengawas Tyre & Unit',
    },
    {
      title: 'Disetujui Oleh:',
      name: 'Dodik Mariyadi',
      role: 'Kabag Workshop PT BKWA',
    },
  ]);

  return finalizePdf(doc, `Check_Pressure_Tyre_PT_BKWA_${dateStr}.pdf`, 'Laporan Monitoring Check Pressure Ban');
}

export function generateTyrePressureMonthlyMatrixPDF({
  monthLabel,
  filterInfo,
  rows,
  stats,
  currentUser,
}: {
  monthLabel: string;
  filterInfo: string;
  rows: Array<{
    cnNew: string;
    jenisUnit: string;
    positionLabel: string;
    prevMonthPsi: string;
    days: string[]; // length 31
  }>;
  stats: {
    totalUnits: number;
    totalSessions: number;
    addedAirCount: number;
    dropCount: number;
  };
  currentUser: UserAccount;
}): GeneratedPDFResult {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
  const safeMonth = monthLabel.replace(/[^a-zA-Z0-9_-]/g, '_');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED_GRAY);
  doc.text('DIVISI TYRE MANAGEMENT & WORKSHOP • QUARRY PURWOSARI', 10, 10);
  doc.setTextColor(5, 150, 105);
  doc.text(`TABEL CHECK PRESSURE TGL 1-31 (${monthLabel})`, 287, 10, { align: 'right' });

  doc.setFontSize(14);
  doc.setTextColor(...PRIMARY_AMBER);
  doc.text('PT BATU KALI WELANG AMPUH (ETIKA09)', 148.5, 15.5, { align: 'center' });

  doc.setFontSize(10);
  doc.setTextColor(...DARK_SLATE);
  doc.text(`MATRIKS MONITORING CHECK PRESSURE BAN HARIAN — ${monthLabel.toUpperCase()}`, 148.5, 20.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...MUTED_GRAY);
  doc.text(
    `Standar Dingin: Depan 110-115 psi / Blkg 120-125 psi   |   Standar Operasi/Panas: Depan 125-130 psi / Blkg 138-144 psi   |   (Pengecekan utamakan Kondisi Dingin)`,
    148.5,
    25,
    { align: 'center' }
  );
  doc.text(
    `Filter: ${filterInfo}   |   Unit: ${stats.totalUnits}   |   Sesi: ${stats.totalSessions}   |   Tambah Angin: ${stats.addedAirCount}   |   Dicetak: ${nowStr}`,
    148.5,
    29,
    { align: 'center' }
  );

  const dayHeaders = Array.from({ length: 31 }, (_, i) => String(i + 1));
  const colStyles: Record<number, any> = {
    0: { cellWidth: 16, fontStyle: 'bold', halign: 'left' },
    1: { cellWidth: 31, halign: 'left' },
    2: { cellWidth: 10, halign: 'center', fontStyle: 'bold' },
  };
  for (let d = 0; d < 31; d++) {
    colStyles[3 + d] = { cellWidth: 7.05, halign: 'center' };
  }

  autoTable(doc, {
    startY: 32,
    head: [['Unit', 'Posisi Ban', 'Sblm', ...dayHeaders]],
    body: rows.map((r) => [r.cnNew, r.positionLabel, r.prevMonthPsi, ...r.days]),
    theme: 'grid',
    headStyles: {
      fillColor: DARK_SLATE,
      textColor: [255, 255, 255],
      fontSize: 5.8,
      halign: 'center',
      cellPadding: 0.9,
    },
    bodyStyles: {
      fontSize: 5.6,
      textColor: DARK_SLATE,
      cellPadding: 0.85,
      valign: 'middle',
    },
    columnStyles: colStyles,
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 10, right: 10 },
  });

  let finalY = (doc as any).lastAutoTable?.finalY || 140;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.5);
  doc.setTextColor(...MUTED_GRAY);
  doc.text('Catatan sel: Angka = PSI terukur. Tanda (*) = OK setelah penambahan angin. Tanpa tanda = OK - Pressure sesuai.', 10, finalY + 4.5);

  if (finalY > 154) {
    doc.addPage();
    finalY = 20;
  } else {
    finalY += 10;
  }

  drawThreeSignatories(doc, finalY, [
    {
      title: 'Dibuat Oleh:',
      name: currentUser.fullName || currentUser.username,
      role: 'Tyreman / Administrasi',
    },
    {
      title: 'Diperiksa Oleh:',
      name: 'Supervisor Maintenance',
      role: 'Pengawas Tyre & Unit',
    },
    {
      title: 'Disetujui Oleh:',
      name: 'Dodik Mariyadi',
      role: 'Kabag Workshop PT BKWA',
    },
  ]);

  return finalizePdf(doc, `Matriks_Check_Pressure_${safeMonth}_PT_BKWA.pdf`, `Matriks Check Pressure ${monthLabel}`);
}

// ============================================================================
// 11. MODUL 3: Tab 5 - Matriks Monitoring HM/KM Harian (Tgl 1-31)
// ============================================================================
export function generateHmKmMonitoringMatrixPDF({
  monthLabel,
  filterInfo,
  rows,
  stats,
  currentUser,
}: {
  monthLabel: string;
  filterInfo: string;
  rows: Array<{
    cnNew: string;
    jenis: string;
    latestHm: string;
    days: string[]; // length 31
  }>;
  stats: {
    totalUnits: number;
    unitsWithData: number;
    totalFuelEntries: number;
  };
  currentUser: UserAccount;
}): GeneratedPDFResult {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
  const safeMonth = monthLabel.replace(/[^a-zA-Z0-9_-]/g, '_');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED_GRAY);
  doc.text('DIVISI ALAT BERAT & PERAWATAN ARMADA (MAINTENANCE)', 10, 10);
  doc.setTextColor(180, 83, 9);
  doc.text(`MODUL 3 — MONITORING HM/KM (${monthLabel.toUpperCase()})`, 287, 10, { align: 'right' });

  doc.setFontSize(14);
  doc.setTextColor(...PRIMARY_AMBER);
  doc.text('PT BATU KALI WELANG AMPUH (ETIKA09)', 148.5, 15.5, { align: 'center' });

  doc.setFontSize(10);
  doc.setTextColor(...DARK_SLATE);
  doc.text(`MATRIKS MONITORING PERGERAKAN HM/KM UNIT HARIAN — ${monthLabel.toUpperCase()}`, 148.5, 20.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...MUTED_GRAY);
  doc.text(
    `HM Mon.: HM Terakhir Seluruh Modul (M1, M3, M4, M5, M7)   |   Tgl 1–31: Distribusi Fuel Modul 4   |   Filter: ${filterInfo}`,
    148.5,
    25,
    { align: 'center' }
  );
  doc.text(
    `Total Baris: ${stats.totalUnits} Unit   |   Unit Ada Data Fuel: ${stats.unitsWithData} Unit   |   Total Transaksi Fuel Bulan Ini: ${stats.totalFuelEntries}   |   Dicetak: ${nowStr}`,
    148.5,
    29,
    { align: 'center' }
  );

  const dayHeaders = Array.from({ length: 31 }, (_, i) => String(i + 1));
  const colStyles: Record<number, any> = {
    0: { cellWidth: 18, fontStyle: 'bold', halign: 'left' },
    1: { cellWidth: 25, halign: 'left' },
    2: { cellWidth: 16, halign: 'right', fontStyle: 'bold' },
  };
  for (let d = 0; d < 31; d++) {
    colStyles[3 + d] = { cellWidth: 7.0, halign: 'right' };
  }

  autoTable(doc, {
    startY: 32,
    head: [['No Unit', 'Jenis Alat', 'HM Mon.', ...dayHeaders]],
    body: rows.map((r) => [r.cnNew, r.jenis, r.latestHm, ...r.days]),
    theme: 'grid',
    headStyles: {
      fillColor: DARK_SLATE,
      textColor: [255, 255, 255],
      fontSize: 5.5,
      halign: 'center',
      cellPadding: 0.9,
    },
    bodyStyles: {
      fontSize: 5.2,
      textColor: DARK_SLATE,
      cellPadding: 0.85,
      valign: 'middle',
    },
    columnStyles: colStyles,
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 10, right: 10 },
  });

  let finalY = (doc as any).lastAutoTable?.finalY || 140;
  if (finalY > 154) {
    doc.addPage();
    finalY = 20;
  } else {
    finalY += 10;
  }

  drawThreeSignatories(doc, finalY, [
    {
      title: 'Dibuat Oleh:',
      name: currentUser.fullName || currentUser.username,
      role: 'Planner / Admin Maintenance',
    },
    {
      title: 'Diperiksa Oleh:',
      name: 'Supervisor Maintenance',
      role: 'Pengawas Workshop',
    },
    {
      title: 'Disetujui Oleh:',
      name: 'Dodik Mariyadi',
      role: 'Kabag Workshop PT BKWA',
    },
  ]);

  return finalizePdf(doc, `Monitoring_HM_KM_${safeMonth}_PT_BKWA.pdf`, `Monitoring HM/KM ${monthLabel}`);
}

// ============================================================================
// 12. MODUL 2: Tab 4 - Rekap Performa Kehadiran & Cuti Tim (1 Tahun)
// ============================================================================
export function generateManpowerPerformanceTeamPDF({
  year,
  filterInfo,
  companyWorkingDays,
  holidayCount,
  rows,
  currentUser,
}: {
  year: number;
  filterInfo: string;
  companyWorkingDays: number;
  holidayCount: number;
  rows: EmployeeAnnualPerformance[];
  currentUser: UserAccount;
}): GeneratedPDFResult {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED_GRAY);
  doc.text('DIVISI WORKSHOP & MAINTENANCE — MANPOWER EVALUATION', 12, 10);
  doc.setTextColor(180, 83, 9);
  doc.text(`MODUL 2 — EVALUASI TAHUNAN ${year}`, 285, 10, { align: 'right' });

  doc.setFontSize(14);
  doc.setTextColor(...PRIMARY_AMBER);
  doc.text('PT BATU KALI WELANG AMPUH (ETIKA09)', 148.5, 16, { align: 'center' });

  doc.setFontSize(10.5);
  doc.setTextColor(...DARK_SLATE);
  doc.text(`REKAP PERFORMA KEHADIRAN & SISA CUTI KARYAWAN TAHUN ${year}`, 148.5, 21.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED_GRAY);
  doc.text(
    `Jam Kerja: Sen-Jum 07:00-16:00 | Hari Kerja Efektif: ${companyWorkingDays} Hari (${holidayCount} Tgl Merah) | Filter: ${filterInfo}`,
    148.5,
    26,
    { align: 'center' }
  );
  doc.text(
    `Rumus: (Hadir Normal + Lembur Tgl Merah) / Hari Kerja Efektif × 100% (Cuti tidak mengurangi performa) | Dicetak: ${nowStr}`,
    148.5,
    30,
    { align: 'center' }
  );

  const avgPerf =
    rows.length > 0
      ? (rows.reduce((s, r) => s + r.performancePct, 0) / rows.length).toFixed(1)
      : '0.0';

  autoTable(doc, {
    startY: 34,
    head: [[
      'No',
      'Nama Karyawan',
      'Jabatan',
      'Join Date / Masa Kerja',
      'HK',
      'Hadir',
      'Ijin',
      'Sakit',
      'Alpha',
      'Non-Cuti',
      'Jatah Cuti',
      'Cuti Pakai',
      'Sisa Cuti',
      'Lembur (Libur)',
      'Performa (%)',
    ]],
    body: rows.map((r, idx) => [
      String(idx + 1),
      `${r.manpower.nama || '-'}\nNIK: ${r.manpower.nik || '-'}`,
      r.manpower.jabatan || '-',
      `${r.tenure.joinDateYmd || '-'}\n(${r.tenure.label})`,
      String(r.hariKerjaEfektif),
      String(r.kehadiranNormal),
      String(r.ijinCount),
      String(r.sakitCount),
      String(r.alphaCount),
      String(r.totalTidakMasukNonCuti),
      String(r.jatahCutiTahunan),
      String(r.cutiTerpakai),
      r.overCuti > 0 ? `0 (+${r.overCuti})` : String(r.sisaCuti),
      `${r.lemburTotalCount}x (${r.lemburLiburCount} Lbr)`,
      `${r.performancePct.toFixed(1)}%`,
    ]),
    theme: 'grid',
    headStyles: {
      fillColor: DARK_SLATE,
      textColor: [255, 255, 255],
      fontSize: 6.5,
      halign: 'center',
      valign: 'middle',
      cellPadding: 1.4,
    },
    bodyStyles: {
      fontSize: 6.3,
      textColor: DARK_SLATE,
      cellPadding: 1.3,
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 40, fontStyle: 'bold' },
      2: { cellWidth: 27 },
      3: { cellWidth: 28 },
      4: { cellWidth: 11, halign: 'right' },
      5: { cellWidth: 12, halign: 'right' },
      6: { cellWidth: 11, halign: 'right' },
      7: { cellWidth: 11, halign: 'right' },
      8: { cellWidth: 12, halign: 'right' },
      9: { cellWidth: 15, halign: 'right', fontStyle: 'bold' },
      10: { cellWidth: 15, halign: 'right' },
      11: { cellWidth: 15, halign: 'right' },
      12: { cellWidth: 15, halign: 'right', fontStyle: 'bold' },
      13: { cellWidth: 26, halign: 'right' },
      14: { cellWidth: 22, halign: 'right', fontStyle: 'bold' },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 12, right: 12 },
  });

  let finalY = (doc as any).lastAutoTable?.finalY || 140;
  if (finalY > 152) {
    doc.addPage();
    finalY = 20;
  } else {
    finalY += 8;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...DARK_SLATE);
  doc.text(`Total Karyawan Dievaluasi: ${rows.length} Orang   |   Rata-rata Performa Kehadiran: ${avgPerf}%`, 12, finalY);

  drawThreeSignatories(doc, finalY + 6, [
    {
      title: 'Dibuat Oleh:',
      name: currentUser.fullName || currentUser.username,
      role: 'Administrasi Workshop',
    },
    {
      title: 'Diperiksa Oleh:',
      name: 'Supervisor Maintenance',
      role: 'Pengawas Operasional',
    },
    {
      title: 'Disetujui Oleh:',
      name: 'Dodik Mariyadi',
      role: 'Kabag Workshop PT BKWA',
    },
  ]);

  return finalizePdf(doc, `Rekap_Performa_Karyawan_${year}_PT_BKWA.pdf`, `Evaluasi Performa ${year}`);
}

// ============================================================================
// 13. MODUL 2: Tab 4 - Kartu Evaluasi Individu Karyawan (1 Tahun)
// ============================================================================
export function generateEmployeeEvaluationCardPDF({
  employee,
  currentUser,
}: {
  employee: EmployeeAnnualPerformance;
  currentUser: UserAccount;
}): GeneratedPDFResult {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
  const mp = employee.manpower;
  const safeName = String(mp.nama || mp.nik || 'Karyawan').replace(/[^a-zA-Z0-9_-]/g, '_');

  // Header Perusahaan
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED_GRAY);
  doc.text('PT BATU KALI WELANG AMPUH (ETIKA09)', 14, 11);
  doc.setTextColor(180, 83, 9);
  doc.text(`KARTU EVALUASI TAHUNAN ${employee.year}`, 196, 11, { align: 'right' });

  doc.setFontSize(13.5);
  doc.setTextColor(...DARK_SLATE);
  doc.text('LAPORAN PERFORMA KEHADIRAN & CUTI KARYAWAN', 105, 18, { align: 'center' });

  doc.setDrawColor(180, 83, 9);
  doc.setLineWidth(0.6);
  doc.line(14, 21.5, 196, 21.5);

  // Identitas Karyawan + Skor Performa
  autoTable(doc, {
    startY: 25,
    body: [
      [
        { content: 'Nama Lengkap', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        mp.nama || '-',
        { content: 'NIK', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        mp.nik || '-',
      ],
      [
        { content: 'Jabatan / Divisi', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        mp.jabatan || '-',
        { content: 'Status Karyawan', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        mp.statusKaryawan || '-',
      ],
      [
        { content: 'Join Date / Masa Kerja', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        `${employee.tenure.joinDateYmd || '-'} (${employee.tenure.label})`,
        { content: 'Periode Evaluasi', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
        `${employee.effectiveStartYmd} s/d ${employee.effectiveEndYmd}`,
      ],
    ],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2, textColor: DARK_SLATE },
    columnStyles: {
      0: { cellWidth: 38 },
      1: { cellWidth: 56 },
      2: { cellWidth: 36 },
      3: { cellWidth: 52 },
    },
    margin: { left: 14, right: 14 },
  });

  let y = (doc as any).lastAutoTable.finalY + 5;

  // Ringkasan KPI Kehadiran, Absen Non-Cuti, Cuti, & Lembur
  autoTable(doc, {
    startY: y,
    head: [[
      'Hari Kerja',
      'Hadir Normal',
      'Ijin',
      'Sakit',
      'Alpha',
      'Absen Non-Cuti',
      'Jatah Cuti',
      'Cuti Pakai',
      'Sisa Cuti',
      'Lembur (Libur)',
      'Performa',
    ]],
    body: [[
      String(employee.hariKerjaEfektif),
      String(employee.kehadiranNormal),
      String(employee.ijinCount),
      String(employee.sakitCount),
      String(employee.alphaCount),
      String(employee.totalTidakMasukNonCuti),
      String(employee.jatahCutiTahunan),
      String(employee.cutiTerpakai),
      employee.overCuti > 0 ? `0 (+${employee.overCuti})` : String(employee.sisaCuti),
      `${employee.lemburTotalCount}x (${employee.lemburLiburCount} Lbr)`,
      `${employee.performancePct.toFixed(1)}%`,
    ]],
    theme: 'grid',
    headStyles: { fillColor: DARK_SLATE, textColor: [255, 255, 255], fontSize: 6.8, halign: 'center' },
    bodyStyles: { fontSize: 8, fontStyle: 'bold', halign: 'center', textColor: DARK_SLATE },
    margin: { left: 14, right: 14 },
  });

  y = (doc as any).lastAutoTable.finalY + 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...MUTED_GRAY);
  doc.text(
    `Keterangan Rumus: (${employee.kehadiranNormal} Hadir Normal + ${employee.lemburLiburCount} Hari Lembur Tgl Merah/Libur) / ${employee.hariKerjaEfektif} Hari Kerja Efektif = ${employee.performancePct.toFixed(1)}%. Status Cuti memotong jatah cuti tahunan tanpa mengurangi persentase performa.`,
    14,
    y,
    { maxWidth: 182 }
  );

  y += 9;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...DARK_SLATE);
  doc.text(`Rincian Rekap Bulanan Tahun ${employee.year}`, 14, y);

  autoTable(doc, {
    startY: y + 2,
    head: [['Bulan', 'HK', 'Hadir', 'Ijin', 'Sakit', 'Alpha', 'Cuti', 'Dinas Luar', 'Lembur', 'Lbr Tgl Merah', 'Jam Lembur', 'Performa']],
    body: employee.monthlyBreakdown.map((m) => [
      m.monthLabel,
      String(m.hariKerja),
      String(m.hadirNormal),
      String(m.ijin),
      String(m.sakit),
      String(m.alpha),
      String(m.cuti),
      String(m.dinasLuar),
      String(m.lemburTotal),
      String(m.lemburLibur),
      m.lemburHours > 0 ? `${m.lemburHours} j` : '-',
      m.hariKerja > 0 || m.lemburLibur > 0 ? `${m.performancePct.toFixed(1)}%` : '-',
    ]),
    theme: 'grid',
    headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontSize: 6.5, halign: 'center' },
    bodyStyles: { fontSize: 6.5, textColor: DARK_SLATE, cellPadding: 1.1 },
    columnStyles: {
      0: { cellWidth: 24, fontStyle: 'bold' },
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right' },
      9: { halign: 'right' },
      10: { halign: 'right' },
      11: { halign: 'right', fontStyle: 'bold' },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  y = (doc as any).lastAutoTable.finalY + 6;

  // Rincian Daftar Tanggal Ijin, Sakit, Alpha, Cuti & Lembur
  const importantEvents = employee.recordsInYear.filter((r) => {
    const k = String(r.keterangan || '').trim().toLowerCase();
    return k !== 'hadir' || r.isHolidayOrWeekend;
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...DARK_SLATE);
  doc.text(`Daftar Kronologis Catatan Ketidakhadiran, Cuti & Lembur (${importantEvents.length} Catatan)`, 14, y);

  autoTable(doc, {
    startY: y + 2,
    head: [['Tanggal', 'Status / Keterangan', 'Jam Kerja / Lembur', 'Hari Libur / Tgl Merah', 'Catatan']],
    body:
      importantEvents.length > 0
        ? importantEvents.map((ev) => [
            ev.tanggal || '-',
            ev.keterangan || '-',
            ev.isFullday ? 'Fullday' : `${ev.jamStart || '-'} - ${ev.jamStop || '-'}${ev.parsedHours > 0 ? ` (${ev.parsedHours}j)` : ''}`,
            ev.isHolidayOrWeekend ? ev.holidayName || 'Hari Libur' : 'Hari Kerja',
            ev.catatan || '-',
          ])
        : [['-', 'Tidak ada catatan Ijin / Sakit / Alpha / Cuti / Lembur pada tahun ini.', '-', '-', '-']],
    theme: 'grid',
    headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontSize: 6.8 },
    bodyStyles: { fontSize: 6.6, textColor: DARK_SLATE, cellPadding: 1.2 },
    columnStyles: {
      0: { cellWidth: 22 },
      1: { cellWidth: 34, fontStyle: 'bold' },
      2: { cellWidth: 34 },
      3: { cellWidth: 34 },
      4: { cellWidth: 58 },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  let finalY = (doc as any).lastAutoTable?.finalY || 220;
  if (finalY > 245) {
    doc.addPage();
    finalY = 20;
  } else {
    finalY += 8;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...MUTED_GRAY);
  doc.text(`Dicetak pada: ${nowStr} • Dokumen Evaluasi Tahunan Karyawan PT BKWA`, 14, finalY);

  drawThreeSignatories(doc, finalY + 6, [
    {
      title: 'Karyawan Yang Dievaluasi:',
      name: mp.nama || 'Karyawan',
      role: mp.jabatan || 'Personil',
    },
    {
      title: 'Dibuat / Diperiksa Oleh:',
      name: currentUser.fullName || currentUser.username,
      role: 'Administrasi / Supervisor',
    },
    {
      title: 'Mengetahui / Menyetujui:',
      name: 'Dodik Mariyadi',
      role: 'Kabag Workshop PT BKWA',
    },
  ]);

  return finalizePdf(doc, `Evaluasi_Tahunan_${safeName}_${employee.year}.pdf`, `Evaluasi ${mp.nama || ''} (${employee.year})`);
}

// ============================================================================
// 11. MODUL 3: Cetak Detail Drill-Down Hasil Pareto, PA, MTBF, MTTR & Bottleneck
// ============================================================================
export function generateMaintenanceDrilldownPDF({
  title,
  subtitle,
  filterContextLabel,
  summaryMetrics,
  mode,
  breakdownRecords,
  bottleneckEntries,
  currentUser,
}: {
  title: string;
  subtitle: string;
  filterContextLabel: string;
  summaryMetrics: Array<{ label: string; value: string }>;
  mode: 'BREAKDOWN' | 'BOTTLENECK';
  breakdownRecords: BreakdownWithComputed[];
  bottleneckEntries: BottleneckUpdateRecordRef[];
  currentUser?: UserAccount | null;
}): GeneratedPDFResult {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
  const dateStr = new Date().toISOString().split('T')[0];
  const exporterName = currentUser?.fullName || currentUser?.username || 'Admin Workshop';
  const safeSlug = title.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'Detail';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED_GRAY);
  doc.text('PT BATU KALI WELANG AMPUH (ETIKA09) • DIVISI MAINTENANCE', 14, 11);
  doc.setTextColor(...PRIMARY_AMBER);
  doc.text('DETAIL HASIL ANALISIS & PARETO', 283, 11, { align: 'right' });

  doc.setFontSize(13.5);
  doc.setTextColor(...DARK_SLATE);
  doc.text(title.toUpperCase(), 148.5, 17.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...MUTED_GRAY);
  doc.text(`${subtitle}   •   ${filterContextLabel}`, 148.5, 22.8, { align: 'center' });
  doc.setFontSize(7.2);
  doc.text(`Dicetak: ${nowStr}   |   Oleh: ${exporterName}`, 148.5, 27.2, { align: 'center' });
  doc.setDrawColor(203, 213, 225);
  doc.line(14, 30, 283, 30);

  const metricsToDraw = summaryMetrics.slice(0, 4);
  if (metricsToDraw.length > 0) {
    const gap = 4;
    const totalW = 269;
    const cardW = (totalW - gap * (metricsToDraw.length - 1)) / metricsToDraw.length;
    metricsToDraw.forEach((m, idx) => {
      const x = 14 + idx * (cardW + gap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(x, 32.5, cardW, 11, 1.5, 1.5, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.setTextColor(...MUTED_GRAY);
      doc.text(m.label.toUpperCase(), x + cardW / 2, 36.2, { align: 'center' });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(...DARK_SLATE);
      doc.text(m.value, x + cardW / 2, 41.2, { align: 'center' });
    });
  }

  const startY = metricsToDraw.length > 0 ? 46.5 : 34;

  if (mode === 'BOTTLENECK') {
    autoTable(doc, {
      startY,
      head: [['No', 'No Notif', 'Tgl BD', 'Tgl Update', 'No Unit', 'Nama Alat', 'Jenis', 'Progress Update', 'Status Unit', 'Detail / Catatan', 'Diupdate Oleh']],
      body: bottleneckEntries.length > 0
        ? bottleneckEntries.map((e, i) => [
            String(i + 1),
            e.noNotifikasi || '-',
            e.tanggal || '-',
            e.updateDate || '-',
            e.noUnit || '-',
            e.namaAlat || '-',
            e.jenis || '-',
            e.progress || '-',
            e.statusUnitEfektif === 'LIMIT OPERASI' ? 'READY (LIMIT OPS)' : e.statusUnitEfektif || '-',
            e.detailKerusakan || '-',
            e.updatedBy || '-',
          ])
        : [['-', '-', '-', '-', '-', 'Tidak ada entri riwayat update pada filter ini.', '-', '-', '-', '-', '-']],
      theme: 'grid',
      headStyles: { fillColor: DARK_SLATE, textColor: [255, 255, 255], fontSize: 6.8, halign: 'center' },
      bodyStyles: { fontSize: 6.5, textColor: DARK_SLATE, cellPadding: 1.4 },
      columnStyles: {
        0: { halign: 'center', cellWidth: 8 },
        1: { fontStyle: 'bold', textColor: PRIMARY_AMBER, cellWidth: 20 },
        4: { fontStyle: 'bold', cellWidth: 20 },
        7: { fontStyle: 'bold', cellWidth: 28 },
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 14, right: 14 },
    });
  } else {
    autoTable(doc, {
      startY,
      head: [['No', 'No Notif', 'Tgl BD', 'No Unit', 'Nama Alat', 'Jenis', 'Komponen', 'Durasi BD', 'Status Efektif', 'Progress Terkini', 'Detail Problem / Kerusakan']],
      body: breakdownRecords.length > 0
        ? breakdownRecords.map((b, i) => [
            String(i + 1),
            b.noNotifikasi || b.noMaintenanceOrder || '-',
            `${b.tanggal} ${b.jamBreakdown || ''}`.trim(),
            b.noUnit || '-',
            b.namaAlat || b.noLama || '-',
            b.jenis || '-',
            b.component || '-',
            `${b.periodBreakdownHours} Jam`,
            b.isLimitOperasi ? 'READY (LIMIT OPS)' : b.isReadyEquivalent ? 'READY' : 'BREAKDOWN',
            b.progress || '-',
            b.detailKerusakan || b.detailProblem || '-',
          ])
        : [['-', '-', '-', '-', '-', 'Tidak ada data breakdown pada kategori ini.', '-', '-', '-', '-', '-']],
      theme: 'grid',
      headStyles: { fillColor: DARK_SLATE, textColor: [255, 255, 255], fontSize: 6.8, halign: 'center' },
      bodyStyles: { fontSize: 6.5, textColor: DARK_SLATE, cellPadding: 1.4 },
      columnStyles: {
        0: { halign: 'center', cellWidth: 8 },
        1: { fontStyle: 'bold', textColor: PRIMARY_AMBER, cellWidth: 20 },
        3: { fontStyle: 'bold', cellWidth: 20 },
        7: { halign: 'right', fontStyle: 'bold', cellWidth: 18 },
        8: { halign: 'center', fontStyle: 'bold', cellWidth: 28 },
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 14, right: 14 },
    });
  }

  let finalY = (doc as any).lastAutoTable?.finalY || 140;
  if (finalY > 158) {
    doc.addPage();
    finalY = 22;
  } else {
    finalY += 10;
  }

  drawThreeSignatories(doc, finalY, [
    { title: 'Dibuat Oleh:', name: exporterName, role: 'Administrasi Workshop' },
    { title: 'Diperiksa Oleh:', name: 'Staff Administrasi', role: 'Administrasi Workshop' },
    { title: 'Disetujui Oleh:', name: 'Dodik Mariyadi', role: 'Kabag Workshop PT BKWA' },
  ]);

  return finalizePdf(doc, `Detail_${safeSlug}_PT_BKWA_${dateStr}.pdf`, `Detail Analisis: ${title}`);
}
