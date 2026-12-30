import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { 
  AssetUnit,
  BreakdownRecord, 
  BreakdownPartJasaItem, 
  P2HRecord, 
  UserAccount,
  FuelStockInputRecord,
  FuelTransferRecord,
  FuelDistributionRecord,
  OutFieldFuelRecord,
  OilDistributionRecord,
  OilStockInputRecord,
  InventoryPeriodBalance,
  ManpowerData,
  RplPackage,
  MasterPartItem,
  MasterPartInterchangeItem,
  PurchaseRequest
} from '../types';
import { ReportSignatories } from './reportSignatories';
import {
  FogReportCategory,
  FogConsumptionUnitRow,
  formatShortDateHeader,
  formatConsumptionStatusLabel,
} from './fogConsumptionReport';

export interface GeneratedPDFResult {
  doc: jsPDF;
  blob: Blob;
  blobUrl: string;
  filename: string;
  download: () => void;
}

/**
 * Utility untuk men-generate Dokumen Permintaan Part & Jasa Breakdown ke PDF
 * Ditujukan untuk dikirim ke Head Office Malang sebagai laporan resmi.
 * Mengembalikan objek GeneratedPDFResult yang dapat digunakan untuk Pratinjau (Preview) maupun Download.
 */
export const generatePartRequirementPDF = (
  breakdown: BreakdownRecord,
  parts: BreakdownPartJasaItem[],
  currentUser: UserAccount,
  signatories?: Partial<ReportSignatories>
): GeneratedPDFResult => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const moNumber = breakdown.noMaintenanceOrder || breakdown.noNotifikasi || '-';
  const notifNumber = breakdown.noNotifikasi || '-';
  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
  const dateStr = breakdown.tanggal || new Date().toISOString().split('T')[0];

  // Primary colors
  const primaryColor: [number, number, number] = [180, 83, 9]; // Amber-700
  const darkTextColor: [number, number, number] = [30, 41, 59]; // Slate-800
  const grayTextColor: [number, number, number] = [100, 116, 139]; // Slate-500

  // 1. KOP SURAT
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...grayTextColor);
  doc.text('DIVISI MAINTENANCE & ALAT BERAT • SITE QUARRY PURWOSARI', 14, 15);

  doc.setFontSize(9);
  doc.setTextColor(190, 18, 60); // Rose-700
  doc.text('TUJUAN LAPORAN: HEAD OFFICE MALANG', 196, 15, { align: 'right' });

  // Company Name
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...primaryColor);
  doc.text('PT BATU KALI WELANG AMPUH', 105, 23, { align: 'center' });

  // Document Title
  doc.setFontSize(11);
  doc.setTextColor(...darkTextColor);
  doc.text('FORMULIR PERMINTAAN & KEBUTUHAN SPARE PART ALAT BERAT', 105, 29, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...grayTextColor);
  doc.text(
    `No. MO: ${moNumber}  |  No. Notifikasi: ${notifNumber}  |  Tanggal Kejadian: ${dateStr}  |  Waktu Cetak: ${nowStr}`,
    105,
    34,
    { align: 'center' }
  );

  // Line separator
  doc.setDrawColor(203, 213, 225); // Slate-300
  doc.setLineWidth(0.6);
  doc.line(14, 37, 196, 37);

  // 2. IDENTITAS DETAIL UNIT & PROBLEM
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...darkTextColor);
  doc.text('A. IDENTITAS UNIT & DETAIL KERUSAKAN', 14, 43);

  const mechanicsStr =
    [breakdown.pic1, breakdown.pic2, breakdown.pic3].filter(Boolean).join(', ') ||
    breakdown.pelapor ||
    '-';

  const unitDetails = [
    [
      { content: 'No. Unit (CN):', styles: { fontStyle: 'bold' as const } },
      { content: breakdown.noUnit || '-', styles: { fontStyle: 'bold' as const, textColor: [217, 119, 6] as [number, number, number] } },
      { content: 'Nama Alat / Merk:', styles: { fontStyle: 'bold' as const } },
      { content: breakdown.namaAlat || breakdown.noLama || '-' },
    ],
    [
      { content: 'Jenis Alat:', styles: { fontStyle: 'bold' as const } },
      { content: breakdown.jenis || '-' },
      { content: 'Komponen Rusak:', styles: { fontStyle: 'bold' as const } },
      { content: breakdown.component || '-', styles: { fontStyle: 'bold' as const, textColor: [225, 29, 72] as [number, number, number] } },
    ],
    [
      { content: 'Jam Mulai Breakdown:', styles: { fontStyle: 'bold' as const } },
      { content: breakdown.jamBreakdown ? `Pukul ${breakdown.jamBreakdown}` : '-' },
      { content: 'Jam Kerja Perbaikan:', styles: { fontStyle: 'bold' as const } },
      { content: breakdown.jamStart ? `${breakdown.jamStart} s/d ${breakdown.jamFinish || 'Proses'}` : '-' },
    ],
    [
      { content: 'Status Unit:', styles: { fontStyle: 'bold' as const } },
      { content: `${breakdown.statusUnit || 'BREAKDOWN'} (${breakdown.progress || 'On Progress'})` },
      { content: 'Teknisi Mekanik (PIC):', styles: { fontStyle: 'bold' as const } },
      { content: mechanicsStr },
    ],
    [
      { content: 'Keluhan / Problem Awal:', styles: { fontStyle: 'bold' as const } },
      { content: breakdown.detailProblem || '-', colSpan: 3 },
    ],
    [
      { content: 'Detail Kerusakan / Tindakan:', styles: { fontStyle: 'bold' as const } },
      { content: breakdown.detailKerusakan || '-', colSpan: 3 },
    ],
  ];

  autoTable(doc, {
    startY: 46,
    body: unitDetails,
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 35, fillColor: [248, 250, 252] },
      1: { cellWidth: 55 },
      2: { cellWidth: 35, fillColor: [248, 250, 252] },
      3: { cellWidth: 57 },
    },
    margin: { left: 14, right: 14 },
  });

  // @ts-ignore
  const afterUnitY = doc.lastAutoTable.finalY + 6;

  // 3. TABEL DAFTAR KEBUTUHAN SPARE PART & JASA
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...darkTextColor);
  doc.text(`B. RINCIAN KEBUTUHAN SPARE PART & JASA (TOTAL: ${parts.length} ITEM)`, 14, afterUnitY);

  const partsRows =
    parts.length > 0
      ? parts.map((item, idx) => [
          idx + 1,
          item.jenis || 'Part',
          item.namaPart || '-',
          item.partNumber || '-',
          item.qty,
          item.satuan || 'Pcs',
          breakdown.statusUnit === 'READY'
            ? 'Sudah Terpasang'
            : breakdown.statusUnit === 'PLANNING'
            ? 'Perencanaan (Planning Backlog)'
            : 'Dibutuhkan Segera (Urgent)',
        ])
      : [
          [
            {
              content: 'Belum ada daftar part/jasa yang dicatat untuk perbaikan unit ini.',
              colSpan: 7,
              styles: { halign: 'center' as const, fontStyle: 'italic' as const, textColor: [148, 163, 184] as [number, number, number] },
            },
          ],
        ];

  autoTable(doc, {
    startY: afterUnitY + 3,
    head: [
      ['No', 'Tipe', 'Nama Part / Deskripsi Material', 'Part Number (P/N)', 'Qty', 'Satuan', 'Keterangan'],
    ],
    body: partsRows,
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      halign: 'center',
      cellPadding: 2.5,
    },
    styles: {
      fontSize: 8,
      cellPadding: 2.2,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 16, halign: 'center' },
      2: { cellWidth: 62 },
      3: { cellWidth: 35, fontStyle: 'bold', textColor: [180, 83, 9] },
      4: { cellWidth: 14, halign: 'right', fontStyle: 'bold' },
      5: { cellWidth: 16, halign: 'center' },
      6: { cellWidth: 29 },
    },
    margin: { left: 14, right: 14 },
  });

  // @ts-ignore
  let currentY = doc.lastAutoTable.finalY + 4;

  // Catatan Tambahan jika ada
  if (breakdown.remark) {
    if (currentY > 240) {
      doc.addPage();
      currentY = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(180, 83, 9);
    doc.text('Catatan Tambahan Lapangan:', 14, currentY);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...darkTextColor);
    doc.text(breakdown.remark, 14, currentY + 4);
    currentY += 10;
  }

  // Cek apakah halaman cukup untuk tanda tangan
  if (currentY > 230) {
    doc.addPage();
    currentY = 25;
  }

  // 4. LEMBAR PENGESAHAN (SIGNATURES)
  const sigBoxY = Math.max(currentY + 5, 240);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...darkTextColor);

  const namaPembuat = signatories?.pembuatName || currentUser.fullName || currentUser.username || 'Admin Workshop';
  const jabatanPembuat = signatories?.pembuatJabatan || 'Administrasi';
  const namaDiperiksa = signatories?.diperiksaName || 'Staff Administrasi';
  const jabatanDiperiksa = signatories?.diperiksaJabatan || 'Administrasi';
  const namaDisetujui = signatories?.disetujuiName || signatories?.diketahuiName || 'Dodik Mariyadi';
  const jabatanDisetujui = signatories?.disetujuiJabatan || signatories?.diketahuiJabatan || 'Kabag Workshop';

  // Kolom 1: Di Buat Oleh (Dropdown Modul 2 Jabatan Administrasi)
  doc.text('Di Buat Oleh,', 42, sigBoxY, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(jabatanPembuat, 42, sigBoxY + 4, { align: 'center' });
  doc.line(20, sigBoxY + 22, 64, sigBoxY + 22);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...darkTextColor);
  doc.text(`( ${namaPembuat} )`, 42, sigBoxY + 26, { align: 'center' });

  // Kolom 2: Diperiksa Oleh (Dropdown Modul 2 Jabatan Administrasi)
  doc.setFont('helvetica', 'normal');
  doc.text('Diperiksa Oleh,', 105, sigBoxY, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(jabatanDiperiksa, 105, sigBoxY + 4, { align: 'center' });
  doc.line(83, sigBoxY + 22, 127, sigBoxY + 22);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...darkTextColor);
  doc.text(`( ${namaDiperiksa} )`, 105, sigBoxY + 26, { align: 'center' });

  // Kolom 3: Disetujui Oleh (Kabag Workshop - Dodik Mariyadi)
  doc.setFont('helvetica', 'normal');
  doc.text('Disetujui Oleh,', 168, sigBoxY, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(jabatanDisetujui, 168, sigBoxY + 4, { align: 'center' });
  doc.line(146, sigBoxY + 22, 190, sigBoxY + 22);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...darkTextColor);
  doc.text(`( ${namaDisetujui} )`, 168, sigBoxY + 26, { align: 'center' });

  // Footer on all pages
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `PT BATU KALI WELANG AMPUH • Laporan Kebutuhan Part MO: ${moNumber} (Unit ${breakdown.noUnit}) • Halaman ${i} dari ${totalPages}`,
      105,
      290,
      { align: 'center' }
    );
  }

  // Generate blob URL & filename
  const cleanMo = String(moNumber).replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanUnit = String(breakdown.noUnit).replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Permintaan_Part_MO_${cleanMo}_Unit_${cleanUnit}_PT_BATU_KALI_WELANG_AMPUH_${dateStr}.pdf`;
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const download = () => doc.save(filename);

  return { doc, blob, blobUrl, filename, download };
};

/**
 * Utility untuk mengekspor Formulir Permintaan Part & Jasa Breakdown langsung ke file PDF
 */
export const exportPartRequirementToPDF = (
  breakdown: BreakdownRecord,
  parts: BreakdownPartJasaItem[],
  currentUser: UserAccount,
  signatories?: Partial<ReportSignatories>
): GeneratedPDFResult => {
  const result = generatePartRequirementPDF(breakdown, parts, currentUser, signatories);
  result.download();
  return result;
};

export interface DailyReportSignatoryOptions {
  pembuatName?: string;
  pembuatJabatan?: string;
  diperiksaName?: string;
  diperiksaJabatan?: string;
  diketahuiName?: string;
  diketahuiJabatan?: string;
  disetujuiName?: string;
  disetujuiJabatan?: string;
}

/**
 * Utility untuk men-generate Dokumen Laporan Harian Ready & Breakdown ke PDF
 * Ditujukan untuk dikirim setiap hari ke Head Office.
 * Mengembalikan GeneratedPDFResult untuk Preview maupun Download.
 */
export const generateDailyBreakdownPDF = (options: {
  selectedDate: string;
  formattedDate: string;
  totalMaster: number;
  readyCount: number;
  breakdownCount: number;
  availabilityRate: number;
  breakdownList: BreakdownRecord[];
  readyList: P2HRecord[];
  currentUser: UserAccount;
  signatories?: DailyReportSignatoryOptions;
}): GeneratedPDFResult => {
  const {
    selectedDate,
    formattedDate,
    totalMaster,
    readyCount,
    breakdownCount,
    availabilityRate,
    breakdownList,
    readyList,
    currentUser,
    signatories,
  } = options;

  // Menggunakan orientation landscape agar tabel operasional muat dengan baik dan mudah dibaca
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
  const exporterName = currentUser?.fullName || currentUser?.username || 'Staff Maintenance';

  const primaryColor: [number, number, number] = [180, 83, 9]; // Amber-700
  const darkTextColor: [number, number, number] = [30, 41, 59];
  const grayTextColor: [number, number, number] = [100, 116, 139];

  // 1. KOP SURAT
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...grayTextColor);
  doc.text('DIVISI MAINTENANCE & OPERASIONAL • QUARRY PURWOSARI', 14, 12);

  doc.setFontSize(9);
  doc.setTextColor(190, 18, 60);
  doc.text('LAPORAN HARIAN KE: HEAD OFFICE', 283, 12, { align: 'right' });

  // Company Name
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...primaryColor);
  doc.text('PT BATU KALI WELANG AMPUH', 148.5, 18, { align: 'center' });

  // Document Title
  doc.setFontSize(11);
  doc.setTextColor(...darkTextColor);
  doc.text('LAPORAN HARIAN KESIAPAN UNIT OPERASIONAL (READY & BREAKDOWN)', 148.5, 23.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...grayTextColor);
  doc.text(
    `Tanggal Laporan: ${formattedDate}   |   Waktu Cetak: ${nowStr}   |   Dibuat Oleh: ${exporterName}`,
    148.5,
    28,
    { align: 'center' }
  );

  // Line separator
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.6);
  doc.line(14, 30.5, 283, 30.5);

  // 2. METRIK KPI RINGKASAN
  const kpiData = [
    [
      { content: 'Total Unit Terdaftar', styles: { fontStyle: 'bold' as const, halign: 'center' as const } },
      { content: 'Unit Ready Operasi (P2H)', styles: { fontStyle: 'bold' as const, halign: 'center' as const, textColor: [22, 101, 52] as [number, number, number] } },
      { content: 'Unit Breakdown / Perbaikan', styles: { fontStyle: 'bold' as const, halign: 'center' as const, textColor: [153, 27, 27] as [number, number, number] } },
      { content: 'Kesiapan Armada (Availability)', styles: { fontStyle: 'bold' as const, halign: 'center' as const, textColor: [29, 78, 216] as [number, number, number] } },
    ],
    [
      { content: `${totalMaster} Unit`, styles: { fontStyle: 'bold' as const, halign: 'center' as const, fontSize: 10 } },
      { content: `${readyCount} Unit`, styles: { fontStyle: 'bold' as const, halign: 'center' as const, fontSize: 10, textColor: [22, 101, 52] as [number, number, number] } },
      { content: `${breakdownCount} Unit`, styles: { fontStyle: 'bold' as const, halign: 'center' as const, fontSize: 10, textColor: [153, 27, 27] as [number, number, number] } },
      { content: `${availabilityRate}%`, styles: { fontStyle: 'bold' as const, halign: 'center' as const, fontSize: 10, textColor: [29, 78, 216] as [number, number, number] } },
    ],
  ];

  autoTable(doc, {
    startY: 33,
    body: kpiData,
    theme: 'plain',
    styles: {
      cellPadding: 2,
      textColor: [30, 41, 59],
      fillColor: [248, 250, 252],
      lineColor: [203, 213, 225],
      lineWidth: 0.3,
    },
    margin: { left: 14, right: 14 },
  });

  // @ts-ignore
  let tableStartY = doc.lastAutoTable.finalY + 5;

  // 3. TABEL 1: DAFTAR UNIT BREAKDOWN (MODUL 3 MAINTENANCE)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(153, 27, 27); // Dark red
  doc.text(`1. DAFTAR UNIT BREAKDOWN & PERBAIKAN (${breakdownList.length} UNIT)`, 14, tableStartY);

  const breakdownRows =
    breakdownList.length > 0
      ? breakdownList.map((b, idx) => {
          const pic = [b.pic1, b.pic2, b.pic3].filter(Boolean).join(', ') || '-';
          const jamKerja = b.jamStart ? `${b.jamStart} - ${b.jamFinish || 'Proses'}` : '-';
          return [
            idx + 1,
            b.noMaintenanceOrder || b.noNotifikasi || '-',
            b.noUnit || '-',
            b.namaAlat || b.noLama || '-',
            b.tanggal ? `${b.tanggal} ${b.jamBreakdown || ''}` : '-',
            jamKerja,
            b.component || '-',
            b.detailKerusakan || b.detailProblem || '-',
            pic,
            `${b.statusUnit || 'BREAKDOWN'} (${b.progress || 'On Progress'})`,
            b.downtimeHours != null ? `${b.downtimeHours} Jam` : '-',
          ];
        })
      : [
          [
            {
              content: 'Tidak ada unit yang mengalami breakdown pada tanggal laporan ini.',
              colSpan: 11,
              styles: { halign: 'center' as const, fontStyle: 'italic' as const, textColor: [148, 163, 184] as [number, number, number] },
            },
          ],
        ];

  autoTable(doc, {
    startY: tableStartY + 2.5,
    head: [
      [
        'No',
        'No MO / Notif',
        'No Unit',
        'Nama Alat',
        'Tgl / Jam BD',
        'Jam Kerja',
        'Komponen Rusak',
        'Detail Masalah & Tindakan',
        'PIC Mekanik',
        'Status Unit & Progress',
        'Downtime',
      ],
    ],
    body: breakdownRows,
    theme: 'grid',
    headStyles: {
      fillColor: [153, 27, 27],
      textColor: [255, 255, 255],
      fontSize: 7.5,
      fontStyle: 'bold',
      halign: 'center',
      cellPadding: 2,
    },
    styles: {
      fontSize: 7,
      cellPadding: 1.8,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 26, fontStyle: 'bold' },
      2: { cellWidth: 18, fontStyle: 'bold', textColor: [180, 83, 9] },
      3: { cellWidth: 26 },
      4: { cellWidth: 22 },
      5: { cellWidth: 20 },
      6: { cellWidth: 24, fontStyle: 'bold', textColor: [153, 27, 27] },
      7: { cellWidth: 55 },
      8: { cellWidth: 28 },
      9: { cellWidth: 26 },
      10: { cellWidth: 16, halign: 'right' },
    },
    margin: { left: 14, right: 14 },
  });

  // @ts-ignore
  let afterBDY = doc.lastAutoTable.finalY + 6;

  // Jika posisi Y sudah melewati 140 mm, pindah halaman baru untuk Bagian 2
  if (afterBDY > 140) {
    doc.addPage();
    afterBDY = 15;
  }

  // 4. TABEL 2: DAFTAR UNIT READY OPERASI (FORM P2H MODUL 5)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(22, 101, 52); // Dark green
  doc.text(`2. DAFTAR UNIT READY OPERASIONAL (HASIL INSPEKSI FORM P2H MODUL 5: ${readyList.length} UNIT)`, 14, afterBDY);

  const readyRows =
    readyList.length > 0
      ? readyList.map((r, idx) => [
          idx + 1,
          r.noP2H || '-',
          r.noUnit || '-',
          r.namaAlat || '-',
          r.jenisAlat || '-',
          r.jam || '-',
          `${r.operatorName || '-'}${r.operatorJabatan ? ` (${r.operatorJabatan})` : ''}`,
          r.hmKm || 0,
          'LAYAK OPERASI (READY)',
          r.catatanUmum || '-',
        ])
      : [
          [
            {
              content: 'Belum ada data pengisian formulir P2H yang berstatus Layak Operasi pada tanggal ini.',
              colSpan: 10,
              styles: { halign: 'center' as const, fontStyle: 'italic' as const, textColor: [148, 163, 184] as [number, number, number] },
            },
          ],
        ];

  autoTable(doc, {
    startY: afterBDY + 2.5,
    head: [
      [
        'No',
        'No P2H',
        'No Unit (CN)',
        'Nama Alat',
        'Jenis Alat',
        'Jam P2H',
        'Operator / Inspektor',
        'HM / KM',
        'Status Kelayakan',
        'Catatan Temuan P2H',
      ],
    ],
    body: readyRows,
    theme: 'grid',
    headStyles: {
      fillColor: [22, 101, 52],
      textColor: [255, 255, 255],
      fontSize: 7.5,
      fontStyle: 'bold',
      halign: 'center',
      cellPadding: 2,
    },
    styles: {
      fontSize: 7,
      cellPadding: 1.8,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 26, fontStyle: 'bold' },
      2: { cellWidth: 20, fontStyle: 'bold', textColor: [22, 101, 52] },
      3: { cellWidth: 32 },
      4: { cellWidth: 24 },
      5: { cellWidth: 16 },
      6: { cellWidth: 40 },
      7: { cellWidth: 18, halign: 'right' },
      8: { cellWidth: 35, fontStyle: 'bold', textColor: [22, 101, 52] },
      9: { cellWidth: 50 },
    },
    margin: { left: 14, right: 14 },
  });

  // @ts-ignore
  let sigY = doc.lastAutoTable.finalY + 6;

  // Cek apakah muat untuk tanda tangan (landscape tinggi 210mm)
  if (sigY > 165) {
    doc.addPage();
    sigY = 20;
  }

  // 5. LEMBAR PENGESAHAN (VALIDASI 3 PIHAK SERAGAM SESUAI INSTRUKSI USER):
  // 1. Di Buat Oleh = Dropdown modul 2 jabatan administrasi
  // 2. Diperiksa Oleh = Dropdown modul 2 jabatan administrasi
  // 3. Disetujui Oleh = Kabag Workshop (Dodik Mariyadi)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...darkTextColor);

  const namaPembuat = signatories?.pembuatName || exporterName;
  const jabatanPembuat = signatories?.pembuatJabatan || 'Administrasi';
  const namaDiperiksa = signatories?.diperiksaName || 'Staff Administrasi';
  const jabatanDiperiksa = signatories?.diperiksaJabatan || 'Administrasi';
  const namaDisetujui = signatories?.disetujuiName || signatories?.diketahuiName || 'Dodik Mariyadi';
  const jabatanDisetujui = signatories?.disetujuiJabatan || signatories?.diketahuiJabatan || 'Kabag Workshop';

  // Kolom 1 (x=55): Di Buat Oleh (Administrasi)
  doc.text('Di Buat Oleh,', 55, sigY, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(jabatanPembuat, 55, sigY + 4, { align: 'center' });
  doc.line(25, sigY + 18, 85, sigY + 18);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...darkTextColor);
  doc.text(`( ${namaPembuat} )`, 55, sigY + 22, { align: 'center' });
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayTextColor);
  doc.text('Administrasi Workshop', 55, sigY + 26, { align: 'center' });

  // Kolom 2 (x=148.5): Diperiksa Oleh (Administrasi)
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...darkTextColor);
  doc.text('Diperiksa Oleh,', 148.5, sigY, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(jabatanDiperiksa, 148.5, sigY + 4, { align: 'center' });
  doc.line(118.5, sigY + 18, 178.5, sigY + 18);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...darkTextColor);
  doc.text(`( ${namaDiperiksa} )`, 148.5, sigY + 22, { align: 'center' });
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayTextColor);
  doc.text('Administrasi Workshop', 148.5, sigY + 26, { align: 'center' });

  // Kolom 3 (x=242): Disetujui Oleh (Kabag Workshop)
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...darkTextColor);
  doc.text('Disetujui Oleh,', 242, sigY, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(jabatanDisetujui, 242, sigY + 4, { align: 'center' });
  doc.line(212, sigY + 18, 272, sigY + 18);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...darkTextColor);
  doc.text(`( ${namaDisetujui} )`, 242, sigY + 22, { align: 'center' });
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayTextColor);
  doc.text('Kabag Workshop PT BKWA', 242, sigY + 26, { align: 'center' });

  // Footer di semua halaman
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `PT BATU KALI WELANG AMPUH • Laporan Harian Dikirim ke Head Office (${formattedDate}) • Halaman ${i} dari ${totalPages}`,
      148.5,
      203,
      { align: 'center' }
    );
  }

  // Generate blob URL & filename
  const cleanDate = (selectedDate || 'Semua').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Laporan_Harian_Breakdown_PT_BATU_KALI_WELANG_AMPUH_${cleanDate}.pdf`;
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const download = () => doc.save(filename);

  return { doc, blob, blobUrl, filename, download };
};

/**
 * Utility untuk mengekspor Laporan Harian Ready & Breakdown langsung ke file PDF
 */
export const exportDailyBreakdownToPDF = (options: {
  selectedDate: string;
  formattedDate: string;
  totalMaster: number;
  readyCount: number;
  breakdownCount: number;
  availabilityRate: number;
  breakdownList: BreakdownRecord[];
  readyList: P2HRecord[];
  currentUser: UserAccount;
  signatories?: DailyReportSignatoryOptions;
}): GeneratedPDFResult => {
  const result = generateDailyBreakdownPDF(options);
  result.download();
  return result;
};

/**
 * Utility untuk men-generate Dokumen Laporan Detail Riwayat Breakdown ke PDF
 * Mengembalikan GeneratedPDFResult untuk Preview maupun Download.
 */
export const generateDetailHistoryPDF = (
  breakdowns: BreakdownRecord[],
  selectedUnit: string,
  currentUser: UserAccount,
  signatories?: DailyReportSignatoryOptions,
  viewMode: 'CARDS' | 'TABLE' = 'CARDS'
): GeneratedPDFResult => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const isTableMode = viewMode === 'TABLE';
  const modeLabel = isTableMode ? 'Tabel Ringkas' : 'Kartu No MO (Rincian Harian)';
  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
  const exporterName = currentUser?.fullName || currentUser?.username || 'Staff Maintenance';
  const primaryColor: [number, number, number] = [180, 83, 9];
  const darkTextColor: [number, number, number] = [30, 41, 59];
  const grayTextColor: [number, number, number] = [100, 116, 139];

  const renderHeader = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...grayTextColor);
    doc.text('DIVISI MAINTENANCE & ALAT BERAT • QUARRY PURWOSARI', 14, 12);

    doc.setFontSize(9);
    doc.setTextColor(190, 18, 60);
    doc.text(
      isTableMode ? 'TABEL RINGKAS • HEAD OFFICE' : 'LAPORAN DETAIL KE: HEAD OFFICE',
      283,
      12,
      { align: 'right' }
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(...primaryColor);
    doc.text('PT BATU KALI WELANG AMPUH', 148.5, 18, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(...darkTextColor);
    doc.text(
      isTableMode
        ? 'RINGKASAN RIWAYAT BREAKDOWN & SPARE PART TERPASANG'
        : 'LAPORAN DETAIL RIWAYAT KERUSAKAN & PERBAIKAN ALAT BERAT',
      148.5,
      23.5,
      { align: 'center' }
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `Mode: ${modeLabel}   |   Unit Filter: ${selectedUnit || 'Semua Unit'}   |   Total Kasus MO: ${breakdowns.length}   |   Waktu Cetak: ${nowStr}   |   Oleh: ${exporterName}`,
      148.5,
      28,
      { align: 'center' }
    );

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.6);
    doc.line(14, 30.5, 283, 30.5);
  };

  renderHeader();

  let currentY = 34;

  if (breakdowns.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(...grayTextColor);
    doc.text('Tidak ada data riwayat kerusakan untuk kriteria filter yang dipilih.', 148.5, 45, { align: 'center' });
    currentY = 55;
  } else if (isTableMode) {
    // MODE TABEL RINGKAS: 1 tabel rapi mengikuti tampilan on-screen "Tabel Ringkas"
    const summaryRows = breakdowns.map((b, idx) => {
      const moNum = b.noMaintenanceOrder || b.noNotifikasi || '-';
      const notifInfo = b.noNotifikasi && b.noNotifikasi !== moNum ? `\nNotif: ${b.noNotifikasi}` : '';
      const unitInfo = `${b.noUnit || '-'}\n${b.namaAlat || b.noLama || '-'}${b.jenis ? ` (${b.jenis})` : ''}`;
      const dateLoc = `${b.tanggal || b.startJob || '-'}\n${b.lokasi || '-'}`;

      const updates = b.riwayatUpdate && b.riwayatUpdate.length > 0 ? b.riwayatUpdate : [];
      const latestUpdate = updates.length > 0 ? updates[updates.length - 1] : null;

      const problemText = latestUpdate?.detailPekerjaan || latestUpdate?.detailKerusakan || b.detailProblem || b.detailKerusakan || '-';
      const compProblem = `[${b.component || '-'}]\n${problemText}`;

      const statusText = (latestUpdate?.statusUnit || b.statusUnit || 'BREAKDOWN').toUpperCase().trim();
      const progressText = latestUpdate?.progress || b.progress || '';
      const statusCell = progressText ? `${statusText}\n(${progressText})` : statusText;

      const allParts: BreakdownPartJasaItem[] = [];
      const seenKey = new Set<string>();
      const addParts = (items?: BreakdownPartJasaItem[]) => {
        if (!items || !Array.isArray(items)) return;
        items.forEach((p) => {
          const key = `${p.jenis}-${p.partNumber || ''}-${p.namaPart || ''}`;
          if (!seenKey.has(key)) {
            seenKey.add(key);
            allParts.push(p);
          }
        });
      };
      addParts(b.partsJasa);
      b.riwayatUpdate?.forEach((u) => addParts(u.partsJasa));

      const partsText = allParts.length > 0
        ? allParts
            .map((p) => `• [${p.jenis || 'Part'}] ${p.namaPart || '-'}${p.partNumber ? ` (${p.partNumber})` : ''} — ${p.qty ?? 1} ${p.satuan || 'Pcs'}`)
            .join('\n')
        : 'Tidak ada part/jasa';

      const pics =
        (latestUpdate ? [latestUpdate.pic1, latestUpdate.pic2, latestUpdate.pic3].filter(Boolean).join(', ') : '') ||
        [b.pic1, b.pic2, b.pic3].filter(Boolean).join(', ') ||
        b.pelapor ||
        '-';

      return [
        (idx + 1).toString(),
        `${moNum}${notifInfo}`,
        unitInfo,
        dateLoc,
        compProblem,
        statusCell,
        partsText,
        pics,
      ];
    });

    autoTable(doc, {
      startY: currentY,
      head: [[
        'No',
        'Reff No. MO',
        'Unit & Alat',
        'Tanggal & Lokasi',
        'Komponen & Problem / Tindakan',
        'Status Unit',
        'Part yang Pernah Diganti',
        'PIC Teknisi',
      ]],
      body: summaryRows,
      theme: 'grid',
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontSize: 7.2,
        fontStyle: 'bold',
        halign: 'center',
        valign: 'middle',
        cellPadding: 2,
      },
      styles: {
        fontSize: 6.7,
        cellPadding: 1.8,
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
        valign: 'top',
        overflow: 'linebreak',
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 26, fontStyle: 'bold', textColor: [180, 83, 9] },
        2: { cellWidth: 34, fontStyle: 'bold' },
        3: { cellWidth: 28 },
        4: { cellWidth: 56 },
        5: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
        6: { cellWidth: 58 },
        7: { cellWidth: 35 },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 5) {
          const val = String(data.cell.raw || '').toUpperCase();
          if (val.includes('READY')) {
            data.cell.styles.textColor = [22, 101, 52];
          } else if (val.includes('LIMIT')) {
            data.cell.styles.textColor = [180, 83, 9];
          } else if (val.includes('PLANNING')) {
            data.cell.styles.textColor = [67, 56, 202];
          } else {
            data.cell.styles.textColor = [190, 18, 60];
          }
        }
      },
      didDrawPage: (data) => {
        if (data.pageNumber > 1) {
          renderHeader();
        }
      },
      margin: { top: 34, left: 14, right: 14, bottom: 16 },
    });

    // @ts-ignore
    currentY = doc.lastAutoTable.finalY + 6;
  } else {
    breakdowns.forEach((b) => {
      const moNum = b.noMaintenanceOrder || b.noNotifikasi || '-';
      const notifNum = b.noNotifikasi || '-';

      // Cek apakah sisa halaman cukup untuk Kartu baru (minimal 50mm)
      if (currentY > 155) {
        doc.addPage();
        renderHeader();
        currentY = 34;
      }

      // KARTU HEADER BOX
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.3);
      doc.roundedRect(14, currentY, 269, 15, 2, 2, 'FD');

      // Update data mutakhir dari riwayatUpdate terakhir
      const updates = (b.riwayatUpdate && b.riwayatUpdate.length > 0)
        ? b.riwayatUpdate
        : [{
            id: 'init',
            tanggal: b.tanggal || '-',
            startJob: b.jamStart || b.startJob || '-',
            finishJob: b.jamFinish || (b as any).finishJob || '-',
            jamPekerjaan: b.jamBreakdown || '-',
            detailPekerjaan: b.detailKerusakan || b.detailProblem || 'Laporan breakdown awal',
            detailKerusakan: b.detailKerusakan || b.detailProblem || 'Laporan breakdown awal',
            progress: b.progress || 'On Progress',
            statusUnit: b.statusUnit || 'BREAKDOWN',
            pic1: b.pic1,
            pic2: b.pic2,
            pic3: b.pic3,
            remark: b.remark || '-'
          }];

      const latestUpdate = updates[updates.length - 1];
      const displayDate = latestUpdate?.tanggal || b.tanggal || '-';
      const displayJam = (latestUpdate?.startJob || latestUpdate?.finishJob)
        ? `${latestUpdate.startJob || '-'} s/d ${latestUpdate.finishJob || 'Proses'}`
        : (latestUpdate?.jamPekerjaan || (b.jamBreakdown ? `Jam ${b.jamBreakdown}` : '-'));
      const displayStatus = latestUpdate?.statusUnit || b.statusUnit || 'BREAKDOWN';
      const displayProgress = latestUpdate?.progress || b.progress || 'On Progress';
      const displayPics = [latestUpdate?.pic1, latestUpdate?.pic2, latestUpdate?.pic3].filter(Boolean).join(', ') || '-';
      const displayPekerjaan = latestUpdate?.detailPekerjaan || latestUpdate?.detailKerusakan || b.detailKerusakan || b.detailProblem || '-';

      // Teks Kartu Header
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...primaryColor);
      doc.text(`[REFF NO. MO: ${moNum}]`, 18, currentY + 5.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...darkTextColor);
      doc.text(`Notifikasi: ${notifNum}`, 72, currentY + 5.5);
      doc.text(`Unit: `, 112, currentY + 5.5);
      doc.setFont('helvetica', 'bold');
      doc.text(`${b.noUnit || '-'} (${b.namaAlat || b.noLama || '-'})`, 120, currentY + 5.5);

      doc.setFont('helvetica', 'normal');
      doc.text(`Tgl Update: ${displayDate} (${displayJam})`, 190, currentY + 5.5);

      // Baris kedua header box: Komponen, Status, PIC, Pekerjaan
      doc.setFont('helvetica', 'bold');
      doc.text(`Komponen: `, 18, currentY + 11.5);
      doc.setFont('helvetica', 'normal');
      doc.text(`${b.component || '-'} [${b.breakdownType || 'UNSCHEDULE'}]`, 36, currentY + 11.5);

      doc.setFont('helvetica', 'bold');
      doc.text(`Status: `, 82, currentY + 11.5);
      const isReady = (displayStatus || '').toUpperCase().trim() === 'READY';
      doc.setTextColor(isReady ? 22 : 190, isReady ? 101 : 18, isReady ? 52 : 60);
      doc.text(`${displayStatus} (${displayProgress})`, 94, currentY + 11.5);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...darkTextColor);
      doc.text(`PIC Mekanik: `, 145, currentY + 11.5);
      doc.setFont('helvetica', 'normal');
      doc.text(displayPics.substring(0, 24), 164, currentY + 11.5);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...grayTextColor);
      const probText = `Tindakan: ${displayPekerjaan.substring(0, 36)}`;
      doc.text(probText, 206, currentY + 11.5);

      currentY += 17;

      // 1. TABEL RINCIAN UPDATE PEKERJAAN HARIAN (TANGGAL, JAM MULAI, JAM SELESAI TERPISAH)
      const updateRows = updates.map((u: any, uIdx: number) => {
        const jamMulai = u.jamStart || (u.startJob && u.startJob.includes(':') ? u.startJob : (u.startJob && u.startJob.length === 5 ? u.startJob : (u.jamPekerjaan?.includes('s/d') ? u.jamPekerjaan.split('s/d')[0].trim() : '-')));
        const jamSelesai = u.jamFinish || u.finishJob || (u.jamPekerjaan?.includes('s/d') ? u.jamPekerjaan.split('s/d')[1].trim() : '-');
        const pics = [u.pic1, u.pic2, u.pic3].filter(Boolean).join(', ') || '-';
        return [
          uIdx + 1,
          u.tanggal || '-',
          jamMulai,
          jamSelesai,
          u.detailPekerjaan || u.detailKerusakan || '-',
          u.progress || '-',
          u.statusUnit || '-',
          pics,
          u.remark || '-',
        ];
      });

      autoTable(doc, {
        startY: currentY,
        head: [
          [
            'No',
            'Tgl Update',
            'Jam Mulai',
            'Jam Selesai',
            'Detail Pekerjaan / Tindakan Perbaikan',
            'Progress',
            'Status Unit',
            'PIC Mekanik',
            'Remark',
          ],
        ],
        body: updateRows,
        theme: 'grid',
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: [255, 255, 255],
          fontSize: 7,
          fontStyle: 'bold',
          halign: 'center',
          cellPadding: 1.5,
        },
        styles: {
          fontSize: 6.8,
          cellPadding: 1.5,
          textColor: [30, 41, 59],
          lineColor: [226, 232, 240],
          lineWidth: 0.15,
        },
        columnStyles: {
          0: { cellWidth: 8, halign: 'center' },
          1: { cellWidth: 20 },
          2: { cellWidth: 16, halign: 'center' },
          3: { cellWidth: 16, halign: 'center' },
          4: { cellWidth: 87 },
          5: { cellWidth: 22 },
          6: { cellWidth: 24, fontStyle: 'bold' },
          7: { cellWidth: 40 },
          8: { cellWidth: 36 },
        },
        margin: { left: 14, right: 14 },
      });

      // @ts-ignore
      currentY = doc.lastAutoTable.finalY + 3;

      // 2. TABEL PART & JASA UNTUK MO INI
      const allParts: BreakdownPartJasaItem[] = [];
      const seenKey = new Set<string>();
      const addParts = (items?: BreakdownPartJasaItem[]) => {
        if (!items || !Array.isArray(items)) return;
        items.forEach(p => {
          const key = `${p.jenis}-${p.partNumber || ''}-${p.namaPart || ''}`;
          if (!seenKey.has(key)) {
            seenKey.add(key);
            allParts.push(p);
          }
        });
      };
      addParts(b.partsJasa);
      b.riwayatUpdate?.forEach(u => addParts(u.partsJasa));

      if (allParts.length > 0) {
        if (currentY > 175) {
          doc.addPage();
          renderHeader();
          currentY = 34;
        }

        const partRows = allParts.map((p, pIdx) => [
          pIdx + 1,
          p.jenis || 'Part',
          p.namaPart || '-',
          p.partNumber || '-',
          p.qty ?? 1,
          p.satuan || 'Pcs',
          p.remark || '-',
        ]);

        autoTable(doc, {
          startY: currentY,
          head: [
            [
              'No',
              'Jenis',
              'Nama Part / Jasa Digunakan',
              'Part Number (PN)',
              'Qty',
              'Satuan',
              'Remark / Keterangan',
            ],
          ],
          body: partRows,
          theme: 'grid',
          headStyles: {
            fillColor: [180, 83, 9],
            textColor: [255, 255, 255],
            fontSize: 6.8,
            fontStyle: 'bold',
            halign: 'center',
            cellPadding: 1.5,
          },
          styles: {
            fontSize: 6.5,
            cellPadding: 1.4,
            textColor: [30, 41, 59],
            lineColor: [226, 232, 240],
            lineWidth: 0.15,
          },
          columnStyles: {
            0: { cellWidth: 8, halign: 'center' },
            1: { cellWidth: 18, fontStyle: 'bold' },
            2: { cellWidth: 80 },
            3: { cellWidth: 45, fontStyle: 'bold' },
            4: { cellWidth: 15, halign: 'right', fontStyle: 'bold' },
            5: { cellWidth: 20 },
            6: { cellWidth: 83 },
          },
          margin: { left: 14, right: 14 },
        });

        // @ts-ignore
        currentY = doc.lastAutoTable.finalY + 6;
      } else {
        currentY += 4;
      }
    });
  }

  // @ts-ignore
  let sigY = currentY + 4;
  if (sigY > 165) {
    doc.addPage();
    sigY = 20;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...darkTextColor);

  const namaPembuat = signatories?.pembuatName || exporterName;
  const jabatanPembuat = signatories?.pembuatJabatan || 'Administrasi';
  const namaDiperiksa = signatories?.diperiksaName || 'Staff Administrasi';
  const jabatanDiperiksa = signatories?.diperiksaJabatan || 'Administrasi';
  const namaDisetujui = signatories?.disetujuiName || signatories?.diketahuiName || 'Dodik Mariyadi';
  const jabatanDisetujui = signatories?.disetujuiJabatan || signatories?.diketahuiJabatan || 'Kabag Workshop';

  // Kolom 1 (x=55): Di Buat Oleh (Administrasi)
  doc.text('Di Buat Oleh,', 55, sigY, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(jabatanPembuat, 55, sigY + 4, { align: 'center' });
  doc.line(25, sigY + 18, 85, sigY + 18);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...darkTextColor);
  doc.text(`( ${namaPembuat} )`, 55, sigY + 22, { align: 'center' });
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayTextColor);
  doc.text('Administrasi Workshop', 55, sigY + 26, { align: 'center' });

  // Kolom 2 (x=148.5): Diperiksa Oleh (Administrasi)
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...darkTextColor);
  doc.text('Diperiksa Oleh,', 148.5, sigY, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(jabatanDiperiksa, 148.5, sigY + 4, { align: 'center' });
  doc.line(118.5, sigY + 18, 178.5, sigY + 18);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...darkTextColor);
  doc.text(`( ${namaDiperiksa} )`, 148.5, sigY + 22, { align: 'center' });
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayTextColor);
  doc.text('Administrasi Workshop', 148.5, sigY + 26, { align: 'center' });

  // Kolom 3 (x=242): Disetujui Oleh (Kabag Workshop)
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...darkTextColor);
  doc.text('Disetujui Oleh,', 242, sigY, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(jabatanDisetujui, 242, sigY + 4, { align: 'center' });
  doc.line(212, sigY + 18, 272, sigY + 18);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...darkTextColor);
  doc.text(`( ${namaDisetujui} )`, 242, sigY + 22, { align: 'center' });
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayTextColor);
  doc.text('Kabag Workshop PT BKWA', 242, sigY + 26, { align: 'center' });

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `PT BATU KALI WELANG AMPUH • ${isTableMode ? 'Tabel Ringkas Riwayat Breakdown' : 'Laporan Detail Riwayat Breakdown'} • Halaman ${i} dari ${totalPages}`,
      148.5,
      203,
      { align: 'center' }
    );
  }

  // Generate blob URL & filename
  const cleanUnit = (selectedUnit || 'Semua_Unit').replace(/[^a-zA-Z0-9_-]/g, '_');
  const modeSlug = isTableMode ? 'Tabel_Ringkas' : 'Kartu_No_MO';
  const filename = `Laporan_${modeSlug}_Breakdown_PT_BATU_KALI_WELANG_AMPUH_${cleanUnit}_${new Date().toISOString().split('T')[0]}.pdf`;
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const download = () => doc.save(filename);

  return { doc, blob, blobUrl, filename, download };
};

/**
 * Utility untuk mengekspor Laporan Detail Riwayat Breakdown langsung ke file PDF
 */
export const exportDetailHistoryToPDF = (
  breakdowns: BreakdownRecord[],
  selectedUnit: string,
  currentUser: UserAccount,
  signatories?: DailyReportSignatoryOptions,
  viewMode: 'CARDS' | 'TABLE' = 'CARDS'
): GeneratedPDFResult => {
  const result = generateDetailHistoryPDF(breakdowns, selectedUnit, currentUser, signatories, viewMode);
  result.download();
  return result;
};

/**
 * Utility untuk men-generate Dokumen Rangkuman Riwayat Unit Terpadu (Print Unit)
 * Memuat seluruh nomor Maintenance Order (MO) dan rincian update pekerjaan harian unit tersebut.
 */
export const generateUnitHistorySummaryPDF = (
  unitBreakdowns: BreakdownRecord[],
  selectedUnit: string,
  currentUser: UserAccount,
  signatories?: DailyReportSignatoryOptions
): GeneratedPDFResult => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
  const exporterName = currentUser?.fullName || currentUser?.username || 'Staff Maintenance';
  const primaryColor: [number, number, number] = [180, 83, 9];
  const darkTextColor: [number, number, number] = [30, 41, 59];
  const grayTextColor: [number, number, number] = [100, 116, 139];

  // Hitung total part
  let totalPartsCount = 0;
  unitBreakdowns.forEach(b => {
    (b.partsJasa || []).forEach(p => { totalPartsCount += Number(p.qty) || 1; });
    (b.riwayatUpdate || []).forEach(u => {
      (u.partsJasa || []).forEach(p => { totalPartsCount += Number(p.qty) || 1; });
    });
  });

  const firstUnit = unitBreakdowns[0];
  const unitLabel = selectedUnit || firstUnit?.noUnit || 'Semua Unit';
  const alatLabel = firstUnit?.namaAlat || firstUnit?.noLama || '-';
  const jenisLabel = firstUnit?.jenis || '-';

  const renderHeader = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...grayTextColor);
    doc.text('DIVISI MAINTENANCE & ALAT BERAT • QUARRY PURWOSARI', 14, 12);

    doc.setFontSize(9);
    doc.setTextColor(190, 18, 60);
    doc.text('DOKUMEN HISTORIS RESMI ARMADA', 283, 12, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(...primaryColor);
    doc.text('PT BATU KALI WELANG AMPUH', 148.5, 18, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(...darkTextColor);
    doc.text(`BUKU RIWAYAT PERAWATAN & PERBAIKAN UNIT: ${unitLabel.toUpperCase()}`, 148.5, 23.5, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `Nama Alat: ${alatLabel}   |   Jenis: ${jenisLabel}   |   Total Kasus MO: ${unitBreakdowns.length}   |   Waktu Cetak: ${nowStr}   |   Oleh: ${exporterName}`,
      148.5,
      28,
      { align: 'center' }
    );

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.6);
    doc.line(14, 30.5, 283, 30.5);
  };

  renderHeader();

  let currentY = 34;

  if (unitBreakdowns.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(...grayTextColor);
    doc.text(`Tidak ada riwayat perbaikan yang tercatat untuk unit ${unitLabel}.`, 148.5, 45, { align: 'center' });
    currentY = 55;
  } else {
    // Ringkasan Unit Banner
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.roundedRect(14, currentY, 269, 10, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...primaryColor);
    doc.text(`RINGKASAN ARMADA:`, 18, currentY + 6.5);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...darkTextColor);
    doc.text(`No. Unit: `, 52, currentY + 6.5);
    doc.setFont('helvetica', 'bold');
    doc.text(`${unitLabel} (${alatLabel})`, 67, currentY + 6.5);

    doc.setFont('helvetica', 'normal');
    doc.text(`Jenis Alat: ${jenisLabel}`, 130, currentY + 6.5);
    doc.text(`Total Kejadian Breakdown: ${unitBreakdowns.length} Kali`, 180, currentY + 6.5);
    doc.text(`Total Part Terganti: ${totalPartsCount} Item`, 235, currentY + 6.5);

    currentY += 14;

    unitBreakdowns.forEach((b) => {
      const moNum = b.noMaintenanceOrder || b.noNotifikasi || '-';
      const notifNum = b.noNotifikasi || '-';

      if (currentY > 155) {
        doc.addPage();
        renderHeader();
        currentY = 34;
      }

      // KARTU MO BANNER
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.3);
      doc.roundedRect(14, currentY, 269, 15, 2, 2, 'FD');

      const updates = (b.riwayatUpdate && b.riwayatUpdate.length > 0)
        ? b.riwayatUpdate
        : [{
            id: 'init',
            tanggal: b.tanggal || '-',
            startJob: b.jamStart || b.startJob || '-',
            finishJob: b.jamFinish || (b as any).finishJob || '-',
            jamPekerjaan: b.jamBreakdown || '-',
            detailPekerjaan: b.detailKerusakan || b.detailProblem || 'Laporan breakdown awal',
            detailKerusakan: b.detailKerusakan || b.detailProblem || 'Laporan breakdown awal',
            progress: b.progress || 'On Progress',
            statusUnit: b.statusUnit || 'BREAKDOWN',
            pic1: b.pic1,
            pic2: b.pic2,
            pic3: b.pic3,
            remark: b.remark || '-'
          }];

      const latestUpdate = updates[updates.length - 1];
      const displayDate = latestUpdate?.tanggal || b.tanggal || '-';
      const displayJam = (latestUpdate?.startJob || latestUpdate?.finishJob)
        ? `${latestUpdate.startJob || '-'} s/d ${latestUpdate.finishJob || 'Proses'}`
        : (latestUpdate?.jamPekerjaan || (b.jamBreakdown ? `Jam ${b.jamBreakdown}` : '-'));
      const displayStatus = latestUpdate?.statusUnit || b.statusUnit || 'BREAKDOWN';
      const displayProgress = latestUpdate?.progress || b.progress || 'On Progress';
      const displayPics = [latestUpdate?.pic1, latestUpdate?.pic2, latestUpdate?.pic3].filter(Boolean).join(', ') || '-';
      const displayPekerjaan = latestUpdate?.detailPekerjaan || latestUpdate?.detailKerusakan || b.detailKerusakan || b.detailProblem || '-';

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...primaryColor);
      doc.text(`[REFF NO. MO: ${moNum}]`, 18, currentY + 5.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...darkTextColor);
      doc.text(`Notifikasi: ${notifNum}`, 72, currentY + 5.5);
      doc.text(`Tgl Mulai BD: ${b.tanggal || '-'} (Jam ${b.jamBreakdown || '-'})`, 112, currentY + 5.5);
      doc.text(`Update Terakhir: ${displayDate} (${displayJam})`, 190, currentY + 5.5);

      doc.setFont('helvetica', 'bold');
      doc.text(`Komponen: `, 18, currentY + 11.5);
      doc.setFont('helvetica', 'normal');
      doc.text(`${b.component || '-'} [${b.breakdownType || 'UNSCHEDULE'}]`, 36, currentY + 11.5);

      doc.setFont('helvetica', 'bold');
      doc.text(`Status: `, 82, currentY + 11.5);
      const isReady = (displayStatus || '').toUpperCase().trim() === 'READY';
      doc.setTextColor(isReady ? 22 : 190, isReady ? 101 : 18, isReady ? 52 : 60);
      doc.text(`${displayStatus} (${displayProgress})`, 94, currentY + 11.5);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...darkTextColor);
      doc.text(`PIC Mekanik: `, 145, currentY + 11.5);
      doc.setFont('helvetica', 'normal');
      doc.text(displayPics.substring(0, 24), 164, currentY + 11.5);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...grayTextColor);
      const probText = `Pekerjaan: ${displayPekerjaan.substring(0, 36)}`;
      doc.text(probText, 206, currentY + 11.5);

      currentY += 17;

      const updateRows = updates.map((u: any, uIdx: number) => {
        const jamMulai = u.jamStart || (u.startJob && u.startJob.includes(':') ? u.startJob : (u.startJob && u.startJob.length === 5 ? u.startJob : (u.jamPekerjaan?.includes('s/d') ? u.jamPekerjaan.split('s/d')[0].trim() : '-')));
        const jamSelesai = u.jamFinish || u.finishJob || (u.jamPekerjaan?.includes('s/d') ? u.jamPekerjaan.split('s/d')[1].trim() : '-');
        const pics = [u.pic1, u.pic2, u.pic3].filter(Boolean).join(', ') || '-';
        return [
          uIdx + 1,
          u.tanggal || '-',
          jamMulai,
          jamSelesai,
          u.detailPekerjaan || u.detailKerusakan || '-',
          u.progress || '-',
          u.statusUnit || '-',
          pics,
          u.remark || '-',
        ];
      });

      autoTable(doc, {
        startY: currentY,
        head: [
          [
            'No',
            'Tgl Update',
            'Jam Mulai',
            'Jam Selesai',
            'Detail Pekerjaan / Tindakan Perbaikan',
            'Progress',
            'Status Unit',
            'PIC Mekanik',
            'Remark',
          ],
        ],
        body: updateRows,
        theme: 'grid',
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: [255, 255, 255],
          fontSize: 7,
          fontStyle: 'bold',
          halign: 'center',
          cellPadding: 1.5,
        },
        styles: {
          fontSize: 6.8,
          cellPadding: 1.5,
          textColor: [30, 41, 59],
          lineColor: [226, 232, 240],
          lineWidth: 0.15,
        },
        columnStyles: {
          0: { cellWidth: 8, halign: 'center' },
          1: { cellWidth: 20 },
          2: { cellWidth: 16, halign: 'center' },
          3: { cellWidth: 16, halign: 'center' },
          4: { cellWidth: 87 },
          5: { cellWidth: 22 },
          6: { cellWidth: 24, fontStyle: 'bold' },
          7: { cellWidth: 40 },
          8: { cellWidth: 36 },
        },
        margin: { left: 14, right: 14 },
      });

      // @ts-ignore
      currentY = doc.lastAutoTable.finalY + 3;

      // Sub-tabel part
      const allParts: BreakdownPartJasaItem[] = [];
      const seenKey = new Set<string>();
      const addParts = (items?: BreakdownPartJasaItem[]) => {
        if (!items || !Array.isArray(items)) return;
        items.forEach(p => {
          const key = `${p.jenis}-${p.partNumber || ''}-${p.namaPart || ''}`;
          if (!seenKey.has(key)) {
            seenKey.add(key);
            allParts.push(p);
          }
        });
      };
      addParts(b.partsJasa);
      b.riwayatUpdate?.forEach(u => addParts(u.partsJasa));

      if (allParts.length > 0) {
        if (currentY > 175) {
          doc.addPage();
          renderHeader();
          currentY = 34;
        }

        const partRows = allParts.map((p, pIdx) => [
          pIdx + 1,
          p.jenis || 'Part',
          p.namaPart || '-',
          p.partNumber || '-',
          p.qty ?? 1,
          p.satuan || 'Pcs',
          p.remark || '-',
        ]);

        autoTable(doc, {
          startY: currentY,
          head: [
            [
              'No',
              'Jenis',
              'Nama Part / Jasa Digunakan',
              'Part Number (PN)',
              'Qty',
              'Satuan',
              'Remark / Keterangan',
            ],
          ],
          body: partRows,
          theme: 'grid',
          headStyles: {
            fillColor: [180, 83, 9],
            textColor: [255, 255, 255],
            fontSize: 6.8,
            fontStyle: 'bold',
            halign: 'center',
            cellPadding: 1.5,
          },
          styles: {
            fontSize: 6.5,
            cellPadding: 1.4,
            textColor: [30, 41, 59],
            lineColor: [226, 232, 240],
            lineWidth: 0.15,
          },
          columnStyles: {
            0: { cellWidth: 8, halign: 'center' },
            1: { cellWidth: 18, fontStyle: 'bold' },
            2: { cellWidth: 80 },
            3: { cellWidth: 45, fontStyle: 'bold' },
            4: { cellWidth: 15, halign: 'right', fontStyle: 'bold' },
            5: { cellWidth: 20 },
            6: { cellWidth: 83 },
          },
          margin: { left: 14, right: 14 },
        });

        // @ts-ignore
        currentY = doc.lastAutoTable.finalY + 6;
      } else {
        currentY += 4;
      }
    });
  }

  // @ts-ignore
  let sigY = currentY + 4;
  if (sigY > 165) {
    doc.addPage();
    sigY = 20;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...darkTextColor);

  const namaPembuat = signatories?.pembuatName || exporterName;
  const jabatanPembuat = signatories?.pembuatJabatan || 'Administrasi';
  const namaDiperiksa = signatories?.diperiksaName || 'Staff Administrasi';
  const jabatanDiperiksa = signatories?.diperiksaJabatan || 'Administrasi';
  const namaDisetujui = signatories?.disetujuiName || signatories?.diketahuiName || 'Dodik Mariyadi';
  const jabatanDisetujui = signatories?.disetujuiJabatan || signatories?.diketahuiJabatan || 'Kabag Workshop';

  // Kolom 1 (x=55): Di Buat Oleh (Administrasi)
  doc.text('Di Buat Oleh,', 55, sigY, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(jabatanPembuat, 55, sigY + 4, { align: 'center' });
  doc.line(25, sigY + 18, 85, sigY + 18);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...darkTextColor);
  doc.text(`( ${namaPembuat} )`, 55, sigY + 22, { align: 'center' });
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayTextColor);
  doc.text('Administrasi Workshop', 55, sigY + 26, { align: 'center' });

  // Kolom 2 (x=148.5): Diperiksa Oleh (Administrasi)
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...darkTextColor);
  doc.text('Diperiksa Oleh,', 148.5, sigY, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(jabatanDiperiksa, 148.5, sigY + 4, { align: 'center' });
  doc.line(118.5, sigY + 18, 178.5, sigY + 18);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...darkTextColor);
  doc.text(`( ${namaDiperiksa} )`, 148.5, sigY + 22, { align: 'center' });
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayTextColor);
  doc.text('Administrasi Workshop', 148.5, sigY + 26, { align: 'center' });

  // Kolom 3 (x=242): Disetujui Oleh (Kabag Workshop)
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...darkTextColor);
  doc.text('Disetujui Oleh,', 242, sigY, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(jabatanDisetujui, 242, sigY + 4, { align: 'center' });
  doc.line(212, sigY + 18, 272, sigY + 18);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...darkTextColor);
  doc.text(`( ${namaDisetujui} )`, 242, sigY + 22, { align: 'center' });
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayTextColor);
  doc.text('Kabag Workshop PT BKWA', 242, sigY + 26, { align: 'center' });

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `PT BATU KALI WELANG AMPUH • Riwayat Perawatan Unit ${unitLabel} • Halaman ${i} dari ${totalPages}`,
      148.5,
      203,
      { align: 'center' }
    );
  }

  const cleanUnit = (unitLabel || 'Semua_Unit').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Riwayat_Terpadu_Unit_${cleanUnit}_PT_BKWA_${new Date().toISOString().split('T')[0]}.pdf`;
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const download = () => doc.save(filename);

  return { doc, blob, blobUrl, filename, download };
};

/**
 * Utility untuk langsung mengekspor Dokumen Rangkuman Riwayat Unit Terpadu ke PDF
 */
export const exportUnitHistorySummaryToPDF = (
  unitBreakdowns: BreakdownRecord[],
  selectedUnit: string,
  currentUser: UserAccount,
  signatories?: DailyReportSignatoryOptions
): GeneratedPDFResult => {
  const result = generateUnitHistorySummaryPDF(unitBreakdowns, selectedUnit, currentUser, signatories);
  result.download();
  return result;
};

export type FogReportGroupBy = 'NONE' | 'UNIT' | 'DATE';

export interface ExportFuelOilReportParams {
  startDate?: string;
  endDate?: string;
  reportCategory?: 'ALL' | 'TANGKI_UTAMA' | 'FUEL_TRUCK' | 'SPBU_LUAR' | 'OLI_PER_TIPE';
  groupBy?: FogReportGroupBy; // 'NONE' | 'UNIT' | 'DATE'
  unitFilter?: string; // e.g. 'ALL' or specific CN unit
  // Lembar Pengesahan FOG (3 Pihak sesuai instruksi user):
  // 1. Petugas FOG = yang membuat Laporan
  // 2. Petugas Inventory = Diperiksa oleh
  // 3. Kabag Workshop = Mengetahui & Menyetujui
  petugasFog?: string;
  petugasFogJabatan?: string;
  petugasInventory?: string;
  petugasInventoryJabatan?: string;
  kabagWorkshop?: string;
  kabagWorkshopJabatan?: string;
  // Legacy fallback
  petugasChecker?: string;
  kttName?: string;
  currentUser?: UserAccount;
  fuelStockInputs: FuelStockInputRecord[];
  fuelTransfers: FuelTransferRecord[];
  fuelDistributions: FuelDistributionRecord[];
  outFieldFuelRecords: OutFieldFuelRecord[];
  oilDistributions: OilDistributionRecord[];
  periodBalance?: InventoryPeriodBalance;
}

/**
 * Utility Resmi untuk Men-generate Laporan Rekapitulasi ke PDF:
 * 1. Transaksi Tangki Utama (Solar Masuk & Transfer)
 * 2. Transaksi Fuel Truck (Distribusi Solar ke Unit)
 * 3. Pembelian Solar di Luar (SPBU Luar / Out-Field Fuel)
 * 4. Penggunaan Oli Setiap Tipe
 * 
 * Dilengkapi Filter Tanggal, Ringkasan Eksekutif, dan Format Lembar Pengesahan FOG (3 Pihak):
 * 1. Petugas FOG = Yang membuat Laporan
 * 2. Petugas Inventory = Diperiksa oleh
 * 3. Kabag Workshop = Mengetahui & Menyetujui
 * 
 * Mengembalikan GeneratedPDFResult untuk Preview maupun Download.
 */
export const generateFuelOilTransactionsPDF = ({
  startDate,
  endDate,
  reportCategory = 'ALL',
  groupBy = 'NONE',
  unitFilter = 'ALL',
  petugasFog,
  petugasFogJabatan,
  petugasInventory,
  petugasInventoryJabatan,
  kabagWorkshop,
  kabagWorkshopJabatan,
  petugasChecker,
  kttName,
  currentUser,
  fuelStockInputs = [],
  fuelTransfers = [],
  fuelDistributions = [],
  outFieldFuelRecords = [],
  oilDistributions = [],
  periodBalance,
}: ExportFuelOilReportParams): GeneratedPDFResult => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
  const exporterName = currentUser?.fullName || currentUser?.username || 'Admin FOG / Maintenance';

  // Helper filter tanggal
  const matchDate = (tgl?: string) => {
    if (!tgl) return true;
    const cleanTgl = tgl.trim().split('T')[0];
    if (startDate && cleanTgl < startDate) return false;
    if (endDate && cleanTgl > endDate) return false;
    return true;
  };

  // Helper filter unit
  const matchUnit = (cn?: string) => {
    if (!unitFilter || unitFilter === 'ALL') return true;
    return (cn || '').trim().toLowerCase() === unitFilter.trim().toLowerCase();
  };

  // 1. Filter data berdasarkan rentang tanggal & unit
  const filteredStockInputs = fuelStockInputs.filter((item) => matchDate(item.tanggal));
  const filteredTransfers = fuelTransfers.filter((item) => matchDate(item.tanggal));
  const filteredDistributions = fuelDistributions.filter(
    (item) => matchDate(item.tanggal) && matchUnit(item.cnAlat)
  );
  const filteredOutField = outFieldFuelRecords.filter(
    (item) => matchDate(item.tanggal) && matchUnit(item.cnNew)
  );
  const filteredOilDist = oilDistributions.filter(
    (item) => matchDate(item.tanggal) && matchUnit(item.noUnit)
  );

  // 2. Kalkulasi Metrik Utama
  const totalMasukTangki = filteredStockInputs.reduce(
    (acc, r) => acc + (Number(r.actualQtyFlowmeter) || Number(r.qtySupplier) || 0),
    0
  );
  const totalTransferFT = filteredTransfers.reduce((acc, r) => acc + (Number(r.qty) || 0), 0);
  const totalDistribusiFT = filteredDistributions.reduce((acc, r) => acc + (Number(r.qty) || 0), 0);
  const totalOutFieldLiter = filteredOutField.reduce((acc, r) => acc + (Number(r.jmlLtr) || 0), 0);
  const totalOutFieldNominal = filteredOutField.reduce(
    (acc, r) => acc + (Number(r.totalNominal) || Number(r.nominalFuelSetelahPembulatan) || 0),
    0
  );
  const totalKonsumsiSolarQuarry = totalDistribusiFT + totalOutFieldLiter;

  // Rekapitulasi Oli per Tipe
  const oliPerTipeMap = new Map<string, { totalLiter: number; count: number }>();
  filteredOilDist.forEach((r) => {
    const tipe = (r.jenisOli || 'LAINNYA').trim();
    const cur = oliPerTipeMap.get(tipe) || { totalLiter: 0, count: 0 };
    cur.totalLiter += Number(r.qty) || 0;
    cur.count += 1;
    oliPerTipeMap.set(tipe, cur);
  });
  const totalSemuaOliLiter = Array.from(oliPerTipeMap.values()).reduce((acc, v) => acc + v.totalLiter, 0);

  // Label Rentang Tanggal
  let periodeLabel = 'Semua Periode Data';
  if (startDate && endDate) {
    periodeLabel = startDate === endDate ? `${startDate}` : `${startDate} s/d ${endDate}`;
  } else if (startDate) {
    periodeLabel = `Mulai ${startDate}`;
  } else if (endDate) {
    periodeLabel = `Sampai ${endDate}`;
  }

  // Label Kategori
  const categoryLabels: Record<string, string> = {
    ALL: 'Semua Kategori (Tangki Utama, Fuel Truck, SPBU Luar & Oli)',
    TANGKI_UTAMA: 'Khusus Transaksi Tangki Utama Solar',
    FUEL_TRUCK: 'Khusus Transaksi Tangki Fuel Truck FT-01',
    SPBU_LUAR: 'Khusus Pembelian Solar SPBU Luar',
    OLI_PER_TIPE: 'Khusus Penggunaan Oli Setiap Tipe',
  };
  const kategoriLabel = categoryLabels[reportCategory] || 'Semua Kategori';

  // Label Pengelompokan & Filter Unit
  const groupLabel =
    groupBy === 'UNIT'
      ? 'Per Unit Alat (Dengan Subtotal)'
      : groupBy === 'DATE'
      ? 'Per Hari/Tanggal (Dengan Subtotal)'
      : 'Standar Kronologis';
  const unitFilterText = unitFilter && unitFilter !== 'ALL' ? `  |  Filter Unit: ${unitFilter}` : '';

  // Warna Dokumen
  const primaryColor: [number, number, number] = [180, 83, 9]; // Amber-700
  const darkTextColor: [number, number, number] = [30, 41, 59]; // Slate-800
  const grayTextColor: [number, number, number] = [100, 116, 139]; // Slate-500

  // ==========================================
  // HEADER KOP SURAT
  // ==========================================
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...grayTextColor);
  doc.text('PT BATU KALI WELANG AMPUH • DIVISI MAINTENANCE & OPERASIONAL', 14, 11);
  doc.text('SITE QUARRY PURWOSARI - PASURUAN', 283, 11, { align: 'right' });

  // Company Name
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...primaryColor);
  doc.text('LAPORAN TRANSAKSI BAHAN BAKAR & PELUMAS (FOG)', 148.5, 17, { align: 'center' });

  // Report Subtitle
  doc.setFontSize(9);
  doc.setTextColor(...darkTextColor);
  doc.text(
    'REKAPITULASI PEMAKAIAN SOLAR (TANGKI UTAMA & FUEL TRUCK), PEMBELIAN SPBU LUAR & PENGGUNAAN OLI PER TIPE',
    148.5,
    22,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(
    `Periode: ${periodeLabel}  |  Kategori: ${kategoriLabel}  |  Pengelompokan: ${groupLabel}${unitFilterText}  |  Waktu Cetak: ${nowStr}  |  Operator: ${exporterName}`,
    148.5,
    27,
    { align: 'center' }
  );

  // Divider Line
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.5);
  doc.line(14, 29.5, 283, 29.5);

  // ==========================================
  // RINGKASAN EKSEKUTIF (EXECUTIVE KPI SUMMARY)
  // ==========================================
  autoTable(doc, {
    startY: 31.5,
    head: [
      [
        'Total Solar Masuk (Tangki)',
        'Solar Transfer ke FT',
        'Distribusi Solar ke Unit (FT)',
        'Pembelian Solar di Luar',
        'Total Solar Quarry (FT + SPBU)',
        'Total Penggunaan Oli',
      ],
    ],
    body: [
      [
        `${totalMasukTangki.toLocaleString('id-ID')} Liter\n(${filteredStockInputs.length} Penerimaan)`,
        `${totalTransferFT.toLocaleString('id-ID')} Liter\n(${filteredTransfers.length} Transfer)`,
        `${totalDistribusiFT.toLocaleString('id-ID')} Liter\n(${filteredDistributions.length} Bon Unit)`,
        `${totalOutFieldLiter.toLocaleString('id-ID')} Liter\nRp ${totalOutFieldNominal.toLocaleString('id-ID')}`,
        `${totalKonsumsiSolarQuarry.toLocaleString('id-ID')} Liter\nTotal Konsumsi Fleet`,
        `${totalSemuaOliLiter.toLocaleString('id-ID')} Liter\n(${filteredOilDist.length} Bon, ${oliPerTipeMap.size} Varian)`,
      ],
    ],
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [248, 250, 252],
      fontSize: 7.5,
      fontStyle: 'bold',
      halign: 'center',
      cellPadding: 2,
    },
    bodyStyles: {
      fontSize: 7.5,
      fontStyle: 'bold',
      halign: 'center',
      textColor: [15, 23, 42],
      cellPadding: 2.5,
      fillColor: [248, 250, 252],
    },
    styles: {
      lineColor: [203, 213, 225],
      lineWidth: 0.3,
    },
    margin: { left: 14, right: 14 },
  });

  // @ts-ignore
  let curY = doc.lastAutoTable.finalY + 5;

  // Helper untuk cek kebutuhan addPage
  const ensurePageSpace = (neededHeight: number) => {
    if (curY + neededHeight > 195) {
      doc.addPage();
      curY = 14;
    }
  };

  // =========================================================================
  // 1. SECTION: TRANSAKSI TANGKI UTAMA (PENERIMAAN DARI SUPPLIER & TRANSFER KE FT)
  // =========================================================================
  if (reportCategory === 'ALL' || reportCategory === 'TANGKI_UTAMA') {
    ensurePageSpace(18);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(180, 83, 9); // Amber
    doc.text(
      `1. TRANSAKSI TANGKI UTAMA (SOLAR) • PENERIMAAN SUPPLIER (${filteredStockInputs.length} Transaksi) & TRANSFER KE FT (${filteredTransfers.length} Transaksi)`,
      14,
      curY
    );

    // Tabel 1A: Riwayat Masuk Tangki Utama dari Supplier
    const stockRows =
      filteredStockInputs.length > 0
        ? filteredStockInputs.map((r, idx) => [
            idx + 1,
            `${r.tanggal || '-'} ${r.jam ? `(${r.jam})` : ''}`,
            r.snReffNo || '-',
            r.distributor || '-',
            `${r.platNomor || '-'}\n${r.driverName || '-'}`,
            (Number(r.qtySupplier) || 0).toLocaleString('id-ID'),
            (Number(r.flowmeterStart) || 0).toLocaleString('id-ID'),
            (Number(r.flowmeterEnd) || 0).toLocaleString('id-ID'),
            (Number(r.actualQtyFlowmeter) || Number(r.qtySupplier) || 0).toLocaleString('id-ID'),
            r.hasilUkurStickSebelum || r.hasilUkurTangkiUtama || '-',
            r.picFogName || '-',
            r.remark || '-',
          ])
        : [
            [
              {
                content: 'Tidak ada data penerimaan solar tangki utama pada periode ini.',
                colSpan: 12,
                styles: { halign: 'center' as const, fontStyle: 'italic' as const, textColor: [148, 163, 184] as [number, number, number] },
              },
            ],
          ];

    autoTable(doc, {
      startY: curY + 2,
      head: [
        [
          'No',
          'Tanggal & Jam',
          'No DO / Reff',
          'Supplier / Vendor',
          'No Plat / Driver',
          'Qty DO (L)',
          'FM Start',
          'FM End',
          'Actual (L)',
          'Level Sounding',
          'PIC FOG',
          'Catatan / Remark',
        ],
      ],
      body: stockRows,
      theme: 'grid',
      headStyles: {
        fillColor: [180, 83, 9],
        textColor: [255, 255, 255],
        fontSize: 7,
        fontStyle: 'bold',
        halign: 'center',
        cellPadding: 1.8,
      },
      styles: {
        fontSize: 6.8,
        cellPadding: 1.5,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 24, halign: 'center' },
        2: { cellWidth: 24, fontStyle: 'bold' },
        3: { cellWidth: 32 },
        4: { cellWidth: 26 },
        5: { cellWidth: 18, halign: 'right' },
        6: { cellWidth: 18, halign: 'right' },
        7: { cellWidth: 18, halign: 'right' },
        8: { cellWidth: 20, halign: 'right', fontStyle: 'bold', textColor: [180, 83, 9] },
        9: { cellWidth: 22, halign: 'center' },
        10: { cellWidth: 24 },
        11: { cellWidth: 'auto' },
      },
      margin: { left: 14, right: 14 },
    });

    // @ts-ignore
    curY = doc.lastAutoTable.finalY + 4;

    // Tabel 1B: Transfer Tangki Utama ke Fuel Truck
    ensurePageSpace(15);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(37, 99, 235); // Blue
    doc.text(`Penyaluran Transfer: Tangki Utama -> Fuel Truck FT-01 (${filteredTransfers.length} Transaksi)`, 14, curY);

    const transferRows =
      filteredTransfers.length > 0
        ? filteredTransfers.map((r, idx) => [
            idx + 1,
            `${r.tanggal || '-'} ${r.jam ? `(${r.jam})` : ''}`,
            r.namaDriverFt || '-',
            r.picFog || '-',
            (Number(r.flowmeterStart) || 0).toLocaleString('id-ID'),
            (Number(r.flowmeterStop) || 0).toLocaleString('id-ID'),
            (Number(r.qty) || 0).toLocaleString('id-ID'),
            r.remark || '-',
          ])
        : [
            [
              {
                content: 'Tidak ada data transfer solar dari tangki utama ke FT pada periode ini.',
                colSpan: 8,
                styles: { halign: 'center' as const, fontStyle: 'italic' as const, textColor: [148, 163, 184] as [number, number, number] },
              },
            ],
          ];

    autoTable(doc, {
      startY: curY + 2,
      head: [
        [
          'No',
          'Tanggal & Jam',
          'Driver Fuel Truck',
          'PIC FOG',
          'Flowmeter Start',
          'Flowmeter Stop',
          'Qty Transfer (Ltr)',
          'Catatan / Keterangan',
        ],
      ],
      body: transferRows,
      theme: 'grid',
      headStyles: {
        fillColor: [37, 99, 235],
        textColor: [255, 255, 255],
        fontSize: 7,
        fontStyle: 'bold',
        halign: 'center',
        cellPadding: 1.8,
      },
      styles: {
        fontSize: 6.8,
        cellPadding: 1.5,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 26, halign: 'center' },
        2: { cellWidth: 42, fontStyle: 'bold' },
        3: { cellWidth: 38 },
        4: { cellWidth: 28, halign: 'right' },
        5: { cellWidth: 28, halign: 'right' },
        6: { cellWidth: 32, halign: 'right', fontStyle: 'bold', textColor: [37, 99, 235] },
        7: { cellWidth: 'auto' },
      },
      margin: { left: 14, right: 14 },
    });

    // @ts-ignore
    curY = doc.lastAutoTable.finalY + 6;
  }

  // =========================================================================
  // 2. SECTION: TRANSAKSI TANGKI FUEL TRUCK (FT-01) - DISTRIBUSI KE UNIT
  // =========================================================================
  if (reportCategory === 'ALL' || reportCategory === 'FUEL_TRUCK') {
    ensurePageSpace(18);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(234, 88, 12); // Orange
    doc.text(
      `2. TRANSAKSI TANGKI FUEL TRUCK (FT-01) • PENGISIAN KE UNIT ALAT BERAT & DUMP TRUCK (${filteredDistributions.length} Transaksi, Total: ${totalDistribusiFT.toLocaleString('id-ID')} Liter)`,
      14,
      curY
    );

    const distRows: any[] = [];
    if (filteredDistributions.length > 0) {
      if (groupBy === 'UNIT') {
        const mapByUnit = new Map<string, FuelDistributionRecord[]>();
        filteredDistributions.forEach((r) => {
          const u = r.cnAlat || 'LAINNYA';
          if (!mapByUnit.has(u)) mapByUnit.set(u, []);
          mapByUnit.get(u)!.push(r);
        });
        const sortedUnits = Array.from(mapByUnit.keys()).sort();
        let rowNum = 1;
        sortedUnits.forEach((unitKey) => {
          const items = mapByUnit.get(unitKey)!;
          const subtotalQty = items.reduce((acc, curr) => acc + (Number(curr.qty) || 0), 0);
          items.forEach((r) => {
            distRows.push([
              rowNum++,
              `${r.tanggal || '-'} ${r.jam ? `(${r.jam})` : ''}`,
              r.noBon || '-',
              r.cnAlat || '-',
              r.namaAlat || '-',
              `${r.operatorName || '-'}${r.operatorJabatan ? ` (${r.operatorJabatan})` : ''}`,
              (Number(r.hm) || Number(r.hmPengisian) || 0).toLocaleString('id-ID'),
              (Number(r.flowmeterStart) || 0).toLocaleString('id-ID'),
              (Number(r.flowmeterStop) || 0).toLocaleString('id-ID'),
              (Number(r.qty) || 0).toLocaleString('id-ID'),
              r.driverFtName || '-',
              r.picFogName || '-',
              r.lokasi && r.remark ? `${r.lokasi}\nCatatan: ${r.remark}` : (r.lokasi || r.remark || '-'),
            ]);
          });
          distRows.push([
            {
              content: `SUBTOTAL UNIT [ ${unitKey} ]: ${subtotalQty.toLocaleString('id-ID')} Liter (${items.length} Bon Transaksi)`,
              colSpan: 13,
              styles: {
                fillColor: [254, 243, 199] as [number, number, number],
                textColor: [180, 83, 9] as [number, number, number],
                fontStyle: 'bold' as const,
                halign: 'right' as const,
                fontSize: 7.2,
              },
            },
          ]);
        });
        distRows.push([
          {
            content: `TOTAL KESELURUHAN DISTRIBUSI FUEL TRUCK: ${totalDistribusiFT.toLocaleString('id-ID')} Liter (${filteredDistributions.length} Bon Transaksi)`,
            colSpan: 13,
            styles: {
              fillColor: [253, 230, 138] as [number, number, number],
              textColor: [146, 64, 14] as [number, number, number],
              fontStyle: 'bold' as const,
              halign: 'right' as const,
              fontSize: 7.5,
            },
          },
        ]);
      } else if (groupBy === 'DATE') {
        const mapByDate = new Map<string, FuelDistributionRecord[]>();
        filteredDistributions.forEach((r) => {
          const d = r.tanggal || 'TIDAK ADA TANGGAL';
          if (!mapByDate.has(d)) mapByDate.set(d, []);
          mapByDate.get(d)!.push(r);
        });
        const sortedDates = Array.from(mapByDate.keys()).sort();
        let rowNum = 1;
        sortedDates.forEach((dateKey) => {
          const items = mapByDate.get(dateKey)!;
          const subtotalQty = items.reduce((acc, curr) => acc + (Number(curr.qty) || 0), 0);
          items.forEach((r) => {
            distRows.push([
              rowNum++,
              `${r.tanggal || '-'} ${r.jam ? `(${r.jam})` : ''}`,
              r.noBon || '-',
              r.cnAlat || '-',
              r.namaAlat || '-',
              `${r.operatorName || '-'}${r.operatorJabatan ? ` (${r.operatorJabatan})` : ''}`,
              (Number(r.hm) || Number(r.hmPengisian) || 0).toLocaleString('id-ID'),
              (Number(r.flowmeterStart) || 0).toLocaleString('id-ID'),
              (Number(r.flowmeterStop) || 0).toLocaleString('id-ID'),
              (Number(r.qty) || 0).toLocaleString('id-ID'),
              r.driverFtName || '-',
              r.picFogName || '-',
              r.lokasi && r.remark ? `${r.lokasi}\nCatatan: ${r.remark}` : (r.lokasi || r.remark || '-'),
            ]);
          });
          distRows.push([
            {
              content: `SUBTOTAL TANGGAL [ ${dateKey} ]: ${subtotalQty.toLocaleString('id-ID')} Liter (${items.length} Bon Transaksi)`,
              colSpan: 13,
              styles: {
                fillColor: [254, 243, 199] as [number, number, number],
                textColor: [180, 83, 9] as [number, number, number],
                fontStyle: 'bold' as const,
                halign: 'right' as const,
                fontSize: 7.2,
              },
            },
          ]);
        });
        distRows.push([
          {
            content: `TOTAL KESELURUHAN DISTRIBUSI FUEL TRUCK: ${totalDistribusiFT.toLocaleString('id-ID')} Liter (${filteredDistributions.length} Bon Transaksi)`,
            colSpan: 13,
            styles: {
              fillColor: [253, 230, 138] as [number, number, number],
              textColor: [146, 64, 14] as [number, number, number],
              fontStyle: 'bold' as const,
              halign: 'right' as const,
              fontSize: 7.5,
            },
          },
        ]);
      } else {
        filteredDistributions.forEach((r, idx) => {
          distRows.push([
            idx + 1,
            `${r.tanggal || '-'} ${r.jam ? `(${r.jam})` : ''}`,
            r.noBon || '-',
            r.cnAlat || '-',
            r.namaAlat || '-',
            `${r.operatorName || '-'}${r.operatorJabatan ? ` (${r.operatorJabatan})` : ''}`,
            (Number(r.hm) || Number(r.hmPengisian) || 0).toLocaleString('id-ID'),
            (Number(r.flowmeterStart) || 0).toLocaleString('id-ID'),
            (Number(r.flowmeterStop) || 0).toLocaleString('id-ID'),
            (Number(r.qty) || 0).toLocaleString('id-ID'),
            r.driverFtName || '-',
            r.picFogName || '-',
            r.lokasi && r.remark ? `${r.lokasi}\nCatatan: ${r.remark}` : (r.lokasi || r.remark || '-'),
          ]);
        });
        distRows.push([
          {
            content: `TOTAL KESELURUHAN DISTRIBUSI FUEL TRUCK: ${totalDistribusiFT.toLocaleString('id-ID')} Liter (${filteredDistributions.length} Bon Transaksi)`,
            colSpan: 13,
            styles: {
              fillColor: [253, 230, 138] as [number, number, number],
              textColor: [146, 64, 14] as [number, number, number],
              fontStyle: 'bold' as const,
              halign: 'right' as const,
              fontSize: 7.5,
            },
          },
        ]);
      }
    } else {
      distRows.push([
        {
          content: 'Tidak ada data transaksi distribusi solar fuel truck ke unit pada periode ini.',
          colSpan: 13,
          styles: { halign: 'center' as const, fontStyle: 'italic' as const, textColor: [148, 163, 184] as [number, number, number] },
        },
      ]);
    }

    autoTable(doc, {
      startY: curY + 2,
      head: [
        [
          'No',
          'Tanggal & Jam',
          'No Bon',
          'CN Unit',
          'Nama Alat Berat',
          'Operator / Penerima',
          'HM Unit',
          'FM Start',
          'FM Stop',
          'Qty (Ltr)',
          'Driver FT',
          'PIC FOG',
          'Lokasi / Remark',
        ],
      ],
      body: distRows,
      theme: 'grid',
      headStyles: {
        fillColor: [234, 88, 12],
        textColor: [255, 255, 255],
        fontSize: 7,
        fontStyle: 'bold',
        halign: 'center',
        cellPadding: 1.8,
      },
      styles: {
        fontSize: 6.8,
        cellPadding: 1.5,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      columnStyles: {
        0: { cellWidth: 7, halign: 'center' },
        1: { cellWidth: 22, halign: 'center' },
        2: { cellWidth: 18, fontStyle: 'bold' },
        3: { cellWidth: 18, fontStyle: 'bold', textColor: [234, 88, 12] },
        4: { cellWidth: 28 },
        5: { cellWidth: 28 },
        6: { cellWidth: 15, halign: 'right' },
        7: { cellWidth: 15, halign: 'right' },
        8: { cellWidth: 15, halign: 'right' },
        9: { cellWidth: 18, halign: 'right', fontStyle: 'bold', textColor: [234, 88, 12] },
        10: { cellWidth: 23 },
        11: { cellWidth: 23 },
        12: { cellWidth: 'auto' },
      },
      margin: { left: 14, right: 14 },
    });

    // @ts-ignore
    curY = doc.lastAutoTable.finalY + 6;
  }

  // =========================================================================
  // 3. SECTION: PEMBELIAN SOLAR DI LUAR (SPBU LUAR / OUT-FIELD FUEL)
  // =========================================================================
  if (reportCategory === 'ALL' || reportCategory === 'SPBU_LUAR') {
    ensurePageSpace(18);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(225, 29, 72); // Rose
    doc.text(
      `3. PEMBELIAN SOLAR DI LUAR (SPBU LUAR / OUT-FIELD FUEL) • ${filteredOutField.length} Transaksi (Total: ${totalOutFieldLiter.toLocaleString('id-ID')} Liter, Nilai: Rp ${totalOutFieldNominal.toLocaleString('id-ID')})`,
      14,
      curY
    );

    const outFieldRows: any[] = [];
    if (filteredOutField.length > 0) {
      if (groupBy === 'UNIT') {
        const mapByUnit = new Map<string, OutFieldFuelRecord[]>();
        filteredOutField.forEach((r) => {
          const u = r.cnNew || 'LAINNYA';
          if (!mapByUnit.has(u)) mapByUnit.set(u, []);
          mapByUnit.get(u)!.push(r);
        });
        const sortedUnits = Array.from(mapByUnit.keys()).sort();
        let rowNum = 1;
        sortedUnits.forEach((unitKey) => {
          const items = mapByUnit.get(unitKey)!;
          const subtotalLtr = items.reduce((acc, curr) => acc + (Number(curr.jmlLtr) || 0), 0);
          const subtotalNominal = items.reduce((acc, curr) => acc + (Number(curr.totalNominal) || 0), 0);
          items.forEach((r) => {
            outFieldRows.push([
              rowNum++,
              `${r.tanggal || '-'} ${r.jam ? `(${r.jam})` : ''}`,
              r.noTransaksi || '-',
              r.kodeSpbu || '-',
              `${r.cnNew || '-'}${Number(r.hmKm) > 0 ? `\nHM/KM: ${Number(r.hmKm).toLocaleString('id-ID')}` : ''}`,
              r.namaAlat || '-',
              r.jenisAlat || '-',
              (Number(r.jmlLtr) || 0).toLocaleString('id-ID'),
              `Rp ${(Number(r.hargaSolarPerLiter) || 6800).toLocaleString('id-ID')}`,
              `Rp ${(Number(r.nominalFuelSetelahPembulatan) || Number(r.nominalPembelianFuel) || 0).toLocaleString('id-ID')}`,
              `Rp ${(Number(r.totalNominal) || 0).toLocaleString('id-ID')}`,
              r.job || (r.ritaseTotal ? `${r.ritaseTotal} Rit` : '-'),
              r.lainLain || '-',
            ]);
          });
          outFieldRows.push([
            {
              content: `SUBTOTAL UNIT [ ${unitKey} ]: ${subtotalLtr.toLocaleString('id-ID')} Liter | Total Biaya: Rp ${subtotalNominal.toLocaleString('id-ID')} (${items.length} Bon SPBU)`,
              colSpan: 13,
              styles: {
                fillColor: [255, 228, 230] as [number, number, number],
                textColor: [190, 18, 60] as [number, number, number],
                fontStyle: 'bold' as const,
                halign: 'right' as const,
                fontSize: 7.2,
              },
            },
          ]);
        });
        outFieldRows.push([
          {
            content: `TOTAL KESELURUHAN PEMBELIAN SPBU LUAR: ${totalOutFieldLiter.toLocaleString('id-ID')} Liter | Nilai Total: Rp ${totalOutFieldNominal.toLocaleString('id-ID')} (${filteredOutField.length} Transaksi)`,
            colSpan: 13,
            styles: {
              fillColor: [254, 205, 211] as [number, number, number],
              textColor: [159, 18, 57] as [number, number, number],
              fontStyle: 'bold' as const,
              halign: 'right' as const,
              fontSize: 7.5,
            },
          },
        ]);
      } else if (groupBy === 'DATE') {
        const mapByDate = new Map<string, OutFieldFuelRecord[]>();
        filteredOutField.forEach((r) => {
          const d = r.tanggal || 'TIDAK ADA TANGGAL';
          if (!mapByDate.has(d)) mapByDate.set(d, []);
          mapByDate.get(d)!.push(r);
        });
        const sortedDates = Array.from(mapByDate.keys()).sort();
        let rowNum = 1;
        sortedDates.forEach((dateKey) => {
          const items = mapByDate.get(dateKey)!;
          const subtotalLtr = items.reduce((acc, curr) => acc + (Number(curr.jmlLtr) || 0), 0);
          const subtotalNominal = items.reduce((acc, curr) => acc + (Number(curr.totalNominal) || 0), 0);
          items.forEach((r) => {
            outFieldRows.push([
              rowNum++,
              `${r.tanggal || '-'} ${r.jam ? `(${r.jam})` : ''}`,
              r.noTransaksi || '-',
              r.kodeSpbu || '-',
              `${r.cnNew || '-'}${Number(r.hmKm) > 0 ? `\nHM/KM: ${Number(r.hmKm).toLocaleString('id-ID')}` : ''}`,
              r.namaAlat || '-',
              r.jenisAlat || '-',
              (Number(r.jmlLtr) || 0).toLocaleString('id-ID'),
              `Rp ${(Number(r.hargaSolarPerLiter) || 6800).toLocaleString('id-ID')}`,
              `Rp ${(Number(r.nominalFuelSetelahPembulatan) || Number(r.nominalPembelianFuel) || 0).toLocaleString('id-ID')}`,
              `Rp ${(Number(r.totalNominal) || 0).toLocaleString('id-ID')}`,
              r.job || (r.ritaseTotal ? `${r.ritaseTotal} Rit` : '-'),
              r.lainLain || '-',
            ]);
          });
          outFieldRows.push([
            {
              content: `SUBTOTAL TANGGAL [ ${dateKey} ]: ${subtotalLtr.toLocaleString('id-ID')} Liter | Total Biaya: Rp ${subtotalNominal.toLocaleString('id-ID')} (${items.length} Bon SPBU)`,
              colSpan: 13,
              styles: {
                fillColor: [255, 228, 230] as [number, number, number],
                textColor: [190, 18, 60] as [number, number, number],
                fontStyle: 'bold' as const,
                halign: 'right' as const,
                fontSize: 7.2,
              },
            },
          ]);
        });
        outFieldRows.push([
          {
            content: `TOTAL KESELURUHAN PEMBELIAN SPBU LUAR: ${totalOutFieldLiter.toLocaleString('id-ID')} Liter | Nilai Total: Rp ${totalOutFieldNominal.toLocaleString('id-ID')} (${filteredOutField.length} Transaksi)`,
            colSpan: 13,
            styles: {
              fillColor: [254, 205, 211] as [number, number, number],
              textColor: [159, 18, 57] as [number, number, number],
              fontStyle: 'bold' as const,
              halign: 'right' as const,
              fontSize: 7.5,
            },
          },
        ]);
      } else {
        filteredOutField.forEach((r, idx) => {
          outFieldRows.push([
            idx + 1,
            `${r.tanggal || '-'} ${r.jam ? `(${r.jam})` : ''}`,
            r.noTransaksi || '-',
            r.kodeSpbu || '-',
            `${r.cnNew || '-'}${Number(r.hmKm) > 0 ? `\nHM/KM: ${Number(r.hmKm).toLocaleString('id-ID')}` : ''}`,
            r.namaAlat || '-',
            r.jenisAlat || '-',
            (Number(r.jmlLtr) || 0).toLocaleString('id-ID'),
            `Rp ${(Number(r.hargaSolarPerLiter) || 6800).toLocaleString('id-ID')}`,
            `Rp ${(Number(r.nominalFuelSetelahPembulatan) || Number(r.nominalPembelianFuel) || 0).toLocaleString('id-ID')}`,
            `Rp ${(Number(r.totalNominal) || 0).toLocaleString('id-ID')}`,
            r.job || (r.ritaseTotal ? `${r.ritaseTotal} Rit` : '-'),
            r.lainLain || '-',
          ]);
        });
        outFieldRows.push([
          {
            content: `TOTAL KESELURUHAN PEMBELIAN SPBU LUAR: ${totalOutFieldLiter.toLocaleString('id-ID')} Liter | Nilai Total: Rp ${totalOutFieldNominal.toLocaleString('id-ID')} (${filteredOutField.length} Transaksi)`,
            colSpan: 13,
            styles: {
              fillColor: [254, 205, 211] as [number, number, number],
              textColor: [159, 18, 57] as [number, number, number],
              fontStyle: 'bold' as const,
              halign: 'right' as const,
              fontSize: 7.5,
            },
          },
        ]);
      }
    } else {
      outFieldRows.push([
        {
          content: 'Tidak ada data transaksi pembelian solar di SPBU luar pada periode ini.',
          colSpan: 13,
          styles: { halign: 'center' as const, fontStyle: 'italic' as const, textColor: [148, 163, 184] as [number, number, number] },
        },
      ]);
    }

    autoTable(doc, {
      startY: curY + 2,
      head: [
        [
          'No',
          'Tanggal & Jam',
          'No Transaksi',
          'Kode SPBU',
          'CN Unit',
          'Nama Alat',
          'Jenis Alat',
          'Liter (L)',
          'Harga/Ltr',
          'Nominal Solar',
          'Total Biaya (Rp)',
          'Job / Ritase',
          'Catatan / Lain-lain',
        ],
      ],
      body: outFieldRows,
      theme: 'grid',
      headStyles: {
        fillColor: [225, 29, 72],
        textColor: [255, 255, 255],
        fontSize: 7,
        fontStyle: 'bold',
        halign: 'center',
        cellPadding: 1.8,
      },
      styles: {
        fontSize: 6.8,
        cellPadding: 1.5,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 24, halign: 'center' },
        2: { cellWidth: 20, fontStyle: 'bold' },
        3: { cellWidth: 18 },
        4: { cellWidth: 18, fontStyle: 'bold', textColor: [225, 29, 72] },
        5: { cellWidth: 26 },
        6: { cellWidth: 22 },
        7: { cellWidth: 16, halign: 'right', fontStyle: 'bold' },
        8: { cellWidth: 18, halign: 'right' },
        9: { cellWidth: 24, halign: 'right' },
        10: { cellWidth: 26, halign: 'right', fontStyle: 'bold', textColor: [225, 29, 72] },
        11: { cellWidth: 24 },
        12: { cellWidth: 'auto' },
      },
      margin: { left: 14, right: 14 },
    });

    // @ts-ignore
    curY = doc.lastAutoTable.finalY + 6;
  }

  // =========================================================================
  // 4. SECTION: PENGGUNAAN OLI SETIAP TIPE (REKAPITULASI & RINCIAN)
  // =========================================================================
  if (reportCategory === 'ALL' || reportCategory === 'OLI_PER_TIPE') {
    ensurePageSpace(18);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(16, 185, 129); // Emerald
    doc.text(
      `4. PENGGUNAAN OLI SETIAP TIPE • REKAPITULASI PER TIPE & RINCIAN DISTRIBUSI KE UNIT (${filteredOilDist.length} Bon, Total: ${totalSemuaOliLiter.toLocaleString('id-ID')} Liter)`,
      14,
      curY
    );

    // 4A: Tabel Rekapitulasi per Tipe Oli
    const oliSummaryRows = Array.from(oliPerTipeMap.entries()).map(([tipe, val], idx) => {
      const persentase = totalSemuaOliLiter > 0 ? ((val.totalLiter / totalSemuaOliLiter) * 100).toFixed(1) : '0';
      return [
        idx + 1,
        tipe,
        `${val.totalLiter.toLocaleString('id-ID')} Liter`,
        `${val.count} Bon Transaksi`,
        `${persentase} %`,
        'Terdistribusi',
      ];
    });

    if (oliSummaryRows.length === 0) {
      oliSummaryRows.push([
        {
          content: 'Tidak ada data pengeluaran oli pada periode ini.',
          colSpan: 6,
          styles: { halign: 'center' as const, fontStyle: 'italic' as const, textColor: [148, 163, 184] as [number, number, number] },
        } as any,
      ]);
    } else {
      // Baris Total
      oliSummaryRows.push([
        '',
        'TOTAL PENGGUNAAN KESELURUHAN OLI',
        `${totalSemuaOliLiter.toLocaleString('id-ID')} Liter`,
        `${filteredOilDist.length} Bon Transaksi`,
        '100 %',
        'Semua Varian',
      ]);
    }

    autoTable(doc, {
      startY: curY + 2,
      head: [
        [
          'No',
          'Nama / Jenis Tipe Oli',
          'Total Volume Digunakan (Liter)',
          'Frekuensi Bon',
          'Persentase Beban',
          'Keterangan',
        ],
      ],
      body: oliSummaryRows,
      theme: 'grid',
      headStyles: {
        fillColor: [5, 150, 105],
        textColor: [255, 255, 255],
        fontSize: 7,
        fontStyle: 'bold',
        halign: 'center',
        cellPadding: 1.8,
      },
      styles: {
        fontSize: 7,
        cellPadding: 1.6,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 70, fontStyle: 'bold' },
        2: { cellWidth: 50, halign: 'right', fontStyle: 'bold', textColor: [5, 150, 105] },
        3: { cellWidth: 40, halign: 'center' },
        4: { cellWidth: 35, halign: 'center' },
        5: { cellWidth: 'auto' },
      },
      margin: { left: 14, right: 14 },
    });

    // @ts-ignore
    curY = doc.lastAutoTable.finalY + 4;

    // 4B: Tabel Rincian Distribusi Bon Oli ke Unit
    ensurePageSpace(15);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(5, 150, 105);
    doc.text(`Rincian Bon Pengeluaran Oli ke Unit Alat Berat & Workshop (${filteredOilDist.length} Transaksi)`, 14, curY);

    const oilDetailRows: any[] = [];
    if (filteredOilDist.length > 0) {
      if (groupBy === 'UNIT') {
        const mapByUnit = new Map<string, OilDistributionRecord[]>();
        filteredOilDist.forEach((r) => {
          const u = r.noUnit || 'LAINNYA';
          if (!mapByUnit.has(u)) mapByUnit.set(u, []);
          mapByUnit.get(u)!.push(r);
        });
        const sortedUnits = Array.from(mapByUnit.keys()).sort();
        let rowNum = 1;
        sortedUnits.forEach((unitKey) => {
          const items = mapByUnit.get(unitKey)!;
          const subtotalQty = items.reduce((acc, curr) => acc + (Number(curr.qty) || 0), 0);
          items.forEach((r) => {
            oilDetailRows.push([
              rowNum++,
              `${r.tanggal || '-'} ${r.jam ? `(${r.jam})` : ''}`,
              r.noBon || '-',
              r.noUnit || '-',
              r.namaAlat || r.namaUnit || '-',
              (Number(r.hmUnit) || 0).toLocaleString('id-ID'),
              r.jenisOli || '-',
              (Number(r.qty) || 0).toLocaleString('id-ID'),
              r.rincianKerusakan || '-',
              r.picMekanik || '-',
              r.picGudangMaterial || '-',
            ]);
          });
          oilDetailRows.push([
            {
              content: `SUBTOTAL UNIT [ ${unitKey} ]: ${subtotalQty.toLocaleString('id-ID')} Liter (${items.length} Bon Transaksi)`,
              colSpan: 11,
              styles: {
                fillColor: [209, 250, 229] as [number, number, number],
                textColor: [6, 95, 70] as [number, number, number],
                fontStyle: 'bold' as const,
                halign: 'right' as const,
                fontSize: 7.2,
              },
            },
          ]);
        });
        oilDetailRows.push([
          {
            content: `TOTAL KESELURUHAN PENGELUARAN OLI: ${totalSemuaOliLiter.toLocaleString('id-ID')} Liter (${filteredOilDist.length} Bon Transaksi)`,
            colSpan: 11,
            styles: {
              fillColor: [167, 243, 208] as [number, number, number],
              textColor: [4, 120, 87] as [number, number, number],
              fontStyle: 'bold' as const,
              halign: 'right' as const,
              fontSize: 7.5,
            },
          },
        ]);
      } else if (groupBy === 'DATE') {
        const mapByDate = new Map<string, OilDistributionRecord[]>();
        filteredOilDist.forEach((r) => {
          const d = r.tanggal || 'TIDAK ADA TANGGAL';
          if (!mapByDate.has(d)) mapByDate.set(d, []);
          mapByDate.get(d)!.push(r);
        });
        const sortedDates = Array.from(mapByDate.keys()).sort();
        let rowNum = 1;
        sortedDates.forEach((dateKey) => {
          const items = mapByDate.get(dateKey)!;
          const subtotalQty = items.reduce((acc, curr) => acc + (Number(curr.qty) || 0), 0);
          items.forEach((r) => {
            oilDetailRows.push([
              rowNum++,
              `${r.tanggal || '-'} ${r.jam ? `(${r.jam})` : ''}`,
              r.noBon || '-',
              r.noUnit || '-',
              r.namaAlat || r.namaUnit || '-',
              (Number(r.hmUnit) || 0).toLocaleString('id-ID'),
              r.jenisOli || '-',
              (Number(r.qty) || 0).toLocaleString('id-ID'),
              r.rincianKerusakan || '-',
              r.picMekanik || '-',
              r.picGudangMaterial || '-',
            ]);
          });
          oilDetailRows.push([
            {
              content: `SUBTOTAL TANGGAL [ ${dateKey} ]: ${subtotalQty.toLocaleString('id-ID')} Liter (${items.length} Bon Transaksi)`,
              colSpan: 11,
              styles: {
                fillColor: [209, 250, 229] as [number, number, number],
                textColor: [6, 95, 70] as [number, number, number],
                fontStyle: 'bold' as const,
                halign: 'right' as const,
                fontSize: 7.2,
              },
            },
          ]);
        });
        oilDetailRows.push([
          {
            content: `TOTAL KESELURUHAN PENGELUARAN OLI: ${totalSemuaOliLiter.toLocaleString('id-ID')} Liter (${filteredOilDist.length} Bon Transaksi)`,
            colSpan: 11,
            styles: {
              fillColor: [167, 243, 208] as [number, number, number],
              textColor: [4, 120, 87] as [number, number, number],
              fontStyle: 'bold' as const,
              halign: 'right' as const,
              fontSize: 7.5,
            },
          },
        ]);
      } else {
        filteredOilDist.forEach((r, idx) => {
          oilDetailRows.push([
            idx + 1,
            `${r.tanggal || '-'} ${r.jam ? `(${r.jam})` : ''}`,
            r.noBon || '-',
            r.noUnit || '-',
            r.namaAlat || r.namaUnit || '-',
            (Number(r.hmUnit) || 0).toLocaleString('id-ID'),
            r.jenisOli || '-',
            (Number(r.qty) || 0).toLocaleString('id-ID'),
            r.rincianKerusakan || '-',
            r.picMekanik || '-',
            r.picGudangMaterial || '-',
          ]);
        });
        oilDetailRows.push([
          {
            content: `TOTAL KESELURUHAN PENGELUARAN OLI: ${totalSemuaOliLiter.toLocaleString('id-ID')} Liter (${filteredOilDist.length} Bon Transaksi)`,
            colSpan: 11,
            styles: {
              fillColor: [167, 243, 208] as [number, number, number],
              textColor: [4, 120, 87] as [number, number, number],
              fontStyle: 'bold' as const,
              halign: 'right' as const,
              fontSize: 7.5,
            },
          },
        ]);
      }
    } else {
      oilDetailRows.push([
        {
          content: 'Tidak ada data rincian pengeluaran oli pada periode ini.',
          colSpan: 11,
          styles: { halign: 'center' as const, fontStyle: 'italic' as const, textColor: [148, 163, 184] as [number, number, number] },
        },
      ]);
    }

    autoTable(doc, {
      startY: curY + 2,
      head: [
        [
          'No',
          'Tanggal & Jam',
          'No Bon',
          'CN Unit',
          'Nama Alat Berat',
          'HM Unit',
          'Jenis / Tipe Oli',
          'Qty (Ltr)',
          'Rincian Kerusakan / Kompartemen',
          'PIC Mekanik',
          'PIC Gudang',
        ],
      ],
      body: oilDetailRows,
      theme: 'grid',
      headStyles: {
        fillColor: [16, 185, 129],
        textColor: [255, 255, 255],
        fontSize: 7,
        fontStyle: 'bold',
        halign: 'center',
        cellPadding: 1.8,
      },
      styles: {
        fontSize: 6.8,
        cellPadding: 1.5,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 24, halign: 'center' },
        2: { cellWidth: 20, fontStyle: 'bold' },
        3: { cellWidth: 20, fontStyle: 'bold', textColor: [5, 150, 105] },
        4: { cellWidth: 32 },
        5: { cellWidth: 16, halign: 'right' },
        6: { cellWidth: 34, fontStyle: 'bold' },
        7: { cellWidth: 18, halign: 'right', fontStyle: 'bold', textColor: [5, 150, 105] },
        8: { cellWidth: 42 },
        9: { cellWidth: 26 },
        10: { cellWidth: 'auto' },
      },
      margin: { left: 14, right: 14 },
    });

    // @ts-ignore
    curY = doc.lastAutoTable.finalY + 6;
  }

  // =========================================================================
  // 5. FORMAT LEMBAR PENGESAHAN FOG (3 PIHAK SESUAI INSTRUKSI USER):
  // 1. Petugas FOG = yang membuat Laporan (Kiri)
  // 2. Petugas Inventory = Diperiksa oleh (Tengah)
  // 3. Kabag Workshop = Mengetahui & Menyetujui (Kanan)
  // =========================================================================
  if (curY > 162) {
    doc.addPage();
    curY = 20;
  }

  const fogClean = (petugasFog || petugasChecker || '').trim() || '....................................';
  const fogJabatan = (petugasFogJabatan || 'Petugas FOG').trim();
  const inventoryClean = (petugasInventory || '').trim() || '....................................';
  const inventoryJabatan = (petugasInventoryJabatan || 'Petugas Inventory').trim();
  const kabagClean = (kabagWorkshop || kttName || '').trim() || '....................................';
  const kabagJabatan = (kabagWorkshopJabatan || 'Kabag Workshop').trim();

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...darkTextColor);

  // Kolom 1 (Kiri - x=55): 1. Di Buat Oleh (Dropdown Modul 2 Administrasi)
  doc.text('Di Buat Oleh,', 55, curY + 4, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(fogJabatan || 'Administrasi FOG', 55, curY + 8, { align: 'center' });
  doc.line(25, curY + 22, 85, curY + 22);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...darkTextColor);
  doc.text(`( ${fogClean} )`, 55, curY + 26, { align: 'center' });
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayTextColor);
  doc.text('Administrasi Workshop / FOG', 55, curY + 30, { align: 'center' });

  // Kolom 2 (Tengah - x=148.5): 2. Diperiksa Oleh (Dropdown Modul 2 Administrasi)
  doc.setFontSize(8);
  doc.setTextColor(...darkTextColor);
  doc.text('Diperiksa Oleh,', 148.5, curY + 4, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(inventoryJabatan || 'Administrasi Inventory', 148.5, curY + 8, { align: 'center' });
  doc.line(118.5, curY + 22, 178.5, curY + 22);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...darkTextColor);
  doc.text(`( ${inventoryClean} )`, 148.5, curY + 26, { align: 'center' });
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayTextColor);
  doc.text('Administrasi Workshop / Inventory', 148.5, curY + 30, { align: 'center' });

  // Kolom 3 (Kanan - x=242): 3. Disetujui Oleh (Kabag Workshop)
  doc.setFontSize(8);
  doc.setTextColor(...darkTextColor);
  doc.text('Disetujui Oleh,', 242, curY + 4, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(kabagJabatan || 'Kabag Workshop', 242, curY + 8, { align: 'center' });
  doc.line(212, curY + 22, 272, curY + 22);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...darkTextColor);
  doc.text(`( ${kabagClean} )`, 242, curY + 26, { align: 'center' });
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayTextColor);
  doc.text('Kabag Workshop PT BKWA', 242, curY + 30, { align: 'center' });

  // ==========================================
  // FOOTER HALAMAN OTOMATIS
  // ==========================================
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `PT BATU KALI WELANG AMPUH • Laporan Transaksi Bahan Bakar & Pelumas (${periodeLabel}) • Halaman ${i} dari ${totalPages}`,
      148.5,
      203,
      { align: 'center' }
    );
  }

  // Generate blob URL & filename
  const cleanStartDate = (startDate || 'Awal').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanEndDate = (endDate || 'Akhir').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Laporan_Transaksi_Fuel_Oli_PT_BKWA_${cleanStartDate}_sd_${cleanEndDate}.pdf`;
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const download = () => doc.save(filename);

  return { doc, blob, blobUrl, filename, download };
};

/**
 * Utility Resmi untuk Mengekspor Laporan Rekapitulasi Bahan Bakar & Pelumas langsung ke file PDF
 */
export const exportFuelOilTransactionsToPDF = (params: ExportFuelOilReportParams): GeneratedPDFResult => {
  const result = generateFuelOilTransactionsPDF(params);
  result.download();
  return result;
};

/**
 * Parameter untuk Export & Preview Laporan Summary Penggunaan Oli Per Tipe
 */
export interface ExportOilSummaryReportParams {
  startDate?: string;
  endDate?: string;
  selectedOilType?: string;
  // Validasi 3 Pihak:
  // 1. PIC FOG - Pembuat laporan (Dropdown Manpower jabatan Administrasi)
  // 2. Inventory - Di Check Oleh (Dropdown Manpower jabatan Administrasi)
  // 3. Kabag Workshop - Disetujui Oleh (Dodik Mariyadi)
  picFogName: string;
  picFogJabatan?: string;
  inventoryName: string;
  inventoryJabatan?: string;
  kabagWorkshopName: string;
  kabagWorkshopJabatan?: string;
  currentUser?: UserAccount;
  oilDistributions: OilDistributionRecord[];
  oilStockInputs: OilStockInputRecord[];
  periodBalance?: InventoryPeriodBalance;
  availableOilTypes?: string[];
}

/**
 * Utility Resmi untuk Men-generate Laporan Summary Penggunaan Oli Setiap Tipe / Kategori ke PDF:
 * - Filter Tanggal & Filter Tipe Oli
 * - Informasi Saldo Awal, Penerimaan Masuk, Distribusi Keluar, dan Saldo Akhir
 * - Rincian Distribusi per masing-masing Jenis Oli
 * - Format Pengesahan 3 Pihak (PIC FOG, Inventory, Kabag Workshop Dodik Mariyadi)
 */
export const generateOilSummaryReportPDF = ({
  startDate,
  endDate,
  selectedOilType = 'ALL',
  picFogName,
  picFogJabatan = 'Administrasi',
  inventoryName,
  inventoryJabatan = 'Administrasi',
  kabagWorkshopName = 'Dodik Mariyadi',
  kabagWorkshopJabatan = 'Kabag Workshop',
  currentUser,
  oilDistributions = [],
  oilStockInputs = [],
  periodBalance,
  availableOilTypes = [],
}: ExportOilSummaryReportParams): GeneratedPDFResult => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
  const exporterName = currentUser?.fullName || currentUser?.username || 'Staff Administrasi FOG';

  // Helper filter tanggal
  const matchDate = (tgl?: string) => {
    if (!tgl) return true;
    const cleanTgl = tgl.trim().split('T')[0];
    if (startDate && cleanTgl < startDate) return false;
    if (endDate && cleanTgl > endDate) return false;
    return true;
  };

  const isBeforeStart = (tgl?: string) => {
    if (!startDate || !tgl) return false;
    const cleanTgl = tgl.trim().split('T')[0];
    return cleanTgl < startDate;
  };

  // 1. Daftar semua tipe oli unik
  const defaultTypes = [
    'TURALIK 52 PERTAMINA',
    'RORED HDA SAE 90',
    'SAE 15W 40',
    'MEDITRAN SX 15W-40',
    'TURALIK 48',
    'RORED HDA SAE 140',
    'ATF AUTOMATIC TRANSMISSION',
    'HYDRAULIC OIL ISO VG 68',
  ];
  const distinctOilTypes = Array.from(
    new Set([
      ...availableOilTypes,
      ...oilStockInputs.map((i) => i.namaOli),
      ...oilDistributions.map((d) => d.jenisOli),
      ...defaultTypes,
    ])
  ).filter(Boolean);

  const oilTypesToReport =
    selectedOilType && selectedOilType !== 'ALL'
      ? distinctOilTypes.filter((t) => t.trim().toUpperCase() === selectedOilType.trim().toUpperCase())
      : distinctOilTypes;

  // 2. Filter distribusi oli sesuai filter tanggal dan tipe
  const filteredDistributions = oilDistributions.filter((d) => {
    if (!matchDate(d.tanggal)) return false;
    if (selectedOilType && selectedOilType !== 'ALL') {
      return d.jenisOli?.trim().toUpperCase() === selectedOilType.trim().toUpperCase();
    }
    return true;
  });

  // 3. Kalkulasi Saldo per Tipe Oli
  const oilSummaryList = oilTypesToReport.map((tipe) => {
    const tipeUpper = tipe.trim().toUpperCase();

    // Baseline saldo awal dari period balance
    const baseline = Number(periodBalance?.sisaPeriodeLaluOli?.[tipe]) || 0;

    // Mutasi sebelum startDate untuk akurasi saldo awal periode
    const priorMasuk = oilStockInputs
      .filter((i) => i.namaOli?.trim().toUpperCase() === tipeUpper && isBeforeStart(i.tanggal))
      .reduce((sum, item) => sum + (Number(item.qty) || 0), 0);

    const priorKeluar = oilDistributions
      .filter((d) => d.jenisOli?.trim().toUpperCase() === tipeUpper && isBeforeStart(d.tanggal))
      .reduce((sum, item) => sum + (Number(item.qty) || 0), 0);

    const saldoAwal = Math.max(0, baseline + priorMasuk - priorKeluar);

    // Mutasi dalam periode terpilih
    const masuk = oilStockInputs
      .filter((i) => i.namaOli?.trim().toUpperCase() === tipeUpper && matchDate(i.tanggal))
      .reduce((sum, item) => sum + (Number(item.qty) || 0), 0);

    const keluar = oilDistributions
      .filter((d) => d.jenisOli?.trim().toUpperCase() === tipeUpper && matchDate(d.tanggal))
      .reduce((sum, item) => sum + (Number(item.qty) || 0), 0);

    const saldoAkhir = Math.max(0, saldoAwal + masuk - keluar);

    const bonCount = oilDistributions.filter(
      (d) => d.jenisOli?.trim().toUpperCase() === tipeUpper && matchDate(d.tanggal)
    ).length;

    let status = 'Aman';
    if (saldoAkhir === 0) status = 'Kosong';
    else if (saldoAkhir < 20) status = 'Kritis';
    else if (saldoAkhir < 50) status = 'Menipis';

    return {
      tipe,
      saldoAwal,
      masuk,
      keluar,
      saldoAkhir,
      bonCount,
      status,
    };
  });

  // Urutkan: yang ada aktivitas mutasi atau saldo di atas
  oilSummaryList.sort((a, b) => b.keluar - a.keluar || b.saldoAkhir - a.saldoAkhir);

  const totalSaldoAwal = oilSummaryList.reduce((acc, c) => acc + c.saldoAwal, 0);
  const totalMasuk = oilSummaryList.reduce((acc, c) => acc + c.masuk, 0);
  const totalKeluar = oilSummaryList.reduce((acc, c) => acc + c.keluar, 0);
  const totalSaldoAkhir = oilSummaryList.reduce((acc, c) => acc + c.saldoAkhir, 0);

  // Label Rentang Tanggal
  let periodeLabel = 'Semua Periode Transaksi';
  if (startDate && endDate) {
    periodeLabel = `${startDate} s/d ${endDate}`;
  } else if (startDate) {
    periodeLabel = `Mulai ${startDate}`;
  } else if (endDate) {
    periodeLabel = `Sampai ${endDate}`;
  }

  // Formatting Colors
  const darkTextColor: [number, number, number] = [15, 23, 42];
  const grayTextColor: [number, number, number] = [100, 116, 139];
  const emeraldColor: [number, number, number] = [5, 150, 105];

  // Helper Ensure Page Space
  const ensurePageSpace = (requiredMm: number) => {
    if (curY + requiredMm > 195) {
      doc.addPage();
      curY = 16;
    }
  };

  // =========================================================================
  // HEADER KOP SURAT RESMI PT BKWA
  // =========================================================================
  doc.setFillColor(15, 23, 42); // Slate 900
  doc.rect(14, 10, 270, 22, 'F');

  // Emblem Kotak Logo
  doc.setFillColor(16, 185, 129); // Emerald
  doc.roundedRect(17, 12, 18, 18, 2.5, 2.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(255, 255, 255);
  doc.text('BKWA', 26, 21.5, { align: 'center' });
  doc.setFontSize(5);
  doc.text('OIL FOG', 26, 25.5, { align: 'center' });

  // Teks Kop Perusahaan
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text('PT BATU KALI WELANG AMPUH', 39, 17);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(52, 211, 153); // Emerald light
  doc.text('LAPORAN SUMMARY PENGGUNAAN OLI SETIAP TYPE / KATEGORI', 39, 22);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(203, 213, 225);
  doc.text(
    'Quarry Purwosari • Divisi Maintenance & Logistik Pelumas • Monitoring Saldo Awal, Penerimaan, Distribusi & Sisa Stok',
    39,
    26.5
  );

  // Metadata Dokumen di Kanan
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.text('DOKUMEN RESMI PELUMAS (OIL)', 280, 16, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(226, 232, 240);
  doc.text(`Periode: ${periodeLabel}`, 280, 20.5, { align: 'right' });
  doc.text(`Kategori: ${selectedOilType === 'ALL' ? 'Semua Jenis Oli' : selectedOilType}`, 280, 24.5, {
    align: 'right',
  });
  doc.text(`Cetak: ${nowStr} • Oleh: ${exporterName}`, 280, 28.5, { align: 'right' });

  let curY = 36;

  // =========================================================================
  // METRIC HIGHLIGHT CARDS
  // =========================================================================
  const cardWidth = 63.5;
  const cardHeight = 13.5;
  const cards = [
    { label: 'TOTAL SALDO AWAL', val: `${totalSaldoAwal.toLocaleString('id-ID')} Liter`, col: [59, 130, 246] as [number, number, number], sub: 'Sisa stok periode lalu' },
    { label: 'TOTAL PENERIMAAN (MASUK)', val: `${totalMasuk.toLocaleString('id-ID')} Liter`, col: [16, 185, 129] as [number, number, number], sub: 'Drop supplier / gudang' },
    { label: 'TOTAL PENGGUNAAN (KELUAR)', val: `${totalKeluar.toLocaleString('id-ID')} Liter`, col: [249, 115, 22] as [number, number, number], sub: `${filteredDistributions.length} bon distribusi unit` },
    { label: 'TOTAL SALDO AKHIR', val: `${totalSaldoAkhir.toLocaleString('id-ID')} Liter`, col: [139, 92, 246] as [number, number, number], sub: 'Sisa fisik siap pakai' },
  ];

  cards.forEach((c, idx) => {
    const x = 14 + idx * (cardWidth + 5);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(x, curY, cardWidth, cardHeight, 1.5, 1.5, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, curY, cardWidth, cardHeight, 1.5, 1.5, 'S');

    doc.setFillColor(...c.col);
    doc.rect(x, curY, 2.5, cardHeight, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...grayTextColor);
    doc.text(c.label, x + 5, curY + 4);

    doc.setFontSize(9);
    doc.setTextColor(...darkTextColor);
    doc.text(c.val, x + 5, curY + 8.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.8);
    doc.setTextColor(148, 163, 184);
    doc.text(c.sub, x + 5, curY + 11.8);
  });

  curY += cardHeight + 5;

  // =========================================================================
  // SECTION 1: TABEL REKAPITULASI SALDO & MUTASI OLI PER TIPE
  // =========================================================================
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...emeraldColor);
  doc.text(
    `1. REKAPITULASI INFORMASI SALDO OLI SETIAP TYPE / KATEGORI (${oilSummaryList.length} Varian Oli)`,
    14,
    curY
  );

  const summaryTableRows = oilSummaryList.map((item, idx) => {
    const pct = totalKeluar > 0 ? ((item.keluar / totalKeluar) * 100).toFixed(1) : '0';
    return [
      idx + 1,
      item.tipe,
      `${item.saldoAwal.toLocaleString('id-ID')} L`,
      `${item.masuk.toLocaleString('id-ID')} L`,
      `${item.keluar.toLocaleString('id-ID')} L`,
      `${item.saldoAkhir.toLocaleString('id-ID')} L`,
      `${pct} %`,
      `${item.bonCount} Bon`,
      item.status,
    ];
  });

  // Baris Total Keseluruhan
  summaryTableRows.push([
    '',
    'TOTAL KESELURUHAN OLI',
    `${totalSaldoAwal.toLocaleString('id-ID')} L`,
    `${totalMasuk.toLocaleString('id-ID')} L`,
    `${totalKeluar.toLocaleString('id-ID')} L`,
    `${totalSaldoAkhir.toLocaleString('id-ID')} L`,
    '100 %',
    `${filteredDistributions.length} Bon`,
    'Rangkuman',
  ]);

  autoTable(doc, {
    startY: curY + 2,
    head: [
      [
        'No',
        'Jenis / Varian Oli',
        'Saldo Awal',
        'Masuk (Penerimaan)',
        'Keluar (Penggunaan)',
        'Saldo Akhir',
        '% Pemakaian',
        'Frekuensi',
        'Status Stok',
      ],
    ],
    body: summaryTableRows,
    theme: 'grid',
    headStyles: {
      fillColor: [5, 150, 105],
      textColor: [255, 255, 255],
      fontSize: 7,
      fontStyle: 'bold',
      halign: 'center',
      cellPadding: 1.6,
    },
    styles: {
      fontSize: 6.8,
      cellPadding: 1.4,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 72, fontStyle: 'bold' },
      2: { cellWidth: 30, halign: 'right' },
      3: { cellWidth: 32, halign: 'right', textColor: [16, 185, 129] },
      4: { cellWidth: 34, halign: 'right', fontStyle: 'bold', textColor: [234, 88, 12] },
      5: { cellWidth: 34, halign: 'right', fontStyle: 'bold', textColor: [15, 23, 42] },
      6: { cellWidth: 22, halign: 'center' },
      7: { cellWidth: 20, halign: 'center' },
      8: { cellWidth: 'auto', halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      // Baris total highlight
      if (data.row.index === summaryTableRows.length - 1) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [241, 245, 249];
        data.cell.styles.textColor = [15, 23, 42];
      }
    },
    margin: { left: 14, right: 14 },
  });

  // @ts-ignore
  curY = doc.lastAutoTable.finalY + 6;

  // =========================================================================
  // SECTION 2: TABEL RINCIAN DISTRIBUSI PENGGUNAAN OLI KE UNIT
  // =========================================================================
  ensurePageSpace(20);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...emeraldColor);
  doc.text(
    `2. RINCIAN DISTRIBUSI PENGGUNAAN OLI PER UNIT ALAT BERAT (${filteredDistributions.length} Bon Transaksi, Total: ${totalKeluar.toLocaleString('id-ID')} Liter)`,
    14,
    curY
  );

  const detailRows =
    filteredDistributions.length > 0
      ? filteredDistributions.map((r, idx) => [
          idx + 1,
          `${r.tanggal || '-'} ${r.jam ? `(${r.jam})` : ''}`,
          r.noBon || '-',
          r.jenisOli || '-',
          r.noUnit || '-',
          r.namaAlat || r.namaUnit || '-',
          (Number(r.hmUnit) || 0).toLocaleString('id-ID'),
          `${(Number(r.qty) || 0).toLocaleString('id-ID')} L`,
          r.rincianKerusakan || '-',
          r.picMekanik || '-',
          r.picGudangMaterial || '-',
        ])
      : [
          [
            {
              content: 'Tidak ada transaksi distribusi oli yang tercatat pada rentang tanggal terpilih.',
              colSpan: 11,
              styles: { halign: 'center' as const, fontStyle: 'italic' as const, textColor: [148, 163, 184] as [number, number, number] },
            },
          ],
        ];

  autoTable(doc, {
    startY: curY + 2,
    head: [
      [
        'No',
        'Tanggal & Jam',
        'No Bon',
        'Jenis / Tipe Oli',
        'CN Unit',
        'Nama Alat Berat',
        'HM Unit',
        'Qty (Ltr)',
        'Rincian Kerusakan / Kompartemen',
        'PIC Mekanik',
        'PIC Gudang',
      ],
    ],
    body: detailRows,
    theme: 'grid',
    headStyles: {
      fillColor: [16, 185, 129],
      textColor: [255, 255, 255],
      fontSize: 7,
      fontStyle: 'bold',
      halign: 'center',
      cellPadding: 1.6,
    },
    styles: {
      fontSize: 6.7,
      cellPadding: 1.4,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 24, halign: 'center' },
      2: { cellWidth: 20, fontStyle: 'bold' },
      3: { cellWidth: 36, fontStyle: 'bold', textColor: [5, 150, 105] },
      4: { cellWidth: 18, fontStyle: 'bold' },
      5: { cellWidth: 30 },
      6: { cellWidth: 16, halign: 'right' },
      7: { cellWidth: 18, halign: 'right', fontStyle: 'bold', textColor: [234, 88, 12] },
      8: { cellWidth: 44 },
      9: { cellWidth: 26 },
      10: { cellWidth: 'auto' },
    },
    margin: { left: 14, right: 14 },
  });

  // @ts-ignore
  curY = doc.lastAutoTable.finalY + 8;

  // =========================================================================
  // SECTION 3: LEMBAR PENGESAHAN LAPORAN (3 PIHAK SESUAI INSTRUKSI USER):
  // 1. PIC FOG - Pembuat laporan (Dropdown Manpower jabatan Administrasi)
  // 2. Inventory - Di Check Oleh (Dropdown Manpower jabatan Administrasi)
  // 3. Kabag Workshop - Disetujui Oleh (Dodik Mariyadi)
  // =========================================================================
  if (curY > 160) {
    doc.addPage();
    curY = 20;
  }

  const cleanPicFog = (picFogName || '').trim() || '....................................';
  const cleanInventory = (inventoryName || '').trim() || '....................................';
  const cleanKabag = (kabagWorkshopName || 'Dodik Mariyadi').trim() || 'Dodik Mariyadi';

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...darkTextColor);

  // Kolom 1 (Kiri - x=55): Di Buat Oleh (Dropdown Modul 2 Administrasi)
  doc.text('Di Buat Oleh,', 55, curY + 4, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(picFogJabatan || 'Administrasi', 55, curY + 8, { align: 'center' });
  doc.setDrawColor(148, 163, 184);
  doc.line(25, curY + 22, 85, curY + 22);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...darkTextColor);
  doc.text(`( ${cleanPicFog} )`, 55, curY + 26, { align: 'center' });
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayTextColor);
  doc.text('Administrasi Workshop / FOG', 55, curY + 30, { align: 'center' });

  // Kolom 2 (Tengah - x=148.5): Diperiksa Oleh (Dropdown Modul 2 Administrasi)
  doc.setFontSize(8);
  doc.setTextColor(...darkTextColor);
  doc.text('Diperiksa Oleh,', 148.5, curY + 4, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(inventoryJabatan || 'Administrasi', 148.5, curY + 8, { align: 'center' });
  doc.line(118.5, curY + 22, 178.5, curY + 22);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...darkTextColor);
  doc.text(`( ${cleanInventory} )`, 148.5, curY + 26, { align: 'center' });
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayTextColor);
  doc.text('Administrasi Workshop / Inventory', 148.5, curY + 30, { align: 'center' });

  // Kolom 3 (Kanan - x=242): Disetujui Oleh (Kabag Workshop)
  doc.setFontSize(8);
  doc.setTextColor(...darkTextColor);
  doc.text('Disetujui Oleh,', 242, curY + 4, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(kabagWorkshopJabatan || 'Kabag Workshop', 242, curY + 8, { align: 'center' });
  doc.line(212, curY + 22, 272, curY + 22);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...darkTextColor);
  doc.text(`( ${cleanKabag} )`, 242, curY + 26, { align: 'center' });
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayTextColor);
  doc.text('Kabag Workshop PT BKWA', 242, curY + 30, { align: 'center' });

  // =========================================================================
  // FOOTER NOMOR HALAMAN DI SELURUH HALAMAN
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(14, 200, 284, 200);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `PT BATU KALI WELANG AMPUH • Laporan Summary Penggunaan Oli Per Tipe (${periodeLabel}) • Halaman ${i} dari ${totalPages}`,
      148.5,
      204,
      { align: 'center' }
    );
  }

  // Generate blob URL & filename
  const cleanStartDate = (startDate || 'Awal').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanEndDate = (endDate || 'Akhir').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanTipe = (selectedOilType && selectedOilType !== 'ALL' ? selectedOilType : 'Semua_Tipe').replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );
  const filename = `Laporan_Summary_Penggunaan_Oli_PT_BKWA_${cleanTipe}_${cleanStartDate}_sd_${cleanEndDate}.pdf`;
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const download = () => doc.save(filename);

  return { doc, blob, blobUrl, filename, download };
};

/**
 * Utility Resmi untuk Mengekspor Laporan Summary Penggunaan Oli langsung download ke PDF
 */
export const exportOilSummaryReportToPDF = (params: ExportOilSummaryReportParams): GeneratedPDFResult => {
  const result = generateOilSummaryReportPDF(params);
  result.download();
  return result;
};

export interface GenerateOperatorSettingPdfParams {
  units: AssetUnit[];
  allUnits?: AssetUnit[];
  modul3StatusMap?: Record<string, string>;
  currentUser?: UserAccount | null;
  filterInfo?: {
    jenisFilter?: string;
    barcodeFilter?: string;
    statusFilter?: string;
    modul3StatusFilter?: string;
    viewMode?: string;
  };
  signatories?: {
    pembuat?: string;
    diperiksa?: string;
    diketahui?: string;
    pembuatName?: string;
    pembuatJabatan?: string;
    disetujuiName?: string;
    disetujuiJabatan?: string;
    diketahuiName?: string;
    diketahuiJabatan?: string;
  };
}

/**
 * Utility untuk men-generate Dokumen Resmi Laporan Penugasan Operator & Status Barcode Fuel Armada ke PDF Landscape
 */
export const generateOperatorSettingPDF = ({
  units,
  allUnits,
  modul3StatusMap = {},
  currentUser,
  filterInfo,
  signatories,
}: GenerateOperatorSettingPdfParams): GeneratedPDFResult => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const now = new Date();
  const nowStr = now.toLocaleString('id-ID', { hour12: false });
  const dateStr = now.toISOString().split('T')[0];
  const exporterName = currentUser?.fullName || currentUser?.username || 'Staff Admin / Workshop';

  const primaryColor: [number, number, number] = [180, 83, 9]; // Amber-700
  const darkTextColor: [number, number, number] = [30, 41, 59]; // Slate-800
  const grayTextColor: [number, number, number] = [100, 116, 139]; // Slate-500

  const jenisFilterLabel = filterInfo?.jenisFilter && filterInfo.jenisFilter !== 'ALL' ? filterInfo.jenisFilter : 'Semua Jenis';
  const barcodeFilterLabel = filterInfo?.barcodeFilter && filterInfo.barcodeFilter !== 'ALL' ? filterInfo.barcodeFilter : 'Semua Barcode';
  const statusFilterLabel = filterInfo?.statusFilter && filterInfo.statusFilter !== 'ALL' ? filterInfo.statusFilter : 'Semua Status';
  const modul3FilterLabel =
    filterInfo?.modul3StatusFilter && filterInfo.modul3StatusFilter !== 'ALL'
      ? filterInfo.modul3StatusFilter === 'READY'
        ? 'Ready'
        : filterInfo.modul3StatusFilter === 'BREAKDOWN'
        ? 'Breakdown'
        : filterInfo.modul3StatusFilter === 'LIMIT OPERASI'
        ? 'Limit Operasi'
        : filterInfo.modul3StatusFilter
      : 'Semua (M3)';
  const modeLabel = filterInfo?.viewMode === 'ALL_UNITS' ? 'Semua Armada Unit' : 'Hanya Unit Ditugaskan';

  const renderHeader = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...grayTextColor);
    doc.text('DIVISI MAINTENANCE & OPERASI ALAT BERAT • QUARRY PURWOSARI', 14, 12);

    doc.setFontSize(8.5);
    doc.setTextColor(190, 18, 60);
    doc.text('DOKUMEN OPERASIONAL ARMADA RESMI', 283, 12, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(...primaryColor);
    doc.text('PT BATU KALI WELANG AMPUH', 148.5, 18, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(...darkTextColor);
    doc.text('LAPORAN PENUGASAN OPERATOR & STATUS BARCODE FUEL ARMADA', 148.5, 23.5, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `Mode: ${modeLabel}   |   Status M3: ${modul3FilterLabel}   |   Status Aset: ${statusFilterLabel}   |   Jenis: ${jenisFilterLabel}   |   Barcode: ${barcodeFilterLabel}   |   Total: ${units.length} Unit   |   Dicetak: ${nowStr}`,
      148.5,
      28,
      { align: 'center' }
    );

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.6);
    doc.line(14, 30.5, 283, 30.5);
  };

  renderHeader();

  // Summary Metrics Banner on Page 1: gunakan allUnits jika tersedia agar metrik armada akurat
  const metricSource = (allUnits && allUnits.length > 0) ? allUnits : units;
  let assignedCount = 0;
  let barcodeActive = 0;
  let barcodeIssue = 0;

  metricSource.forEach((u) => {
    if (u.operatorName && u.operatorName.trim()) assignedCount++;
    const s = (u.barcodeFuelStatus || '').trim().toUpperCase();
    const r = (u.operatorRemark || '').toUpperCase();
    
    // Deteksi apakah barcode berstatus rusak atau hilang (baik dari status maupun catatan operasional)
    const isIssue = 
      s === 'RUSAK' || 
      s === 'HILANG' || 
      s.includes('RUSAK') || 
      s.includes('HILANG') || 
      s.includes('PUDAR') || 
      s.includes('LEPAS') ||
      r.includes('BARCODE SERING ERROR') ||
      r.includes('BARCODE EXPIRED') ||
      r.includes('TIDAK ADA BARCODE') ||
      r.includes('BARCODE PINJAM') ||
      r.includes('PINJAM DARI DTT') ||
      r.includes('PAKAI BARCODE PUNYA');

    if (isIssue) {
      barcodeIssue++;
    } else if (s === 'TERPASANG' || s === 'AKTIF' || s.includes('PASANG') || s.includes('NORMAL')) {
      barcodeActive++;
    }
  });

  const cardWidth = 62;
  const cardHeight = 11;
  const startY = 33;

  const cards = [
    { label: 'TOTAL UNIT ARMADA', val: `${metricSource.length} Unit`, color: [30, 41, 59] as [number, number, number] },
    { label: 'SUDAH ADA OPERATOR', val: `${assignedCount} Unit`, color: [16, 185, 129] as [number, number, number] },
    { label: 'BARCODE BBM TERPASANG/AKTIF', val: `${barcodeActive} Unit`, color: [14, 165, 233] as [number, number, number] },
    { label: 'BARCODE RUSAK / HILANG', val: `${barcodeIssue} Unit`, color: [244, 63, 94] as [number, number, number] },
  ];

  cards.forEach((c, idx) => {
    const x = 14 + idx * (cardWidth + 3.8);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, startY, cardWidth, cardHeight, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...grayTextColor);
    doc.text(c.label, x + 3, startY + 4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...c.color);
    doc.text(c.val, x + 3, startY + 8.8);
  });

  // Table Data
  const tableData = units.map((u, i) => [
    (i + 1).toString(),
    u.cnNew || '-',
    u.namaAlat || '-',
    u.jenis || '-',
    modul3StatusMap[u.id] || 'Ready',
    u.loc || '-',
    u.operatorName || '-- Belum Ada --',
    u.operatorJabatan || '-',
    u.operatorJob || '-',
    u.barcodeFuelStatus || 'BELUM ADA',
    u.operatorRemark || '-',
  ]);

  autoTable(doc, {
    startY: 47,
    head: [[
      'No',
      'No. Unit\n(CN New)',
      'Nama Alat',
      'Jenis Unit',
      'Status Unit\n(Modul 3)',
      'Lokasi',
      'Nama Operator / Sopir\n(Reff Modul 2)',
      'Jabatan',
      'Job (Tugas Pekerjaan)',
      'Status\nBarcode Fuel',
      'Remark',
    ]],
    body: tableData,
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.2,
      halign: 'center',
      valign: 'middle',
      cellPadding: 1.8,
    },
    bodyStyles: {
      fontSize: 7.2,
      cellPadding: 1.8,
      textColor: [30, 41, 59],
      valign: 'middle',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { halign: 'center', fontStyle: 'bold', textColor: [180, 83, 9], cellWidth: 24 },
      2: { cellWidth: 34 },
      3: { cellWidth: 23 },
      4: { halign: 'center', fontStyle: 'bold', cellWidth: 22 },
      5: { halign: 'center', cellWidth: 17 },
      6: { fontStyle: 'bold', cellWidth: 35 },
      7: { cellWidth: 23 },
      8: { cellWidth: 33 },
      9: { halign: 'center', fontStyle: 'bold', cellWidth: 24 },
      10: { cellWidth: 26 },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 4) {
        const val = String(data.cell.raw || '').toUpperCase();
        if (val.includes('BREAKDOWN')) {
          data.cell.styles.textColor = [225, 29, 72];
        } else if (val.includes('LIMIT')) {
          data.cell.styles.textColor = [217, 119, 6];
        } else {
          data.cell.styles.textColor = [5, 150, 105];
        }
      }
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14 },
  });

  // Check where the table ended
  let finalY = (doc as any).lastAutoTable?.finalY || 160;

  // Signatures
  if (finalY > 148) {
    doc.addPage();
    renderHeader();
    finalY = 38;
  } else {
    finalY += 8;
  }

  const sigY = finalY;
  const colWidth = 75;

  const pembuatNama = signatories?.pembuatName || signatories?.pembuat || exporterName;
  const pembuatJabatan = signatories?.pembuatJabatan || 'Admin / Dispatcher';

  const disetujuiNama = signatories?.disetujuiName || signatories?.diperiksa || 'Dodik Mariyadi';
  const disetujuiJabatan = signatories?.disetujuiJabatan || 'Kabag Workshop';

  const diketahuiNama = signatories?.diketahuiName || signatories?.diketahui || 'KTT / Project Manager';
  const diketahuiJabatan = signatories?.diketahuiJabatan || 'KTT';

  // 1. Dibuat Oleh
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...darkTextColor);
  doc.text('Dibuat Oleh :', 14 + colWidth / 2, sigY, { align: 'center' });
  doc.line(14 + 10, sigY + 18, 14 + colWidth - 10, sigY + 18);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(pembuatNama, 14 + colWidth / 2, sigY + 22, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(pembuatJabatan, 14 + colWidth / 2, sigY + 26, { align: 'center' });

  // 2. Di Setujui Oleh : Kabag Workshop
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...darkTextColor);
  doc.text('Di Setujui Oleh : Kabag Workshop', 14 + colWidth + 20 + colWidth / 2, sigY, { align: 'center' });
  doc.line(14 + colWidth + 20 + 10, sigY + 18, 14 + colWidth + 20 + colWidth - 10, sigY + 18);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(disetujuiNama, 14 + colWidth + 20 + colWidth / 2, sigY + 22, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(disetujuiJabatan || 'Kabag Workshop', 14 + colWidth + 20 + colWidth / 2, sigY + 26, { align: 'center' });

  // 3. diKetahui Oleh : KTT
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...darkTextColor);
  doc.text('diKetahui Oleh : KTT', 14 + (colWidth + 20) * 2 + colWidth / 2, sigY, { align: 'center' });
  doc.line(14 + (colWidth + 20) * 2 + 10, sigY + 18, 14 + (colWidth + 20) * 2 + colWidth - 10, sigY + 18);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(diketahuiNama, 14 + (colWidth + 20) * 2 + colWidth / 2, sigY + 22, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...grayTextColor);
  doc.text(diketahuiJabatan || 'KTT', 14 + (colWidth + 20) * 2 + colWidth / 2, sigY + 26, { align: 'center' });

  // Page Footers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.line(14, 200, 283, 200);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `PT BATU KALI WELANG AMPUH • Dokumen Penugasan Operator & Barcode Fuel • Halaman ${i} dari ${totalPages}`,
      148.5,
      204,
      { align: 'center' }
    );
  }

  const cleanDate = dateStr.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Laporan_Setting_Operator_Barcode_Fuel_PT_BKWA_${cleanDate}.pdf`;
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const download = () => doc.save(filename);

  return { doc, blob, blobUrl, filename, download };
};

export const exportOperatorSettingToPDF = (params: GenerateOperatorSettingPdfParams): GeneratedPDFResult => {
  const result = generateOperatorSettingPDF(params);
  result.download();
  return result;
};

export interface GenerateAssetListPdfParams {
  units: AssetUnit[];
  allUnits?: AssetUnit[];
  currentUser?: UserAccount | null;
  signatories?: {
    pembuatName?: string;
    pembuatJabatan?: string;
    diperiksaName?: string;
    diperiksaJabatan?: string;
    disetujuiName?: string;
    disetujuiJabatan?: string;
  };
}

/**
 * Generate PDF Resmi Daftar Registrasi Asset Unit (Modul 1)
 */
export const generateAssetListPDF = ({
  units,
  allUnits,
  currentUser,
  signatories,
}: GenerateAssetListPdfParams): GeneratedPDFResult => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const now = new Date();
  const nowStr = now.toLocaleString('id-ID', { hour12: false });
  const dateStr = now.toISOString().split('T')[0];
  const exporterName = currentUser?.fullName || currentUser?.username || 'Staff Admin / Workshop';

  const primaryColor: [number, number, number] = [180, 83, 9];
  const darkTextColor: [number, number, number] = [30, 41, 59];
  const grayTextColor: [number, number, number] = [100, 116, 139];

  const renderHeader = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...grayTextColor);
    doc.text('DIVISI MAINTENANCE & OPERASI ALAT BERAT • QUARRY PURWOSARI', 14, 12);

    doc.setFontSize(8.5);
    doc.setTextColor(190, 18, 60);
    doc.text('DOKUMEN INVENTARIS ASSET RESMI', 283, 12, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(...primaryColor);
    doc.text('PT BATU KALI WELANG AMPUH (ETIKA09)', 148.5, 18, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(...darkTextColor);
    doc.text('LAPORAN DAFTAR REGISTRASI ASSET UNIT ALAT BERAT', 148.5, 23.5, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `Total Tampil: ${units.length} Unit   |   Dicetak: ${nowStr}   |   Oleh: ${exporterName}`,
      148.5,
      28,
      { align: 'center' }
    );

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.6);
    doc.line(14, 30.5, 283, 30.5);
  };

  renderHeader();

  const metricSource = allUnits && allUnits.length > 0 ? allUnits : units;
  const opCount = metricSource.filter((u) => (u.status || '').toLowerCase().includes('operasi')).length;
  const standbyCount = metricSource.filter((u) => (u.status || '').toLowerCase().includes('stan')).length;
  const bdCount = metricSource.filter((u) => (u.status || '').toLowerCase().includes('break')).length;

  const cardWidth = 62;
  const cardHeight = 11;
  const startY = 33;

  const cards = [
    { label: 'TOTAL UNIT ARMADA', val: `${metricSource.length} Unit`, color: [30, 41, 59] as [number, number, number] },
    { label: 'UNIT OPERASI', val: `${opCount} Unit`, color: [16, 185, 129] as [number, number, number] },
    { label: 'UNIT STANDBY', val: `${standbyCount} Unit`, color: [217, 119, 6] as [number, number, number] },
    { label: 'UNIT BREAKDOWN', val: `${bdCount} Unit`, color: [244, 63, 94] as [number, number, number] },
  ];

  cards.forEach((c, idx) => {
    const x = 14 + idx * (cardWidth + 3.8);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, startY, cardWidth, cardHeight, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...grayTextColor);
    doc.text(c.label, x + 3, startY + 4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...c.color);
    doc.text(c.val, x + 3, startY + 8.8);
  });

  const tableData = units.map((u, i) => [
    (i + 1).toString(),
    u.cnNew || '-',
    u.namaAlat || '-',
    u.jenis || '-',
    u.classUnit || '-',
    u.loc || '-',
    u.status || '-',
    u.brandMerk || '-',
    u.snUnit || '-',
    u.modelUnit || '-',
    u.engineModel || '-',
    u.snEngine || '-',
    u.merkEngine || '-',
  ]);

  autoTable(doc, {
    startY: 47,
    head: [[
      'No',
      'CN_NEW',
      'Nama Alat',
      'Jenis',
      'Class',
      'Lokasi',
      'Status',
      'Brand/Merk',
      'SN Unit',
      'Model Unit',
      'Engine Model',
      'SN Engine',
      'Merk Engine',
    ]],
    body: tableData,
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7,
      halign: 'center',
      valign: 'middle',
      cellPadding: 1.8,
    },
    bodyStyles: {
      fontSize: 6.8,
      cellPadding: 1.6,
      textColor: [30, 41, 59],
      valign: 'middle',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { halign: 'center', fontStyle: 'bold', textColor: [180, 83, 9], cellWidth: 20 },
      2: { fontStyle: 'bold', cellWidth: 32 },
      3: { cellWidth: 20 },
      4: { cellWidth: 17 },
      5: { cellWidth: 20 },
      6: { halign: 'center', fontStyle: 'bold', cellWidth: 22 },
      7: { cellWidth: 20 },
      8: { cellWidth: 22 },
      9: { cellWidth: 22 },
      10: { cellWidth: 22 },
      11: { cellWidth: 24 },
      12: { cellWidth: 20 },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14 },
  });

  let finalY = (doc as any).lastAutoTable?.finalY || 160;
  if (finalY > 148) {
    doc.addPage();
    renderHeader();
    finalY = 38;
  } else {
    finalY += 8;
  }

  const sigY = finalY;
  const colWidth = 75;
  const pembuatNama = signatories?.pembuatName || exporterName;
  const pembuatJabatan = signatories?.pembuatJabatan || 'Admin / Staff Asset';
  const diperiksaNama = signatories?.diperiksaName || 'Dodik Mariyadi';
  const diperiksaJabatan = signatories?.diperiksaJabatan || 'Kabag Workshop';
  const disetujuiNama = signatories?.disetujuiName || 'KTT / Management';
  const disetujuiJabatan = signatories?.disetujuiJabatan || 'Management';

  const sigCols = [
    { title: 'Dibuat Oleh :', name: pembuatNama, role: pembuatJabatan, x: 14 },
    { title: 'Diperiksa Oleh :', name: diperiksaNama, role: diperiksaJabatan, x: 14 + colWidth + 20 },
    { title: 'Disetujui Oleh :', name: disetujuiNama, role: disetujuiJabatan, x: 14 + (colWidth + 20) * 2 },
  ];

  sigCols.forEach((sc) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...darkTextColor);
    doc.text(sc.title, sc.x + colWidth / 2, sigY, { align: 'center' });
    doc.line(sc.x + 10, sigY + 18, sc.x + colWidth - 10, sigY + 18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(sc.name, sc.x + colWidth / 2, sigY + 22, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...grayTextColor);
    doc.text(sc.role, sc.x + colWidth / 2, sigY + 26, { align: 'center' });
  });

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.line(14, 200, 283, 200);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `PT BATU KALI WELANG AMPUH (ETIKA09) • Daftar Registrasi Asset Unit • Halaman ${i} dari ${totalPages}`,
      148.5,
      204,
      { align: 'center' }
    );
  }

  const cleanDate = dateStr.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Daftar_Asset_Unit_PT_BKWA_${cleanDate}.pdf`;
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const download = () => doc.save(filename);

  return { doc, blob, blobUrl, filename, download };
};

export const exportAssetListToPDF = (params: GenerateAssetListPdfParams): GeneratedPDFResult => {
  const result = generateAssetListPDF(params);
  result.download();
  return result;
};

export interface GenerateManpowerListPdfParams {
  manpowerList: ManpowerData[];
  allManpower?: ManpowerData[];
  currentUser?: UserAccount | null;
  signatories?: {
    pembuatName?: string;
    pembuatJabatan?: string;
    diperiksaName?: string;
    diperiksaJabatan?: string;
    disetujuiName?: string;
    disetujuiJabatan?: string;
  };
}

/**
 * Generate PDF Resmi Master Data Manpower & Personil (Modul 2)
 */
export const generateManpowerListPDF = ({
  manpowerList,
  allManpower,
  currentUser,
  signatories,
}: GenerateManpowerListPdfParams): GeneratedPDFResult => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const now = new Date();
  const nowStr = now.toLocaleString('id-ID', { hour12: false });
  const dateStr = now.toISOString().split('T')[0];
  const exporterName = currentUser?.fullName || currentUser?.username || 'Staff Admin / HRD';

  const primaryColor: [number, number, number] = [180, 83, 9];
  const darkTextColor: [number, number, number] = [30, 41, 59];
  const grayTextColor: [number, number, number] = [100, 116, 139];

  const renderHeader = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...grayTextColor);
    doc.text('DIVISI MAINTENANCE & HRD WORKSHOP • QUARRY PURWOSARI', 14, 12);

    doc.setFontSize(8.5);
    doc.setTextColor(190, 18, 60);
    doc.text('DOKUMEN MASTER MANPOWER RESMI', 283, 12, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(...primaryColor);
    doc.text('PT BATU KALI WELANG AMPUH (ETIKA09)', 148.5, 18, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(...darkTextColor);
    doc.text('LAPORAN DATABASE MASTER MANPOWER & PERSONIL WORKSHOP', 148.5, 23.5, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `Total Tampil: ${manpowerList.length} Personil   |   Dicetak: ${nowStr}   |   Oleh: ${exporterName}`,
      148.5,
      28,
      { align: 'center' }
    );

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.6);
    doc.line(14, 30.5, 283, 30.5);
  };

  renderHeader();

  const metricSource = allManpower && allManpower.length > 0 ? allManpower : manpowerList;
  const tetapCount = metricSource.filter((m) => m.statusKaryawan === 'TETAP').length;
  const kontrakHarianCount = metricSource.filter((m) =>
    ['KONTRAK', 'HARIAN LEPAS'].includes(String(m.statusKaryawan || ''))
  ).length;
  const nonaktifCount = metricSource.filter((m) =>
    ['PENSIUN', 'PHK', 'RESIGN'].includes(String(m.statusKaryawan || ''))
  ).length;
  const otherCount = metricSource.length - tetapCount - kontrakHarianCount - nonaktifCount;

  const cardWidth = 51;
  const cardGap = 3.5;
  const cardHeight = 11;
  const startY = 33;

  const cards = [
    { label: 'TOTAL PERSONIL', val: `${metricSource.length} Orang`, color: [30, 41, 59] as [number, number, number] },
    { label: 'KARYAWAN TETAP', val: `${tetapCount} Orang`, color: [16, 185, 129] as [number, number, number] },
    { label: 'KONTRAK / HARIAN LEPAS', val: `${kontrakHarianCount} Orang`, color: [59, 130, 246] as [number, number, number] },
    { label: 'ETIKA 05 / MITRA / MAGANG', val: `${Math.max(0, otherCount)} Orang`, color: [217, 119, 6] as [number, number, number] },
    { label: 'PENSIUN / PHK / RESIGN', val: `${nonaktifCount} Orang`, color: [225, 29, 72] as [number, number, number] },
  ];

  cards.forEach((c, idx) => {
    const x = 14 + idx * (cardWidth + cardGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, startY, cardWidth, cardHeight, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...grayTextColor);
    doc.text(c.label, x + 3, startY + 4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...c.color);
    doc.text(c.val, x + 3, startY + 8.8);
  });

  const tableData = manpowerList.map((m, i) => [
    (i + 1).toString(),
    m.nik || '-',
    m.nama || '-',
    m.jabatan || '-',
    m.noWa || '-',
    m.statusKaryawan || '-',
    m.site || '-',
    m.tglMasukKerja || '-',
    m.keterangan || '-',
  ]);

  autoTable(doc, {
    startY: 47,
    head: [[
      'No',
      'NIK',
      'Nama Lengkap',
      'Jabatan',
      'No. WhatsApp',
      'Status Karyawan',
      'Site',
      'Tgl. Masuk Kerja',
      'Keterangan',
    ]],
    body: tableData,
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7,
      halign: 'center',
      valign: 'middle',
      cellPadding: 1.8,
    },
    bodyStyles: {
      fontSize: 7,
      cellPadding: 1.8,
      textColor: [30, 41, 59],
      valign: 'middle',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { halign: 'center', fontStyle: 'bold', textColor: [180, 83, 9], cellWidth: 30 },
      2: { fontStyle: 'bold', cellWidth: 44 },
      3: { cellWidth: 32 },
      4: { halign: 'center', cellWidth: 28 },
      5: { halign: 'center', fontStyle: 'bold', cellWidth: 28 },
      6: { halign: 'center', cellWidth: 30 },
      7: { halign: 'center', cellWidth: 24 },
      8: { cellWidth: 44 },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14 },
  });

  let finalY = (doc as any).lastAutoTable?.finalY || 160;
  if (finalY > 148) {
    doc.addPage();
    renderHeader();
    finalY = 38;
  } else {
    finalY += 8;
  }

  const sigY = finalY;
  const colWidth = 75;
  const pembuatNama = signatories?.pembuatName || exporterName;
  const pembuatJabatan = signatories?.pembuatJabatan || 'Administrasi Workshop';
  const diperiksaNama = signatories?.diperiksaName || 'Dodik Mariyadi';
  const diperiksaJabatan = signatories?.diperiksaJabatan || 'Kabag Workshop';
  const disetujuiNama = signatories?.disetujuiName || 'HRD / Management';
  const disetujuiJabatan = signatories?.disetujuiJabatan || 'Management';

  const sigCols = [
    { title: 'Dibuat Oleh :', name: pembuatNama, role: pembuatJabatan, x: 14 },
    { title: 'Diperiksa Oleh :', name: diperiksaNama, role: diperiksaJabatan, x: 14 + colWidth + 20 },
    { title: 'Disetujui Oleh :', name: disetujuiNama, role: disetujuiJabatan, x: 14 + (colWidth + 20) * 2 },
  ];

  sigCols.forEach((sc) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...darkTextColor);
    doc.text(sc.title, sc.x + colWidth / 2, sigY, { align: 'center' });
    doc.line(sc.x + 10, sigY + 18, sc.x + colWidth - 10, sigY + 18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(sc.name, sc.x + colWidth / 2, sigY + 22, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...grayTextColor);
    doc.text(sc.role, sc.x + colWidth / 2, sigY + 26, { align: 'center' });
  });

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.line(14, 200, 283, 200);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `PT BATU KALI WELANG AMPUH (ETIKA09) • Database Master Manpower • Halaman ${i} dari ${totalPages}`,
      148.5,
      204,
      { align: 'center' }
    );
  }

  const cleanDate = dateStr.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Data_Manpower_PT_BKWA_${cleanDate}.pdf`;
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const download = () => doc.save(filename);

  return { doc, blob, blobUrl, filename, download };
};

export const exportManpowerListToPDF = (params: GenerateManpowerListPdfParams): GeneratedPDFResult => {
  const result = generateManpowerListPDF(params);
  result.download();
  return result;
};

export interface GenerateRplPackagePdfParams {
  pkg: RplPackage;
  masterParts: MasterPartItem[];
  currentUser?: UserAccount | null;
  signatories?: Partial<ReportSignatories>;
}

/**
 * Generate PDF Resmi Daftar Paket RPL (Recommended Part List) Service Periodic (Modul 8)
 */
export const generateRplPackagePDF = ({
  pkg,
  masterParts,
  currentUser,
  signatories,
}: GenerateRplPackagePdfParams): GeneratedPDFResult => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const now = new Date();
  const nowStr = now.toLocaleString('id-ID', { hour12: false });
  const dateStr = now.toISOString().split('T')[0];
  const exporterName = currentUser?.fullName || currentUser?.username || 'Planner / Admin Workshop';

  const primaryColor: [number, number, number] = [180, 83, 9];
  const darkTextColor: [number, number, number] = [30, 41, 59];
  const grayTextColor: [number, number, number] = [100, 116, 139];

  const renderHeader = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...grayTextColor);
    doc.text('DIVISI MAINTENANCE & LOGISTIK WORKSHOP • QUARRY PURWOSARI', 14, 12);

    doc.setFontSize(8.5);
    doc.setTextColor(190, 18, 60);
    doc.text('DOKUMEN RECOMMENDED PART LIST (RPL)', 283, 12, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(...primaryColor);
    doc.text('PT BATU KALI WELANG AMPUH (ETIKA09)', 148.5, 18, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(...darkTextColor);
    doc.text(`DAFTAR KEBUTUHAN SUKU CADANG SERVICE PERIODIC — ${pkg.packagePn}`, 148.5, 23.5, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `Nama Paket: ${pkg.packageName}   |   Interval: ${pkg.serviceInterval}   |   Dicetak: ${nowStr}   |   Oleh: ${exporterName}`,
      148.5,
      28,
      { align: 'center' }
    );

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.6);
    doc.line(14, 30.5, 283, 30.5);
  };

  renderHeader();

  const totalQtyNeeded = pkg.items.reduce((acc, item) => acc + (Number(item.qtyNeeded) || 0), 0);
  const startY = 33;
  const cardWidth = 62;
  const cardHeight = 11;

  const rawPkgUnits = (pkg.noUnit || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const compactPkgUnitSuffix =
    rawPkgUnits.length > 1
      ? ` (${rawPkgUnits.length} Unit)`
      : rawPkgUnits.length === 1
      ? ` (${rawPkgUnits[0]})`
      : '';

  const cards = [
    { label: 'PN PAKET RPL', val: pkg.packagePn || '-', color: [180, 83, 9] as [number, number, number] },
    { label: 'INTERVAL SERVICE', val: pkg.serviceInterval || '-', color: [30, 41, 59] as [number, number, number] },
    {
      label: 'TARGET JENIS / MODEL UNIT',
      val: `${pkg.jenisUnit || '-'}${pkg.modelUnit && pkg.modelUnit !== 'NON-UNIT' ? ` · ${pkg.modelUnit}` : ''}${compactPkgUnitSuffix}`,
      color: [37, 99, 235] as [number, number, number],
    },
    { label: 'TOTAL ITEM & QTY PAKET', val: `${pkg.items.length} PN / ${totalQtyNeeded} Pcs`, color: [16, 185, 129] as [number, number, number] },
  ];

  cards.forEach((c, idx) => {
    const x = 14 + idx * (cardWidth + 3.8);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, startY, cardWidth, cardHeight, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...grayTextColor);
    doc.text(c.label, x + 3, startY + 4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...c.color);
    doc.text(String(c.val).slice(0, 32), x + 3, startY + 8.8);
  });

  const masterMap = new Map<string, MasterPartItem>();
  const masterPnMap = new Map<string, MasterPartItem>();
  const interchangeByPnMap = new Map<string, MasterPartInterchangeItem[]>();

  const appendInterchangeToMap = (key: string, subs?: MasterPartInterchangeItem[]) => {
    if (!key || !subs || subs.length === 0) return;
    const existing = interchangeByPnMap.get(key) || [];
    const seen = new Set(
      existing.map((s) => `${(s.pn || '').trim().toUpperCase()}::${(s.namaPart || '').trim().toLowerCase()}`)
    );
    subs.forEach((s) => {
      const sig = `${(s.pn || '').trim().toUpperCase()}::${(s.namaPart || '').trim().toLowerCase()}`;
      if (!seen.has(sig)) {
        seen.add(sig);
        existing.push(s);
      }
    });
    interchangeByPnMap.set(key, existing);
  };

  masterParts.forEach((mp) => {
    masterMap.set(mp.id, mp);
    const pnNorm = (mp.pn || '').trim().toLowerCase();
    if (pnNorm && pnNorm !== '-' && !masterPnMap.has(pnNorm)) {
      masterPnMap.set(pnNorm, mp);
    }
    if (pnNorm && pnNorm !== '-') {
      appendInterchangeToMap(pnNorm, mp.interchangeParts);
    }
  });

  const tableBodyRows: (string | number)[][] = [];
  const interchangeSubRowIndices = new Set<number>();
  const selectedSubRowIndices = new Set<number>();
  const interchangeParentRowIndices = new Set<number>();
  let interchangeItemCount = 0;

  const normStr = (v?: string) => (v || '').trim().toLowerCase();

  pkg.items.forEach((item, idx) => {
    const itemPnNorm = normStr(item.pn);
    const livePart =
      masterMap.get(item.masterPartId) ||
      (itemPnNorm && itemPnNorm !== '-' ? masterPnMap.get(itemPnNorm) : undefined);

    const livePnNorm = normStr(livePart?.pn || item.pn);
    const collectedSubs = [
      ...(livePart?.interchangeParts || []),
      ...(livePnNorm && livePnNorm !== '-' ? interchangeByPnMap.get(livePnNorm) || [] : []),
    ];
    const subDedup = new Map<string, MasterPartInterchangeItem>();
    collectedSubs.forEach((s) => {
      const sig = `${(s.pn || '').trim().toUpperCase()}::${normStr(s.namaPart)}`;
      if (!subDedup.has(sig)) subDedup.set(sig, s);
    });
    const mergedSubs = Array.from(subDedup.values());

    const tipe =
      livePart?.partRelationType === 'Interchange' || mergedSubs.length > 0
        ? 'Interchange'
        : 'In Line';
    const selectedOpt = item.selectedOrderOption;
    const isAltSelected = selectedOpt?.source === 'INTERCHANGE';
    const matchedAltIndex = isAltSelected
      ? mergedSubs.findIndex(
          (sub) =>
            (selectedOpt?.interchangeId && sub.id === selectedOpt.interchangeId) ||
            (normStr(sub.pn) === normStr(selectedOpt?.pn) &&
              normStr(sub.namaPart) === normStr(selectedOpt?.namaPart))
        )
      : -1;

    const tipeLabel =
      tipe === 'Interchange'
        ? isAltSelected
          ? `Interchange (ALT Dipilih)`
          : `Interchange (Induk Dipilih)`
        : 'In Line';
    if (tipe === 'Interchange') interchangeItemCount += 1;

    const stokMaster = livePart ? `${livePart.qty} ${livePart.satuan || item.satuan}` : '-';
    const minStock = livePart ? `${Number(livePart.minStock ?? 0)}` : '-';

    const parentRowIdx = tableBodyRows.length;
    if (tipe === 'Interchange') interchangeParentRowIndices.add(parentRowIdx);

    const parentOrderTag =
      tipe === 'Interchange'
        ? isAltSelected
          ? `Ref Induk (Order: ALT ${selectedOpt?.pn || '-'})`
          : '[PILIHAN ORDER: Induk]'
        : '';
    const parentNote = item.notes
      ? parentOrderTag
        ? `${item.notes} · ${parentOrderTag}`
        : item.notes
      : parentOrderTag || '-';

    tableBodyRows.push([
      (idx + 1).toString(),
      livePart?.pn || item.pn || '-',
      livePart?.namaPart || item.namaPart || '-',
      livePart?.merk || item.merk || '-',
      livePart?.kategori || item.kategori || '-',
      livePart?.jenisPart || item.jenisPart || '-',
      tipeLabel,
      `${item.qtyNeeded} ${livePart?.satuan || item.satuan || 'Pcs'}`,
      stokMaster,
      minStock,
      parentNote,
    ]);

    if (tipe === 'Interchange' && mergedSubs.length > 0) {
      mergedSubs.forEach((sub, sIdx) => {
        const subRowIdx = tableBodyRows.length;
        interchangeSubRowIndices.add(subRowIdx);
        const isThisSubSelected = isAltSelected && matchedAltIndex === sIdx;
        if (isThisSubSelected) {
          selectedSubRowIndices.add(subRowIdx);
        }
        const subStok = `${Number(sub.qty ?? 0)} ${sub.satuan || livePart?.satuan || item.satuan || 'Pcs'}`;
        const subMin = `${Number(sub.minStock ?? 0)}`;
        tableBodyRows.push([
          isThisSubSelected ? '[v]' : '->',
          `ALT: ${sub.pn || '-'}`,
          `${isThisSubSelected ? '[PILIHAN ORDER] ' : ''}[Alternatif #${sIdx + 1}] ${sub.namaPart || '-'}`,
          sub.merk || '-',
          sub.kategori || '-',
          sub.jenisPart || '-',
          isThisSubSelected ? `PILIHAN ORDER` : `Alternatif #${sIdx + 1}`,
          `${isThisSubSelected ? 'Order' : 'Opsi'} (${item.qtyNeeded} ${sub.satuan || item.satuan || 'Pcs'})`,
          subStok,
          subMin,
          isThisSubSelected
            ? `${sub.remark ? `${sub.remark} · ` : ''}Dipilih untuk Order SPB`
            : sub.remark
            ? `${sub.remark} (Opsi pengganti)`
            : 'Opsi pengganti (supply salah satu)',
        ]);
      });

      // Fallback bila alternatif terpilih berasal dari snapshot saat item master teredit
      if (isAltSelected && matchedAltIndex === -1 && selectedOpt) {
        const subRowIdx = tableBodyRows.length;
        interchangeSubRowIndices.add(subRowIdx);
        selectedSubRowIndices.add(subRowIdx);
        tableBodyRows.push([
          '[v]',
          `ALT: ${selectedOpt.pn || '-'}`,
          `[PILIHAN ORDER] ${selectedOpt.namaPart || '-'}`,
          selectedOpt.merk || '-',
          '-',
          '-',
          'PILIHAN ORDER',
          `Order (${item.qtyNeeded} ${selectedOpt.satuan || item.satuan || 'Pcs'})`,
          '-',
          '-',
          selectedOpt.remark ? `${selectedOpt.remark} · Dipilih untuk Order SPB` : 'Dipilih untuk Order SPB',
        ]);
      }
    } else if (tipe === 'Interchange' && mergedSubs.length === 0) {
      const subRowIdx = tableBodyRows.length;
      interchangeSubRowIndices.add(subRowIdx);
      tableBodyRows.push([
        '->',
        '-',
        '[Interchange] Belum ada part alternatif terdaftar di Master Part',
        '-',
        '-',
        '-',
        'Interchange (0)',
        '-',
        '-',
        '-',
        '-',
      ]);
    }
  });

  // Info banner khusus Logistik jika ada item Interchange
  let tableStartY = 47;
  if (interchangeItemCount > 0) {
    doc.setFillColor(239, 246, 255);
    doc.setDrawColor(147, 197, 253);
    doc.setLineWidth(0.3);
    doc.roundedRect(14, 46, 269, 7, 1, 1, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(3, 105, 161);
    doc.text(
      `CATATAN LOGISTIK: Terdapat ${interchangeItemCount} item [Interchange]. Baris bertanda [PILIHAN ORDER] adalah pilihan SPB, sedangkan opsi lain tetap tampil sebagai alternatif supply.`,
      17,
      50.5
    );
    tableStartY = 55;
  }

  autoTable(doc, {
    startY: tableStartY,
    head: [[
      'No',
      'Part Number (PN)',
      'Nama Part',
      'Merk',
      'Kategori',
      'Jenis',
      'Tipe',
      'Qty Paket',
      'Stok Master',
      'Min Stock',
      'Catatan',
    ]],
    body: tableBodyRows,
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'center',
      valign: 'middle',
      cellPadding: 2,
    },
    bodyStyles: {
      fontSize: 7.4,
      cellPadding: 1.8,
      textColor: [30, 41, 59],
      valign: 'middle',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { fontStyle: 'bold', textColor: [180, 83, 9], cellWidth: 32 },
      2: { fontStyle: 'bold', cellWidth: 48 },
      3: { cellWidth: 22 },
      4: { halign: 'center', cellWidth: 22 },
      5: { halign: 'center', cellWidth: 22 },
      6: { halign: 'center', cellWidth: 24 },
      7: { halign: 'center', fontStyle: 'bold', cellWidth: 22 },
      8: { halign: 'center', cellWidth: 20 },
      9: { halign: 'center', cellWidth: 16 },
      10: { cellWidth: 32 },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        if (selectedSubRowIndices.has(data.row.index)) {
          data.cell.styles.fillColor = [236, 253, 245];
          data.cell.styles.textColor = [6, 95, 70];
          data.cell.styles.fontSize = 7.2;
          if (data.column.index === 0 || data.column.index === 1 || data.column.index === 6) {
            data.cell.styles.fontStyle = 'bold';
          }
        } else if (interchangeSubRowIndices.has(data.row.index)) {
          data.cell.styles.fillColor = [239, 246, 255];
          data.cell.styles.textColor = [30, 58, 138];
          data.cell.styles.fontSize = 7;
          if (data.column.index === 1 || data.column.index === 6) {
            data.cell.styles.textColor = [3, 105, 161];
            data.cell.styles.fontStyle = 'bold';
          } else if (data.column.index === 2) {
            data.cell.styles.fontStyle = 'normal';
          }
        } else if (interchangeParentRowIndices.has(data.row.index) && data.column.index === 6) {
          data.cell.styles.textColor = [3, 105, 161];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
    margin: { left: 14, right: 14 },
  });

  let finalY = (doc as any).lastAutoTable?.finalY || 150;
  if (pkg.notes) {
    if (finalY > 145) {
      doc.addPage();
      renderHeader();
      finalY = 38;
    } else {
      finalY += 5;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...darkTextColor);
    doc.text(`Catatan Paket: ${pkg.notes}`, 14, finalY);
    finalY += 4;
  }

  if (finalY > 148) {
    doc.addPage();
    renderHeader();
    finalY = 38;
  } else {
    finalY += 8;
  }

  const sigY = finalY;
  const colWidth = 75;
  const pembuatNama = signatories?.pembuatName || exporterName;
  const pembuatJabatan = signatories?.pembuatJabatan || 'Planner / Admin Workshop';
  const diperiksaNama = signatories?.diperiksaName || 'Dodik Mariyadi';
  const diperiksaJabatan = signatories?.diperiksaJabatan || 'Kabag Workshop';
  const disetujuiNama = signatories?.disetujuiName || 'Logistik / Management';
  const disetujuiJabatan = signatories?.disetujuiJabatan || 'Management';

  const sigCols = [
    { title: 'Dibuat Oleh :', name: pembuatNama, role: pembuatJabatan, x: 14 },
    { title: 'Diperiksa Oleh :', name: diperiksaNama, role: diperiksaJabatan, x: 14 + colWidth + 20 },
    { title: 'Disetujui Oleh :', name: disetujuiNama, role: disetujuiJabatan, x: 14 + (colWidth + 20) * 2 },
  ];

  sigCols.forEach((sc) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...darkTextColor);
    doc.text(sc.title, sc.x + colWidth / 2, sigY, { align: 'center' });
    doc.line(sc.x + 10, sigY + 18, sc.x + colWidth - 10, sigY + 18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(sc.name, sc.x + colWidth / 2, sigY + 22, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...grayTextColor);
    doc.text(sc.role, sc.x + colWidth / 2, sigY + 26, { align: 'center' });
  });

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.line(14, 200, 283, 200);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `PT BATU KALI WELANG AMPUH (ETIKA09) • Recommended Part List (${pkg.packagePn}) • Halaman ${i} dari ${totalPages}`,
      148.5,
      204,
      { align: 'center' }
    );
  }

  const cleanPn = (pkg.packagePn || 'RPL').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanDate = dateStr.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `RPL_${cleanPn}_${cleanDate}.pdf`;
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const download = () => doc.save(filename);

  return { doc, blob, blobUrl, filename, download };
};

export interface GeneratePurchaseRequestPdfParams {
  pr: PurchaseRequest;
  currentUser?: UserAccount;
  signatories?: Partial<ReportSignatories>;
}

export const generatePurchaseRequestPDF = ({
  pr,
  currentUser,
  signatories,
}: GeneratePurchaseRequestPdfParams): GeneratedPDFResult => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
  const exporterName = currentUser?.fullName || currentUser?.username || pr.pemohon || 'Admin Workshop';
  const primaryColor: [number, number, number] = [180, 83, 9];
  const darkTextColor: [number, number, number] = [30, 41, 59];
  const grayTextColor: [number, number, number] = [100, 116, 139];

  const renderHeader = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...grayTextColor);
    doc.text('DIVISI MAINTENANCE & LOGISTIK WORKSHOP • QUARRY PURWOSARI', 14, 13);

    doc.setFontSize(8.5);
    doc.setTextColor(190, 18, 60);
    doc.text(`SURAT PERMINTAAN BARANG (SPB) • ${pr.urgensi}`, 196, 13, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(...primaryColor);
    doc.text('PT BATU KALI WELANG AMPUH (ETIKA09)', 105, 20, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(...darkTextColor);
    doc.text(`FORMULIR SURAT PERMINTAAN BARANG — ${pr.noPermintaan}`, 105, 26, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `Tanggal: ${pr.tanggal} ${pr.jam || ''}  |  Status: ${pr.status}  |  Dicetak: ${nowStr}`,
      105,
      31,
      { align: 'center' }
    );

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.5);
    doc.line(14, 34, 196, 34);
  };

  renderHeader();

  autoTable(doc, {
    startY: 38,
    theme: 'plain',
    styles: { fontSize: 8.5, cellPadding: 1.5, textColor: darkTextColor },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 36, textColor: grayTextColor },
      1: { cellWidth: 55 },
      2: { fontStyle: 'bold', cellWidth: 36, textColor: grayTextColor },
      3: { cellWidth: 55 },
    },
    body: [
      ['No. Form SPB', pr.noPermintaan, 'Reff Paket RPL / MO', pr.noMaintenanceOrder || '-'],
      ['No. Unit (CN)', pr.noUnit || '-', 'Nama Alat', pr.namaAlat || '-'],
      ['Pemohon', `${pr.pemohon} (${pr.jabatanPemohon || '-'})`, 'Urgensi', pr.urgensi],
      ['Alasan / Keperluan', pr.alasanPermintaan || '-', 'Dicetak Oleh', exporterName],
    ],
    margin: { left: 14, right: 14 },
  });

  let curY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 4 : 66;

  autoTable(doc, {
    startY: curY,
    head: [['No', 'Part Number (PN)', 'Nama Barang / Suku Cadang', 'Qty', 'Satuan', 'Keterangan / Spesifikasi']],
    body: pr.items.map((item, idx) => [
      String(item.no || idx + 1),
      item.partNumber || '-',
      item.namaBarang || '-',
      String(item.qtyDiminta || 0),
      item.satuan || 'Pcs',
      item.keterangan || '-',
    ]),
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
      halign: 'center',
      cellPadding: 2,
    },
    bodyStyles: {
      fontSize: 8,
      cellPadding: 2,
      textColor: darkTextColor,
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { fontStyle: 'bold', textColor: [180, 83, 9], cellWidth: 34 },
      2: { fontStyle: 'bold', cellWidth: 56 },
      3: { halign: 'center', fontStyle: 'bold', cellWidth: 16 },
      4: { halign: 'center', cellWidth: 18 },
      5: { cellWidth: 'auto' },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  let finalY = (doc as any).lastAutoTable?.finalY || 140;
  if (finalY > 235) {
    doc.addPage();
    renderHeader();
    finalY = 40;
  } else {
    finalY += 12;
  }

  const colWidth = 54;
  const sigCols = [
    {
      title: 'Pemohon / Dibuat Oleh :',
      name: signatories?.pembuatName || pr.pemohon || exporterName,
      role: signatories?.pembuatJabatan || pr.jabatanPemohon || 'Administrasi / Mekanik',
      x: 14,
    },
    {
      title: 'Diperiksa Oleh :',
      name: signatories?.diperiksaName || 'Staff Inventory',
      role: signatories?.diperiksaJabatan || 'Administrasi',
      x: 14 + colWidth + 9,
    },
    {
      title: 'Disetujui Oleh :',
      name: signatories?.disetujuiName || 'Dodik Mariyadi',
      role: signatories?.disetujuiJabatan || 'Kabag Workshop',
      x: 14 + (colWidth + 9) * 2,
    },
  ];

  sigCols.forEach((sc) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...darkTextColor);
    doc.text(sc.title, sc.x + colWidth / 2, finalY, { align: 'center' });
    doc.line(sc.x + 6, finalY + 18, sc.x + colWidth - 6, finalY + 18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(sc.name, sc.x + colWidth / 2, finalY + 22, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...grayTextColor);
    doc.text(sc.role, sc.x + colWidth / 2, finalY + 26, { align: 'center' });
  });

  const cleanNo = (pr.noPermintaan || 'SPB').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${cleanNo}_${pr.tanggal || new Date().toISOString().split('T')[0]}.pdf`;
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const download = () => doc.save(filename);

  return { doc, blob, blobUrl, filename, download };
};

export interface FogTableKpiItem {
  label: string;
  value: string;
  accent?: 'amber' | 'blue' | 'emerald' | 'rose' | 'slate';
}

export interface FogTableReportGroup {
  headerText: string;
  rows: (string | number)[][];
  subtotalText?: string;
}

export interface GenerateFogTableReportParams {
  reportTitle: string;
  reportSubtitle?: string;
  accentColor?: [number, number, number];
  periodeLabel: string;
  sortLabel: string;
  filterInfo?: string;
  headers: string[];
  rows?: (string | number)[][];
  groups?: FogTableReportGroup[];
  grandTotalRow?: (string | number | { content: string; colSpan?: number; styles?: Record<string, unknown> })[];
  columnStyles?: Record<number, Record<string, unknown>>;
  kpis?: FogTableKpiItem[];
  signatories: {
    pembuatName?: string;
    pembuatJabatan?: string;
    diperiksaName?: string;
    diperiksaJabatan?: string;
    disetujuiName?: string;
    disetujuiJabatan?: string;
  };
  currentUser?: UserAccount;
  filenamePrefix: string;
}

/**
 * Generator PDF Resmi & Persis Tabel untuk Sub-Modul FOG & SPBU Luar (Modul 4).
 * Mencetak langsung data sesuai filter tanggal di awal, kolom tabel aktif, urutan Sort By,
 * baris subtotal grup (jika dikelompokkan), total keseluruhan, dan Pengesahan 3 Pihak.
 */
export const generateFogTableReportPDF = ({
  reportTitle,
  reportSubtitle = 'Divisi Logistik & Operasional Quarry Purwosari',
  accentColor = [180, 83, 9],
  periodeLabel,
  sortLabel,
  filterInfo,
  headers,
  rows = [],
  groups,
  grandTotalRow,
  columnStyles,
  kpis = [],
  signatories,
  currentUser,
  filenamePrefix,
}: GenerateFogTableReportParams): GeneratedPDFResult => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
  const exporterName = currentUser?.fullName || currentUser?.username || 'Admin FOG';
  const darkTextColor: [number, number, number] = [30, 41, 59];
  const grayTextColor: [number, number, number] = [100, 116, 139];

  // 1. KOP SURAT RESMI PT BATU KALI WELANG AMPUH
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...grayTextColor);
  doc.text('PT BATU KALI WELANG AMPUH • QUARRY PURWOSARI, PASURUAN', 14, 12);

  doc.setFontSize(8);
  doc.setTextColor(...accentColor);
  doc.text('LAPORAN RESMI MODUL 4 (FOG & SPBU LUAR)', 283, 12, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...darkTextColor);
  doc.text(reportTitle.toUpperCase(), 148.5, 19, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...grayTextColor);
  doc.text(reportSubtitle, 148.5, 24, { align: 'center' });

  doc.setFontSize(8);
  doc.text(
    `Periode: ${periodeLabel}  |  Urutan Tabel: ${sortLabel}${filterInfo ? `  |  ${filterInfo}` : ''}  |  Dicetak: ${nowStr} (${exporterName})`,
    148.5,
    29,
    { align: 'center' }
  );

  doc.setDrawColor(...accentColor);
  doc.setLineWidth(0.5);
  doc.line(14, 32, 283, 32);

  let curY = 36;

  // 2. KPI RINGKASAN (JIKA ADA)
  if (kpis.length > 0) {
    const gap = 3;
    const totalW = 269;
    const cardW = (totalW - gap * (kpis.length - 1)) / kpis.length;
    kpis.forEach((kpi, idx) => {
      const x = 14 + idx * (cardW + gap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.25);
      doc.roundedRect(x, curY, cardW, 13, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...grayTextColor);
      doc.text(kpi.label.toUpperCase(), x + 3, curY + 4.5);

      doc.setFontSize(9.5);
      if (kpi.accent === 'emerald') doc.setTextColor(5, 150, 105);
      else if (kpi.accent === 'blue') doc.setTextColor(37, 99, 235);
      else if (kpi.accent === 'rose') doc.setTextColor(225, 29, 72);
      else if (kpi.accent === 'amber') doc.setTextColor(180, 83, 9);
      else doc.setTextColor(...darkTextColor);

      doc.text(kpi.value, x + 3, curY + 10.2);
    });
    curY += 17;
  }

  // 3. BODY TABEL (STANDAR ATAU DIKELOMPOKKAN + SUBTOTAL)
  const tableBody: any[] = [];
  const colCount = headers.length;

  if (groups && groups.length > 0) {
    groups.forEach((grp) => {
      tableBody.push([
        {
          content: grp.headerText,
          colSpan: colCount,
          styles: {
            fillColor: [241, 245, 249],
            textColor: [15, 23, 42],
            fontStyle: 'bold',
            fontSize: 7.2,
            halign: 'left',
          },
        },
      ]);
      grp.rows.forEach((r) => tableBody.push(r));
      if (grp.subtotalText) {
        tableBody.push([
          {
            content: grp.subtotalText,
            colSpan: colCount,
            styles: {
              fillColor: [254, 243, 199],
              textColor: [146, 64, 14],
              fontStyle: 'bold',
              fontSize: 7.2,
              halign: 'right',
            },
          },
        ]);
      }
    });
  } else if (rows.length > 0) {
    rows.forEach((r) => tableBody.push(r));
  }

  if (tableBody.length === 0) {
    tableBody.push([
      {
        content: 'Tidak ada data transaksi yang sesuai filter dan periode yang dipilih.',
        colSpan: colCount,
        styles: {
          halign: 'center',
          fontStyle: 'italic',
          textColor: [148, 163, 184],
        },
      },
    ]);
  } else if (grandTotalRow && grandTotalRow.length > 0) {
    tableBody.push(grandTotalRow);
  }

  autoTable(doc, {
    startY: curY,
    head: [headers],
    body: tableBody,
    theme: 'grid',
    headStyles: {
      fillColor: accentColor,
      textColor: [255, 255, 255],
      fontSize: 7,
      fontStyle: 'bold',
      halign: 'center',
      cellPadding: 1.8,
    },
    styles: {
      fontSize: 6.8,
      cellPadding: 1.5,
      textColor: darkTextColor,
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      overflow: 'linebreak',
    },
    columnStyles: (columnStyles as any) || {},
    margin: { left: 14, right: 14 },
  });

  // @ts-ignore
  curY = (doc.lastAutoTable?.finalY || curY + 20) + 8;

  // 4. LEMBAR PENGESAHAN 3 PIHAK (SAMA DENGAN VALIDASI MODUL 3 / FOG)
  if (curY > 158) {
    doc.addPage();
    curY = 20;
  }

  const pembuatClean = (signatories.pembuatName || '').trim() || '....................................';
  const pembuatJab = (signatories.pembuatJabatan || 'Administrasi FOG').trim();
  const diperiksaClean = (signatories.diperiksaName || '').trim() || '....................................';
  const diperiksaJab = (signatories.diperiksaJabatan || 'Administrasi Inventory').trim();
  const disetujuiClean = (signatories.disetujuiName || 'Dodik Mariyadi').trim();
  const disetujuiJab = (signatories.disetujuiJabatan || 'Kabag Workshop').trim();

  const sigPositions = [
    { title: 'Di Buat Oleh,', name: pembuatClean, jab: pembuatJab, sub: 'Administrasi Workshop / FOG', x: 55 },
    { title: 'Diperiksa Oleh,', name: diperiksaClean, jab: diperiksaJab, sub: 'Administrasi Workshop / Inventory', x: 148.5 },
    { title: 'Disetujui Oleh,', name: disetujuiClean, jab: disetujuiJab, sub: 'Kabag Workshop PT BKWA', x: 242 },
  ];

  sigPositions.forEach((sig) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...darkTextColor);
    doc.text(sig.title, sig.x, curY + 3, { align: 'center' });

    doc.setFontSize(7.5);
    doc.setTextColor(...grayTextColor);
    doc.text(sig.jab, sig.x, curY + 7, { align: 'center' });

    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.3);
    doc.line(sig.x - 30, curY + 21, sig.x + 30, curY + 21);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...darkTextColor);
    doc.text(`( ${sig.name} )`, sig.x, curY + 25, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...grayTextColor);
    doc.text(sig.sub, sig.x, curY + 29, { align: 'center' });
  });

  // 5. FOOTER HALAMAN OTOMATIS
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `PT BATU KALI WELANG AMPUH • ${reportTitle} (${periodeLabel}) • Halaman ${i} dari ${totalPages}`,
      148.5,
      203,
      { align: 'center' }
    );
  }

  const cleanDate = new Date().toISOString().split('T')[0];
  const filename = `${filenamePrefix}_PT_BKWA_${cleanDate}.pdf`;
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const download = () => doc.save(filename);

  return { doc, blob, blobUrl, filename, download };
};

export interface MasterPartCatalogPrintRow {
  noUrut: number;
  unitSummary: string;
  unitDetailText?: string;
  kategori: string;
  jenisPart: string;
  merk: string;
  fungsi: string;
  itemBagian?: string;
  namaPart: string;
  pn: string;
  qty: number;
  minStock: number;
  satuan: string;
  isInterchange: boolean;
  interchangeParts: MasterPartInterchangeItem[];
  remark?: string;
}

export interface GenerateMasterPartCatalogPdfParams {
  items: MasterPartCatalogPrintRow[];
  filterInfo?: string;
  currentUser?: UserAccount | null;
  signatories?: Partial<ReportSignatories>;
}

/**
 * Generate PDF Resmi Katalog Master Part & Interchange (Modul 8)
 * Menampilkan rincian alternatif Interchange di bawah item induknya agar Logistik dapat menyuplai salah satu.
 */
export const generateMasterPartCatalogPDF = ({
  items,
  filterInfo,
  currentUser,
  signatories,
}: GenerateMasterPartCatalogPdfParams): GeneratedPDFResult => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const now = new Date();
  const nowStr = now.toLocaleString('id-ID', { hour12: false });
  const dateStr = now.toISOString().split('T')[0];
  const exporterName = currentUser?.fullName || currentUser?.username || 'Admin Workshop';

  const primaryColor: [number, number, number] = [180, 83, 9];
  const darkTextColor: [number, number, number] = [30, 41, 59];
  const grayTextColor: [number, number, number] = [100, 116, 139];

  const renderHeader = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...grayTextColor);
    doc.text('DIVISI MAINTENANCE & LOGISTIK WORKSHOP • QUARRY PURWOSARI', 14, 12);

    doc.setFontSize(8.5);
    doc.setTextColor(190, 18, 60);
    doc.text('KATALOG MASTER PART & INTERCHANGE', 283, 12, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(...primaryColor);
    doc.text('PT BATU KALI WELANG AMPUH (ETIKA09)', 148.5, 18, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(...darkTextColor);
    doc.text('DAFTAR KATALOG SUKU CADANG, MATERIAL & OPSI INTERCHANGE LOGISTIK', 148.5, 23.5, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `Dicetak: ${nowStr}   |   Oleh: ${exporterName}${filterInfo ? `   |   Filter: ${filterInfo}` : ''}`,
      148.5,
      28,
      { align: 'center' }
    );

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.6);
    doc.line(14, 30.5, 283, 30.5);
  };

  renderHeader();

  const interchangePartCount = items.filter((i) => i.isInterchange).length;
  const totalInterchangeSubs = items.reduce((acc, i) => acc + (i.interchangeParts?.length || 0), 0);
  const lowStockCount = items.filter(
    (i) => Number(i.minStock || 0) > 0 && Number(i.qty || 0) <= Number(i.minStock || 0)
  ).length;

  const startY = 33;
  const cardWidth = 64.5;
  const cardHeight = 11;
  const cards = [
    { label: 'TOTAL PN KATALOG', val: `${items.length} PN Unik`, color: [180, 83, 9] as [number, number, number] },
    { label: 'ITEM INTERCHANGE', val: `${interchangePartCount} PN (${totalInterchangeSubs} Opsi)`, color: [3, 105, 161] as [number, number, number] },
    { label: 'FAST MOVING', val: `${items.filter((i) => i.kategori === 'Fast Moving').length} PN`, color: [16, 185, 129] as [number, number, number] },
    { label: 'STOK RENDAH / KRITIS', val: `${lowStockCount} PN`, color: [190, 18, 60] as [number, number, number] },
  ];

  cards.forEach((c, idx) => {
    const x = 14 + idx * (cardWidth + 3.6);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, startY, cardWidth, cardHeight, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...grayTextColor);
    doc.text(c.label, x + 3, startY + 4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...c.color);
    doc.text(c.val, x + 3, startY + 8.8);
  });

  let tableStartY = 47;
  if (interchangePartCount > 0) {
    doc.setFillColor(239, 246, 255);
    doc.setDrawColor(147, 197, 253);
    doc.setLineWidth(0.3);
    doc.roundedRect(14, 46, 269, 7, 1, 1, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(3, 105, 161);
    doc.text(
      `CATATAN LOGISTIK: Item bertanda [Interchange] menampilkan part alternatif (ALT) tepat di bawah baris induknya. Logistik dapat menyuplai SALAH SATU (Part Induk ATAU Part Alternatif) sesuai ketersediaan stok.`,
      17,
      50.5
    );
    tableStartY = 55;
  }

  const tableRows: (string | number)[][] = [];
  const interchangeSubRowIndices = new Set<number>();
  const interchangeParentRowIndices = new Set<number>();

  items.forEach((item, idx) => {
    const tipeLabel = item.isInterchange
      ? `Interchange (${item.interchangeParts.length} opsi)`
      : 'In Line';
    const parentIdx = tableRows.length;
    if (item.isInterchange) interchangeParentRowIndices.add(parentIdx);

    tableRows.push([
      String(item.noUrut || idx + 1),
      item.unitDetailText ? `${item.unitSummary}\n${item.unitDetailText}` : item.unitSummary,
      item.pn || '-',
      item.namaPart || '-',
      item.itemBagian || '-',
      item.merk || '-',
      item.kategori || '-',
      `${item.jenisPart || '-'}\n${item.fungsi || '-'}`,
      tipeLabel,
      `${Number(item.qty || 0)} ${item.satuan || 'Pcs'}`,
      String(Number(item.minStock ?? 0)),
      item.remark || (item.isInterchange && item.interchangeParts.length > 0 ? 'Supply Induk / Alternatif' : '-'),
    ]);

    if (item.isInterchange && item.interchangeParts.length > 0) {
      item.interchangeParts.forEach((sub, sIdx) => {
        const subIdx = tableRows.length;
        interchangeSubRowIndices.add(subIdx);
        tableRows.push([
          '->',
          'Alternatif Pengganti',
          `ALT: ${sub.pn || '-'}`,
          `[Alternatif #${sIdx + 1}] ${sub.namaPart || '-'}`,
          item.itemBagian || '-',
          sub.merk || '-',
          sub.kategori || '-',
          `${sub.jenisPart || '-'}\n${sub.fungsi || '-'}`,
          `Opsi #${sIdx + 1}`,
          `${Number(sub.qty || 0)} ${sub.satuan || item.satuan || 'Pcs'}`,
          String(Number(sub.minStock ?? 0)),
          sub.remark ? `${sub.remark} (Bisa supply salah satu)` : 'Opsi supply Logistik (salah satu)',
        ]);
      });
    } else if (item.isInterchange && item.interchangeParts.length === 0) {
      const subIdx = tableRows.length;
      interchangeSubRowIndices.add(subIdx);
      tableRows.push([
        '->',
        'Alternatif Pengganti',
        '-',
        '[Interchange] Belum ada part alternatif terdaftar',
        item.itemBagian || '-',
        '-',
        '-',
        '-',
        'Interchange (0)',
        '-',
        '-',
        '-',
      ]);
    }
  });

  autoTable(doc, {
    startY: tableStartY,
    head: [[
      'No',
      'Reff Unit',
      'Part Number (PN)',
      'Nama Part',
      'ITEM/BAGIAN',
      'Merk',
      'Kategori',
      'Jenis / Fungsi',
      'Tipe',
      'Stok',
      'Min Stock',
      'Remark / Keterangan',
    ]],
    body: tableRows,
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.3,
      halign: 'center',
      valign: 'middle',
      cellPadding: 1.8,
    },
    bodyStyles: {
      fontSize: 7.1,
      cellPadding: 1.7,
      textColor: [30, 41, 59],
      valign: 'middle',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { cellWidth: 26 },
      2: { fontStyle: 'bold', textColor: [180, 83, 9], cellWidth: 29 },
      3: { fontStyle: 'bold', cellWidth: 43 },
      4: { cellWidth: 23 },
      5: { cellWidth: 20 },
      6: { halign: 'center', cellWidth: 20 },
      7: { halign: 'center', cellWidth: 24 },
      8: { halign: 'center', cellWidth: 22 },
      9: { halign: 'center', fontStyle: 'bold', cellWidth: 16 },
      10: { halign: 'center', cellWidth: 14 },
      11: { cellWidth: 24 },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        if (interchangeSubRowIndices.has(data.row.index)) {
          data.cell.styles.fillColor = [239, 246, 255];
          data.cell.styles.textColor = [30, 58, 138];
          data.cell.styles.fontSize = 7;
          if (data.column.index === 2 || data.column.index === 8) {
            data.cell.styles.textColor = [3, 105, 161];
            data.cell.styles.fontStyle = 'bold';
          } else if (data.column.index === 3) {
            data.cell.styles.fontStyle = 'normal';
          }
        } else if (interchangeParentRowIndices.has(data.row.index) && data.column.index === 8) {
          data.cell.styles.textColor = [3, 105, 161];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
    margin: { left: 14, right: 14 },
  });

  let finalY = (doc as any).lastAutoTable?.finalY || 150;
  if (finalY > 148) {
    doc.addPage();
    renderHeader();
    finalY = 38;
  } else {
    finalY += 8;
  }

  const sigY = finalY;
  const colWidth = 75;
  const pembuatNama = signatories?.pembuatName || exporterName;
  const pembuatJabatan = signatories?.pembuatJabatan || 'Admin Workshop';
  const diperiksaNama = signatories?.diperiksaName || 'Dodik Mariyadi';
  const diperiksaJabatan = signatories?.diperiksaJabatan || 'Kabag Workshop';
  const disetujuiNama = signatories?.disetujuiName || 'Logistik / Management';
  const disetujuiJabatan = signatories?.disetujuiJabatan || 'Management';

  const sigCols = [
    { title: 'Dibuat Oleh :', name: pembuatNama, role: pembuatJabatan, x: 14 },
    { title: 'Diperiksa Oleh :', name: diperiksaNama, role: diperiksaJabatan, x: 14 + colWidth + 20 },
    { title: 'Disetujui Oleh :', name: disetujuiNama, role: disetujuiJabatan, x: 14 + (colWidth + 20) * 2 },
  ];

  sigCols.forEach((sc) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...darkTextColor);
    doc.text(sc.title, sc.x + colWidth / 2, sigY, { align: 'center' });
    doc.line(sc.x + 10, sigY + 18, sc.x + colWidth - 10, sigY + 18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(sc.name, sc.x + colWidth / 2, sigY + 22, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...grayTextColor);
    doc.text(sc.role, sc.x + colWidth / 2, sigY + 26, { align: 'center' });
  });

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.line(14, 200, 283, 200);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `PT BATU KALI WELANG AMPUH (ETIKA09) • Katalog Master Part & Interchange • Halaman ${i} dari ${totalPages}`,
      148.5,
      204,
      { align: 'center' }
    );
  }

  const cleanDate = dateStr.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Master_Part_Interchange_BKWA_${cleanDate}.pdf`;
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const download = () => doc.save(filename);

  return { doc, blob, blobUrl, filename, download };
};

export interface GenerateFogConsumptionPdfParams {
  category: FogReportCategory;
  periodeLabel: string;
  filterJenisLabel: string;
  filterUnitLabel: string;
  dateColumns: string[];
  rows: FogConsumptionUnitRow[];
  summary: {
    totalUnits: number;
    unitsWithActivity: number;
    totalQtyAll: number;
    wajarCount: number;
    borosCount: number;
    anomalyHmCount: number;
    noHmCount: number;
    noStandardCount: number;
  };
  signatories: {
    pembuatName: string;
    pembuatJabatan: string;
    diperiksaName: string;
    diperiksaJabatan: string;
    disetujuiName: string;
    disetujuiJabatan: string;
  };
  currentUser: UserAccount;
}

export const generateFogConsumptionReportPDF = ({
  category,
  periodeLabel,
  filterJenisLabel,
  filterUnitLabel,
  dateColumns,
  rows,
  summary,
  signatories,
  currentUser,
}: GenerateFogConsumptionPdfParams): GeneratedPDFResult => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const nowStr = new Date().toLocaleString('id-ID', { hour12: false });
  const exporterName = currentUser?.fullName || currentUser?.username || 'Admin FOG';
  const darkTextColor: [number, number, number] = [30, 41, 59];
  const grayTextColor: [number, number, number] = [100, 116, 139];

  const categoryTitle =
    category === 'FUEL'
      ? 'FUEL (SOLAR)'
      : category === 'OIL'
      ? 'OLI (PELUMAS)'
      : 'GREASE (GEMUK)';

  const accentColor: [number, number, number] =
    category === 'FUEL'
      ? [180, 83, 9]
      : category === 'OIL'
      ? [5, 150, 105]
      : [161, 98, 7];

  const unitSatuan = category === 'GREASE' ? 'Kg' : 'Ltr';

  const drawHeader = (isFirstPage: boolean) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...grayTextColor);
    doc.text('PT BATU KALI WELANG AMPUH • QUARRY PURWOSARI, PASURUAN', 14, 12);

    doc.setFontSize(8);
    doc.setTextColor(...accentColor);
    doc.text(`LAPORAN KONSUMSI FOG • ${categoryTitle}`, 283, 12, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isFirstPage ? 13.5 : 11);
    doc.setTextColor(...darkTextColor);
    doc.text(
      `LAPORAN HARIAN & EVALUASI KONSUMSI ${categoryTitle} PER UNIT`,
      148.5,
      19,
      { align: 'center' }
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `Periode: ${periodeLabel}  |  Jenis Unit: ${filterJenisLabel}  |  No Unit: ${filterUnitLabel}  |  Dicetak: ${nowStr} (${exporterName})`,
      148.5,
      25,
      { align: 'center' }
    );

    doc.setDrawColor(...accentColor);
    doc.setLineWidth(0.5);
    doc.line(14, 28, 283, 28);
  };

  drawHeader(true);
  let curY = 32;

  // KPI Boxes
  const kpis: { label: string; value: string; accent: 'slate' | 'emerald' | 'rose' | 'amber' | 'blue' }[] =
    category === 'FUEL'
      ? [
          { label: 'Unit Tampil (Aktif)', value: `${summary.totalUnits} Unit (${summary.unitsWithActivity} Isi)`, accent: 'slate' },
          { label: `Total Pemakaian ${categoryTitle}`, value: `${summary.totalQtyAll.toLocaleString('id-ID')} ${unitSatuan}`, accent: 'amber' },
          { label: 'Status Wajar', value: `${summary.wajarCount} Unit`, accent: 'emerald' },
          { label: 'Boros / Anomali HM', value: `${summary.borosCount} Boros • ${summary.anomalyHmCount} Anomali`, accent: 'rose' },
          { label: 'Belum Ada HM / Std', value: `${summary.noHmCount} No HM • ${summary.noStandardCount} No Std`, accent: 'blue' },
        ]
      : [
          { label: 'Unit Tampil', value: `${summary.totalUnits} Unit`, accent: 'slate' },
          { label: 'Unit Mengisi di Periode', value: `${summary.unitsWithActivity} Unit`, accent: 'blue' },
          { label: `Total Pemakaian ${categoryTitle}`, value: `${summary.totalQtyAll.toLocaleString('id-ID')} ${unitSatuan}`, accent: 'emerald' },
        ];

  const gap = 3;
  const totalW = 269;
  const cardW = (totalW - gap * (kpis.length - 1)) / kpis.length;
  kpis.forEach((kpi, idx) => {
    const x = 14 + idx * (cardW + gap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, curY, cardW, 12.5, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(...grayTextColor);
    doc.text(kpi.label.toUpperCase(), x + 2.5, curY + 4.3);

    doc.setFontSize(8.8);
    if (kpi.accent === 'emerald') doc.setTextColor(5, 150, 105);
    else if (kpi.accent === 'blue') doc.setTextColor(37, 99, 235);
    else if (kpi.accent === 'rose') doc.setTextColor(225, 29, 72);
    else if (kpi.accent === 'amber') doc.setTextColor(180, 83, 9);
    else doc.setTextColor(...darkTextColor);

    doc.text(kpi.value, x + 2.5, curY + 9.8);
  });
  curY += 16.5;

  // Bagian A: Matriks Harian Per Tanggal (dipecah per 10 tanggal agar kolom terbaca lega)
  const chunkSize = 10;
  const dateChunks: string[][] = [];
  for (let i = 0; i < dateColumns.length; i += chunkSize) {
    dateChunks.push(dateColumns.slice(i, i + chunkSize));
  }

  if (rows.length === 0) {
    autoTable(doc, {
      startY: curY,
      head: [['No', 'No Unit', 'Jenis Unit', 'Keterangan']],
      body: [['-', '-', '-', 'Tidak ada data unit sesuai filter aktif.']],
      theme: 'grid',
      headStyles: { fillColor: accentColor, textColor: [255, 255, 255], fontSize: 7.5 },
      margin: { left: 14, right: 14 },
    });
    // @ts-ignore
    curY = (doc.lastAutoTable?.finalY || curY + 15) + 8;
  } else {
    dateChunks.forEach((chunk, chunkIdx) => {
      if (chunkIdx > 0) {
        doc.addPage();
        drawHeader(false);
        curY = 32;
      }

      const rangeDesc =
        chunk.length > 0
          ? `${formatShortDateHeader(chunk[0])} s/d ${formatShortDateHeader(chunk[chunk.length - 1])}`
          : '-';

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...darkTextColor);
      doc.text(
        `MATRIKS PENGISIAN HARIAN (${rangeDesc}) — Format per sel: Qty (${unitSatuan}) / HM`,
        14,
        curY
      );
      curY += 2.5;

      const headRow = [
        'No',
        'No Unit',
        'Jenis Unit',
        ...chunk.map((d) => formatShortDateHeader(d)),
        `Subtotal\n(${unitSatuan})`,
      ];

      const bodyRows = rows.map((r, rIdx) => {
        let chunkQty = 0;
        const cells = chunk.map((d) => {
          const c = r.dailyCells[d];
          if (!c || (c.totalQty === 0 && c.latestHm === null)) {
            return { content: '-', styles: { halign: 'center' as const, textColor: [148, 163, 184] as [number, number, number] } };
          }
          chunkQty += c.totalQty;
          const hmStr = c.latestHm !== null ? `HM ${c.latestHm.toLocaleString('id-ID')}` : 'HM -';
          const ratioStr =
            category === 'FUEL' && c.maxRatioOnDay !== null ? `\n(${c.maxRatioOnDay.toFixed(1)} L/HM)` : '';
          const text = `${c.totalQty.toLocaleString('id-ID')} ${unitSatuan}\n${hmStr}${ratioStr}`;

          if (c.hasHmAnomaly) {
            return {
              content: text,
              styles: {
                halign: 'center' as const,
                fillColor: [254, 243, 199] as [number, number, number],
                textColor: [180, 83, 9] as [number, number, number],
                fontStyle: 'bold' as const,
              },
            };
          }
          if (c.hasOverStandard) {
            return {
              content: text,
              styles: {
                halign: 'center' as const,
                fillColor: [254, 226, 226] as [number, number, number],
                textColor: [185, 28, 28] as [number, number, number],
                fontStyle: 'bold' as const,
              },
            };
          }
          return {
            content: text,
            styles: { halign: 'center' as const, textColor: [15, 23, 42] as [number, number, number] },
          };
        });

        return [
          String(rIdx + 1),
          r.noUnit,
          r.modelUnit && r.modelUnit !== '-' ? `${r.jenisUnit}\n(${r.modelUnit})` : r.jenisUnit,
          ...cells,
          chunkQty > 0 ? chunkQty.toLocaleString('id-ID') : '-',
        ];
      });

      const colStyles: Record<number, any> = {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 22, fontStyle: 'bold' },
        2: { cellWidth: 27 },
      };
      const subColIdx = 3 + chunk.length;
      colStyles[subColIdx] = { cellWidth: 18, halign: 'right', fontStyle: 'bold' };

      autoTable(doc, {
        startY: curY,
        head: [headRow],
        body: bodyRows,
        theme: 'grid',
        headStyles: {
          fillColor: accentColor,
          textColor: [255, 255, 255],
          fontSize: 6.5,
          fontStyle: 'bold',
          halign: 'center',
          valign: 'middle',
          cellPadding: 1.4,
        },
        styles: {
          fontSize: 6.1,
          cellPadding: 1.2,
          textColor: darkTextColor,
          lineColor: [226, 232, 240],
          lineWidth: 0.2,
          valign: 'middle',
        },
        columnStyles: colStyles,
        margin: { left: 14, right: 14 },
      });

      // @ts-ignore
      curY = (doc.lastAutoTable?.finalY || curY + 20) + 6;
    });

    // Bagian B: Rekapitulasi Total & Evaluasi Konsumsi (halaman baru agar rapi & jelas)
    if (curY > 140 || dateChunks.length > 0) {
      doc.addPage();
      drawHeader(false);
      curY = 32;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...darkTextColor);
    doc.text(
      category === 'FUEL'
        ? 'REKAPITULASI & EVALUASI KONSUMSI FUEL (METODE INTERVAL: HM TERAKHIR - HM SEBELUMNYA)'
        : `REKAPITULASI PEMAKAIAN ${categoryTitle} PER UNIT`,
      14,
      curY
    );
    curY += 3;

    if (category === 'FUEL') {
      const evalHeaders = [
        'No',
        'No Unit',
        'Jenis Unit',
        'Model Unit',
        'Total Qty\n(Ltr)',
        'HM Seblm',
        'HM Terakhir',
        'Selisih\n(ΔHM)',
        'Qty Akhir\n(Ltr)',
        'Aktual\n(Ltr/HM)',
        'S-Mode\n(Ltr/HM)',
        'H-Mode\n(Ltr/HM)',
        'Std Maks\n(Ltr/HM)',
        'Status Evaluasi',
      ];

      const evalBody = rows.map((r, idx) => {
        const statusText = formatConsumptionStatusLabel(r.status);
        let statusStyle: any = { halign: 'center', fontStyle: 'bold', textColor: [100, 116, 139] };
        if (r.status === 'WAJAR') {
          statusStyle = { halign: 'center', fontStyle: 'bold', fillColor: [220, 252, 231], textColor: [21, 128, 61] };
        } else if (r.status === 'BOROS') {
          statusStyle = { halign: 'center', fontStyle: 'bold', fillColor: [254, 226, 226], textColor: [185, 28, 28] };
        } else if (r.status === 'ANOMALY_HM') {
          statusStyle = { halign: 'center', fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [180, 83, 9] };
        }

        const extraNote =
          r.periodBorosCount > 0 && r.status === 'WAJAR'
            ? `${statusText}\n(${r.periodBorosCount}x boros sblm)`
            : statusText;

        const stdLabel =
          r.standardLimit !== null
            ? `${r.standardLimit.toFixed(2)}${r.standardSource === 'MODEL' ? ' (M)' : r.standardSource === 'JENIS' ? ' (J)' : ''}`
            : '-';

        return [
          String(idx + 1),
          r.noUnit,
          r.jenisUnit,
          r.modelUnit !== '-' ? r.modelUnit : r.namaAlat,
          r.totalQtyPeriod > 0 ? r.totalQtyPeriod.toLocaleString('id-ID') : '-',
          r.lastPrevHm !== null ? r.lastPrevHm.toLocaleString('id-ID') : '-',
          r.lastHm !== null ? r.lastHm.toLocaleString('id-ID') : '-',
          r.lastDeltaHm !== null ? r.lastDeltaHm.toLocaleString('id-ID') : '-',
          r.lastFillQty !== null ? r.lastFillQty.toLocaleString('id-ID') : '-',
          r.actualConsumption !== null ? r.actualConsumption.toFixed(2) : '-',
          r.standardSModeRange || '-',
          r.standardHModeRange || '-',
          stdLabel,
          { content: extraNote, styles: statusStyle },
        ];
      });

      autoTable(doc, {
        startY: curY,
        head: [evalHeaders],
        body: evalBody,
        theme: 'grid',
        headStyles: {
          fillColor: accentColor,
          textColor: [255, 255, 255],
          fontSize: 6.5,
          fontStyle: 'bold',
          halign: 'center',
          valign: 'middle',
          cellPadding: 1.4,
        },
        styles: {
          fontSize: 6.3,
          cellPadding: 1.3,
          textColor: darkTextColor,
          lineColor: [226, 232, 240],
          lineWidth: 0.2,
          valign: 'middle',
        },
        columnStyles: {
          0: { cellWidth: 8, halign: 'center' },
          1: { cellWidth: 20, fontStyle: 'bold' },
          2: { cellWidth: 25 },
          3: { cellWidth: 30 },
          4: { cellWidth: 18, halign: 'right', fontStyle: 'bold' },
          5: { cellWidth: 18, halign: 'right' },
          6: { cellWidth: 18, halign: 'right' },
          7: { cellWidth: 15, halign: 'right' },
          8: { cellWidth: 16, halign: 'right' },
          9: { cellWidth: 17, halign: 'right', fontStyle: 'bold' },
          10: { cellWidth: 18, halign: 'center' },
          11: { cellWidth: 18, halign: 'center' },
          12: { cellWidth: 18, halign: 'right' },
          13: { cellWidth: 30, halign: 'center' },
        },
        margin: { left: 14, right: 14 },
      });
    } else {
      const evalHeaders = [
        'No',
        'No Unit',
        'Jenis Unit',
        'Nama Alat',
        'Jumlah Isi',
        `Total Qty (${unitSatuan})`,
        'HM Awal Periode',
        'HM Akhir Periode',
        'Varian Terpakai',
      ];
      const evalBody = rows.map((r, idx) => [
        String(idx + 1),
        r.noUnit,
        r.jenisUnit,
        r.namaAlat,
        String(r.fillCountPeriod),
        r.totalQtyPeriod > 0 ? r.totalQtyPeriod.toLocaleString('id-ID') : '-',
        r.firstHmPeriod !== null ? r.firstHmPeriod.toLocaleString('id-ID') : '-',
        r.lastHmPeriod !== null ? r.lastHmPeriod.toLocaleString('id-ID') : '-',
        r.variantsUsed.length > 0 ? r.variantsUsed.join(', ') : '-',
      ]);

      autoTable(doc, {
        startY: curY,
        head: [evalHeaders],
        body: evalBody,
        theme: 'grid',
        headStyles: {
          fillColor: accentColor,
          textColor: [255, 255, 255],
          fontSize: 7,
          fontStyle: 'bold',
          halign: 'center',
          valign: 'middle',
          cellPadding: 1.6,
        },
        styles: {
          fontSize: 6.8,
          cellPadding: 1.5,
          textColor: darkTextColor,
          lineColor: [226, 232, 240],
          lineWidth: 0.2,
          valign: 'middle',
        },
        columnStyles: {
          0: { cellWidth: 8, halign: 'center' },
          1: { cellWidth: 24, fontStyle: 'bold' },
          2: { cellWidth: 32 },
          3: { cellWidth: 48 },
          4: { cellWidth: 18, halign: 'center' },
          5: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
          6: { cellWidth: 24, halign: 'right' },
          7: { cellWidth: 24, halign: 'right' },
          8: { cellWidth: 65 },
        },
        margin: { left: 14, right: 14 },
      });
    }

    // @ts-ignore
    curY = (doc.lastAutoTable?.finalY || curY + 20) + 8;
  }

  // Lembar Pengesahan 3 Pihak FOG
  if (curY > 158) {
    doc.addPage();
    curY = 22;
  }

  const pembuatClean = (signatories.pembuatName || '').trim() || '....................................';
  const pembuatJab = (signatories.pembuatJabatan || 'Administrasi FOG').trim();
  const diperiksaClean = (signatories.diperiksaName || '').trim() || '....................................';
  const diperiksaJab = (signatories.diperiksaJabatan || 'Administrasi Inventory').trim();
  const disetujuiClean = (signatories.disetujuiName || 'Dodik Mariyadi').trim();
  const disetujuiJab = (signatories.disetujuiJabatan || 'Kabag Workshop').trim();

  const sigPositions = [
    { title: 'Di Buat Oleh,', name: pembuatClean, jab: pembuatJab, sub: 'Administrasi Workshop / FOG', x: 55 },
    { title: 'Diperiksa Oleh,', name: diperiksaClean, jab: diperiksaJab, sub: 'Administrasi Workshop / Inventory', x: 148.5 },
    { title: 'Disetujui Oleh,', name: disetujuiClean, jab: disetujuiJab, sub: 'Kabag Workshop PT BKWA', x: 242 },
  ];

  sigPositions.forEach((sig) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...darkTextColor);
    doc.text(sig.title, sig.x, curY + 3, { align: 'center' });

    doc.setFontSize(7.5);
    doc.setTextColor(...grayTextColor);
    doc.text(sig.jab, sig.x, curY + 7, { align: 'center' });

    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.3);
    doc.line(sig.x - 30, curY + 21, sig.x + 30, curY + 21);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...darkTextColor);
    doc.text(`( ${sig.name} )`, sig.x, curY + 25, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...grayTextColor);
    doc.text(sig.sub, sig.x, curY + 29, { align: 'center' });
  });

  // Footer halaman
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...grayTextColor);
    doc.text(
      `PT BATU KALI WELANG AMPUH • Report Konsumsi ${categoryTitle} (${periodeLabel}) • Halaman ${i} dari ${totalPages}`,
      148.5,
      203,
      { align: 'center' }
    );
  }

  const cleanDate = new Date().toISOString().split('T')[0];
  const filename = `Report_Konsumsi_${category}_PT_BKWA_${cleanDate}.pdf`;
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const download = () => doc.save(filename);

  return { doc, blob, blobUrl, filename, download };
};







