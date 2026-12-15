import {
  AssetUnit,
  FuelDistributionRecord,
  OutFieldFuelRecord,
  OilDistributionRecord,
  GreaseDistributionRecord,
  FuelConsumptionStandardsMap,
} from '../types';
import {
  normalizeJenisUnitKey,
  resolveFuelConsumptionStandard,
} from './storage';

export type FogReportCategory = 'FUEL' | 'OIL' | 'GREASE';

export type FuelConsumptionEvalStatus =
  | 'WAJAR'
  | 'BOROS'
  | 'ANOMALY_HM'
  | 'NO_STANDARD'
  | 'NO_HM';

export interface FogFillIntervalEval {
  tanggal: string;
  jam: string;
  prevTanggal: string;
  prevHm: number;
  currHm: number;
  deltaHm: number;
  qty: number;
  ratio: number | null; // Ltr/HM (null jika deltaHm <= 0)
  isHmAnomaly: boolean; // deltaHm <= 0
  isOverStandard: boolean;
  sourceLabel: string;
}

export interface FogDailyCell {
  tanggal: string;
  totalQty: number;
  latestHm: number | null;
  minHm: number | null;
  maxHm: number | null;
  fillCount: number;
  sources: string[];
  variants: string[];
  intervals: FogFillIntervalEval[];
  hasHmAnomaly: boolean;
  hasOverStandard: boolean;
  maxRatioOnDay: number | null;
}

export interface FogConsumptionUnitRow {
  unitKey: string;
  noUnit: string;
  jenisUnit: string;
  modelUnit: string;
  namaAlat: string;
  unitSatuan: string; // 'Ltr' | 'Kg'
  dailyCells: Record<string, FogDailyCell>;
  totalQtyPeriod: number;
  fillCountPeriod: number;
  // Fuel Latest Interval Evaluation (HM terakhir - HM sebelumnya)
  lastFillDate: string | null;
  lastPrevFillDate: string | null;
  lastPrevHm: number | null;
  lastHm: number | null;
  lastDeltaHm: number | null;
  lastFillQty: number | null;
  actualConsumption: number | null; // Ltr/HM dari interval terakhir
  standardLimit: number | null; // Batas maksimal Ltr/HM (prioritas Model Unit, fallback Jenis Unit)
  standardSModeRange: string | null; // Range standar S-Mode (mis. "38-42")
  standardHModeRange: string | null; // Range standar H-Mode (mis. "44-48")
  standardSource: 'MODEL' | 'JENIS' | null;
  status: FuelConsumptionEvalStatus;
  periodBorosCount: number;
  periodAnomalyHmCount: number;
  maxPeriodRatio: number | null;
  // Oil & Grease summary helpers
  firstHmPeriod: number | null;
  lastHmPeriod: number | null;
  hmSpanPeriod: number | null;
  variantsUsed: string[];
}

export interface FogConsumptionMatrixResult {
  dateColumns: string[];
  isCompactDateMode: boolean; // true jika rentang > 62 hari sehingga hanya tanggal bertransaksi yg tampil
  rows: FogConsumptionUnitRow[];
  distinctJenisUnits: string[];
  distinctModelUnits: string[];
  distinctNoUnits: string[];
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
}

interface NormalizedFillEvent {
  id: string;
  unitRaw: string;
  tanggal: string;
  jam: string;
  tsMs: number;
  qty: number;
  hm: number;
  sourceLabel: string;
  variant?: string;
  jenisFallback?: string;
  namaFallback?: string;
  intervalEval?: FogFillIntervalEval;
}

function normalizeUnitStrict(cn?: string): string {
  return (cn || '').trim().toUpperCase().replace(/\s+/g, ' ');
}

function normalizeUnitCompact(cn?: string): string {
  return (cn || '').trim().toUpperCase().replace(/[\s\-_/]+/g, '');
}

function normalizeDateStr(tgl?: string, fallbackIso?: string): string {
  const raw = (tgl || '').trim();
  if (raw) {
    const d = raw.split('T')[0].trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
    // Handle DD/MM/YYYY or DD-MM-YYYY fallback just in case
    const m = d.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    return d;
  }
  if (fallbackIso) {
    return fallbackIso.split('T')[0].trim();
  }
  return '';
}

function computeEventTsMs(tanggal: string, jam?: string, createdAt?: string): number {
  const cleanJam = (jam || '').trim().slice(0, 5);
  if (tanggal && /^\d{2}:\d{2}$/.test(cleanJam)) {
    const ms = new Date(`${tanggal}T${cleanJam}:00`).getTime();
    if (!Number.isNaN(ms)) return ms;
  }
  if (tanggal) {
    const ms = new Date(`${tanggal}T00:00:00`).getTime();
    if (!Number.isNaN(ms)) return ms;
  }
  if (createdAt) {
    const ms = Date.parse(createdAt);
    if (!Number.isNaN(ms)) return ms;
  }
  return 0;
}

function enumerateDateRange(startDate: string, endDate: string, activeDates: string[]): { dates: string[]; isCompact: boolean } {
  if (startDate && endDate && startDate <= endDate) {
    const startMs = new Date(`${startDate}T00:00:00`).getTime();
    const endMs = new Date(`${endDate}T00:00:00`).getTime();
    const diffDays = Math.round((endMs - startMs) / 86400000) + 1;
    if (!Number.isNaN(diffDays) && diffDays > 0 && diffDays <= 62) {
      const dates: string[] = [];
      const cur = new Date(`${startDate}T00:00:00`);
      for (let i = 0; i < diffDays; i++) {
        const y = cur.getFullYear();
        const m = String(cur.getMonth() + 1).padStart(2, '0');
        const d = String(cur.getDate()).padStart(2, '0');
        dates.push(`${y}-${m}-${d}`);
        cur.setDate(cur.getDate() + 1);
      }
      return { dates, isCompact: false };
    }
  }

  // Fallback jika rentang > 62 hari atau kosong: hanya tanggal yang memiliki transaksi dalam rentang
  const sorted = Array.from(new Set(activeDates.filter(Boolean))).sort();
  return { dates: sorted, isCompact: true };
}

export function formatShortDateHeader(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [, m, d] = dateStr.split('-');
  return `${d}/${m}`;
}

export function formatConsumptionStatusLabel(status: FuelConsumptionEvalStatus): string {
  switch (status) {
    case 'WAJAR':
      return 'Wajar';
    case 'BOROS':
      return 'Boros';
    case 'ANOMALY_HM':
      return 'Anomali HM';
    case 'NO_STANDARD':
      return 'Standar Belum Diatur';
    case 'NO_HM':
    default:
      return 'Belum Ada Data HM';
  }
}

export interface ComputeFogConsumptionParams {
  category: FogReportCategory;
  units: AssetUnit[];
  fuelDistributions: FuelDistributionRecord[];
  outFieldFuelRecords: OutFieldFuelRecord[];
  oilDistributions: OilDistributionRecord[];
  greaseDistributions: GreaseDistributionRecord[];
  standards: FuelConsumptionStandardsMap;
  startDate: string;
  endDate: string;
  selectedJenis: string;
  selectedModel?: string;
  selectedUnit: string;
  searchQuery: string;
  onlyUnitsWithTransactions?: boolean;
  statusFilter?: 'ALL' | FuelConsumptionEvalStatus;
}

export function computeFogConsumptionMatrix({
  category,
  units,
  fuelDistributions,
  outFieldFuelRecords,
  oilDistributions,
  greaseDistributions,
  standards,
  startDate,
  endDate,
  selectedJenis,
  selectedModel = 'ALL',
  selectedUnit,
  searchQuery,
  onlyUnitsWithTransactions = false,
  statusFilter = 'ALL',
}: ComputeFogConsumptionParams): FogConsumptionMatrixResult {
  const unitSatuan = category === 'GREASE' ? 'Kg' : 'Ltr';

  // 1. Canonical Map dari Modul 1 Master Aset (1 baris unik per No Unit)
  const unitMetaMap = new Map<
    string,
    { noUnit: string; jenisUnit: string; modelUnit: string; namaAlat: string; compactKey: string }
  >();
  const compactToStrict = new Map<string, string>();

  units.forEach((u) => {
    const strict = normalizeUnitStrict(u.cnNew);
    if (!strict) return;
    const compact = normalizeUnitCompact(u.cnNew);
    if (!unitMetaMap.has(strict)) {
      const legacyModel = (u as unknown as { model?: string }).model;
      unitMetaMap.set(strict, {
        noUnit: (u.cnNew || '').trim(),
        jenisUnit: (u.jenis || 'Lainnya').trim() || 'Lainnya',
        modelUnit: (u.modelUnit || legacyModel || '').trim() || '-',
        namaAlat: (u.namaAlat || '-').trim() || '-',
        compactKey: compact,
      });
    }
    if (compact && !compactToStrict.has(compact)) {
      compactToStrict.set(compact, strict);
    }
  });

  // 2. Kumpulkan seluruh event sesuai mode aktif (FUEL | OIL | GREASE)
  const rawEvents: NormalizedFillEvent[] = [];

  if (category === 'FUEL') {
    fuelDistributions.forEach((r) => {
      const tanggal = normalizeDateStr(r.tanggal, r.createdAt);
      if (!tanggal) return;
      const hmVal = Number(r.hmPengisian ?? r.hm) || 0;
      const qtyVal = Number(r.qty) || 0;
      rawEvents.push({
        id: `FD-${r.id}`,
        unitRaw: r.cnAlat || '',
        tanggal,
        jam: (r.jam || '00:00').trim().slice(0, 5),
        tsMs: computeEventTsMs(tanggal, r.jam, r.createdAt),
        qty: qtyVal,
        hm: hmVal > 0 ? hmVal : 0,
        sourceLabel: 'FT Internal',
        jenisFallback: r.jenisAlat,
        namaFallback: r.namaAlat,
      });
    });

    outFieldFuelRecords.forEach((r) => {
      const tanggal = normalizeDateStr(r.tanggal, r.createdAt);
      if (!tanggal) return;
      const hmVal = Number(r.hmKm) || 0;
      const qtyVal = Number(r.jmlLtr) || 0;
      rawEvents.push({
        id: `OF-${r.id}`,
        unitRaw: r.cnNew || '',
        tanggal,
        jam: (r.jam || '00:00').trim().slice(0, 5),
        tsMs: computeEventTsMs(tanggal, r.jam, r.createdAt),
        qty: qtyVal,
        hm: hmVal > 0 ? hmVal : 0,
        sourceLabel: 'SPBU Luar',
        jenisFallback: r.jenisAlat,
        namaFallback: r.namaAlat,
      });
    });
  } else if (category === 'OIL') {
    oilDistributions.forEach((r) => {
      const tanggal = normalizeDateStr(r.tanggal, r.createdAt);
      if (!tanggal) return;
      const hmVal = Number(r.hmUnit) || 0;
      const qtyVal = Number(r.qty) || 0;
      rawEvents.push({
        id: `OD-${r.id}`,
        unitRaw: r.noUnit || '',
        tanggal,
        jam: (r.jam || '00:00').trim().slice(0, 5),
        tsMs: computeEventTsMs(tanggal, r.jam, r.createdAt),
        qty: qtyVal,
        hm: hmVal > 0 ? hmVal : 0,
        sourceLabel: 'Dist. Oli',
        variant: (r.jenisOli || '').trim(),
        namaFallback: r.namaAlat || r.namaUnit,
      });
    });
  } else {
    greaseDistributions.forEach((r) => {
      const tanggal = normalizeDateStr(r.tanggal, r.createdAt);
      if (!tanggal) return;
      const hmVal = Number(r.hmUnit) || 0;
      const qtyVal = Number(r.qty) || 0;
      rawEvents.push({
        id: `GD-${r.id}`,
        unitRaw: r.noUnit || '',
        tanggal,
        jam: (r.jam || '00:00').trim().slice(0, 5),
        tsMs: computeEventTsMs(tanggal, r.jam, r.createdAt),
        qty: qtyVal,
        hm: hmVal > 0 ? hmVal : 0,
        sourceLabel: 'Dist. Grease',
        variant: (r.namaGrease || '').trim(),
        namaFallback: r.namaAlat,
      });
    });
  }

  // 3. Petakan setiap transaksi ke baris unit kanonik (membuat entri tambahan jika unit belum di Modul 1)
  const eventsByUnit = new Map<string, NormalizedFillEvent[]>();

  rawEvents.forEach((ev) => {
    const strict = normalizeUnitStrict(ev.unitRaw);
    if (!strict) return;
    const compact = normalizeUnitCompact(ev.unitRaw);
    let resolvedKey = unitMetaMap.has(strict)
      ? strict
      : compactToStrict.get(compact) || strict;

    if (!unitMetaMap.has(resolvedKey)) {
      unitMetaMap.set(resolvedKey, {
        noUnit: ev.unitRaw.trim(),
        jenisUnit: (ev.jenisFallback || 'Unit Lainnya').trim() || 'Unit Lainnya',
        modelUnit: '-',
        namaAlat: (ev.namaFallback || '-').trim() || '-',
        compactKey: compact,
      });
      if (compact && !compactToStrict.has(compact)) {
        compactToStrict.set(compact, resolvedKey);
      }
    }

    // Batasi hingga endDate agar "pengisian terakhir" sesuai akhir periode filter
    if (endDate && ev.tanggal > endDate) return;

    const list = eventsByUnit.get(resolvedKey) || [];
    list.push(ev);
    eventsByUnit.set(resolvedKey, list);
  });

  // Kumpulkan daftar filter Jenis Unit, Model Unit & No Unit dari seluruh unit terdaftar
  const distinctJenisSet = new Set<string>();
  const distinctModelSet = new Set<string>();
  const distinctUnitSet = new Set<string>();
  unitMetaMap.forEach((meta) => {
    if (meta.jenisUnit) distinctJenisSet.add(meta.jenisUnit);
    if (meta.modelUnit && meta.modelUnit !== '-') distinctModelSet.add(meta.modelUnit);
    if (meta.noUnit) distinctUnitSet.add(meta.noUnit);
  });

  // 4. Evaluasi per unit & hitung interval beruntun (HM terakhir - HM sebelumnya)
  const allComputedRows: FogConsumptionUnitRow[] = [];
  const activeDatesInPeriod: string[] = [];

  unitMetaMap.forEach((meta, unitKey) => {
    const unitEvents = [...(eventsByUnit.get(unitKey) || [])].sort((a, b) => {
      if (a.tanggal !== b.tanggal) return a.tanggal.localeCompare(b.tanggal);
      if (a.jam !== b.jam) return a.jam.localeCompare(b.jam);
      if (a.tsMs !== b.tsMs) return a.tsMs - b.tsMs;
      return a.id.localeCompare(b.id);
    });

    const resolvedStd = resolveFuelConsumptionStandard(
      standards,
      meta.jenisUnit,
      meta.modelUnit !== '-' ? meta.modelUnit : undefined
    );
    const standardLimit = resolvedStd ? resolvedStd.maxLtrPerHm : null;
    const standardSModeRange = resolvedStd?.sModeRange || null;
    const standardHModeRange = resolvedStd?.hModeRange || null;
    const standardSource = resolvedStd ? resolvedStd.source : null;

    // Evaluasi berurutan setiap fill yang memiliki HM > 0 terhadap fill HM > 0 tepat sebelumnya
    let prevHmEvent: NormalizedFillEvent | null = null;
    unitEvents.forEach((ev) => {
      if (ev.hm > 0) {
        if (prevHmEvent) {
          const deltaHm = Number((ev.hm - prevHmEvent.hm).toFixed(2));
          const isHmAnomaly = deltaHm <= 0;
          const ratio = !isHmAnomaly ? Number((ev.qty / deltaHm).toFixed(2)) : null;
          const isOverStandard =
            category === 'FUEL' &&
            standardLimit !== null &&
            ratio !== null &&
            ratio > standardLimit;

          ev.intervalEval = {
            tanggal: ev.tanggal,
            jam: ev.jam,
            prevTanggal: prevHmEvent.tanggal,
            prevHm: prevHmEvent.hm,
            currHm: ev.hm,
            deltaHm,
            qty: ev.qty,
            ratio,
            isHmAnomaly,
            isOverStandard,
            sourceLabel: ev.sourceLabel,
          };
        }
        prevHmEvent = ev;
      }
    });

    // Saring event ke dalam periode [startDate, endDate]
    const periodEvents = unitEvents.filter((ev) => {
      if (startDate && ev.tanggal < startDate) return false;
      if (endDate && ev.tanggal > endDate) return false;
      return true;
    });

    // Kelompokkan per tanggal
    const dailyCells: Record<string, FogDailyCell> = {};
    let totalQtyPeriod = 0;
    const variantsSet = new Set<string>();
    const hmValuesInPeriod: number[] = [];
    let periodBorosCount = 0;
    let periodAnomalyHmCount = 0;
    let maxPeriodRatio: number | null = null;

    periodEvents.forEach((ev) => {
      activeDatesInPeriod.push(ev.tanggal);
      totalQtyPeriod += ev.qty;
      if (ev.variant) variantsSet.add(ev.variant);
      if (ev.hm > 0) hmValuesInPeriod.push(ev.hm);

      const existing = dailyCells[ev.tanggal] || {
        tanggal: ev.tanggal,
        totalQty: 0,
        latestHm: null,
        minHm: null,
        maxHm: null,
        fillCount: 0,
        sources: [],
        variants: [],
        intervals: [],
        hasHmAnomaly: false,
        hasOverStandard: false,
        maxRatioOnDay: null,
      };

      existing.totalQty = Number((existing.totalQty + ev.qty).toFixed(2));
      existing.fillCount += 1;
      if (ev.hm > 0) {
        existing.latestHm = ev.hm;
        existing.minHm = existing.minHm === null ? ev.hm : Math.min(existing.minHm, ev.hm);
        existing.maxHm = existing.maxHm === null ? ev.hm : Math.max(existing.maxHm, ev.hm);
      }
      if (!existing.sources.includes(ev.sourceLabel)) {
        existing.sources.push(ev.sourceLabel);
      }
      if (ev.variant && !existing.variants.includes(ev.variant)) {
        existing.variants.push(ev.variant);
      }
      if (ev.intervalEval) {
        existing.intervals.push(ev.intervalEval);
        if (ev.intervalEval.isHmAnomaly) {
          existing.hasHmAnomaly = true;
          periodAnomalyHmCount += 1;
        }
        if (ev.intervalEval.isOverStandard) {
          existing.hasOverStandard = true;
          periodBorosCount += 1;
        }
        if (ev.intervalEval.ratio !== null) {
          existing.maxRatioOnDay =
            existing.maxRatioOnDay === null
              ? ev.intervalEval.ratio
              : Math.max(existing.maxRatioOnDay, ev.intervalEval.ratio);
          maxPeriodRatio =
            maxPeriodRatio === null
              ? ev.intervalEval.ratio
              : Math.max(maxPeriodRatio, ev.intervalEval.ratio);
        }
      }

      dailyCells[ev.tanggal] = existing;
    });

    // Evaluasi interval TERAKHIR dalam periode (HM terakhir - HM pengisian sebelumnya)
    const periodHmEvents = periodEvents.filter((ev) => ev.hm > 0);
    const lastHmEv = periodHmEvents.length > 0 ? periodHmEvents[periodHmEvents.length - 1] : null;
    const lastInterval = lastHmEv?.intervalEval || null;

    let status: FuelConsumptionEvalStatus = 'NO_HM';
    if (lastHmEv && lastInterval) {
      if (lastInterval.isHmAnomaly) {
        status = 'ANOMALY_HM';
      } else if (lastInterval.ratio !== null) {
        if (standardLimit === null) {
          status = 'NO_STANDARD';
        } else if (lastInterval.ratio > standardLimit) {
          status = 'BOROS';
        } else {
          status = 'WAJAR';
        }
      }
    } else {
      status = 'NO_HM';
    }

    const firstHmPeriod = hmValuesInPeriod.length > 0 ? hmValuesInPeriod[0] : null;
    const lastHmPeriod = hmValuesInPeriod.length > 0 ? hmValuesInPeriod[hmValuesInPeriod.length - 1] : null;
    const hmSpanPeriod =
      hmValuesInPeriod.length >= 2 && firstHmPeriod !== null && lastHmPeriod !== null
        ? Number((lastHmPeriod - firstHmPeriod).toFixed(2))
        : null;

    allComputedRows.push({
      unitKey,
      noUnit: meta.noUnit,
      jenisUnit: meta.jenisUnit,
      modelUnit: meta.modelUnit,
      namaAlat: meta.namaAlat,
      unitSatuan,
      dailyCells,
      totalQtyPeriod: Number(totalQtyPeriod.toFixed(2)),
      fillCountPeriod: periodEvents.length,
      lastFillDate: lastHmEv?.tanggal || null,
      lastPrevFillDate: lastInterval?.prevTanggal || null,
      lastPrevHm: lastInterval ? lastInterval.prevHm : null,
      lastHm: lastHmEv ? lastHmEv.hm : null,
      lastDeltaHm: lastInterval ? lastInterval.deltaHm : null,
      lastFillQty: lastInterval ? lastInterval.qty : lastHmEv ? lastHmEv.qty : null,
      actualConsumption: lastInterval ? lastInterval.ratio : null,
      standardLimit,
      standardSModeRange,
      standardHModeRange,
      standardSource,
      status,
      periodBorosCount,
      periodAnomalyHmCount,
      maxPeriodRatio,
      firstHmPeriod,
      lastHmPeriod,
      hmSpanPeriod,
      variantsUsed: Array.from(variantsSet),
    });
  });

  // 5. Terapkan Filter UI (Jenis Unit, Model Unit, No Unit, Pencarian, Hanya Terisi, Status)
  const q = searchQuery.trim().toLowerCase();
  const filteredRows = allComputedRows
    .filter((row) => {
      if (selectedJenis !== 'ALL') {
        if (normalizeJenisUnitKey(row.jenisUnit) !== normalizeJenisUnitKey(selectedJenis)) {
          return false;
        }
      }
      if (selectedModel !== 'ALL') {
        if (normalizeJenisUnitKey(row.modelUnit) !== normalizeJenisUnitKey(selectedModel)) {
          return false;
        }
      }
      if (selectedUnit !== 'ALL') {
        if (normalizeUnitStrict(row.noUnit) !== normalizeUnitStrict(selectedUnit)) {
          return false;
        }
      }
      if (onlyUnitsWithTransactions && row.fillCountPeriod === 0) {
        return false;
      }
      if (statusFilter !== 'ALL' && category === 'FUEL') {
        if (row.status !== statusFilter) return false;
      }
      if (q) {
        const hay = `${row.noUnit} ${row.jenisUnit} ${row.modelUnit} ${row.namaAlat} ${row.variantsUsed.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const jCmp = a.jenisUnit.localeCompare(b.jenisUnit, 'id');
      if (jCmp !== 0) return jCmp;
      return a.noUnit.localeCompare(b.noUnit, 'id', { numeric: true });
    });

  // 6. Tentukan kolom tanggal
  const { dates: dateColumns, isCompact: isCompactDateMode } = enumerateDateRange(
    startDate,
    endDate,
    activeDatesInPeriod
  );

  // 7. Hitung KPI ringkasan berdasarkan baris terfilter
  const summary = filteredRows.reduce(
    (acc, r) => {
      acc.totalUnits += 1;
      if (r.fillCountPeriod > 0) acc.unitsWithActivity += 1;
      acc.totalQtyAll += r.totalQtyPeriod;
      if (r.status === 'WAJAR') acc.wajarCount += 1;
      else if (r.status === 'BOROS') acc.borosCount += 1;
      else if (r.status === 'ANOMALY_HM') acc.anomalyHmCount += 1;
      else if (r.status === 'NO_STANDARD') acc.noStandardCount += 1;
      else acc.noHmCount += 1;
      return acc;
    },
    {
      totalUnits: 0,
      unitsWithActivity: 0,
      totalQtyAll: 0,
      wajarCount: 0,
      borosCount: 0,
      anomalyHmCount: 0,
      noHmCount: 0,
      noStandardCount: 0,
    }
  );
  summary.totalQtyAll = Number(summary.totalQtyAll.toFixed(2));

  return {
    dateColumns,
    isCompactDateMode,
    rows: filteredRows,
    distinctJenisUnits: Array.from(distinctJenisSet).sort((a, b) => a.localeCompare(b, 'id')),
    distinctModelUnits: Array.from(distinctModelSet).sort((a, b) => a.localeCompare(b, 'id')),
    distinctNoUnits: Array.from(distinctUnitSet).sort((a, b) => a.localeCompare(b, 'id', { numeric: true })),
    summary,
  };
}
