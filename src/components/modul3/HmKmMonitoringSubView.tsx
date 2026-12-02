import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  AssetUnit,
  BreakdownRecord,
  FuelDistributionRecord,
  OilDistributionRecord,
  GreaseDistributionRecord,
  FogFuelDistributionRecord,
  FogOilDistributionRecord,
  P2HRecord,
  TyrePressureCheckRecord,
  TyreInstallRecord,
  TyreRemoveRecord,
  UserAccount,
} from '../../types';
import {
  getAllBreakdowns,
  getAllFuelDistributions,
  getAllOilDistributions,
  getAllGreaseDistributionRecords,
  getAllFogDistributions,
  getAllFogOilDistributions,
  getAllP2HRecords,
  getAllTyrePressureChecks,
  getAllTyreInstalls,
  getAllTyreRemoves,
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
  X,
  History,
} from 'lucide-react';

interface HmKmMonitoringSubViewProps {
  units: AssetUnit[];
  breakdowns?: BreakdownRecord[];
  p2hRecords?: P2HRecord[];
  currentUser: UserAccount;
}

type SortByOption =
  | 'UNIT_ASC'
  | 'UNIT_DESC'
  | 'JENIS_ASC'
  | 'HM_DESC'
  | 'HM_ASC'
  | 'ACTIVE_DESC';

interface HmCrossModuleEntry {
  hmValue: number;
  sourceCode: string;     // e.g., 'M4 Fuel', 'M5 P2H', 'M3 BD'
  sourceModule: string;   // e.g., 'Modul 4 - Distribusi Fuel'
  tanggal: string;        // Normalized YYYY-MM-DD (or '')
  jam: string;            // Normalized HH:mm (or '')
  sortTime: string;       // Effective HH:mm for intra-day sorting
  createdAt: string;
  updatedAt: string;
  refDetail?: string;
}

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
  latestMonitoringHm: HmCrossModuleEntry | null;
  hmHistory: HmCrossModuleEntry[]; // newest first
  latestMonthFuelHm: number | null;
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

function normalizeAlnumCn(raw?: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function normalizeDateYmd(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  // YYYY-MM-DD or ISO string
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }
  return '';
}

function normalizeTimeStr(jam?: string): string {
  if (!jam) return '';
  const cleaned = String(jam).trim().replace('.', ':');
  const match = cleaned.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return '';
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

function extractTimeFromIso(iso?: string): string {
  const s = String(iso || '').trim();
  if (!s) return '';
  const d = new Date(s);
  if (!Number.isNaN(d.getTime()) && s.includes('T')) {
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }
  return '';
}

function compareFuelRecordsChrono(a: FuelDistributionRecord, b: FuelDistributionRecord): number {
  const dateCmp = normalizeDateYmd(a.tanggal).localeCompare(normalizeDateYmd(b.tanggal));
  if (dateCmp !== 0) return dateCmp;
  const jamA = normalizeTimeStr(a.jam) || extractTimeFromIso(a.createdAt) || '00:00';
  const jamB = normalizeTimeStr(b.jam) || extractTimeFromIso(b.createdAt) || '00:00';
  const jamCmp = jamA.localeCompare(jamB);
  if (jamCmp !== 0) return jamCmp;
  const createdCmp = String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  if (createdCmp !== 0) return createdCmp;
  return String(a.updatedAt || '').localeCompare(String(b.updatedAt || ''));
}

function compareCrossModuleHmChrono(a: HmCrossModuleEntry, b: HmCrossModuleEntry): number {
  const dateCmp = a.tanggal.localeCompare(b.tanggal);
  if (dateCmp !== 0) return dateCmp;
  const timeCmp = a.sortTime.localeCompare(b.sortTime);
  if (timeCmp !== 0) return timeCmp;
  const createdCmp = a.createdAt.localeCompare(b.createdAt);
  if (createdCmp !== 0) return createdCmp;
  const updatedCmp = a.updatedAt.localeCompare(b.updatedAt);
  if (updatedCmp !== 0) return updatedCmp;
  return a.hmValue - b.hmValue;
}

function formatShortDate(ymd?: string): string {
  if (!ymd) return '-';
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  return `${parts[2]}/${parts[1]}/${parts[0].slice(2)}`;
}

function formatMonthLabel(monthStr: string): string {
  const [y, m] = monthStr.split('-').map(Number);
  if (!y || !m) return monthStr;
  return new Date(y, m - 1, 1).toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });
}

const SYNC_HM_COLLECTIONS = new Set([
  'units',
  'breakdowns',
  'p2h_records',
  'fuel_distributions',
  'oil_distributions',
  'grease_distributions',
  'fog_fuel_distributions',
  'fog_oil_distributions',
  'tyre_pressure_checks',
  'tyre_installs',
  'tyre_removes',
]);

export const HmKmMonitoringSubView: React.FC<HmKmMonitoringSubViewProps> = ({
  units,
  breakdowns: propBreakdowns,
  p2hRecords: propP2HRecords,
  currentUser,
}) => {
  const isDev = isDeveloper(currentUser);
  const canPrintPreview =
    isDev || canUserPrintPreviewModule(currentUser, 3) || canUserExportModule(currentUser, 3);

  const [fuelDistributions, setFuelDistributions] = useState<FuelDistributionRecord[]>(() =>
    getAllFuelDistributions()
  );
  const [oilDistributions, setOilDistributions] = useState<OilDistributionRecord[]>(() =>
    getAllOilDistributions()
  );
  const [greaseDistributions, setGreaseDistributions] = useState<GreaseDistributionRecord[]>(() =>
    getAllGreaseDistributionRecords()
  );
  const [fogFuelDistributions, setFogFuelDistributions] = useState<FogFuelDistributionRecord[]>(() =>
    getAllFogDistributions()
  );
  const [fogOilDistributions, setFogOilDistributions] = useState<FogOilDistributionRecord[]>(() =>
    getAllFogOilDistributions()
  );
  const [tyrePressureChecks, setTyrePressureChecks] = useState<TyrePressureCheckRecord[]>(() =>
    getAllTyrePressureChecks()
  );
  const [tyreInstalls, setTyreInstalls] = useState<TyreInstallRecord[]>(() =>
    getAllTyreInstalls()
  );
  const [tyreRemoves, setTyreRemoves] = useState<TyreRemoveRecord[]>(() =>
    getAllTyreRemoves()
  );
  const [localBreakdowns, setLocalBreakdowns] = useState<BreakdownRecord[]>(() =>
    getAllBreakdowns()
  );
  const [localP2HRecords, setLocalP2HRecords] = useState<P2HRecord[]>(() =>
    getAllP2HRecords()
  );

  // Filter & Sort Controls
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [filterJenis, setFilterJenis] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyActiveFuelUnits, setOnlyActiveFuelUnits] = useState(false);
  const [sortBy, setSortBy] = useState<SortByOption>('UNIT_ASC');

  // Detail History Modal
  const [selectedUnitForDetail, setSelectedUnitForDetail] = useState<UnitHmMatrixRow | null>(null);

  // Print Preview State
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [pdfPreviewData, setPdfPreviewData] = useState<{
    blobUrl: string;
    filename: string;
    download: () => void;
  } | null>(null);

  const refreshAllHmSources = useCallback(() => {
    setFuelDistributions(getAllFuelDistributions());
    setOilDistributions(getAllOilDistributions());
    setGreaseDistributions(getAllGreaseDistributionRecords());
    setFogFuelDistributions(getAllFogDistributions());
    setFogOilDistributions(getAllFogOilDistributions());
    setTyrePressureChecks(getAllTyrePressureChecks());
    setTyreInstalls(getAllTyreInstalls());
    setTyreRemoves(getAllTyreRemoves());
    setLocalBreakdowns(getAllBreakdowns());
    setLocalP2HRecords(getAllP2HRecords());
  }, []);

  useEffect(() => {
    refreshAllHmSources();
    const handleSync = (e: Event) => {
      const custom = e as CustomEvent<{ collection?: string; action?: string }>;
      if (
        !custom.detail?.collection ||
        custom.detail.action === 'pullAll' ||
        SYNC_HM_COLLECTIONS.has(custom.detail.collection)
      ) {
        refreshAllHmSources();
      }
    };
    window.addEventListener('bkwa-firestore-synced', handleSync);
    window.addEventListener('storage', refreshAllHmSources);
    return () => {
      window.removeEventListener('bkwa-firestore-synced', handleSync);
      window.removeEventListener('storage', refreshAllHmSources);
    };
  }, [refreshAllHmSources]);

  useEffect(() => {
    return () => {
      if (pdfPreviewData?.blobUrl) {
        URL.revokeObjectURL(pdfPreviewData.blobUrl);
      }
    };
  }, [pdfPreviewData]);

  // Gunakan prop terbaru bila tersedia (agar langsung reaktif saat user input di Modul 3 / Modul 5)
  const effectiveBreakdowns = propBreakdowns && propBreakdowns.length >= localBreakdowns.length ? propBreakdowns : localBreakdowns;
  const effectiveP2HRecords = propP2HRecords && propP2HRecords.length >= localP2HRecords.length ? propP2HRecords : localP2HRecords;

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

  // Agregasi:
  // 1) Kolom HM Monitoring = HM terakhir yg dicatat dari SEMUA modul (M1, M3 BD, M4 Fuel/Oli/Grease/FOG, M5 P2H, M7 Tyre)
  // 2) Kolom Tgl 01-31 = Pergerakan HM/KM harian dari Distribusi Fuel Modul 4 (pengisian paling akhir tiap hari)
  const { allRows, totalFuelEntriesInMonth, totalAllModuleHmRecords } = useMemo(() => {
    const monthPrefix = selectedMonth; // YYYY-MM

    // Map seluruh unit Modul 1 (exact upper CN & alphanumeric normalized CN)
    const uniqueUnitsMap = new Map<string, AssetUnit>();
    const alnumToUpperCn = new Map<string, string>();

    (units || []).forEach((u) => {
      const cn = getUnitCn(u);
      if (!cn) return;
      const upper = cn.toUpperCase();
      if (!uniqueUnitsMap.has(upper)) {
        uniqueUnitsMap.set(upper, u);
      }
      const alnum = normalizeAlnumCn(cn);
      if (alnum && !alnumToUpperCn.has(alnum)) {
        alnumToUpperCn.set(alnum, upper);
      }
    });

    const resolveUnitKey = (rawCn?: string): string | null => {
      const clean = String(rawCn || '').trim().toUpperCase();
      if (!clean) return null;
      if (uniqueUnitsMap.has(clean)) return clean;
      const alnum = normalizeAlnumCn(clean);
      if (alnum && alnumToUpperCn.has(alnum)) return alnumToUpperCn.get(alnum)!;
      return clean;
    };

    // Map HM records lintas semua modul per unit
    const allModuleHmByUnit = new Map<string, HmCrossModuleEntry[]>();
    let crossModuleCount = 0;

    const pushHmEntry = (
      rawCn: string | undefined,
      rawHm: unknown,
      meta: {
        sourceCode: string;
        sourceModule: string;
        tanggal?: string;
        jam?: string;
        createdAt?: string;
        updatedAt?: string;
        refDetail?: string;
      }
    ) => {
      const unitKey = resolveUnitKey(rawCn);
      if (!unitKey) return;
      const numHm = Number(rawHm);
      if (!Number.isFinite(numHm) || numHm <= 0) return;

      const tanggal = normalizeDateYmd(meta.tanggal) || normalizeDateYmd(meta.createdAt) || '';
      const explicitJam = normalizeTimeStr(meta.jam);
      const sortTime = explicitJam || extractTimeFromIso(meta.createdAt) || '00:00';

      if (!allModuleHmByUnit.has(unitKey)) allModuleHmByUnit.set(unitKey, []);
      allModuleHmByUnit.get(unitKey)!.push({
        hmValue: numHm,
        sourceCode: meta.sourceCode,
        sourceModule: meta.sourceModule,
        tanggal,
        jam: explicitJam || sortTime,
        sortTime,
        createdAt: String(meta.createdAt || ''),
        updatedAt: String(meta.updatedAt || ''),
        refDetail: meta.refDetail,
      });
      crossModuleCount++;
    };

    // 1. Modul 1: Registrasi Asset (hourMeter / hm / hmKm / currentHours)
    (units || []).forEach((u) => {
      const raw =
        (u as any).hourMeter ??
        (u as any).hm ??
        (u as any).hmKm ??
        (u as any).currentHours ??
        (u as any).lastHm;
      pushHmEntry(getUnitCn(u), raw, {
        sourceCode: 'M1 Asset',
        sourceModule: 'Modul 1 - Registrasi Asset',
        tanggal: u.terakhirDiperbarui || u.tanggalRegistrasi,
        createdAt: u.terakhirDiperbarui || u.tanggalRegistrasi,
        refDetail: `Master Unit (${u.status || '-'})`,
      });
    });

    // 2. Modul 3: Input Breakdown
    effectiveBreakdowns.forEach((b) => {
      pushHmEntry(b.noUnit, b.hm, {
        sourceCode: 'M3 BD',
        sourceModule: 'Modul 3 - Input Breakdown',
        tanggal: b.tanggal,
        jam: b.jamBreakdown,
        createdAt: b.createdAt,
        updatedAt: b.updatedAt,
        refDetail: `No. BD/MO: ${b.noNotifikasi || b.noMaintenanceOrder || '-'}`,
      });
    });

    // 3a. Modul 4: Distribusi Fuel (+ map harian untuk kolom 1-31)
    const fuelByUnit = new Map<string, FuelDistributionRecord[]>();
    let monthEntryCount = 0;

    fuelDistributions.forEach((rec) => {
      const unitKey = resolveUnitKey(rec.cnAlat);
      if (unitKey) {
        if (!fuelByUnit.has(unitKey)) fuelByUnit.set(unitKey, []);
        fuelByUnit.get(unitKey)!.push(rec);
        if (normalizeDateYmd(rec.tanggal).startsWith(monthPrefix)) {
          monthEntryCount++;
        }
      }
      pushHmEntry(rec.cnAlat, rec.hmPengisian ?? rec.hm, {
        sourceCode: 'M4 Fuel',
        sourceModule: 'Modul 4 - Distribusi Fuel',
        tanggal: rec.tanggal,
        jam: rec.jam,
        createdAt: rec.createdAt,
        updatedAt: rec.updatedAt,
        refDetail: `Bon: ${rec.noBon || '-'} · ${rec.qty || 0} Ltr`,
      });
    });

    // 3b. Modul 4: Distribusi Oli
    oilDistributions.forEach((rec) => {
      pushHmEntry(rec.noUnit, rec.hmUnit ?? (rec as any).hm, {
        sourceCode: 'M4 Oli',
        sourceModule: 'Modul 4 - Distribusi Oli',
        tanggal: rec.tanggal,
        jam: rec.jam,
        createdAt: rec.createdAt,
        updatedAt: rec.updatedAt,
        refDetail: `${rec.jenisOli || 'Oli'} · ${rec.qty || 0} ${rec.satuan || 'Ltr'}`,
      });
    });

    // 3c. Modul 4: Management Grease
    greaseDistributions.forEach((rec) => {
      pushHmEntry(rec.noUnit, rec.hmUnit, {
        sourceCode: 'M4 Grease',
        sourceModule: 'Modul 4 - Management Grease',
        tanggal: rec.tanggal,
        jam: rec.jam,
        createdAt: rec.createdAt,
        updatedAt: rec.updatedAt,
        refDetail: `${rec.namaGrease || 'Grease'} · ${rec.qty || 0} ${rec.satuan || 'Kg'}`,
      });
    });

    // 3d. Modul 4: Legacy FOG Fuel & Oli
    fogFuelDistributions.forEach((rec) => {
      pushHmEntry(rec.noUnit, rec.hmPengisian ?? (rec as any).hm, {
        sourceCode: 'M4 FOG Fuel',
        sourceModule: 'Modul 4 - FOG Fuel',
        tanggal: rec.tanggal,
        jam: rec.jamPengisian || rec.jam,
        createdAt: rec.createdAt,
        updatedAt: rec.updatedAt,
        refDetail: `Dok: ${rec.dokumenNumber || '-'} · ${rec.qty || 0} ${rec.satuan || 'Ltr'}`,
      });
    });

    fogOilDistributions.forEach((rec) => {
      pushHmEntry(rec.noUnit, rec.hmPengisian ?? (rec as any).hm, {
        sourceCode: 'M4 FOG Oli',
        sourceModule: 'Modul 4 - FOG Oli',
        tanggal: rec.tanggal,
        jam: rec.jamPengisian || rec.jam,
        createdAt: rec.createdAt,
        updatedAt: rec.updatedAt,
        refDetail: `Dok: ${rec.dokumenNumber || '-'} · ${rec.jenisBarang || 'Oli'}`,
      });
    });

    // 4. Modul 5: P2H
    effectiveP2HRecords.forEach((rec) => {
      pushHmEntry(rec.noUnit, rec.hmKm, {
        sourceCode: 'M5 P2H',
        sourceModule: 'Modul 5 - Input Form P2H',
        tanggal: rec.tanggal,
        jam: rec.jam,
        createdAt: rec.createdAt,
        updatedAt: rec.updatedAt,
        refDetail: `No. P2H: ${rec.noP2H || '-'} · Operator: ${rec.operatorName || '-'}`,
      });
    });

    // 5. Modul 7: Tyre Check Pressure, Install Tyre, Remove Tyre
    tyrePressureChecks.forEach((rec) => {
      pushHmEntry(rec.cnNew, rec.hmKm, {
        sourceCode: 'M7 Pressure',
        sourceModule: 'Modul 7 - Tyre Check Pressure',
        tanggal: rec.tanggal,
        createdAt: rec.createdAt,
        updatedAt: rec.updatedAt,
        refDetail: `Check Pressure (${rec.readings?.length || 0} ban)`,
      });
    });

    tyreInstalls.forEach((rec) => {
      pushHmEntry(rec.cnNew, rec.hmKm, {
        sourceCode: 'M7 Install',
        sourceModule: 'Modul 7 - Install Tyre',
        tanggal: rec.tanggal,
        createdAt: rec.createdAt,
        updatedAt: rec.updatedAt,
        refDetail: `Pasang ${rec.kodeTyre || '-'} (${rec.posisi || '-'})`,
      });
    });

    tyreRemoves.forEach((rec) => {
      pushHmEntry(rec.cnNew, rec.hmKm, {
        sourceCode: 'M7 Remove',
        sourceModule: 'Modul 7 - Remove Tyre',
        tanggal: rec.tanggal,
        createdAt: rec.createdAt,
        updatedAt: rec.updatedAt,
        refDetail: `Lepas ${rec.kodeTyre || '-'} (${rec.posisi || '-'})`,
      });
    });

    const rows: UnitHmMatrixRow[] = [];

    uniqueUnitsMap.forEach((u, upperCn) => {
      const cnNew = getUnitCn(u);
      const namaAlat = getUnitName(u);
      const jenis = String(u.jenis || '-').trim();
      const statusUnit = String(u.status || '-').trim();

      // Urutkan semua catatan HM lintas modul dari paling lama ke paling baru
      const unitHmChrono = [...(allModuleHmByUnit.get(upperCn) || [])].sort(compareCrossModuleHmChrono);
      const latestMonitoringHm =
        unitHmChrono.length > 0 ? unitHmChrono[unitHmChrono.length - 1] : null;
      const hmHistory = [...unitHmChrono].reverse();

      // Data harian tanggal 1-31 dari Distribusi Fuel Modul 4
      const unitFuelAll = [...(fuelByUnit.get(upperCn) || [])].sort(compareFuelRecordsChrono);
      const unitFuelMonth = unitFuelAll.filter((r) =>
        normalizeDateYmd(r.tanggal).startsWith(monthPrefix)
      );

      const dayLatestMap = new Map<number, FuelDistributionRecord>();
      unitFuelMonth.forEach((rec) => {
        const ymd = normalizeDateYmd(rec.tanggal);
        const dayNum = Number(ymd.split('-')[2]);
        if (dayNum >= 1 && dayNum <= 31) {
          dayLatestMap.set(dayNum, rec);
        }
      });

      let latestMonthFuelHm: number | null = null;
      let filledDaysCount = 0;

      const days: DayHmCell[] = Array.from({ length: 31 }, (_, idx) => {
        const dayNum = idx + 1;
        const dateStr = `${monthPrefix}-${String(dayNum).padStart(2, '0')}`;
        const rec = dayLatestMap.get(dayNum);

        if (!rec) {
          return { day: dayNum, dateStr, hmValue: null };
        }

        const hmVal = Number(rec.hmPengisian ?? rec.hm ?? 0);
        const validHm = Number.isFinite(hmVal) && hmVal > 0 ? hmVal : null;
        if (validHm !== null) {
          filledDaysCount++;
          latestMonthFuelHm = validHm;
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
        latestMonitoringHm,
        hmHistory,
        latestMonthFuelHm,
        filledDaysCount,
        totalEntriesInMonth: unitFuelMonth.length,
        days,
      });
    });

    return {
      allRows: rows,
      totalFuelEntriesInMonth: monthEntryCount,
      totalAllModuleHmRecords: crossModuleCount,
    };
  }, [
    units,
    selectedMonth,
    effectiveBreakdowns,
    effectiveP2HRecords,
    fuelDistributions,
    oilDistributions,
    greaseDistributions,
    fogFuelDistributions,
    fogOilDistributions,
    tyrePressureChecks,
    tyreInstalls,
    tyreRemoves,
  ]);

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
        const hA = a.latestMonitoringHm?.hmValue ?? -1;
        const hB = b.latestMonitoringHm?.hmValue ?? -1;
        if (hB !== hA) return hB - hA;
        return a.cnNew.localeCompare(b.cnNew);
      }
      if (sortBy === 'HM_ASC') {
        const hA = a.latestMonitoringHm?.hmValue ?? Number.MAX_SAFE_INTEGER;
        const hB = b.latestMonitoringHm?.hmValue ?? Number.MAX_SAFE_INTEGER;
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
    const unitsWithMonitoringHm = allRows.filter((r) => r.latestMonitoringHm !== null).length;
    const unitsWithFuelData = allRows.filter((r) => r.filledDaysCount > 0).length;
    const visibleUnitsWithData = filteredAndSortedRows.filter((r) => r.filledDaysCount > 0).length;
    return {
      totalUnits,
      unitsWithMonitoringHm,
      unitsWithFuelData,
      visibleUnitsWithData,
      totalFuelEntriesInMonth,
      totalAllModuleHmRecords,
    };
  }, [allRows, filteredAndSortedRows, totalFuelEntriesInMonth, totalAllModuleHmRecords]);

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
          r.latestMonitoringHm !== null
            ? r.latestMonitoringHm.hmValue.toLocaleString('id-ID')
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
              Kolom <strong className="text-amber-300">HM Monitoring</strong> otomatis mengambil HM terakhir dari seluruh modul (Modul 1 Asset, Modul 3 Breakdown, Modul 4 Fuel/Oli/Grease, Modul 5 P2H, Modul 7 Tyre). Kolom tanggal 1–31 menampilkan pergerakan harian dari Distribusi Fuel Modul 4.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={refreshAllHmSources}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 text-xs font-semibold transition whitespace-nowrap shrink-0"
              title="Muat ulang data HM dari seluruh modul"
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
            <div className="text-xs text-stone-400">Unit Tercatat HM (All Modul)</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
              {summaryStats.unitsWithMonitoringHm}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Total <span className="font-mono tabular-nums text-stone-300">{summaryStats.totalAllModuleHmRecords}</span> log HM lintas modul
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-stone-950/60 border border-stone-800">
            <div className="text-xs text-stone-400">Transaksi Fuel Bulan Ini</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-amber-400 mt-1">
              {summaryStats.totalFuelEntriesInMonth}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              {summaryStats.unitsWithFuelData} unit mengisi fuel bulan ini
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
                <option value="HM_DESC">HM Monitoring Tertinggi</option>
                <option value="HM_ASC">HM Monitoring Terendah</option>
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
            <span>Klik nilai pada kolom HM Monitoring untuk melihat riwayat HM dari seluruh modul</span>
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
                  <th className="sticky left-[270px] z-30 bg-stone-950 py-2.5 px-3 border-r border-stone-700 min-w-[128px] text-right whitespace-nowrap text-amber-300">
                    HM Monitoring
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
                {filteredAndSortedRows.map((row) => {
                  const hmLatest = row.latestMonitoringHm;
                  const hmTooltip = hmLatest
                    ? [
                        `HM Terakhir: ${hmLatest.hmValue.toLocaleString('id-ID')}`,
                        `Sumber: ${hmLatest.sourceModule}`,
                        `Tanggal: ${hmLatest.tanggal || '-'}${hmLatest.jam ? ` · Jam: ${hmLatest.jam}` : ''}`,
                        hmLatest.refDetail ? `Ket: ${hmLatest.refDetail}` : '',
                        `Klik untuk lihat riwayat (${row.hmHistory.length} catatan lintas modul)`,
                      ]
                        .filter(Boolean)
                        .join('\n')
                    : 'Belum ada data HM tercatat di modul manapun';

                  return (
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

                      <td
                        className="sticky left-[270px] z-10 bg-stone-950/95 py-2 px-3 border-r border-stone-700 text-right font-mono tabular-nums whitespace-nowrap"
                        title={hmTooltip}
                      >
                        {hmLatest ? (
                          <button
                            type="button"
                            onClick={() => setSelectedUnitForDetail(row)}
                            className="w-full text-right group cursor-pointer focus:outline-none"
                          >
                            <div className="font-bold text-amber-300 group-hover:text-amber-200 underline decoration-amber-500/40 underline-offset-2">
                              {hmLatest.hmValue.toLocaleString('id-ID')}
                            </div>
                            <div className="text-[10px] text-stone-400 font-sans truncate max-w-[112px] ml-auto">
                              {hmLatest.sourceCode} · {formatShortDate(hmLatest.tanggal)}
                            </div>
                          </button>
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
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Detail Riwayat HM Lintas Modul */}
      {selectedUnitForDetail && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-stone-900 border border-stone-700 rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-800 flex items-center justify-between gap-3 bg-stone-950/70">
              <div className="flex items-center gap-2.5">
                <History className="w-5 h-5 text-amber-400 shrink-0" />
                <div>
                  <h3 className="text-sm font-bold text-stone-100">
                    Riwayat HM Terakhir Lintas Modul — {selectedUnitForDetail.cnNew}
                  </h3>
                  <p className="text-[11px] text-stone-400">
                    {selectedUnitForDetail.namaAlat} · {selectedUnitForDetail.jenis} ({selectedUnitForDetail.hmHistory.length} catatan)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUnitForDetail(null)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-stone-800 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {selectedUnitForDetail.latestMonitoringHm && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] text-amber-300 font-semibold">
                      HM Monitoring Terakhir Digunakan
                    </div>
                    <div className="text-xs text-stone-300 mt-0.5">
                      {selectedUnitForDetail.latestMonitoringHm.sourceModule} · {selectedUnitForDetail.latestMonitoringHm.tanggal || '-'}{' '}
                      {selectedUnitForDetail.latestMonitoringHm.jam ? `(${selectedUnitForDetail.latestMonitoringHm.jam})` : ''}
                    </div>
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-amber-300">
                    {selectedUnitForDetail.latestMonitoringHm.hmValue.toLocaleString('id-ID')}
                  </div>
                </div>
              )}

              <div className="border border-stone-800 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-950 text-stone-400 border-b border-stone-800">
                    <tr>
                      <th className="py-2.5 px-3">Tanggal &amp; Jam</th>
                      <th className="py-2.5 px-3">Sumber Modul</th>
                      <th className="py-2.5 px-3 text-right">HM / KM</th>
                      <th className="py-2.5 px-3">Referensi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-800/70">
                    {selectedUnitForDetail.hmHistory.map((item, idx) => (
                      <tr key={`${item.sourceCode}-${item.tanggal}-${idx}`} className={idx === 0 ? 'bg-amber-500/5' : ''}>
                        <td className="py-2 px-3 font-mono text-stone-300 whitespace-nowrap">
                          {item.tanggal || '-'} {item.jam ? `· ${item.jam}` : ''}
                        </td>
                        <td className="py-2 px-3 text-stone-200 whitespace-nowrap">
                          {item.sourceModule}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-amber-300 whitespace-nowrap">
                          {item.hmValue.toLocaleString('id-ID')}
                        </td>
                        <td className="py-2 px-3 text-stone-400">
                          {item.refDetail || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Print Preview (PDF + Simpan JPG) */}
      <PdfPreviewModal
        isOpen={showPrintPreview}
        onClose={() => setShowPrintPreview(false)}
        title="Print Preview — Monitoring HM/KM Harian (Modul 3)"
        subtitle="PT BATU KALI WELANG AMPUH · HM Monitoring Lintas Modul + Distribusi Fuel Modul 4"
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
