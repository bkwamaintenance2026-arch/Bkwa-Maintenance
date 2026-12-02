import React, { useState, useMemo, useEffect } from 'react';
import {
  AssetUnit,
  FuelDistributionRecord,
  UserAccount,
} from '../../types';
import {
  getAllFuelDistributions,
  isDeveloper,
  canUserExportModule,
  canUserPrintPreviewModule,
} from '../../utils/storage';
import { generateHmKmMonitoringMatrixPDF } from '../../utils/modulePdfGenerators';
import { PdfPreviewModal } from '../common/PdfPreviewModal';
import {
  Gauge,
  Search,
  Filter,
  ArrowUpDown,
  Printer,
  Fuel,
  RefreshCw,
} from 'lucide-react';

interface HmKmMonitoringSubViewProps {
  units: AssetUnit[];
  currentUser: UserAccount;
}

type SortByOption =
  | 'UNIT_ASC'
  | 'UNIT_DESC'
  | 'JENIS_ASC'
  | 'HM_DESC'
  | 'HM_ASC'
  | 'ACTIVE_DESC';

interface DayHmCell {
  day: number;
  dateStr: string;
  hmValue: number | null;
  noBon?: string;
  jam?: string;
  qty?: number;
  operatorName?: string;
}

interface UnitHmMatrixRow {
  cnNew: string;
  namaAlat: string;
  jenis: string;
  statusUnit: string;
  latestMonthHm: number | null;
  latestAllTimeHm: number | null;
  filledDaysCount: number;
  totalEntriesInMonth: number;
  days: DayHmCell[];
}

function getUnitCn(u: any): string {
  return String(u?.cnNew || u?.codeNumber || u?.kodeUnit || '').trim();
}

function getUnitName(u: any): string {
  if (u?.namaAlat) return String(u.namaAlat).trim();
  const b = u?.brandMerk || u?.brand || '';
  const m = u?.modelUnit || u?.model || '';
  return `${b} ${m}`.trim() || getUnitCn(u) || 'Unit';
}

function normalizeTimeStr(jam?: string): string {
  if (!jam) return '00:00';
  const cleaned = String(jam).trim().replace('.', ':');
  const match = cleaned.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return cleaned;
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

function compareFuelRecordsChrono(a: FuelDistributionRecord, b: FuelDistributionRecord): number {
  const dateCmp = String(a.tanggal || '').localeCompare(String(b.tanggal || ''));
  if (dateCmp !== 0) return dateCmp;
  const jamCmp = normalizeTimeStr(a.jam).localeCompare(normalizeTimeStr(b.jam));
  if (jamCmp !== 0) return jamCmp;
  const createdCmp = String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  if (createdCmp !== 0) return createdCmp;
  return String(a.updatedAt || '').localeCompare(String(b.updatedAt || ''));
}

function formatMonthLabel(monthStr: string): string {
  const [y, m] = monthStr.split('-').map(Number);
  if (!y || !m) return monthStr;
  return new Date(y, m - 1, 1).toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });
}

export const HmKmMonitoringSubView: React.FC<HmKmMonitoringSubViewProps> = ({
  units,
  currentUser,
}) => {
  const isDev = isDeveloper(currentUser);
  const canPrintPreview =
    isDev || canUserPrintPreviewModule(currentUser, 3) || canUserExportModule(currentUser, 3);

  const [fuelDistributions, setFuelDistributions] = useState<FuelDistributionRecord[]>(() =>
    getAllFuelDistributions()
  );

  // Filter & Sort Controls
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [filterJenis, setFilterJenis] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyActiveFuelUnits, setOnlyActiveFuelUnits] = useState(false);
  const [sortBy, setSortBy] = useState<SortByOption>('UNIT_ASC');

  // Print Preview State
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [pdfPreviewData, setPdfPreviewData] = useState<{
    blobUrl: string;
    filename: string;
    download: () => void;
  } | null>(null);

  const refreshFuelData = () => {
    setFuelDistributions(getAllFuelDistributions());
  };

  useEffect(() => {
    refreshFuelData();
    const handleSync = (e: Event) => {
      const custom = e as CustomEvent<{ collection?: string; action?: string }>;
      if (
        !custom.detail?.collection ||
        custom.detail.collection === 'fuel_distributions' ||
        custom.detail.action === 'pullAll'
      ) {
        refreshFuelData();
      }
    };
    window.addEventListener('bkwa-firestore-synced', handleSync);
    window.addEventListener('storage', refreshFuelData);
    return () => {
      window.removeEventListener('bkwa-firestore-synced', handleSync);
      window.removeEventListener('storage', refreshFuelData);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (pdfPreviewData?.blobUrl) {
        URL.revokeObjectURL(pdfPreviewData.blobUrl);
      }
    };
  }, [pdfPreviewData]);

  // Daftar Jenis Alat unik dari Modul 1
  const jenisOptions = useMemo(() => {
    const counts = new Map<string, number>();
    (units || []).forEach((u) => {
      const j = String(u?.jenis || '').trim();
      if (!j) return;
      counts.set(j, (counts.get(j) || 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [units]);

  // Agregasi seluruh data Distribusi Fuel Modul 4 per Unit & Tanggal (1-31)
  const { allRows, totalFuelEntriesInMonth } = useMemo(() => {
    const monthPrefix = selectedMonth; // YYYY-MM

    // Kelompokkan semua catatan Distribusi Fuel per CN Unit (normalisasi uppercase)
    const fuelByUnit = new Map<string, FuelDistributionRecord[]>();
    let monthEntryCount = 0;

    fuelDistributions.forEach((rec) => {
      const cnKey = String(rec.cnAlat || '').trim().toUpperCase();
      if (!cnKey) return;
      if (!fuelByUnit.has(cnKey)) fuelByUnit.set(cnKey, []);
      fuelByUnit.get(cnKey)!.push(rec);
      if (String(rec.tanggal || '').startsWith(monthPrefix)) {
        monthEntryCount++;
      }
    });

    // Dedup seluruh unit Modul 1 berdasarkan cnNew
    const uniqueUnitsMap = new Map<string, AssetUnit>();
    (units || []).forEach((u) => {
      const cn = getUnitCn(u);
      if (!cn) return;
      const key = cn.toUpperCase();
      if (!uniqueUnitsMap.has(key)) uniqueUnitsMap.set(key, u);
    });

    const rows: UnitHmMatrixRow[] = [];

    uniqueUnitsMap.forEach((u, upperCn) => {
      const cnNew = getUnitCn(u);
      const namaAlat = getUnitName(u);
      const jenis = String(u.jenis || '-').trim();
      const statusUnit = String(u.status || '-').trim();

      const unitFuelAll = (fuelByUnit.get(upperCn) || []).sort(compareFuelRecordsChrono);
      const unitFuelMonth = unitFuelAll.filter((r) => String(r.tanggal || '').startsWith(monthPrefix));

      // Ambil nilai HM/KM terakhir sepanjang waktu untuk referensi jika bulan ini kosong
      let latestAllTimeHm: number | null = null;
      if (unitFuelAll.length > 0) {
        const lastRec = unitFuelAll[unitFuelAll.length - 1];
        const val = Number(lastRec.hmPengisian ?? lastRec.hm);
        if (Number.isFinite(val)) latestAllTimeHm = val;
      }

      // Resolusi per tanggal 1..31: karena sudah diurutkan ascending by (tanggal, jam, createdAt),
      // iterasi maju otomatis menyimpan pengisian PALING AKHIR pada tanggal tersebut.
      const dayLatestMap = new Map<number, FuelDistributionRecord>();
      unitFuelMonth.forEach((rec) => {
        const parts = String(rec.tanggal || '').split('-');
        const dayNum = Number(parts[2]);
        if (dayNum >= 1 && dayNum <= 31) {
          dayLatestMap.set(dayNum, rec);
        }
      });

      let latestMonthHm: number | null = null;
      let filledDaysCount = 0;

      const days: DayHmCell[] = Array.from({ length: 31 }, (_, idx) => {
        const dayNum = idx + 1;
        const dateStr = `${monthPrefix}-${String(dayNum).padStart(2, '0')}`;
        const rec = dayLatestMap.get(dayNum);

        if (!rec) {
          return { day: dayNum, dateStr, hmValue: null };
        }

        const hmVal = Number(rec.hmPengisian ?? rec.hm ?? 0);
        const validHm = Number.isFinite(hmVal) ? hmVal : null;
        if (validHm !== null) {
          filledDaysCount++;
          latestMonthHm = validHm;
        }

        return {
          day: dayNum,
          dateStr,
          hmValue: validHm,
          noBon: rec.noBon,
          jam: rec.jam,
          qty: rec.qty,
          operatorName: rec.operatorName,
        };
      });

      rows.push({
        cnNew,
        namaAlat,
        jenis,
        statusUnit,
        latestMonthHm,
        latestAllTimeHm,
        filledDaysCount,
        totalEntriesInMonth: unitFuelMonth.length,
        days,
      });
    });

    return {
      allRows: rows,
      totalFuelEntriesInMonth: monthEntryCount,
    };
  }, [units, fuelDistributions, selectedMonth]);

  // Filter + Sort rows
  const filteredAndSortedRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    const filtered = allRows.filter((row) => {
      if (filterJenis !== 'ALL' && row.jenis.toLowerCase() !== filterJenis.toLowerCase()) {
        return false;
      }
      if (onlyActiveFuelUnits && row.filledDaysCount === 0) {
        return false;
      }
      if (q) {
        const hay = `${row.cnNew} ${row.namaAlat} ${row.jenis}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'UNIT_DESC') return b.cnNew.localeCompare(a.cnNew);
      if (sortBy === 'JENIS_ASC') {
        const jCmp = a.jenis.localeCompare(b.jenis);
        return jCmp !== 0 ? jCmp : a.cnNew.localeCompare(b.cnNew);
      }
      if (sortBy === 'HM_DESC') {
        const hA = a.latestMonthHm ?? -1;
        const hB = b.latestMonthHm ?? -1;
        if (hB !== hA) return hB - hA;
        return a.cnNew.localeCompare(b.cnNew);
      }
      if (sortBy === 'HM_ASC') {
        const hA = a.latestMonthHm ?? Number.MAX_SAFE_INTEGER;
        const hB = b.latestMonthHm ?? Number.MAX_SAFE_INTEGER;
        if (hA !== hB) return hA - hB;
        return a.cnNew.localeCompare(b.cnNew);
      }
      if (sortBy === 'ACTIVE_DESC') {
        if (b.filledDaysCount !== a.filledDaysCount) {
          return b.filledDaysCount - a.filledDaysCount;
        }
        return a.cnNew.localeCompare(b.cnNew);
      }
      return a.cnNew.localeCompare(b.cnNew);
    });
  }, [allRows, filterJenis, onlyActiveFuelUnits, searchTerm, sortBy]);

  const summaryStats = useMemo(() => {
    const totalUnits = allRows.length;
    const unitsWithData = allRows.filter((r) => r.filledDaysCount > 0).length;
    const visibleUnitsWithData = filteredAndSortedRows.filter((r) => r.filledDaysCount > 0).length;
    return {
      totalUnits,
      unitsWithData,
      visibleUnitsWithData,
      totalFuelEntriesInMonth,
    };
  }, [allRows, filteredAndSortedRows, totalFuelEntriesInMonth]);

  const handleOpenPrintPreview = () => {
    if (!canPrintPreview) return;
    const monthLabel = formatMonthLabel(selectedMonth);
    const filterParts = [
      filterJenis === 'ALL' ? 'Semua Jenis Alat' : filterJenis,
      onlyActiveFuelUnits ? 'Hanya Unit Ada Data Fuel' : 'Semua Unit Modul 1',
    ];

    const generated = generateHmKmMonitoringMatrixPDF({
      monthLabel,
      filterInfo: filterParts.join(' · '),
      rows: filteredAndSortedRows.map((r) => ({
        cnNew: r.cnNew,
        jenis: r.jenis,
        latestHm:
          r.latestMonthHm !== null
            ? r.latestMonthHm.toLocaleString('id-ID')
            : r.latestAllTimeHm !== null
              ? `(${r.latestAllTimeHm.toLocaleString('id-ID')})`
              : '-',
        days: r.days.map((d) => (d.hmValue !== null ? d.hmValue.toLocaleString('id-ID') : '-')),
      })),
      stats: {
        totalUnits: filteredAndSortedRows.length,
        unitsWithData: summaryStats.visibleUnitsWithData,
        totalFuelEntries: totalFuelEntriesInMonth,
      },
      currentUser,
    });

    if (pdfPreviewData?.blobUrl) URL.revokeObjectURL(pdfPreviewData.blobUrl);
    setPdfPreviewData({
      blobUrl: generated.blobUrl,
      filename: generated.filename,
      download: generated.download,
    });
    setShowPrintPreview(true);
  };

  return (
    <div className="space-y-5">
      {/* Header & Ringkasan */}
      <div className="bg-stone-900 border border-stone-800 rounded-xl p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-stone-800">
          <div>
            <h2 className="text-lg font-bold text-stone-100 tracking-tight">
              HM / KM Monitoring Harian Armada
            </h2>
            <p className="text-xs text-stone-400 mt-1">
              Pergerakan angka HM/KM per unit (Tanggal 1–31) yang ditarik otomatis dari data Distribusi Fuel Modul 4 (pengisian paling akhir tiap hari).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={refreshFuelData}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 text-xs font-semibold transition whitespace-nowrap shrink-0"
              title="Muat ulang data Distribusi Fuel Modul 4"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
              <span>Segarkan Data</span>
            </button>

            {canPrintPreview && (
              <button
                type="button"
                onClick={handleOpenPrintPreview}
                disabled={filteredAndSortedRows.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-stone-950 text-xs font-bold transition whitespace-nowrap shrink-0"
              >
                <Printer className="w-4 h-4" />
                <span>Print Preview (PDF / JPG)</span>
              </button>
            )}
          </div>
        </div>

        {/* 4 Metric Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-lg bg-stone-950/60 border border-stone-800">
            <div className="text-xs text-stone-400">Periode Monitoring</div>
            <div className="text-base font-bold text-stone-100 mt-1 truncate">
              {formatMonthLabel(selectedMonth)}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Matriks Tanggal 01–31
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-stone-950/60 border border-stone-800">
            <div className="text-xs text-stone-400">Total Unit Modul 1</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-stone-100 mt-1">
              {summaryStats.totalUnits}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Ditampilkan · <span className="font-mono tabular-nums text-stone-300">{filteredAndSortedRows.length}</span> unit
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-stone-950/60 border border-stone-800">
            <div className="text-xs text-stone-400">Unit Ada Data Fuel</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
              {summaryStats.unitsWithData}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Tercatat mengisi bulan ini
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-stone-950/60 border border-stone-800">
            <div className="text-xs text-stone-400">Transaksi Fuel Bulan Ini</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-amber-400 mt-1">
              {summaryStats.totalFuelEntriesInMonth}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Sumber: Distribusi Fuel Modul 4
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Sort By Bar */}
      <div className="bg-stone-900 border border-stone-800 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* Bulan & Tahun */}
          <div>
            <label className="block text-[11px] text-stone-400 mb-1">Bulan &amp; Tahun</label>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 font-mono focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* Filter Jenis Alat */}
          <div>
            <label className="block text-[11px] text-stone-400 mb-1">Filter Jenis Alat</label>
            <div className="relative">
              <Filter className="w-3.5 h-3.5 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={filterJenis}
                onChange={(e) => setFilterJenis(e.target.value)}
                className="w-full pl-8 pr-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
              >
                <option value="ALL">Semua Jenis Alat ({units.length})</option>
                {jenisOptions.map(([jenis, count]) => (
                  <option key={jenis} value={jenis}>
                    {jenis} ({count} Unit)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Sort By */}
          <div>
            <label className="block text-[11px] text-stone-400 mb-1">Sort By (Urutkan)</label>
            <div className="relative">
              <ArrowUpDown className="w-3.5 h-3.5 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortByOption)}
                className="w-full pl-8 pr-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
              >
                <option value="UNIT_ASC">No Unit (A–Z)</option>
                <option value="UNIT_DESC">No Unit (Z–A)</option>
                <option value="JENIS_ASC">Jenis Alat (A–Z)</option>
                <option value="ACTIVE_DESC">Unit Aktif Teratas (Ada Fuel)</option>
                <option value="HM_DESC">HM/KM Tertinggi Bulan Ini</option>
                <option value="HM_ASC">HM/KM Terendah Bulan Ini</option>
              </select>
            </div>
          </div>

          {/* Cari No Unit */}
          <div className="lg:col-span-2">
            <label className="block text-[11px] text-stone-400 mb-1">Cari No Unit / Nama Alat</label>
            <div className="relative">
              <Search className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Ketik CN Unit, nama alat, atau jenis..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 placeholder-stone-500 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>
        </div>

        {/* Toggle Filter Unit Aktif Ada Data Fuel */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-stone-800/80">
          <label className="inline-flex items-center gap-2 text-xs text-stone-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyActiveFuelUnits}
              onChange={(e) => setOnlyActiveFuelUnits(e.target.checked)}
              className="rounded border-stone-700 bg-stone-950 text-amber-500 focus:ring-amber-500"
            />
            <span>Hanya tampilkan unit yang ada data Distribusi Fuel bulan ini</span>
          </label>

          <div className="flex items-center gap-2 text-[11px] text-stone-400">
            <Fuel className="w-3.5 h-3.5 text-amber-400" />
            <span>Arahkan kursor ke angka HM/KM untuk melihat No Bon &amp; Jam Pengisian</span>
          </div>
        </div>
      </div>

      {/* Tabel Matriks Tanggal 1-31 */}
      <div className="bg-stone-900 border border-stone-800 rounded-xl overflow-hidden">
        {filteredAndSortedRows.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <Gauge className="w-10 h-10 text-stone-600 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-stone-200">
              Tidak ada unit yang cocok dengan filter
            </h3>
            <p className="text-xs text-stone-400 mt-1 max-w-md mx-auto">
              Ubah pilihan Bulan, Jenis Alat, pencarian, atau nonaktifkan filter unit aktif untuk melihat seluruh armada Modul 1.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[68vh]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-20 bg-stone-950 border-b border-stone-800">
                <tr className="text-[11px] font-semibold text-stone-300">
                  <th className="sticky left-0 z-30 bg-stone-950 py-2.5 px-3 border-r border-stone-800 min-w-[140px] whitespace-nowrap">
                    No Unit
                  </th>
                  <th className="sticky left-[140px] z-30 bg-stone-950 py-2.5 px-3 border-r border-stone-800 min-w-[130px] whitespace-nowrap">
                    Jenis Alat
                  </th>
                  <th className="sticky left-[270px] z-30 bg-stone-950 py-2.5 px-3 border-r border-stone-700 min-w-[92px] text-right whitespace-nowrap text-amber-300">
                    HM/KM Akhir
                  </th>
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((dayNum) => (
                    <th
                      key={dayNum}
                      className="py-2.5 px-2 text-center font-mono tabular-nums min-w-[64px] border-r border-stone-800/70"
                    >
                      {String(dayNum).padStart(2, '0')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-800/80">
                {filteredAndSortedRows.map((row) => (
                  <tr key={row.cnNew} className="hover:bg-stone-800/30 transition-colors">
                    <td className="sticky left-0 z-10 bg-stone-900 py-2.5 px-3 border-r border-stone-800 whitespace-nowrap">
                      <div className="font-bold text-stone-100">{row.cnNew}</div>
                      <div className="text-[10px] text-stone-400 max-w-[125px] truncate" title={row.namaAlat}>
                        {row.namaAlat}
                      </div>
                    </td>

                    <td className="sticky left-[140px] z-10 bg-stone-900 py-2.5 px-3 border-r border-stone-800 whitespace-nowrap text-stone-300">
                      <div className="max-w-[115px] truncate" title={row.jenis}>
                        {row.jenis}
                      </div>
                    </td>

                    <td className="sticky left-[270px] z-10 bg-stone-950/90 py-2.5 px-3 border-r border-stone-700 text-right font-mono tabular-nums whitespace-nowrap">
                      {row.latestMonthHm !== null ? (
                        <span className="font-bold text-amber-300">
                          {row.latestMonthHm.toLocaleString('id-ID')}
                        </span>
                      ) : row.latestAllTimeHm !== null ? (
                        <span
                          className="text-stone-500"
                          title="Belum ada isi fuel bulan ini; menampilkan HM terakhir dari bulan sebelumnya"
                        >
                          ({row.latestAllTimeHm.toLocaleString('id-ID')})
                        </span>
                      ) : (
                        <span className="text-stone-600">-</span>
                      )}
                    </td>

                    {row.days.map((cell) => {
                      if (cell.hmValue === null) {
                        return (
                          <td
                            key={cell.day}
                            className="py-2 px-1.5 border-r border-stone-800/60 text-center font-mono text-stone-700"
                          >
                            -
                          </td>
                        );
                      }

                      const tooltip = [
                        `${row.cnNew} (${row.jenis})`,
                        `Tanggal: ${cell.dateStr} · Jam: ${cell.jam || '-'}`,
                        `HM/KM: ${cell.hmValue.toLocaleString('id-ID')}`,
                        `No Bon: ${cell.noBon || '-'} · Solar: ${cell.qty || 0} Ltr`,
                        cell.operatorName ? `Operator: ${cell.operatorName}` : '',
                      ]
                        .filter(Boolean)
                        .join('\n');

                      return (
                        <td
                          key={cell.day}
                          title={tooltip}
                          className="py-2 px-1.5 border-r border-stone-800/60 text-right font-mono tabular-nums font-semibold text-emerald-300 bg-emerald-950/20"
                        >
                          {cell.hmValue.toLocaleString('id-ID')}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Print Preview (PDF + Simpan JPG) */}
      <PdfPreviewModal
        isOpen={showPrintPreview}
        onClose={() => setShowPrintPreview(false)}
        title="Print Preview — Monitoring HM/KM Harian (Modul 3)"
        subtitle="PT BATU KALI WELANG AMPUH · Sumber Data Distribusi Fuel Modul 4"
        pdfBlobUrl={pdfPreviewData?.blobUrl}
        filename={pdfPreviewData?.filename}
        onDownload={pdfPreviewData?.download}
        signatoriesSummary={{
          pembuat: currentUser.fullName || currentUser.username,
          diperiksa: 'Supervisor Maintenance',
          diketahui: 'Dodik Mariyadi (Kabag Workshop)',
        }}
      />
    </div>
  );
};
