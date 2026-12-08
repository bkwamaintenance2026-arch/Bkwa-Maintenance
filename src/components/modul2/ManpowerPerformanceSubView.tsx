import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  CatatanHarianManpowerRecord,
  HolidayCalendarConfig,
  MANPOWER_JABATAN_OPTIONS,
  ManpowerData,
  STATUS_KARYAWAN_OPTIONS,
  UserAccount,
} from '../../types';
import {
  addCustomHolidayDate,
  canUserEditModule,
  canUserExportModule,
  canUserPrintPreviewModule,
  getHolidayCalendarConfig,
  isDeveloper,
  removeHolidayDate,
  restorePresetHolidaysForYear,
} from '../../utils/storage';
import {
  computeAllEmployeesPerformance,
  EmployeeAnnualPerformance,
} from '../../utils/holidayAndPerformance';
import {
  generateEmployeeEvaluationCardPDF,
  generateManpowerPerformanceTeamPDF,
} from '../../utils/modulePdfGenerators';
import { PdfPreviewModal } from '../common/PdfPreviewModal';
import {
  ArrowUpDown,
  Award,
  Calendar,
  CalendarDays,
  Check,
  Edit3,
  Eye,
  Filter,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';

interface ManpowerPerformanceSubViewProps {
  manpowerList: ManpowerData[];
  dailyLogs: CatatanHarianManpowerRecord[];
  currentUser: UserAccount;
  onUpdateLeaveQuota: (manpowerId: string, newQuota: number) => { success: boolean; message: string };
}

type SortByPerformance =
  | 'PERFORMA_DESC'
  | 'PERFORMA_ASC'
  | 'NAMA_ASC'
  | 'ABSEN_DESC'
  | 'SISA_CUTI_DESC'
  | 'LEMBUR_DESC';

type CutiFilterMode = 'ALL' | 'PUNYA_CUTI' | 'TANPA_CUTI' | 'PERFORMA_OVER_100';

export const ManpowerPerformanceSubView: React.FC<ManpowerPerformanceSubViewProps> = ({
  manpowerList,
  dailyLogs,
  currentUser,
  onUpdateLeaveQuota,
}) => {
  const isDev = isDeveloper(currentUser);
  const canEdit = isDev || canUserEditModule(currentUser, 2);
  const canPrintPreview =
    isDev || canUserPrintPreviewModule(currentUser, 2) || canUserExportModule(currentUser, 2);

  const currentYear = new Date().getFullYear();

  const availableYears = useMemo(() => {
    const set = new Set<number>([currentYear - 1, currentYear, currentYear + 1]);
    dailyLogs.forEach((l) => {
      const y = parseInt(String(l.tanggal || '').slice(0, 4), 10);
      if (y >= 2020 && y <= 2035) set.add(y);
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [dailyLogs, currentYear]);

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterJabatan, setFilterJabatan] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterCutiMode, setFilterCutiMode] = useState<CutiFilterMode>('ALL');
  const [sortBy, setSortBy] = useState<SortByPerformance>('PERFORMA_DESC');

  // Holiday calendar config synced via localStorage + Firestore
  const [holidayConfig, setHolidayConfig] = useState<HolidayCalendarConfig>(() =>
    getHolidayCalendarConfig()
  );

  // Quick inline edit jatah cuti state
  const [editingQuotaId, setEditingQuotaId] = useState<string | null>(null);
  const [editingQuotaValue, setEditingQuotaValue] = useState<string>('0');
  const [bannerMsg, setBannerMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Modals
  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const [newHolidayDate, setNewHolidayDate] = useState(`${currentYear}-01-01`);
  const [newHolidayName, setNewHolidayName] = useState('');
  const [selectedEmployee, setSelectedEmployee] = useState<EmployeeAnnualPerformance | null>(null);

  // Print Preview State
  const [printPreviewState, setPrintPreviewState] = useState<{
    isOpen: boolean;
    title: string;
    subtitle: string;
    blobUrl?: string;
    filename?: string;
    download?: () => void;
  }>({ isOpen: false, title: '', subtitle: '' });

  const refreshHolidays = useCallback(() => {
    setHolidayConfig(getHolidayCalendarConfig());
  }, []);

  useEffect(() => {
    const handleSync = (e: Event) => {
      const custom = e as CustomEvent<{ collection?: string; action?: string }>;
      if (
        !custom.detail?.collection ||
        custom.detail.collection === 'settings' ||
        custom.detail.action === 'pullAll'
      ) {
        refreshHolidays();
      }
    };
    window.addEventListener('bkwa-firestore-synced', handleSync);
    window.addEventListener('storage', refreshHolidays);
    return () => {
      window.removeEventListener('bkwa-firestore-synced', handleSync);
      window.removeEventListener('storage', refreshHolidays);
    };
  }, [refreshHolidays]);

  useEffect(() => {
    return () => {
      if (printPreviewState.blobUrl) {
        URL.revokeObjectURL(printPreviewState.blobUrl);
      }
    };
  }, [printPreviewState.blobUrl]);

  useEffect(() => {
    setNewHolidayDate(`${selectedYear}-01-01`);
  }, [selectedYear]);

  // Hitung performa dan sisa cuti seluruh karyawan
  const { employees, effectiveHolidays, companyWorkingDaysInYear } = useMemo(() => {
    return computeAllEmployeesPerformance({
      manpowerList,
      dailyLogs,
      year: selectedYear,
      holidayConfig,
    });
  }, [manpowerList, dailyLogs, selectedYear, holidayConfig]);

  // Sinkronkan detail modal bila data karyawan diperbarui (misal edit jatah cuti)
  const activeSelectedEmployee = useMemo(() => {
    if (!selectedEmployee) return null;
    return employees.find((e) => e.manpower.id === selectedEmployee.manpower.id) || selectedEmployee;
  }, [employees, selectedEmployee]);

  // Filter & Sort
  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    const list = employees.filter((row) => {
      const mp = row.manpower;
      if (filterJabatan !== 'ALL' && String(mp.jabatan || '') !== filterJabatan) return false;
      if (filterStatus !== 'ALL' && String(mp.statusKaryawan || '') !== filterStatus) return false;
      if (filterCutiMode === 'PUNYA_CUTI' && row.jatahCutiTahunan <= 0) return false;
      if (filterCutiMode === 'TANPA_CUTI' && row.jatahCutiTahunan > 0) return false;
      if (filterCutiMode === 'PERFORMA_OVER_100' && row.performancePct <= 100) return false;

      if (q) {
        const hay = `${mp.nama || ''} ${mp.nik || ''} ${mp.jabatan || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'PERFORMA_DESC') {
        if (b.performancePct !== a.performancePct) return b.performancePct - a.performancePct;
        return String(a.manpower.nama || '').localeCompare(String(b.manpower.nama || ''));
      }
      if (sortBy === 'PERFORMA_ASC') {
        if (a.performancePct !== b.performancePct) return a.performancePct - b.performancePct;
        return String(a.manpower.nama || '').localeCompare(String(b.manpower.nama || ''));
      }
      if (sortBy === 'ABSEN_DESC') {
        if (b.totalTidakMasukNonCuti !== a.totalTidakMasukNonCuti) {
          return b.totalTidakMasukNonCuti - a.totalTidakMasukNonCuti;
        }
        return String(a.manpower.nama || '').localeCompare(String(b.manpower.nama || ''));
      }
      if (sortBy === 'SISA_CUTI_DESC') {
        if (b.sisaCuti !== a.sisaCuti) return b.sisaCuti - a.sisaCuti;
        return String(a.manpower.nama || '').localeCompare(String(b.manpower.nama || ''));
      }
      if (sortBy === 'LEMBUR_DESC') {
        if (b.lemburLiburCount !== a.lemburLiburCount) return b.lemburLiburCount - a.lemburLiburCount;
        if (b.lemburTotalCount !== a.lemburTotalCount) return b.lemburTotalCount - a.lemburTotalCount;
        return String(a.manpower.nama || '').localeCompare(String(b.manpower.nama || ''));
      }
      return String(a.manpower.nama || '').localeCompare(String(b.manpower.nama || ''));
    });
  }, [employees, searchTerm, filterJabatan, filterStatus, filterCutiMode, sortBy]);

  // Summary KPIs
  const summaryStats = useMemo(() => {
    const totalEmployees = employees.length;
    const avgPerformance =
      totalEmployees > 0
        ? parseFloat((employees.reduce((s, r) => s + r.performancePct, 0) / totalEmployees).toFixed(1))
        : 0;
    const totalNonCutiAbsences = employees.reduce((s, r) => s + r.totalTidakMasukNonCuti, 0);
    const totalOvertimeHoliday = employees.reduce((s, r) => s + r.lemburLiburCount, 0);
    const over100Count = employees.filter((r) => r.performancePct > 100).length;
    const employeesWithLeaveQuota = employees.filter((r) => r.jatahCutiTahunan > 0).length;

    return {
      totalEmployees,
      avgPerformance,
      totalNonCutiAbsences,
      totalOvertimeHoliday,
      over100Count,
      employeesWithLeaveQuota,
    };
  }, [employees]);

  const handleStartEditQuota = (row: EmployeeAnnualPerformance) => {
    if (!canEdit) return;
    setEditingQuotaId(row.manpower.id);
    setEditingQuotaValue(String(row.jatahCutiTahunan));
  };

  const handleSaveQuota = (manpowerId: string) => {
    if (!canEdit) return;
    const parsed = Math.max(0, Math.floor(Number(editingQuotaValue) || 0));
    const res = onUpdateLeaveQuota(manpowerId, parsed);
    setBannerMsg({ type: res.success ? 'success' : 'error', text: res.message });
    setEditingQuotaId(null);
  };

  const handleAddHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const res = addCustomHolidayDate(newHolidayDate, newHolidayName);
    setHolidayConfig(res.config);
    setBannerMsg({ type: res.success ? 'success' : 'error', text: res.message });
    if (res.success) {
      setNewHolidayName('');
    }
  };

  const handleRemoveHoliday = (date: string, source: 'PRESET' | 'MANUAL') => {
    if (!canEdit) return;
    const res = removeHolidayDate(date, source);
    setHolidayConfig(res.config);
    setBannerMsg({ type: res.success ? 'success' : 'error', text: res.message });
  };

  const handleRestorePresets = () => {
    if (!canEdit) return;
    const res = restorePresetHolidaysForYear(selectedYear);
    setHolidayConfig(res.config);
    setBannerMsg({ type: res.success ? 'success' : 'error', text: res.message });
  };

  const handleOpenTeamPrintPreview = () => {
    if (!canPrintPreview) return;
    const parts = [
      filterJabatan === 'ALL' ? 'Semua Jabatan' : filterJabatan,
      filterStatus === 'ALL' ? 'Semua Status' : filterStatus,
      filterCutiMode === 'ALL' ? 'Semua Karyawan' : filterCutiMode,
    ];
    const generated = generateManpowerPerformanceTeamPDF({
      year: selectedYear,
      filterInfo: parts.join(' · '),
      companyWorkingDays: companyWorkingDaysInYear,
      holidayCount: effectiveHolidays.length,
      rows: filteredRows,
      currentUser,
    });
    if (printPreviewState.blobUrl) URL.revokeObjectURL(printPreviewState.blobUrl);
    setPrintPreviewState({
      isOpen: true,
      title: `Print Preview — Rekap Performa & Cuti Tim (${selectedYear})`,
      subtitle: `PT BATU KALI WELANG AMPUH · ${filteredRows.length} Karyawan`,
      blobUrl: generated.blobUrl,
      filename: generated.filename,
      download: generated.download,
    });
  };

  const handleOpenEmployeePrintPreview = (emp: EmployeeAnnualPerformance) => {
    if (!canPrintPreview) return;
    const generated = generateEmployeeEvaluationCardPDF({
      employee: emp,
      currentUser,
    });
    if (printPreviewState.blobUrl) URL.revokeObjectURL(printPreviewState.blobUrl);
    setPrintPreviewState({
      isOpen: true,
      title: `Print Preview — Kartu Evaluasi Tahunan (${emp.manpower.nama || emp.manpower.nik})`,
      subtitle: `Tahun Evaluasi ${emp.year} · Performa ${emp.performancePct.toFixed(1)}% · Sisa Cuti ${emp.sisaCuti} Hari`,
      blobUrl: generated.blobUrl,
      filename: generated.filename,
      download: generated.download,
    });
  };

  return (
    <div className="space-y-5">
      {bannerMsg && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
            bannerMsg.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
              : 'bg-rose-950/60 border-rose-800 text-rose-300'
          }`}
        >
          <span>{bannerMsg.text}</span>
          <button
            type="button"
            onClick={() => setBannerMsg(null)}
            className="p-1 rounded hover:bg-stone-800/60"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Header & KPI Strip */}
      <div className="bg-stone-900 border border-stone-800 rounded-xl p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-stone-800">
          <div>
            <h2 className="text-lg font-bold text-stone-100 tracking-tight">
              Dashboard Performa Kehadiran &amp; Manajemen Cuti Karyawan
            </h2>
            <p className="text-xs text-stone-400 mt-1">
              Jadwal kerja Senin–Jumat (07.00–16.00) · Libur tanggal merah ({effectiveHolidays.length} hari di {selectedYear}) · Cuti memotong jatah cuti tanpa mengurangi performa · Lembur hari libur menambah skor &gt;100%.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHolidayModal(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 text-xs font-semibold transition whitespace-nowrap shrink-0"
            >
              <CalendarDays className="w-4 h-4 text-rose-400" />
              <span>Kelola Tanggal Merah ({effectiveHolidays.length})</span>
            </button>

            {canPrintPreview && (
              <button
                type="button"
                onClick={handleOpenTeamPrintPreview}
                disabled={filteredRows.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-stone-950 text-xs font-bold transition whitespace-nowrap shrink-0"
              >
                <Printer className="w-4 h-4" />
                <span>Print Rekap Tim (PDF / JPG)</span>
              </button>
            )}
          </div>
        </div>

        {/* 4 Metric Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-lg bg-stone-950/60 border border-stone-800">
            <div className="text-xs text-stone-400">Rata-Rata Performa ({selectedYear})</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
              {summaryStats.avgPerformance.toFixed(1)}%
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              {summaryStats.over100Count} orang mencapai &gt;100%
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-stone-950/60 border border-stone-800">
            <div className="text-xs text-stone-400">Hari Kerja Efektif {selectedYear}</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-stone-100 mt-1">
              {companyWorkingDaysInYear}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Senin–Jumat · {effectiveHolidays.length} Tgl Merah
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-stone-950/60 border border-stone-800">
            <div className="text-xs text-stone-400">Tidak Masuk (Non-Cuti)</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-rose-400 mt-1">
              {summaryStats.totalNonCutiAbsences}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Akumulasi Ijin + Sakit + Alpha tim
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-stone-950/60 border border-stone-800">
            <div className="text-xs text-stone-400">Lembur Tgl Merah / Libur</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-amber-400 mt-1">
              {summaryStats.totalOvertimeHoliday}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              {summaryStats.employeesWithLeaveQuota} dari {summaryStats.totalEmployees} karyawan punya jatah cuti
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Sort Bar */}
      <div className="bg-stone-900 border border-stone-800 rounded-xl p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-[11px] text-stone-400 mb-1">Tahun Evaluasi</label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 font-mono focus:outline-none focus:border-amber-500"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  Tahun {yr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-stone-400 mb-1">Filter Jabatan</label>
            <div className="relative">
              <Filter className="w-3.5 h-3.5 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={filterJabatan}
                onChange={(e) => setFilterJabatan(e.target.value)}
                className="w-full pl-8 pr-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
              >
                <option value="ALL">Semua Jabatan</option>
                {MANPOWER_JABATAN_OPTIONS.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-stone-400 mb-1">Status Karyawan</label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
            >
              <option value="ALL">Semua Status</option>
              {STATUS_KARYAWAN_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-stone-400 mb-1">Filter Cuti / Performa</label>
            <select
              value={filterCutiMode}
              onChange={(e) => setFilterCutiMode(e.target.value as CutiFilterMode)}
              className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
            >
              <option value="ALL">Semua Karyawan</option>
              <option value="PUNYA_CUTI">Punya Jatah Cuti (&gt; 0)</option>
              <option value="TANPA_CUTI">Tidak Dapat Cuti (0)</option>
              <option value="PERFORMA_OVER_100">Performa &gt; 100% (Lembur Libur)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-stone-400 mb-1">Urutkan (Sort By)</label>
            <div className="relative">
              <ArrowUpDown className="w-3.5 h-3.5 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortByPerformance)}
                className="w-full pl-8 pr-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
              >
                <option value="PERFORMA_DESC">Performa Tertinggi</option>
                <option value="PERFORMA_ASC">Performa Terendah</option>
                <option value="NAMA_ASC">Nama Karyawan (A–Z)</option>
                <option value="ABSEN_DESC">Absen Non-Cuti Terbanyak</option>
                <option value="SISA_CUTI_DESC">Sisa Cuti Terbanyak</option>
                <option value="LEMBUR_DESC">Lembur Libur Terbanyak</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-stone-400 mb-1">Cari Karyawan</label>
            <div className="relative">
              <Search className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Nama / NIK / Jabatan..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 placeholder-stone-500 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Tabel Evaluasi Tahunan Karyawan */}
      <div className="bg-stone-900 border border-stone-800 rounded-xl overflow-hidden">
        {filteredRows.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <Award className="w-10 h-10 text-stone-600 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-stone-200">
              Tidak ada data karyawan sesuai filter
            </h3>
            <p className="text-xs text-stone-400 mt-1 max-w-md mx-auto">
              Sesuaikan filter tahun, jabatan, status karyawan, atau kata kunci pencarian untuk menampilkan rekap evaluasi tahunan.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[68vh]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-20 bg-stone-950 border-b border-stone-800 text-[11px] text-stone-300">
                <tr>
                  <th className="py-3 px-3 min-w-[180px] whitespace-nowrap">Karyawan &amp; Jabatan</th>
                  <th className="py-3 px-3 min-w-[130px] whitespace-nowrap">Join Date &amp; Masa Kerja</th>
                  <th className="py-3 px-2.5 text-right whitespace-nowrap">HK</th>
                  <th className="py-3 px-2.5 text-right whitespace-nowrap">Hadir</th>
                  <th className="py-3 px-2.5 text-right whitespace-nowrap text-amber-300">Ijin</th>
                  <th className="py-3 px-2.5 text-right whitespace-nowrap text-orange-300">Sakit</th>
                  <th className="py-3 px-2.5 text-right whitespace-nowrap text-rose-400">Alpha</th>
                  <th className="py-3 px-2.5 text-right whitespace-nowrap">Non-Cuti</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap text-sky-300">Jatah Cuti</th>
                  <th className="py-3 px-2.5 text-right whitespace-nowrap">Cuti Pakai</th>
                  <th className="py-3 px-2.5 text-right whitespace-nowrap text-emerald-300">Sisa Cuti</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Lembur (Tgl Merah)</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap text-amber-300">Performa</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Evaluasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-800/80">
                {filteredRows.map((row) => {
                  const mp = row.manpower;
                  const isEditingThisQuota = editingQuotaId === mp.id;
                  const perfColor =
                    row.performancePct > 100
                      ? 'text-emerald-300'
                      : row.performancePct >= 95
                        ? 'text-emerald-400'
                        : row.performancePct >= 85
                          ? 'text-amber-300'
                          : 'text-rose-400';

                  return (
                    <tr key={mp.id} className="hover:bg-stone-800/30 transition-colors">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-semibold text-stone-100">{mp.nama || '-'}</div>
                        <div className="text-[11px] text-stone-400">
                          {mp.jabatan || '-'} · {mp.nik || '-'}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-mono tabular-nums text-stone-200">
                          {row.tenure.joinDateYmd || '-'}
                        </div>
                        <div className="text-[11px] text-stone-400">
                          {row.tenure.label}
                          {row.tenure.isOneYearPlus ? ' · ≥1 Thn' : ''}
                        </div>
                      </td>

                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-stone-300">
                        {row.hariKerjaEfektif}
                      </td>

                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-stone-100 font-semibold">
                        {row.kehadiranNormal}
                      </td>

                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-amber-300">
                        {row.ijinCount}
                      </td>

                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-orange-300">
                        {row.sakitCount}
                      </td>

                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-bold text-rose-400">
                        {row.alphaCount}
                      </td>

                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold text-stone-200">
                        {row.totalTidakMasukNonCuti}
                      </td>

                      {/* Jatah Cuti Manual (Inline Editable) */}
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {isEditingThisQuota ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              max={365}
                              value={editingQuotaValue}
                              onChange={(e) => setEditingQuotaValue(e.target.value)}
                              className="w-14 px-1.5 py-1 rounded bg-stone-950 border border-amber-500 text-right text-xs text-stone-100 font-mono focus:outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveQuota(mp.id)}
                              className="p-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white"
                              title="Simpan jatah cuti"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingQuotaId(null)}
                              className="p-1 rounded bg-stone-700 hover:bg-stone-600 text-stone-200"
                              title="Batal"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <span className={row.jatahCutiTahunan > 0 ? 'text-sky-300 font-semibold' : 'text-stone-500'}>
                              {row.jatahCutiTahunan}
                            </span>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => handleStartEditQuota(row)}
                                className="p-1 rounded text-stone-500 hover:text-amber-400 hover:bg-stone-800 transition"
                                title="Ubah angka jatah cuti manual"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-stone-300">
                        {row.cutiTerpakai}
                      </td>

                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                        {row.overCuti > 0 ? (
                          <span className="text-rose-400 font-bold" title="Pemakaian cuti melebihi jatah manual">
                            0 (+{row.overCuti})
                          </span>
                        ) : (
                          <span className={row.jatahCutiTahunan > 0 ? 'text-emerald-300 font-bold' : 'text-stone-500'}>
                            {row.sisaCuti}
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span className="text-stone-200">{row.lemburTotalCount}x</span>
                        {row.lemburLiburCount > 0 && (
                          <span className="text-emerald-400 ml-1">
                            (+{row.lemburLiburCount} Lbr)
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className={`font-bold text-sm ${perfColor}`}>
                          {row.performancePct.toFixed(1)}%
                        </div>
                        {row.performancePct > 100 && (
                          <div className="text-[10px] text-emerald-400 font-sans">
                            Bonus Tgl Merah
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedEmployee(row)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 text-[11px] font-semibold transition whitespace-nowrap shrink-0"
                            title="Lihat rincian 12 bulan & riwayat absensi"
                          >
                            <Eye className="w-3.5 h-3.5 text-amber-400" />
                            <span>Rincian</span>
                          </button>

                          {canPrintPreview && (
                            <button
                              type="button"
                              onClick={() => handleOpenEmployeePrintPreview(row)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[11px] font-semibold transition whitespace-nowrap shrink-0"
                              title="Cetak Kartu Evaluasi Tahunan Karyawan"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Print</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Kelola Tanggal Merah & Libur Nasional */}
      {showHolidayModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-stone-900 border border-stone-700 rounded-2xl w-full max-w-2xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-800 flex items-center justify-between gap-3 bg-stone-950/70">
              <div>
                <h3 className="text-sm font-bold text-stone-100">
                  Kelola Kalender Tanggal Merah &amp; Hari Libur — Tahun {selectedYear}
                </h3>
                <p className="text-[11px] text-stone-400 mt-0.5">
                  Hari kerja reguler adalah Senin–Jumat. Tanggal merah mengurangi hari kerja wajib &amp; lembur pada tanggal ini menambah performa &gt;100%.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowHolidayModal(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {canEdit && (
                <form onSubmit={handleAddHoliday} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end pb-4 border-b border-stone-800">
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] text-stone-400 mb-1">Tanggal Merah</label>
                    <input
                      type="date"
                      value={newHolidayDate}
                      onChange={(e) => setNewHolidayDate(e.target.value)}
                      required
                      className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-xs text-stone-100 font-mono [color-scheme:dark] focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] text-stone-400 mb-1">Nama Hari Libur / Keterangan</label>
                    <input
                      type="text"
                      value={newHolidayName}
                      onChange={(e) => setNewHolidayName(e.target.value)}
                      placeholder="Cth: Cuti Bersama / Libur Workshop"
                      required
                      className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-xs text-stone-100 placeholder-stone-500 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold transition whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Libur</span>
                    </button>
                  </div>
                </form>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-stone-300">
                  Daftar Tanggal Merah Aktif ({effectiveHolidays.length} Hari)
                </span>
                {canEdit && (
                  <button
                    type="button"
                    onClick={handleRestorePresets}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 text-[11px] font-semibold transition whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Pulihkan Preset Nasional {selectedYear}</span>
                  </button>
                )}
              </div>

              <div className="border border-stone-800 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-950 text-stone-400 border-b border-stone-800">
                    <tr>
                      <th className="py-2.5 px-3">Tanggal</th>
                      <th className="py-2.5 px-3">Nama Hari Libur</th>
                      <th className="py-2.5 px-3">Sumber</th>
                      {canEdit && <th className="py-2.5 px-3 text-right">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-800/70">
                    {effectiveHolidays.length === 0 ? (
                      <tr>
                        <td colSpan={canEdit ? 4 : 3} className="py-6 text-center text-stone-500">
                          Belum ada tanggal merah aktif untuk tahun {selectedYear}.
                        </td>
                      </tr>
                    ) : (
                      effectiveHolidays.map((h) => (
                        <tr key={h.id} className="hover:bg-stone-800/30">
                          <td className="py-2 px-3 font-mono tabular-nums text-rose-300 whitespace-nowrap">
                            {h.date}
                          </td>
                          <td className="py-2 px-3 text-stone-200">{h.name}</td>
                          <td className="py-2 px-3 text-[11px] text-stone-400 whitespace-nowrap">
                            {h.source === 'PRESET' ? 'Preset Nasional' : 'Manual'}
                          </td>
                          {canEdit && (
                            <td className="py-2 px-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleRemoveHoliday(h.date, h.source)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-rose-300 hover:bg-rose-950/60 transition"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Hapus</span>
                              </button>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detail Evaluasi Tahunan Karyawan */}
      {activeSelectedEmployee && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-stone-900 border border-stone-700 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-800 flex flex-wrap items-center justify-between gap-3 bg-stone-950/70">
              <div>
                <h3 className="text-sm font-bold text-stone-100">
                  Evaluasi Tahunan Karyawan ({activeSelectedEmployee.year}) — {activeSelectedEmployee.manpower.nama || '-'}
                </h3>
                <p className="text-[11px] text-stone-400 mt-0.5">
                  {activeSelectedEmployee.manpower.jabatan || '-'} · NIK {activeSelectedEmployee.manpower.nik || '-'} · Join Date {activeSelectedEmployee.tenure.joinDateYmd || '-'} ({activeSelectedEmployee.tenure.label})
                </p>
              </div>
              <div className="flex items-center gap-2">
                {canPrintPreview && (
                  <button
                    type="button"
                    onClick={() => handleOpenEmployeePrintPreview(activeSelectedEmployee)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold transition whitespace-nowrap shrink-0"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Kartu Evaluasi (PDF / JPG)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedEmployee(null)}
                  className="p-1.5 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-stone-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              {/* 4 Summary Tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-lg bg-stone-950/70 border border-stone-800">
                  <div className="text-[11px] text-stone-400">Performa Tahunan</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-emerald-300 mt-0.5">
                    {activeSelectedEmployee.performancePct.toFixed(1)}%
                  </div>
                  <div className="text-[10px] text-stone-500 mt-0.5">
                    ({activeSelectedEmployee.kehadiranNormal} hadir + {activeSelectedEmployee.lemburLiburCount} libur) / {activeSelectedEmployee.hariKerjaEfektif} HK
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-stone-950/70 border border-stone-800">
                  <div className="text-[11px] text-stone-400">Absen Non-Cuti</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-rose-400 mt-0.5">
                    {activeSelectedEmployee.totalTidakMasukNonCuti} Hari
                  </div>
                  <div className="text-[10px] text-stone-400 mt-0.5">
                    Ijin {activeSelectedEmployee.ijinCount} · Sakit {activeSelectedEmployee.sakitCount} · Alpha {activeSelectedEmployee.alphaCount}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-stone-950/70 border border-stone-800">
                  <div className="text-[11px] text-stone-400">Cuti Tahunan</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-sky-300 mt-0.5">
                    Sisa {activeSelectedEmployee.sisaCuti} Hari
                  </div>
                  <div className="text-[10px] text-stone-400 mt-0.5">
                    Jatah {activeSelectedEmployee.jatahCutiTahunan} · Terpakai {activeSelectedEmployee.cutiTerpakai}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-stone-950/70 border border-stone-800">
                  <div className="text-[11px] text-stone-400">Lembur &amp; Dinas</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-amber-300 mt-0.5">
                    {activeSelectedEmployee.lemburTotalCount}x ({activeSelectedEmployee.totalLemburHours}j)
                  </div>
                  <div className="text-[10px] text-stone-400 mt-0.5">
                    Tgl Merah/Libur: {activeSelectedEmployee.lemburLiburCount}x · Dinas: {activeSelectedEmployee.dinasLuarCount}x
                  </div>
                </div>
              </div>

              {/* Rincian 12 Bulan */}
              <div>
                <h4 className="text-xs font-bold text-stone-200 mb-2 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-400" />
                  <span>Rekapitulasi Bulanan (Januari–Desember {activeSelectedEmployee.year})</span>
                </h4>
                <div className="border border-stone-800 rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-950 text-stone-400 border-b border-stone-800 text-[11px]">
                      <tr>
                        <th className="py-2 px-3">Bulan</th>
                        <th className="py-2 px-2 text-right">HK</th>
                        <th className="py-2 px-2 text-right">Hadir</th>
                        <th className="py-2 px-2 text-right">Ijin</th>
                        <th className="py-2 px-2 text-right">Sakit</th>
                        <th className="py-2 px-2 text-right">Alpha</th>
                        <th className="py-2 px-2 text-right">Cuti</th>
                        <th className="py-2 px-2 text-right">Dinas</th>
                        <th className="py-2 px-2 text-right">Lembur</th>
                        <th className="py-2 px-2 text-right">Lbr Libur</th>
                        <th className="py-2 px-3 text-right">Performa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-800/70">
                      {activeSelectedEmployee.monthlyBreakdown.map((m) => (
                        <tr key={m.monthIndex} className="hover:bg-stone-800/30">
                          <td className="py-1.5 px-3 font-medium text-stone-200">{m.monthLabel}</td>
                          <td className="py-1.5 px-2 text-right font-mono tabular-nums text-stone-400">{m.hariKerja}</td>
                          <td className="py-1.5 px-2 text-right font-mono tabular-nums text-stone-200">{m.hadirNormal}</td>
                          <td className="py-1.5 px-2 text-right font-mono tabular-nums text-amber-300">{m.ijin}</td>
                          <td className="py-1.5 px-2 text-right font-mono tabular-nums text-orange-300">{m.sakit}</td>
                          <td className="py-1.5 px-2 text-right font-mono tabular-nums text-rose-400">{m.alpha}</td>
                          <td className="py-1.5 px-2 text-right font-mono tabular-nums text-sky-300">{m.cuti}</td>
                          <td className="py-1.5 px-2 text-right font-mono tabular-nums text-stone-300">{m.dinasLuar}</td>
                          <td className="py-1.5 px-2 text-right font-mono tabular-nums text-stone-200">{m.lemburTotal}</td>
                          <td className="py-1.5 px-2 text-right font-mono tabular-nums text-emerald-400">{m.lemburLibur}</td>
                          <td className="py-1.5 px-3 text-right font-mono tabular-nums font-bold text-amber-300">
                            {m.hariKerja > 0 || m.lemburLibur > 0 ? `${m.performancePct.toFixed(1)}%` : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Log Catatan Tahun Berjalan */}
              <div>
                <h4 className="text-xs font-bold text-stone-200 mb-2">
                  Catatan Harian Tercatat ({activeSelectedEmployee.recordsInYear.length} Log)
                </h4>
                <div className="border border-stone-800 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-stone-950 text-stone-400 border-b border-stone-800 text-[11px]">
                      <tr>
                        <th className="py-2 px-3">Tanggal</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3">Jam Kerja / Durasi</th>
                        <th className="py-2 px-3">Tipe Hari</th>
                        <th className="py-2 px-3">Catatan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-800/70">
                      {activeSelectedEmployee.recordsInYear.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-stone-500">
                            Belum ada catatan harian untuk karyawan ini pada tahun {activeSelectedEmployee.year}.
                          </td>
                        </tr>
                      ) : (
                        activeSelectedEmployee.recordsInYear.map((rec) => (
                          <tr key={rec.id} className="hover:bg-stone-800/30">
                            <td className="py-2 px-3 font-mono tabular-nums text-stone-200 whitespace-nowrap">
                              {rec.tanggal}
                            </td>
                            <td className="py-2 px-3 font-semibold text-amber-300 whitespace-nowrap">
                              {rec.keterangan}
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums text-stone-300 whitespace-nowrap">
                              {rec.isFullday
                                ? 'Fullday'
                                : `${rec.jamStart || '-'}–${rec.jamStop || '-'}${rec.parsedHours > 0 ? ` (${rec.parsedHours}j)` : ''}`}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              {rec.isHolidayOrWeekend ? (
                                <span className="text-rose-300 font-medium">
                                  {rec.holidayName || 'Hari Libur'}
                                </span>
                              ) : (
                                <span className="text-stone-400">Hari Kerja</span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-stone-300">{rec.catatan || '-'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Print Preview (PDF + Simpan JPG) */}
      <PdfPreviewModal
        isOpen={printPreviewState.isOpen}
        onClose={() => setPrintPreviewState((prev) => ({ ...prev, isOpen: false }))}
        title={printPreviewState.title}
        subtitle={printPreviewState.subtitle}
        pdfBlobUrl={printPreviewState.blobUrl}
        filename={printPreviewState.filename}
        onDownload={printPreviewState.download}
        signatoriesSummary={{
          pembuat: currentUser.fullName || currentUser.username,
          diperiksa: 'Supervisor Maintenance',
          diketahui: 'Dodik Mariyadi (Kabag Workshop)',
        }}
      />
    </div>
  );
};
