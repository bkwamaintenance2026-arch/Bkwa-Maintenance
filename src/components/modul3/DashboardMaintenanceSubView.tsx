import React, { useState, useMemo, useEffect } from 'react';
import {
  BreakdownRecord,
  AssetUnit,
  UserAccount,
  HolidayCalendarConfig,
} from '../../types';
import {
  BarChart3,
  Filter,
  Clock,
  Activity,
  AlertTriangle,
  Calendar,
  CalendarDays,
  RotateCcw,
  Layers,
  Wrench,
  TrendingDown,
  Printer,
  FileSpreadsheet,
  FileText,
  Download,
  Lock,
  ClipboardCheck,
  FileImage,
  Loader2,
  Gauge,
  X,
  Plus,
  Trash2,
  ChevronRight,
} from 'lucide-react';
import {
  addCustomHolidayDate,
  canUserExportModule,
  canUserPrintPreviewModule,
  getHolidayCalendarConfig,
  removeHolidayDate,
  restorePresetHolidaysForYear,
} from '../../utils/storage';
import { PdfPreviewModal } from '../common/PdfPreviewModal';
import {
  generateDashboardMaintenancePDF,
  generateMaintenanceDrilldownPDF,
} from '../../utils/modulePdfGenerators';
import { exportGeneratedPdfToJpg } from '../../utils/pdfToJpg';
import {
  BottleneckUpdateRecordRef,
  BreakdownWithComputed,
  computeMaintenanceAnalytics,
  MaintenanceFilterParams,
  PeriodQuickMode,
  StatusFilterOption,
} from '../../utils/maintenanceAnalytics';
import { getEffectiveHolidaysForYear } from '../../utils/holidayAndPerformance';

interface DashboardMaintenanceSubViewProps {
  breakdowns: BreakdownRecord[];
  units: AssetUnit[];
  currentUser?: UserAccount;
  onBackToMainMenu?: () => void;
  onOpenLaporanHarian?: () => void;
}

interface DrilldownModalState {
  title: string;
  subtitle: string;
  mode: 'BREAKDOWN' | 'BOTTLENECK';
  summaryMetrics: Array<{ label: string; value: string }>;
  breakdownRecords: BreakdownWithComputed[];
  bottleneckEntries: BottleneckUpdateRecordRef[];
}

const MONTH_OPTIONS = [
  { value: 1, label: 'Januari' },
  { value: 2, label: 'Februari' },
  { value: 3, label: 'Maret' },
  { value: 4, label: 'April' },
  { value: 5, label: 'Mei' },
  { value: 6, label: 'Juni' },
  { value: 7, label: 'Juli' },
  { value: 8, label: 'Agustus' },
  { value: 9, label: 'September' },
  { value: 10, label: 'Oktober' },
  { value: 11, label: 'November' },
  { value: 12, label: 'Desember' },
];

const QUARTER_OPTIONS: Array<{ value: 1 | 2 | 3 | 4; label: string }> = [
  { value: 1, label: 'Q1 (Jan – Mar)' },
  { value: 2, label: 'Q2 (Apr – Jun)' },
  { value: 3, label: 'Q3 (Jul – Sep)' },
  { value: 4, label: 'Q4 (Okt – Des)' },
];

export const DashboardMaintenanceSubView: React.FC<DashboardMaintenanceSubViewProps> = ({
  breakdowns,
  units,
  currentUser,
  onOpenLaporanHarian,
}) => {
  const canExport = canUserExportModule(currentUser || null, 3);
  const canPrintPreview = canUserPrintPreviewModule(currentUser || null, 3);

  const now = useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const currentQuarter = (Math.floor(now.getMonth() / 3) + 1) as 1 | 2 | 3 | 4;

  // 4-Dimensional Filters + Quick Period Mode (Default: Monthly Bulan Berjalan)
  const [periodMode, setPeriodMode] = useState<PeriodQuickMode>('MONTHLY');
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth);
  const [selectedQuarter, setSelectedQuarter] = useState<1 | 2 | 3 | 4>(currentQuarter);
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');

  const [filterStatus, setFilterStatus] = useState<StatusFilterOption>('ALL');
  const [filterJenis, setFilterJenis] = useState<string>('ALL');
  const [filterNoUnit, setFilterNoUnit] = useState<string>('ALL');

  // Holiday calendar config (sinkron Firestore + localStorage)
  const [holidayConfig, setHolidayConfig] = useState<HolidayCalendarConfig>(() =>
    getHolidayCalendarConfig()
  );
  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const [holidayInputDate, setHolidayInputDate] = useState('');
  const [holidayInputName, setHolidayInputName] = useState('');

  useEffect(() => {
    const handleSync = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (!detail?.collection || detail.collection === 'settings') {
        setHolidayConfig(getHolidayCalendarConfig());
      }
    };
    window.addEventListener('bkwa-firestore-synced', handleSync);
    return () => window.removeEventListener('bkwa-firestore-synced', handleSync);
  }, []);

  // Dropdown options untuk Tahun, Jenis, No Unit
  const yearOptions = useMemo(() => {
    const set = new Set<number>([currentYear, currentYear - 1, currentYear + 1, 2024, 2025, 2026]);
    breakdowns.forEach((b) => {
      const y = parseInt(String(b.tanggal || '').slice(0, 4), 10);
      if (!isNaN(y) && y >= 2020 && y <= 2035) set.add(y);
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [breakdowns, currentYear]);

  const jenisOptions = useMemo(() => {
    const set = new Set<string>();
    units.forEach((u) => {
      if (u.jenis && u.jenis.trim()) set.add(u.jenis.trim());
    });
    breakdowns.forEach((b) => {
      if (b.jenis && b.jenis.trim()) set.add(b.jenis.trim());
    });
    return Array.from(set).sort();
  }, [units, breakdowns]);

  const unitDropdownOptions = useMemo(() => {
    const list = units
      .filter((u) => filterJenis === 'ALL' || (u.jenis || '').trim() === filterJenis)
      .map((u) => ({
        cn: u.cnNew.trim(),
        nama: u.namaAlat || '-',
        jenis: u.jenis || '-',
      }));
    const existingCn = new Set(list.map((i) => i.cn.toLowerCase()));
    breakdowns.forEach((b) => {
      const cn = (b.noUnit || '').trim();
      const jenis = (b.jenis || '').trim();
      if (
        cn &&
        !existingCn.has(cn.toLowerCase()) &&
        (filterJenis === 'ALL' || jenis === filterJenis)
      ) {
        existingCn.add(cn.toLowerCase());
        list.push({ cn, nama: b.namaAlat || b.noLama || '-', jenis: jenis || '-' });
      }
    });
    return list.sort((a, b) => a.cn.localeCompare(b.cn));
  }, [units, breakdowns, filterJenis]);

  const handleChangeJenis = (nextJenis: string) => {
    setFilterJenis(nextJenis);
    if (nextJenis !== 'ALL' && filterNoUnit !== 'ALL') {
      const matched = units.find(
        (u) => u.cnNew.trim() === filterNoUnit && (u.jenis || '').trim() === nextJenis
      );
      if (!matched) {
        setFilterNoUnit('ALL');
      }
    }
  };

  const handleResetFilter = () => {
    setPeriodMode('MONTHLY');
    setSelectedYear(currentYear);
    setSelectedMonth(currentMonth);
    setSelectedQuarter(currentQuarter);
    setCustomStartDate('');
    setCustomEndDate('');
    setFilterStatus('ALL');
    setFilterJenis('ALL');
    setFilterNoUnit('ALL');
  };

  const filters: MaintenanceFilterParams = useMemo(
    () => ({
      periodMode,
      selectedYear,
      selectedMonth,
      selectedQuarter,
      customStartDate,
      customEndDate,
      filterStatus,
      filterJenis,
      filterNoUnit,
    }),
    [
      periodMode,
      selectedYear,
      selectedMonth,
      selectedQuarter,
      customStartDate,
      customEndDate,
      filterStatus,
      filterJenis,
      filterNoUnit,
    ]
  );

  // Hitung seluruh analitik PA, MTBF, MTTR, Bottleneck & Top 10
  const analytics = useMemo(
    () =>
      computeMaintenanceAnalytics({
        breakdowns,
        units,
        filters,
        holidayConfig,
      }),
    [breakdowns, units, filters, holidayConfig]
  );

  const filterSummaryLabel = useMemo(() => {
    const statusText =
      filterStatus === 'ALL'
        ? 'Semua Status'
        : filterStatus === 'READY'
        ? 'Ready (+ Limit Operasi)'
        : 'Breakdown';
    const jenisText = filterJenis === 'ALL' ? 'Semua Jenis' : filterJenis;
    const unitText = filterNoUnit === 'ALL' ? 'Semua Unit' : filterNoUnit;
    return `${analytics.periodLabel} · Status: ${statusText} · Jenis: ${jenisText} · Unit: ${unitText}`;
  }, [analytics.periodLabel, filterStatus, filterJenis, filterNoUnit]);

  // Modal Drill-down State
  const [drilldown, setDrilldown] = useState<DrilldownModalState | null>(null);

  // PDF Print Preview Modal State (dipakai oleh Dashboard Utama & Modal Drill-down)
  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [previewFilename, setPreviewFilename] = useState('');
  const [previewTitle, setPreviewTitle] = useState('PRATINJAU PDF & JPG - DASHBOARD MAINTENANCE & PA');
  const [previewDownloadFn, setPreviewDownloadFn] = useState<(() => void) | undefined>(undefined);
  const [isExportingJpg, setIsExportingJpg] = useState(false);

  const openPdfPreview = (
    res: ReturnType<typeof generateDashboardMaintenancePDF>,
    modalTitle: string
  ) => {
    setPreviewTitle(modalTitle);
    setPreviewPdfUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return res.blobUrl;
    });
    setPreviewFilename(res.filename);
    setPreviewDownloadFn(() => res.download);
    setShowPdfPreview(true);
  };

  const buildDashboardPdfResult = () =>
    generateDashboardMaintenancePDF({
      analytics,
      filterSummaryLabel,
      currentUser,
    });

  const handlePrintDashboard = () => {
    const res = buildDashboardPdfResult();
    openPdfPreview(res, 'PRATINJAU PDF & JPG - PARETO ANALISIS PA, MTBF & MTTR');
  };

  const handleExportDashboardPDF = () => {
    const res = buildDashboardPdfResult();
    res.download();
  };

  const handleExportDashboardJPG = async () => {
    if (isExportingJpg) return;
    setIsExportingJpg(true);
    try {
      const res = buildDashboardPdfResult();
      await exportGeneratedPdfToJpg(res);
    } finally {
      setIsExportingJpg(false);
    }
  };

  const handlePrintDrilldown = () => {
    if (!drilldown) return;
    const res = generateMaintenanceDrilldownPDF({
      title: drilldown.title,
      subtitle: drilldown.subtitle,
      filterContextLabel: filterSummaryLabel,
      summaryMetrics: drilldown.summaryMetrics,
      mode: drilldown.mode,
      breakdownRecords: drilldown.breakdownRecords,
      bottleneckEntries: drilldown.bottleneckEntries,
      currentUser,
    });
    openPdfPreview(res, `PRINT DETAIL — ${drilldown.title.toUpperCase()}`);
  };

  const handleExportDrilldownJPG = async () => {
    if (!drilldown || isExportingJpg) return;
    setIsExportingJpg(true);
    try {
      const res = generateMaintenanceDrilldownPDF({
        title: drilldown.title,
        subtitle: drilldown.subtitle,
        filterContextLabel: filterSummaryLabel,
        summaryMetrics: drilldown.summaryMetrics,
        mode: drilldown.mode,
        breakdownRecords: drilldown.breakdownRecords,
        bottleneckEntries: drilldown.bottleneckEntries,
        currentUser,
      });
      await exportGeneratedPdfToJpg(res);
    } finally {
      setIsExportingJpg(false);
    }
  };

  // Export Excel (.csv)
  const handleExportExcel = () => {
    if (!canExport) {
      alert('Akses Ditolak: Akun Anda dalam mode Hanya Viewer.');
      return;
    }
    const headers = [
      'No Notifikasi',
      'Tanggal',
      'Jam',
      'No Unit',
      'Nama Alat',
      'Jenis',
      'Komponen Rusak',
      'Detail Kerusakan',
      'Status Efektif (Limit Ops=Ready)',
      'Status Asli',
      'Progress Terkini',
      'Durasi BD Periode (Jam)',
      'PIC 1',
      'PIC 2',
      'PIC 3',
      'Remark',
    ];
    const rows = analytics.filteredBreakdowns.map((b) => [
      `"${b.noNotifikasi || ''}"`,
      `"${b.tanggal || ''}"`,
      `"${b.jamBreakdown || ''}"`,
      `"${b.noUnit || ''}"`,
      `"${(b.namaAlat || b.noLama || '').replace(/"/g, '""')}"`,
      `"${(b.jenis || '').replace(/"/g, '""')}"`,
      `"${(b.component || '').replace(/"/g, '""')}"`,
      `"${(b.detailKerusakan || b.detailProblem || '').replace(/"/g, '""')}"`,
      `"${b.isLimitOperasi ? 'READY (LIMIT OPERASI)' : b.isReadyEquivalent ? 'READY' : 'BREAKDOWN'}"`,
      `"${b.effectiveStatus || ''}"`,
      `"${b.progress || ''}"`,
      `"${b.periodBreakdownHours}"`,
      `"${(b.pic1 || '').replace(/"/g, '""')}"`,
      `"${(b.pic2 || '').replace(/"/g, '""')}"`,
      `"${(b.pic3 || '').replace(/"/g, '""')}"`,
      `"${(b.remark || '').replace(/"/g, '""')}"`,
    ]);

    const summary = [
      ['PT BATU KALI WELANG AMPUH'],
      ['LAPORAN PARETO ANALISIS PA, MTBF, MTTR & BOTTLENECK (TOP 10)'],
      ['Filter Aktif:', `"${filterSummaryLabel}"`],
      ['Hari Kerja Periode:', `${analytics.workingDaysCount} Hari Sen-Jum (${analytics.holidayWeekdaysCount} Tgl Merah) x 8 Jam = ${analytics.hoursPerUnitInPeriod} Jam/Unit`],
      ['Physical Availability (PA %):', `${analytics.paPercentage}%`],
      ['MTBF (Jam Operasi / Notif):', `${analytics.mtbfHours} Jam (${analytics.totalOperatingHours} Jam / ${analytics.uniqueNotifCount} Notif)`],
      ['MTTR (Operasi vs Breakdown):', `${analytics.mttrOperatingPct}% Beroperasi (${analytics.totalOperatingHours} Jam) | ${analytics.mttrBreakdownPct}% Breakdown (${analytics.totalBreakdownHours} Jam)`],
      ['Status Armada (Limit Ops=Ready):', `${analytics.readyUnitsCount} Ready (${analytics.limitOperasiUnitsCount} Limit Ops) | ${analytics.breakdownUnitsCount} Breakdown`],
      [],
      ['--- DETAIL BREAKDOWN TERFILTER ---'],
    ];

    const csvContent =
      '\uFEFF' +
      summary.map((s) => s.join(',')).join('\r\n') +
      '\r\n' +
      headers.join(',') +
      '\r\n' +
      rows.map((r) => r.join(',')).join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `Pareto_Analisis_Maintenance_PT_BKWA_${new Date().toISOString().split('T')[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export Word (.doc)
  const handleExportWord = () => {
    if (!canExport) {
      alert('Akses Ditolak: Akun Anda dalam mode Hanya Viewer.');
      return;
    }
    const dateStr = new Date().toLocaleDateString('id-ID', { dateStyle: 'full' });
    const content = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset='utf-8'>
        <title>Laporan Pareto Analisis Maintenance - PT BKWA</title>
        <style>
          body { font-family: Calibri, Arial, sans-serif; font-size: 10.5pt; color: #222; margin: 20px; }
          h1 { font-size: 15pt; color: #b45309; text-align: center; margin-bottom: 2px; }
          h2 { font-size: 11.5pt; color: #1e293b; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 3px; margin-top: 14px; }
          p.subtitle { text-align: center; font-size: 9pt; color: #64748b; margin-top: 0; }
          table { border-collapse: collapse; width: 100%; margin-top: 6px; font-size: 9pt; }
          th, td { border: 1px solid #94a3b8; padding: 4px 6px; text-align: left; }
          th { background-color: #f1f5f9; font-weight: bold; }
          .kpi-card { background: #f8fafc; border: 1px solid #cbd5e1; padding: 10px; margin-bottom: 10px; }
        </style>
      </head>
      <body>
        <h1>PT BATU KALI WELANG AMPUH</h1>
        <p class="subtitle"><strong>PARETO ANALISIS PA, MTBF, MTTR &amp; BOTTLENECK (TOP 10)</strong><br>${filterSummaryLabel}<br>Tanggal Cetak: ${dateStr}</p>
        <div class="kpi-card">
          <strong>RINGKASAN METRIK KEANDALAN:</strong><br>
          • Kalender Kerja: <strong>${analytics.workingDaysCount} Hari Sen–Jum (${analytics.holidayWeekdaysCount} Tgl Merah) × 8 Jam = ${analytics.hoursPerUnitInPeriod} Jam/Unit</strong><br>
          • Physical Availability (PA): <strong>${analytics.paPercentage}%</strong> (${analytics.totalOperatingHours} / ${analytics.totalWorkingHours} Jam)<br>
          • MTBF: <strong>${analytics.mtbfHours} Jam/Notif</strong> (${analytics.totalOperatingHours} Jam Operasi ÷ ${analytics.uniqueNotifCount} No Notifikasi)<br>
          • MTTR (Operasi vs Breakdown): <strong>${analytics.mttrOperatingPct}% Beroperasi (${analytics.totalOperatingHours} Jam)</strong> vs <strong>${analytics.mttrBreakdownPct}% Breakdown (${analytics.totalBreakdownHours} Jam)</strong> • Rata-rata ${analytics.mttrAvgRepairHours} Jam/Notif<br>
          • Status Armada (Limit Operasi = Ready): <strong>${analytics.readyUnitsCount} Ready</strong> (${analytics.limitOperasiUnitsCount} Limit Ops) | <strong>${analytics.breakdownUnitsCount} Breakdown</strong>
        </div>
        <h2>1. Top 10 PA Unit</h2>
        <table>
          <thead><tr><th>Top</th><th>No Unit</th><th>Nama Alat</th><th>Jenis</th><th>Notif</th><th>Jam Kerja</th><th>Jam Operasi</th><th>Jam BD</th><th>PA %</th><th>Status</th></tr></thead>
          <tbody>
            ${analytics.top10UnitPa.map((u, idx) => `<tr><td>${idx + 1}</td><td>${u.cn}</td><td>${u.nama}</td><td>${u.jenis}</td><td>${u.breakdownCount}</td><td>${u.workingHours}</td><td>${u.operatingHours}</td><td>${u.downtimeHours}</td><td>${u.pa}%</td><td>${u.isBreakdownNow ? 'BREAKDOWN' : u.isLimitOperasi ? 'READY (LIMIT OPS)' : 'READY'}</td></tr>`).join('')}
          </tbody>
        </table>
        <h2>2. Top 10 Bottleneck (Riwayat Update Breakdown)</h2>
        <table>
          <thead><tr><th>Progress Update</th><th>Frekuensi Pengisian</th><th>Persentase</th></tr></thead>
          <tbody>
            ${analytics.top10BottleneckProgress.map((b) => `<tr><td>${b.progress}</td><td>${b.count} Kali</td><td>${b.percentage}%</td></tr>`).join('')}
          </tbody>
        </table>
        <h2>3. Top 10 Pareto Komponen Kerusakan</h2>
        <table>
          <thead><tr><th>Komponen</th><th>Kasus</th><th>Jam BD</th><th>Persentase</th></tr></thead>
          <tbody>
            ${analytics.top10ParetoComponent.map((p) => `<tr><td>${p.component}</td><td>${p.count}</td><td>${p.totalHours} Jam</td><td>${p.percentage}%</td></tr>`).join('')}
          </tbody>
        </table>
      </body>
      </html>
    `;
    const blob = new Blob(['\uFEFF' + content], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `Pareto_Analisis_Maintenance_PT_BKWA_${new Date().toISOString().split('T')[0]}.doc`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Holiday management inside modal
  const activeHolidayYear = periodMode === 'CUSTOM' && customStartDate
    ? parseInt(customStartDate.slice(0, 4), 10) || selectedYear
    : selectedYear;
  const holidaysInSelectedYear = useMemo(
    () => getEffectiveHolidaysForYear(activeHolidayYear, holidayConfig),
    [activeHolidayYear, holidayConfig]
  );

  const handleAddHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!holidayInputDate || !holidayInputName.trim()) return;
    const res = addCustomHolidayDate(holidayInputDate, holidayInputName.trim());
    if (res.success) {
      setHolidayConfig(res.config);
      setHolidayInputDate('');
      setHolidayInputName('');
    }
  };

  const handleRemoveHoliday = (date: string, source: 'PRESET' | 'MANUAL') => {
    const res = removeHolidayDate(date, source);
    setHolidayConfig(res.config);
  };

  const handleRestorePresetHolidays = () => {
    const res = restorePresetHolidaysForYear(activeHolidayYear);
    setHolidayConfig(res.config);
  };

  // Helper buka Drilldown Modal untuk setiap item
  const openBreakdownDrilldown = (
    title: string,
    subtitle: string,
    records: BreakdownWithComputed[],
    metrics: Array<{ label: string; value: string }>
  ) => {
    setDrilldown({
      title,
      subtitle,
      mode: 'BREAKDOWN',
      summaryMetrics: metrics,
      breakdownRecords: records,
      bottleneckEntries: [],
    });
  };

  return (
    <div className="space-y-6">
      {/* HEADER & FILTER 4 DIMENSI */}
      <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-5 sm:p-6 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 mb-5 border-b border-stone-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-stone-100 font-mono uppercase tracking-wider">
                Sub Modul 4: Pareto Analisis PA, MTBF, MTTR &amp; Bottleneck (Top 10)
              </h2>
              <p className="text-xs text-stone-400">
                Basis kerja Senin–Jumat 8 jam/hari (libur tanggal merah) · Status Limit Operasi dihitung Ready · Klik hasil untuk detail &amp; cetak.
              </p>
            </div>
          </div>

          {/* MENU PRINT, JPG, EXPORT & KALENDER LIBUR */}
          <div className="flex flex-wrap items-center gap-2">
            {canPrintPreview && (
              <>
                <button
                  id="btn-print-maintenance"
                  type="button"
                  onClick={handlePrintDashboard}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 text-xs font-bold transition shadow whitespace-nowrap shrink-0"
                  title="Buka Print Preview (Cetak, PDF & Save as JPG)"
                >
                  <Printer className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Print Preview</span>
                </button>
                <button
                  id="btn-export-jpg-maintenance"
                  type="button"
                  onClick={handleExportDashboardJPG}
                  disabled={isExportingJpg}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition shadow whitespace-nowrap shrink-0 disabled:opacity-60"
                  title="Simpan Laporan sebagai gambar JPG"
                >
                  {isExportingJpg ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <FileImage className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{isExportingJpg ? 'Menyimpan...' : 'Simpan JPG'}</span>
                </button>
              </>
            )}

            {canExport ? (
              <>
                <button
                  id="btn-export-pdf-maintenance"
                  type="button"
                  onClick={handleExportDashboardPDF}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-950/80 hover:bg-rose-900/80 text-rose-200 border border-rose-800 text-xs font-bold transition shadow whitespace-nowrap shrink-0"
                >
                  <FileText className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>Export PDF</span>
                </button>
                <button
                  id="btn-export-word-maintenance"
                  type="button"
                  onClick={handleExportWord}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-950/80 hover:bg-blue-900/80 text-blue-200 border border-blue-800 text-xs font-bold transition shadow whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span>Word (.doc)</span>
                </button>
                <button
                  id="btn-export-excel-maintenance"
                  type="button"
                  onClick={handleExportExcel}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-950/80 hover:bg-emerald-900/80 text-emerald-200 border border-emerald-800 text-xs font-bold transition shadow whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Excel</span>
                </button>
              </>
            ) : (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-800/80 border border-stone-700 text-stone-400 text-xs font-mono whitespace-nowrap shrink-0">
                <Lock className="w-3.5 h-3.5 text-stone-500" />
                <span>Export Terbatas</span>
              </div>
            )}

            {canPrintPreview && onOpenLaporanHarian && (
              <button
                id="btn-goto-laporan-harian"
                type="button"
                onClick={onOpenLaporanHarian}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-950/80 hover:bg-teal-900/90 text-teal-200 border border-teal-800 text-xs font-bold transition shadow whitespace-nowrap shrink-0"
              >
                <ClipboardCheck className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                <span>Laporan Harian</span>
              </button>
            )}
          </div>
        </div>

        {/* PANEL FILTER 4 DIMENSI + FITUR CEPAT MONTHLY / KUARTAL / YEARLY */}
        <div className="p-4 rounded-xl bg-stone-950/70 border border-stone-800 space-y-4">
          {/* Baris 1: Preset Cepat Periode + Tombol Kalender Libur & Reset */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-amber-400 mr-1">
                <Filter className="w-4 h-4" />
                <span>PERIODE CEPAT:</span>
              </div>

              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-stone-900 border border-stone-800 rounded-xl">
                {(
                  [
                    { id: 'MONTHLY', label: 'Monthly' },
                    { id: 'QUARTERLY', label: 'Kuartal' },
                    { id: 'YEARLY', label: 'Yearly' },
                    { id: 'CUSTOM', label: 'Custom Tanggal' },
                    { id: 'ALL', label: 'Semua' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setPeriodMode(mode.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition whitespace-nowrap shrink-0 ${
                      periodMode === mode.id
                        ? 'bg-amber-500 text-stone-950 shadow-sm'
                        : 'text-stone-400 hover:text-stone-100 hover:bg-stone-800/70'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowHolidayModal(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-700 text-xs font-mono text-stone-200 transition whitespace-nowrap shrink-0"
                title="Kelola daftar tanggal merah & hari libur nasional"
              >
                <CalendarDays className="w-3.5 h-3.5 text-rose-400" />
                <span>Tanggal Merah ({analytics.holidayWeekdaysCount})</span>
              </button>

              <button
                type="button"
                onClick={handleResetFilter}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-700 bg-stone-800/80 text-stone-300 hover:text-stone-100 hover:bg-stone-700 text-xs font-mono transition whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Filter</span>
              </button>
            </div>
          </div>

          {/* Baris 2: Input Filter Status, Jenis, No Unit, dan Detail Periode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {/* 1. Filter Status */}
            <div>
              <label className="block text-[10px] font-mono text-stone-400 mb-1">
                1. Status Unit (Limit Ops = Ready)
              </label>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as StatusFilterOption)}
                className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-2 text-xs text-stone-100 font-semibold focus:ring-1 focus:ring-amber-500"
              >
                <option value="ALL">Semua Status</option>
                <option value="READY">Ready (termasuk Limit Operasi)</option>
                <option value="BREAKDOWN">Breakdown</option>
              </select>
            </div>

            {/* 2. Filter Jenis */}
            <div>
              <label className="block text-[10px] font-mono text-stone-400 mb-1">
                2. Jenis Alat
              </label>
              <select
                value={filterJenis}
                onChange={(e) => handleChangeJenis(e.target.value)}
                className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-2 text-xs text-stone-100 font-semibold focus:ring-1 focus:ring-amber-500"
              >
                <option value="ALL">-- Semua Jenis Alat --</option>
                {jenisOptions.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>

            {/* 3. Filter No Unit */}
            <div>
              <label className="block text-[10px] font-mono text-stone-400 mb-1">
                3. No Unit
              </label>
              <select
                value={filterNoUnit}
                onChange={(e) => setFilterNoUnit(e.target.value)}
                className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-2 text-xs text-stone-100 font-mono font-semibold focus:ring-1 focus:ring-amber-500"
              >
                <option value="ALL">-- Semua No Unit ({unitDropdownOptions.length}) --</option>
                {unitDropdownOptions.map((u) => (
                  <option key={u.cn} value={u.cn}>
                    {u.cn} — {u.nama}
                  </option>
                ))}
              </select>
            </div>

            {/* 4. Filter Periode Dinamis (Monthly / Kuartal / Yearly / Custom) */}
            {periodMode === 'MONTHLY' && (
              <>
                <div>
                  <label className="block text-[10px] font-mono text-stone-400 mb-1">
                    4a. Bulan
                  </label>
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(Number(e.target.value))}
                    className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-2 text-xs text-stone-100 font-semibold focus:ring-1 focus:ring-amber-500"
                  >
                    {MONTH_OPTIONS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-stone-400 mb-1">
                    4b. Tahun
                  </label>
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(Number(e.target.value))}
                    className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-2 text-xs text-stone-100 font-mono font-semibold focus:ring-1 focus:ring-amber-500"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {periodMode === 'QUARTERLY' && (
              <>
                <div>
                  <label className="block text-[10px] font-mono text-stone-400 mb-1">
                    4a. Kuartal
                  </label>
                  <select
                    value={selectedQuarter}
                    onChange={(e) => setSelectedQuarter(Number(e.target.value) as 1 | 2 | 3 | 4)}
                    className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-2 text-xs text-stone-100 font-semibold focus:ring-1 focus:ring-amber-500"
                  >
                    {QUARTER_OPTIONS.map((q) => (
                      <option key={q.value} value={q.value}>
                        {q.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-stone-400 mb-1">
                    4b. Tahun
                  </label>
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(Number(e.target.value))}
                    className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-2 text-xs text-stone-100 font-mono font-semibold focus:ring-1 focus:ring-amber-500"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {periodMode === 'YEARLY' && (
              <div className="lg:col-span-2">
                <label className="block text-[10px] font-mono text-stone-400 mb-1">
                  4. Tahun Analisis
                </label>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-2 text-xs text-stone-100 font-mono font-semibold focus:ring-1 focus:ring-amber-500"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      Tahun {y} (Januari – Desember)
                    </option>
                  ))}
                </select>
              </div>
            )}

            {periodMode === 'CUSTOM' && (
              <>
                <div>
                  <label className="block text-[10px] font-mono text-stone-400 mb-1">
                    4a. Dari Tanggal
                  </label>
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs text-stone-100 font-mono focus:ring-1 focus:ring-amber-500 [color-scheme:dark]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-stone-400 mb-1">
                    4b. Sampai Tanggal
                  </label>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs text-stone-100 font-mono focus:ring-1 focus:ring-amber-500 [color-scheme:dark]"
                  />
                </div>
              </>
            )}

            {periodMode === 'ALL' && (
              <div className="lg:col-span-2 flex items-end">
                <div className="w-full bg-stone-900/70 border border-stone-800 rounded-lg px-3 py-2 text-xs font-mono text-stone-300">
                  Rentang Penuh: {analytics.periodStartYmd} s/d {analytics.periodEndYmd}
                </div>
              </div>
            )}
          </div>

          {/* Info Kalender Kerja Periode (Clean Unboxed Metadata) */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 border-t border-stone-800/70 text-[11px] font-mono text-stone-400 tabular-nums">
            <span className="text-amber-400 font-semibold">{analytics.periodLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{analytics.workingDaysCount} Hari Kerja (Senin–Jumat)</span>
            <span aria-hidden="true">·</span>
            <span>{analytics.holidayWeekdaysCount} Hari Libur Tanggal Merah</span>
            <span aria-hidden="true">·</span>
            <span>{analytics.hoursPerUnitInPeriod} Jam Kerja/Unit (8 Jam/Hari)</span>
            <span aria-hidden="true">·</span>
            <span>{analytics.filteredUnitsCount} Unit Terfilter</span>
            {analytics.holidaysInPeriod.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-rose-300">
                  Libur: {analytics.holidaysInPeriod.map((h) => `${h.date.slice(5)} (${h.name})`).join(', ')}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 4 KPI SUMMARY CARDS (SEMUA DAPAT DIKLIK UNTUK DETAIL & CETAK) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: PA UNIT (FLEET) */}
        <button
          type="button"
          onClick={() =>
            openBreakdownDrilldown(
              'Physical Availability (PA) Armada',
              `100% dikurangi Total Jam Breakdown terhadap kalender Senin–Jumat (${analytics.workingDaysCount} hari × 8 jam)`,
              analytics.filteredBreakdowns,
              [
                { label: 'PA Fleet', value: `${analytics.paPercentage}%` },
                { label: 'Jam Kerja Periode', value: `${analytics.totalWorkingHours} Jam` },
                { label: 'Jam Operasi', value: `${analytics.totalOperatingHours} Jam` },
                { label: 'Jam Breakdown', value: `${analytics.totalBreakdownHours} Jam` },
              ]
            )
          }
          className="text-left bg-stone-900/90 border border-stone-800 hover:border-emerald-500/50 rounded-2xl p-5 shadow-xl transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-bold uppercase text-stone-400">
              PA Unit (Sen–Jum 8J)
            </span>
            <Activity className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-3xl font-black text-emerald-400">{analytics.paPercentage}%</span>
            <span className="text-xs text-stone-400">Target ≥ 85%</span>
          </div>
          <p className="text-[11px] text-stone-400 mt-2 font-mono tabular-nums">
            100% − BD ({analytics.totalBreakdownHours} / {analytics.totalWorkingHours} Jam)
          </p>
          <div className="mt-2 flex items-center gap-1 text-[11px] font-mono text-emerald-400/90 group-hover:text-emerald-300">
            <span>Klik lihat detail</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </div>
        </button>

        {/* KPI 2: MTBF */}
        <button
          type="button"
          onClick={() =>
            openBreakdownDrilldown(
              'Analisis MTBF (Mean Time Between Failures)',
              `Jam Operasi (${analytics.totalOperatingHours} Jam) dibagi Jumlah No Notifikasi (${analytics.uniqueNotifCount} Notif)`,
              analytics.filteredBreakdowns,
              [
                { label: 'MTBF', value: `${analytics.mtbfHours} Jam/Notif` },
                { label: 'Jam Operasi', value: `${analytics.totalOperatingHours} Jam` },
                { label: 'Jumlah No Notif', value: `${analytics.uniqueNotifCount} Notif` },
                { label: 'Jam Kerja Periode', value: `${analytics.totalWorkingHours} Jam` },
              ]
            )
          }
          className="text-left bg-stone-900/90 border border-stone-800 hover:border-amber-500/50 rounded-2xl p-5 shadow-xl transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-bold uppercase text-stone-400">
              MTBF (Jam Op / Notif)
            </span>
            <Gauge className="w-5 h-5 text-amber-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-3xl font-black text-amber-400">{analytics.mtbfHours}</span>
            <span className="text-xs text-stone-300">Jam / Notif</span>
          </div>
          <p className="text-[11px] text-stone-400 mt-2 font-mono tabular-nums">
            {analytics.totalOperatingHours} Jam Operasi ÷ {analytics.uniqueNotifCount} No Notif
          </p>
          <div className="mt-2 flex items-center gap-1 text-[11px] font-mono text-amber-400/90 group-hover:text-amber-300">
            <span>Klik lihat detail</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </div>
        </button>

        {/* KPI 3: MTTR (PROSENTASE JAM BEROPERASI VS BREAKDOWN) */}
        <button
          type="button"
          onClick={() =>
            openBreakdownDrilldown(
              'Analisis MTTR (Jam Beroperasi vs Jam Breakdown)',
              `Perbandingan jam unit beroperasi terhadap total jam breakdown dalam periode filter`,
              analytics.filteredBreakdowns,
              [
                { label: '% Beroperasi', value: `${analytics.mttrOperatingPct}%` },
                { label: 'Jam Beroperasi', value: `${analytics.totalOperatingHours} Jam` },
                { label: 'Jam Breakdown', value: `${analytics.totalBreakdownHours} Jam (${analytics.mttrBreakdownPct}%)` },
                { label: 'Avg Perbaikan/Notif', value: `${analytics.mttrAvgRepairHours} Jam` },
              ]
            )
          }
          className="text-left bg-stone-900/90 border border-stone-800 hover:border-sky-500/50 rounded-2xl p-5 shadow-xl transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-bold uppercase text-stone-400">
              MTTR (Operasi vs Breakdown)
            </span>
            <Clock className="w-5 h-5 text-sky-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-3xl font-black text-sky-400">{analytics.mttrOperatingPct}%</span>
            <span className="text-xs text-rose-400">BD {analytics.mttrBreakdownPct}%</span>
          </div>
          <p className="text-[11px] text-stone-400 mt-2 font-mono tabular-nums">
            Op: {analytics.totalOperatingHours} Jam · BD: {analytics.totalBreakdownHours} Jam · Avg: {analytics.mttrAvgRepairHours}j
          </p>
          <div className="mt-2 flex items-center gap-1 text-[11px] font-mono text-sky-400/90 group-hover:text-sky-300">
            <span>Klik lihat detail</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </div>
        </button>

        {/* KPI 4: STATUS ARMADA (LIMIT OPERASI = READY) */}
        <button
          type="button"
          onClick={() =>
            openBreakdownDrilldown(
              'Status Kesiapan Armada & Notifikasi',
              'Unit berstatus Limit Operasi sudah dihitung masuk sebagai Unit Ready',
              analytics.filteredBreakdowns,
              [
                { label: 'Unit Ready', value: `${analytics.readyUnitsCount} Unit (${analytics.limitOperasiUnitsCount} Limit Ops)` },
                { label: 'Unit Breakdown', value: `${analytics.breakdownUnitsCount} Unit` },
                { label: 'No Notifikasi', value: `${analytics.uniqueNotifCount} Laporan` },
                { label: 'Entri Update BD', value: `${analytics.totalBottleneckEntries} Log` },
              ]
            )
          }
          className="text-left bg-stone-900/90 border border-stone-800 hover:border-rose-500/50 rounded-2xl p-5 shadow-xl transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-bold uppercase text-stone-400">
              Status Unit &amp; Notifikasi
            </span>
            <AlertTriangle className="w-5 h-5 text-rose-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-3xl font-black text-stone-100">{analytics.readyUnitsCount}</span>
            <span className="text-xs text-emerald-400 font-bold">Ready</span>
            <span className="text-stone-600">/</span>
            <span className="text-xl font-black text-rose-400">{analytics.breakdownUnitsCount}</span>
            <span className="text-xs text-rose-400">BD</span>
          </div>
          <p className="text-[11px] text-stone-400 mt-2 font-mono tabular-nums">
            {analytics.limitOperasiUnitsCount} Limit Ops masuk Ready · {analytics.uniqueNotifCount} Notif
          </p>
          <div className="mt-2 flex items-center gap-1 text-[11px] font-mono text-rose-400/90 group-hover:text-rose-300">
            <span>Klik lihat detail</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </div>
        </button>
      </div>

      {/* BARIS UTAMA: TOP 10 PA UNIT & TOP 10 PARETO COMPONENT */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* PANEL 1: TOP 10 PA UNIT */}
        <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-stone-800">
            <div>
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-400 flex items-center gap-2">
                <Activity className="w-4 h-4" />
                <span>Top 10 PA Unit Terendah ({analytics.hoursPerUnitInPeriod} Jam Kerja)</span>
              </h3>
              <p className="text-[11px] text-stone-400">
                10 unit prioritas (PA terendah / breakdown tertinggi). Klik baris untuk rincian &amp; cetak.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-stone-800">
            <table className="w-full text-left text-xs text-stone-300">
              <thead className="bg-stone-950 text-[10px] font-mono uppercase text-stone-400">
                <tr>
                  <th className="px-2.5 py-2 text-center">#</th>
                  <th className="px-2.5 py-2">No Unit</th>
                  <th className="px-2.5 py-2">Jenis</th>
                  <th className="px-2.5 py-2 text-center">Notif</th>
                  <th className="px-2.5 py-2 text-right">Operasi</th>
                  <th className="px-2.5 py-2 text-right">BD</th>
                  <th className="px-2.5 py-2 text-right">PA (%)</th>
                  <th className="px-2.5 py-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-800/60 font-mono tabular-nums">
                {analytics.top10UnitPa.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-8 text-center text-stone-500 font-sans">
                      Tidak ada unit sesuai filter yang dipilih.
                    </td>
                  </tr>
                ) : (
                  analytics.top10UnitPa.map((item, idx) => (
                    <tr
                      key={item.cn}
                      onClick={() =>
                        openBreakdownDrilldown(
                          `Detail PA Unit: ${item.cn} (${item.nama})`,
                          `Jenis: ${item.jenis} · Status Efektif: ${
                            item.isBreakdownNow
                              ? 'BREAKDOWN'
                              : item.isLimitOperasi
                              ? 'READY (Limit Operasi)'
                              : 'READY'
                          }`,
                          item.records,
                          [
                            { label: 'PA Unit', value: `${item.pa}%` },
                            { label: 'Jam Kerja Periode', value: `${item.workingHours} Jam` },
                            { label: 'Jam Operasi', value: `${item.operatingHours} Jam` },
                            { label: 'Jam Breakdown', value: `${item.downtimeHours} Jam` },
                          ]
                        )
                      }
                      className="hover:bg-stone-800/60 cursor-pointer transition"
                      title={`Klik untuk melihat detail breakdown ${item.cn}`}
                    >
                      <td className="px-2.5 py-2 text-center text-stone-500">{idx + 1}</td>
                      <td className="px-2.5 py-2 font-bold text-stone-100 whitespace-nowrap">
                        <div>{item.cn}</div>
                        <div className="font-sans text-[10px] text-stone-400 font-normal truncate max-w-[120px]">
                          {item.nama}
                        </div>
                      </td>
                      <td className="px-2.5 py-2 font-sans text-stone-400 text-[11px] whitespace-nowrap">
                        {item.jenis}
                      </td>
                      <td className="px-2.5 py-2 text-center text-amber-400 font-bold">
                        {item.breakdownCount}
                      </td>
                      <td className="px-2.5 py-2 text-right text-emerald-300">
                        {item.operatingHours}j
                      </td>
                      <td className="px-2.5 py-2 text-right text-rose-300">
                        {item.downtimeHours}j
                      </td>
                      <td className="px-2.5 py-2 text-right">
                        <span
                          className={`font-bold ${
                            item.paNum >= 85
                              ? 'text-emerald-400'
                              : item.paNum >= 70
                              ? 'text-amber-400'
                              : 'text-rose-400'
                          }`}
                        >
                          {item.pa}%
                        </span>
                      </td>
                      <td className="px-2.5 py-2 text-center whitespace-nowrap text-[10px] font-bold">
                        {item.isBreakdownNow ? (
                          <span className="text-rose-400">BREAKDOWN</span>
                        ) : item.isLimitOperasi ? (
                          <span className="text-emerald-400">READY (Limit)</span>
                        ) : (
                          <span className="text-emerald-400">READY</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* PANEL 2: TOP 10 PARETO COMPONENT */}
        <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-stone-800">
            <div>
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-400 flex items-center gap-2">
                <BarChart3 className="w-4 h-4" />
                <span>Top 10 Pareto Kerusakan Component</span>
              </h3>
              <p className="text-[11px] text-stone-400">
                10 komponen paling sering rusak. Klik komponen untuk daftar notifikasi &amp; cetak.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {analytics.top10ParetoComponent.length === 0 ? (
              <p className="text-xs text-stone-500 italic text-center py-8">
                Belum ada data komponen kerusakan pada filter ini.
              </p>
            ) : (
              analytics.top10ParetoComponent.map((item, idx) => (
                <button
                  key={item.component}
                  type="button"
                  onClick={() =>
                    openBreakdownDrilldown(
                      `Pareto Komponen: ${item.component}`,
                      `Peringkat #${idx + 1} komponen terbanyak mengalami kerusakan pada periode filter`,
                      item.records,
                      [
                        { label: 'Jumlah Notifikasi', value: `${item.count} Kasus` },
                        { label: 'Porsi Pareto', value: `${item.percentage}%` },
                        { label: 'Total Jam BD', value: `${item.totalHours} Jam` },
                      ]
                    )
                  }
                  className="w-full text-left space-y-1 p-1.5 -mx-1.5 rounded-xl hover:bg-stone-800/60 transition group"
                >
                  <div className="flex justify-between text-xs font-mono tabular-nums">
                    <span className="text-stone-200 font-semibold group-hover:text-amber-300 transition">
                      {idx + 1}. {item.component}
                    </span>
                    <span className="text-amber-400 font-bold">
                      {item.count} kasus ({item.totalHours}j · {item.percentage}%)
                    </span>
                  </div>
                  <div className="w-full bg-stone-800 h-2.5 rounded-full overflow-hidden">
                    <div
                      className="bg-amber-500 h-full rounded-full transition-all duration-300"
                      style={{ width: `${item.percentage}%` }}
                    />
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 3 BAR INDICATORS TOP 10: BOTTLENECK (RIWAYAT UPDATE), BY JENIS, BY NO UNIT */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* BAR 1: TOP 10 BOTTLENECK DARI SEMUA RIWAYAT UPDATE BREAKDOWN */}
        <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-5 shadow-xl">
          <div className="pb-3 mb-3 border-b border-stone-800">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-400 flex items-center gap-2">
              <TrendingDown className="w-4 h-4 text-rose-400" />
              <span>Top 10 Bottleneck (Update Breakdown)</span>
            </h3>
            <p className="text-[10px] text-stone-400 mt-0.5">
              Akumulasi seluruh riwayat update ({analytics.totalBottleneckEntries} pengisian). Klik untuk log detail.
            </p>
          </div>

          <div className="space-y-2.5">
            {analytics.top10BottleneckProgress.length === 0 ? (
              <p className="text-xs text-stone-500 italic text-center py-6">
                Belum ada riwayat pengisian update pada filter ini.
              </p>
            ) : (
              analytics.top10BottleneckProgress.map((item, idx) => (
                <button
                  key={item.progress}
                  type="button"
                  onClick={() =>
                    setDrilldown({
                      title: `Bottleneck Progress: ${item.progress}`,
                      subtitle: `Seluruh riwayat pengisian Update Breakdown berstatus "${item.progress}"`,
                      mode: 'BOTTLENECK',
                      summaryMetrics: [
                        { label: 'Frekuensi Pengisian', value: `${item.count} Kali` },
                        { label: 'Porsi Bottleneck', value: `${item.percentage}%` },
                        { label: 'Total Log Update', value: `${analytics.totalBottleneckEntries} Log` },
                      ],
                      breakdownRecords: [],
                      bottleneckEntries: item.entries,
                    })
                  }
                  className="w-full text-left space-y-1 p-1.5 -mx-1.5 rounded-xl hover:bg-stone-800/60 transition group"
                >
                  <div className="flex justify-between text-xs font-mono tabular-nums gap-2">
                    <span className="text-stone-300 text-[11px] truncate group-hover:text-rose-300 transition">
                      {idx + 1}. {item.progress}
                    </span>
                    <span className="text-rose-300 font-bold text-[11px] shrink-0">
                      {item.count}x ({item.percentage}%)
                    </span>
                  </div>
                  <div className="w-full bg-stone-800 h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        item.progress.includes('Waiting') || item.progress.includes('Cuaca')
                          ? 'bg-rose-500'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${item.barPercent}%` }}
                    />
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* BAR 2: TOP 10 KERUSAKAN BY JENIS UNIT */}
        <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-5 shadow-xl">
          <div className="pb-3 mb-3 border-b border-stone-800">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-400 flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-400" />
              <span>Top 10 Kerusakan by Jenis Unit</span>
            </h3>
            <p className="text-[10px] text-stone-400 mt-0.5">
              Kelompok jenis alat dengan insiden breakdown terbanyak. Klik untuk detail &amp; cetak.
            </p>
          </div>

          <div className="space-y-2.5">
            {analytics.top10RusakByJenis.length === 0 ? (
              <p className="text-xs text-stone-500 italic text-center py-6">
                Belum ada data kerusakan pada filter ini.
              </p>
            ) : (
              analytics.top10RusakByJenis.map((item, idx) => (
                <button
                  key={item.jenis}
                  type="button"
                  onClick={() =>
                    openBreakdownDrilldown(
                      `Kerusakan Jenis Alat: ${item.jenis}`,
                      `Daftar seluruh laporan breakdown pada kelompok ${item.jenis}`,
                      item.records,
                      [
                        { label: 'Jumlah Insiden', value: `${item.count} Kasus` },
                        { label: 'Total Jam Breakdown', value: `${item.totalHours} Jam` },
                      ]
                    )
                  }
                  className="w-full text-left space-y-1 p-1.5 -mx-1.5 rounded-xl hover:bg-stone-800/60 transition group"
                >
                  <div className="flex justify-between text-xs font-mono tabular-nums gap-2">
                    <span className="text-stone-200 font-semibold truncate group-hover:text-blue-300 transition">
                      {idx + 1}. {item.jenis}
                    </span>
                    <span className="text-blue-400 font-bold shrink-0">
                      {item.count}x ({item.totalHours}j)
                    </span>
                  </div>
                  <div className="w-full bg-stone-800 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-blue-500 h-full rounded-full transition-all duration-300"
                      style={{ width: `${item.barPercent}%` }}
                    />
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* BAR 3: TOP 10 NO UNIT PALING SERING BREAKDOWN */}
        <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-5 shadow-xl">
          <div className="pb-3 mb-3 border-b border-stone-800">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-400 flex items-center gap-2">
              <Wrench className="w-4 h-4 text-purple-400" />
              <span>Top 10 Unit Sering Breakdown</span>
            </h3>
            <p className="text-[10px] text-stone-400 mt-0.5">
              10 nomor unit paling sering mencatat breakdown. Klik unit untuk riwayat &amp; cetak.
            </p>
          </div>

          <div className="space-y-2.5">
            {analytics.top10RusakByNoUnit.length === 0 ? (
              <p className="text-xs text-stone-500 italic text-center py-6">
                Belum ada data unit breakdown pada filter ini.
              </p>
            ) : (
              analytics.top10RusakByNoUnit.map((item, idx) => (
                <button
                  key={item.noUnit}
                  type="button"
                  onClick={() =>
                    openBreakdownDrilldown(
                      `Frekuensi Breakdown Unit: ${item.noUnit}`,
                      `${item.namaAlat} · Jenis: ${item.jenis}`,
                      item.records,
                      [
                        { label: 'Frekuensi Breakdown', value: `${item.count} Kali` },
                        { label: 'Total Jam Breakdown', value: `${item.totalHours} Jam` },
                      ]
                    )
                  }
                  className="w-full text-left space-y-1 p-1.5 -mx-1.5 rounded-xl hover:bg-stone-800/60 transition group"
                >
                  <div className="flex justify-between text-xs font-mono tabular-nums gap-2">
                    <span className="text-stone-200 font-bold truncate group-hover:text-purple-300 transition">
                      {idx + 1}. {item.noUnit}{' '}
                      <span className="text-[10px] font-sans font-normal text-stone-400">
                        ({item.jenis})
                      </span>
                    </span>
                    <span className="text-purple-400 font-bold shrink-0">
                      {item.count}x ({item.totalHours}j)
                    </span>
                  </div>
                  <div className="w-full bg-stone-800 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-purple-500 h-full rounded-full transition-all duration-300"
                      style={{ width: `${item.barPercent}%` }}
                    />
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* DRILL-DOWN DETAIL MODAL (MUNCUL SAAT KLIK RESULT + BISA DICETAK PDF / JPG) */}
      {drilldown && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/85 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-5xl bg-stone-900 border border-stone-700 rounded-2xl shadow-2xl my-6 overflow-hidden">
            {/* Modal Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 border-b border-stone-800 bg-stone-950/70">
              <div>
                <h3 className="text-base font-black text-amber-400 font-mono uppercase">
                  {drilldown.title}
                </h3>
                <p className="text-xs text-stone-300 mt-0.5">{drilldown.subtitle}</p>
                <p className="text-[11px] font-mono text-stone-500 mt-0.5">{filterSummaryLabel}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {canPrintPreview && (
                  <>
                    <button
                      type="button"
                      onClick={handlePrintDrilldown}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold transition whitespace-nowrap shrink-0"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Cetak / PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportDrilldownJPG}
                      disabled={isExportingJpg}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      <FileImage className="w-3.5 h-3.5" />
                      <span>Simpan JPG</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setDrilldown(null)}
                  className="p-2 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-stone-800 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Ringkasan Metrik Slice */}
            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {drilldown.summaryMetrics.map((m) => (
                  <div
                    key={m.label}
                    className="bg-stone-950/70 border border-stone-800 rounded-xl p-3"
                  >
                    <div className="text-[10px] font-mono uppercase text-stone-400">{m.label}</div>
                    <div className="text-sm font-black font-mono tabular-nums text-stone-100 mt-1">
                      {m.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Tabel Detail */}
              {drilldown.mode === 'BOTTLENECK' ? (
                <div className="overflow-x-auto rounded-xl border border-stone-800">
                  <table className="w-full text-left text-xs text-stone-300">
                    <thead className="bg-stone-950 text-[10px] font-mono uppercase text-stone-400">
                      <tr>
                        <th className="px-3 py-2.5 text-center">No</th>
                        <th className="px-3 py-2.5">No Notif</th>
                        <th className="px-3 py-2.5">Tgl Update</th>
                        <th className="px-3 py-2.5">No Unit</th>
                        <th className="px-3 py-2.5">Jenis</th>
                        <th className="px-3 py-2.5">Progress</th>
                        <th className="px-3 py-2.5">Status Unit</th>
                        <th className="px-3 py-2.5">Detail / Catatan</th>
                        <th className="px-3 py-2.5">Diupdate Oleh</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-800/70">
                      {drilldown.bottleneckEntries.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="px-4 py-8 text-center text-stone-500">
                            Tidak ada entri riwayat update.
                          </td>
                        </tr>
                      ) : (
                        drilldown.bottleneckEntries.map((e, i) => (
                          <tr key={`${e.breakdownId}-${i}`} className="hover:bg-stone-800/40">
                            <td className="px-3 py-2 text-center font-mono tabular-nums text-stone-500">
                              {i + 1}
                            </td>
                            <td className="px-3 py-2 font-mono font-bold text-amber-400 whitespace-nowrap">
                              {e.noNotifikasi}
                            </td>
                            <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                              {e.updateDate}
                            </td>
                            <td className="px-3 py-2 font-mono font-bold text-stone-100 whitespace-nowrap">
                              {e.noUnit}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap text-stone-400">{e.jenis}</td>
                            <td className="px-3 py-2 font-mono text-rose-300 font-semibold whitespace-nowrap">
                              {e.progress}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] whitespace-nowrap">
                              {e.statusUnitEfektif === 'LIMIT OPERASI'
                                ? 'READY (Limit Ops)'
                                : e.statusUnitEfektif}
                            </td>
                            <td className="px-3 py-2 max-w-xs text-stone-300">
                              {e.detailKerusakan}
                            </td>
                            <td className="px-3 py-2 text-stone-400 whitespace-nowrap">
                              {e.updatedBy}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-stone-800">
                  <table className="w-full text-left text-xs text-stone-300">
                    <thead className="bg-stone-950 text-[10px] font-mono uppercase text-stone-400">
                      <tr>
                        <th className="px-3 py-2.5 text-center">No</th>
                        <th className="px-3 py-2.5">No Notif</th>
                        <th className="px-3 py-2.5">Tgl BD</th>
                        <th className="px-3 py-2.5">No Unit</th>
                        <th className="px-3 py-2.5">Jenis</th>
                        <th className="px-3 py-2.5">Komponen</th>
                        <th className="px-3 py-2.5 text-right">Durasi BD</th>
                        <th className="px-3 py-2.5 text-center">Status Efektif</th>
                        <th className="px-3 py-2.5">Progress Terkini</th>
                        <th className="px-3 py-2.5">Detail Problem / Kerusakan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-800/70">
                      {drilldown.breakdownRecords.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="px-4 py-8 text-center text-stone-500">
                            Tidak ada catatan breakdown pada kategori ini.
                          </td>
                        </tr>
                      ) : (
                        drilldown.breakdownRecords.map((b, i) => (
                          <tr key={b.id} className="hover:bg-stone-800/40">
                            <td className="px-3 py-2 text-center font-mono tabular-nums text-stone-500">
                              {i + 1}
                            </td>
                            <td className="px-3 py-2 font-mono font-bold text-amber-400 whitespace-nowrap">
                              {b.noNotifikasi || b.noMaintenanceOrder || '-'}
                            </td>
                            <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                              {b.tanggal}
                            </td>
                            <td className="px-3 py-2 font-mono font-bold text-stone-100 whitespace-nowrap">
                              {b.noUnit}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap text-stone-400">{b.jenis}</td>
                            <td className="px-3 py-2 whitespace-nowrap">{b.component || '-'}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-rose-300 whitespace-nowrap">
                              {b.periodBreakdownHours} Jam
                            </td>
                            <td className="px-3 py-2 text-center font-mono text-[11px] font-bold whitespace-nowrap">
                              {b.isLimitOperasi ? (
                                <span className="text-emerald-400">READY (Limit)</span>
                              ) : b.isReadyEquivalent ? (
                                <span className="text-emerald-400">READY</span>
                              ) : (
                                <span className="text-rose-400">BREAKDOWN</span>
                              )}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] whitespace-nowrap">
                              {b.progress || '-'}
                            </td>
                            <td className="px-3 py-2 max-w-xs text-stone-300">
                              {b.detailKerusakan || b.detailProblem || '-'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL KELOLA TANGGAL MERAH (SHARED PRESET + MANUAL FIRESTORE) */}
      {showHolidayModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/85 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-2xl bg-stone-900 border border-stone-700 rounded-2xl shadow-2xl my-6 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-stone-800 bg-stone-950/70">
              <div className="flex items-center gap-2.5">
                <Calendar className="w-5 h-5 text-rose-400" />
                <div>
                  <h3 className="text-sm font-black text-stone-100 font-mono uppercase">
                    Kalender Tanggal Merah &amp; Hari Libur ({activeHolidayYear})
                  </h3>
                  <p className="text-[11px] text-stone-400">
                    Hari kerja Senin–Jumat pada tanggal merah otomatis dikecualikan dari total jam kerja PA.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowHolidayModal(false)}
                className="p-2 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-stone-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              <form onSubmit={handleAddHoliday} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="date"
                  value={holidayInputDate}
                  onChange={(e) => setHolidayInputDate(e.target.value)}
                  required
                  className="bg-stone-950 border border-stone-700 rounded-xl px-3 py-2 text-xs text-stone-100 font-mono [color-scheme:dark]"
                />
                <input
                  type="text"
                  value={holidayInputName}
                  onChange={(e) => setHolidayInputName(e.target.value)}
                  placeholder="Nama Hari Libur / Cuti Bersama..."
                  required
                  className="bg-stone-950 border border-stone-700 rounded-xl px-3 py-2 text-xs text-stone-100"
                />
                <button
                  type="submit"
                  className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold transition whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Tanggal Merah</span>
                </button>
              </form>

              <div className="flex items-center justify-between text-xs font-mono text-stone-400">
                <span>Total: {holidaysInSelectedYear.length} Tanggal Merah di {activeHolidayYear}</span>
                <button
                  type="button"
                  onClick={handleRestorePresetHolidays}
                  className="text-amber-400 hover:text-amber-300 underline"
                >
                  Pulihkan Preset Libur Nasional {activeHolidayYear}
                </button>
              </div>

              <div className="divide-y divide-stone-800 border border-stone-800 rounded-xl overflow-hidden max-h-64 overflow-y-auto">
                {holidaysInSelectedYear.map((h) => (
                  <div
                    key={h.date}
                    className="flex items-center justify-between px-3.5 py-2 bg-stone-950/60 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-rose-400 tabular-nums">
                        {h.date}
                      </span>
                      <span className="text-stone-200">{h.name}</span>
                      <span className="text-[10px] font-mono text-stone-500">
                        ({h.source === 'MANUAL' ? 'Manual' : 'Preset'})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveHoliday(h.date, h.source)}
                      className="p-1.5 rounded-lg text-stone-400 hover:text-rose-400 hover:bg-stone-800 transition"
                      title="Hapus tanggal merah ini"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <PdfPreviewModal
        isOpen={showPdfPreview}
        onClose={() => setShowPdfPreview(false)}
        title={previewTitle}
        subtitle="PT BATU KALI WELANG AMPUH • Divisi Alat Berat & Maintenance"
        pdfBlobUrl={previewPdfUrl}
        filename={previewFilename}
        onDownload={canExport ? previewDownloadFn : undefined}
      />
    </div>
  );
};
