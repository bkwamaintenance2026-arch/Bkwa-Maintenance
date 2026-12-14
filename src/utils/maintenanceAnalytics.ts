import {
  AssetUnit,
  BreakdownRecord,
  BreakdownUpdateEntry,
  HolidayCalendarConfig,
  HolidayDateItem,
} from '../types';
import {
  getEffectiveHolidaysForYear,
  normalizeDateToYmd,
  parseYmdLocal,
  toYmdLocal,
} from './holidayAndPerformance';

export type PeriodQuickMode = 'MONTHLY' | 'QUARTERLY' | 'YEARLY' | 'CUSTOM' | 'ALL';
export type StatusFilterOption = 'ALL' | 'READY' | 'BREAKDOWN';

export interface MaintenanceFilterParams {
  periodMode: PeriodQuickMode;
  selectedYear: number;
  selectedMonth: number; // 1..12
  selectedQuarter: 1 | 2 | 3 | 4;
  customStartDate: string; // YYYY-MM-DD
  customEndDate: string; // YYYY-MM-DD
  filterStatus: StatusFilterOption;
  filterJenis: string; // 'ALL' or jenis string
  filterNoUnit: string; // 'ALL' or cnNew
}

export interface BreakdownWithComputed extends BreakdownRecord {
  effectiveStatus: string;
  isReadyEquivalent: boolean;
  isLimitOperasi: boolean;
  periodBreakdownHours: number;
  resolvedEndYmd: string;
}

export interface UnitPaItem {
  cn: string;
  nama: string;
  jenis: string;
  statusEfektif: 'READY' | 'BREAKDOWN';
  isLimitOperasi: boolean;
  isBreakdownNow: boolean;
  breakdownCount: number;
  workingHours: number;
  operatingHours: number;
  downtimeHours: number;
  pa: string;
  paNum: number;
  records: BreakdownWithComputed[];
}

export interface BottleneckUpdateRecordRef {
  breakdownId: string;
  noNotifikasi: string;
  tanggal: string;
  updateDate: string;
  noUnit: string;
  namaAlat: string;
  jenis: string;
  progress: string;
  statusUnitEfektif: string;
  detailKerusakan: string;
  updatedBy: string;
  createdAt: string;
  periodBreakdownHours: number;
}

export interface BottleneckProgressItem {
  progress: string;
  count: number;
  percentage: string;
  barPercent: number;
  entries: BottleneckUpdateRecordRef[];
}

export interface ParetoComponentItem {
  component: string;
  count: number;
  percentage: string;
  totalHours: number;
  records: BreakdownWithComputed[];
}

export interface JenisBreakdownItem {
  jenis: string;
  count: number;
  totalHours: number;
  barPercent: number;
  records: BreakdownWithComputed[];
}

export interface NoUnitBreakdownItem {
  noUnit: string;
  namaAlat: string;
  jenis: string;
  count: number;
  totalHours: number;
  barPercent: number;
  records: BreakdownWithComputed[];
}

export interface MaintenanceAnalyticsResult {
  periodLabel: string;
  periodStartYmd: string;
  periodEndYmd: string;
  workingDaysCount: number;
  holidayWeekdaysCount: number;
  holidaysInPeriod: HolidayDateItem[];
  hoursPerUnitInPeriod: number;
  filteredUnitsCount: number;
  readyUnitsCount: number;
  limitOperasiUnitsCount: number;
  breakdownUnitsCount: number;
  totalWorkingHours: number;
  totalBreakdownHours: number;
  totalOperatingHours: number;
  paPercentage: string;
  paNum: number;
  uniqueNotifCount: number;
  mtbfHours: number;
  mttrOperatingPct: string;
  mttrBreakdownPct: string;
  mttrAvgRepairHours: number;
  filteredBreakdowns: BreakdownWithComputed[];
  unitPaListAll: UnitPaItem[];
  top10UnitPa: UnitPaItem[];
  top10ParetoComponent: ParetoComponentItem[];
  top10BottleneckProgress: BottleneckProgressItem[];
  totalBottleneckEntries: number;
  top10RusakByJenis: JenisBreakdownItem[];
  top10RusakByNoUnit: NoUnitBreakdownItem[];
}

export function getLatestUpdateEntry(b: BreakdownRecord): BreakdownUpdateEntry | null {
  const updates = b.riwayatUpdate;
  if (!updates || updates.length === 0) return null;
  if (updates.length === 1) return updates[0];
  return [...updates].sort((x, y) => {
    const tx = x.createdAt || `${x.startJob || x.tanggal || ''} ${x.jamStart || '00:00'}`;
    const ty = y.createdAt || `${y.startJob || y.tanggal || ''} ${y.jamStart || '00:00'}`;
    return ty.localeCompare(tx);
  })[0];
}

export function getEffectiveBreakdownStatus(b: BreakdownRecord): string {
  const latest = getLatestUpdateEntry(b);
  const raw = latest?.statusUnit || b.statusUnit || 'BREAKDOWN';
  return String(raw).toUpperCase().trim();
}

export function isStatusReadyEquivalent(status: string): boolean {
  const normalized = String(status || '').toUpperCase().trim();
  return normalized === 'READY' || normalized === 'LIMIT OPERASI';
}

export function isStatusPlanning(status: string): boolean {
  return String(status || '').toUpperCase().trim() === 'PLANNING';
}

/**
 * Untuk record BACKLOG yang dieksekusi, tanggal mulai breakdown adalah saat eksekusi dimulai
 * (executionStartDate), BUKAN tanggal temuan Backlog (tanggal).
 */
export function getEffectiveBreakdownStartYmd(b: BreakdownRecord): string {
  if (b.executionStartDate) {
    return normalizeDateToYmd(b.executionStartDate) || normalizeDateToYmd(b.tanggal || b.startJob);
  }
  const isBacklog = (b.breakdownType || '').toUpperCase().trim() === 'BACKLOG';
  if (isBacklog && b.riwayatUpdate && b.riwayatUpdate.length > 0) {
    const firstExec = [...b.riwayatUpdate]
      .sort((a, z) => (a.createdAt || a.startJob || a.tanggal || '').localeCompare(z.createdAt || z.startJob || z.tanggal || ''))
      .find((u) => !isStatusPlanning(u.statusUnit || ''));
    if (firstExec) {
      return normalizeDateToYmd(firstExec.startJob || firstExec.tanggal) || normalizeDateToYmd(b.tanggal || b.startJob);
    }
  }
  return normalizeDateToYmd(b.tanggal || b.startJob);
}

export function getEffectiveBreakdownStartTime(b: BreakdownRecord): string {
  if (b.executionStartTime) return b.executionStartTime;
  const isBacklog = (b.breakdownType || '').toUpperCase().trim() === 'BACKLOG';
  if (isBacklog && b.riwayatUpdate && b.riwayatUpdate.length > 0) {
    const firstExec = [...b.riwayatUpdate]
      .sort((a, z) => (a.createdAt || a.startJob || a.tanggal || '').localeCompare(z.createdAt || z.startJob || z.tanggal || ''))
      .find((u) => !isStatusPlanning(u.statusUnit || ''));
    if (firstExec?.jamStart) return firstExec.jamStart;
  }
  return b.jamBreakdown || b.jamStart || '07:00';
}

function parseDateTimeMs(ymd: string, timeStr?: string, fallbackHour = 7): number | null {
  const d = parseYmdLocal(ymd);
  if (!d) return null;
  let hh = fallbackHour;
  let mm = 0;
  if (timeStr && timeStr.includes(':')) {
    const [hStr, mStr] = timeStr.split(':');
    const ph = parseInt(hStr, 10);
    const pm = parseInt(mStr, 10);
    if (!isNaN(ph)) hh = Math.min(23, Math.max(0, ph));
    if (!isNaN(pm)) mm = Math.min(59, Math.max(0, pm));
  }
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm, 0, 0).getTime();
}

export function resolvePeriodRange(
  params: MaintenanceFilterParams,
  allBreakdowns: BreakdownRecord[],
  now: Date = new Date()
): { startYmd: string; endYmd: string; label: string } {
  const { periodMode, selectedYear, selectedMonth, selectedQuarter, customStartDate, customEndDate } = params;
  const monthNames = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];

  if (periodMode === 'MONTHLY') {
    const start = new Date(selectedYear, selectedMonth - 1, 1);
    const end = new Date(selectedYear, selectedMonth, 0);
    return {
      startYmd: toYmdLocal(start),
      endYmd: toYmdLocal(end),
      label: `Bulanan: ${monthNames[selectedMonth - 1]} ${selectedYear}`,
    };
  }

  if (periodMode === 'QUARTERLY') {
    const startMonth = (selectedQuarter - 1) * 3;
    const start = new Date(selectedYear, startMonth, 1);
    const end = new Date(selectedYear, startMonth + 3, 0);
    return {
      startYmd: toYmdLocal(start),
      endYmd: toYmdLocal(end),
      label: `Kuartal: Q${selectedQuarter} ${selectedYear}`,
    };
  }

  if (periodMode === 'YEARLY') {
    return {
      startYmd: `${selectedYear}-01-01`,
      endYmd: `${selectedYear}-12-31`,
      label: `Tahunan: Tahun ${selectedYear}`,
    };
  }

  if (periodMode === 'CUSTOM') {
    const startClean = normalizeDateToYmd(customStartDate) || toYmdLocal(new Date(now.getFullYear(), now.getMonth(), 1));
    const endClean = normalizeDateToYmd(customEndDate) || toYmdLocal(now);
    const orderedStart = startClean <= endClean ? startClean : endClean;
    const orderedEnd = startClean <= endClean ? endClean : startClean;
    return {
      startYmd: orderedStart,
      endYmd: orderedEnd,
      label: `Rentang Tanggal: ${orderedStart} s/d ${orderedEnd}`,
    };
  }

  // ALL mode: span from earliest breakdown in data (or start of current year) through today
  let minYmd = `${now.getFullYear()}-01-01`;
  let maxYmd = toYmdLocal(now);
  allBreakdowns.forEach((b) => {
    if (isStatusPlanning(getEffectiveBreakdownStatus(b))) return;
    const d = getEffectiveBreakdownStartYmd(b);
    if (d) {
      if (d < minYmd) minYmd = d;
      if (d > maxYmd) maxYmd = d;
    }
  });
  return {
    startYmd: minYmd,
    endYmd: maxYmd,
    label: `Semua Periode (${minYmd} s/d ${maxYmd})`,
  };
}

export function countWorkingDaysInRangeMultiYear(
  startYmd: string,
  endYmd: string,
  holidayConfig: HolidayCalendarConfig
): {
  workingDaysCount: number;
  holidayWeekdaysCount: number;
  holidaysInPeriod: HolidayDateItem[];
  holidayDateSet: Set<string>;
} {
  const startDate = parseYmdLocal(startYmd);
  const endDate = parseYmdLocal(endYmd);
  if (!startDate || !endDate || startDate > endDate) {
    return {
      workingDaysCount: 0,
      holidayWeekdaysCount: 0,
      holidaysInPeriod: [],
      holidayDateSet: new Set<string>(),
    };
  }

  const holidayDateSet = new Set<string>();
  const holidaysInPeriod: HolidayDateItem[] = [];
  for (let y = startDate.getFullYear(); y <= endDate.getFullYear(); y++) {
    const items = getEffectiveHolidaysForYear(y, holidayConfig);
    items.forEach((h) => {
      if (h.date >= startYmd && h.date <= endYmd && !holidayDateSet.has(h.date)) {
        holidayDateSet.add(h.date);
        holidaysInPeriod.push(h);
      }
    });
  }
  holidaysInPeriod.sort((a, b) => a.date.localeCompare(b.date));

  let workingDaysCount = 0;
  let holidayWeekdaysCount = 0;
  const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
  const endTs = endDate.getTime();

  while (cursor.getTime() <= endTs) {
    const dow = cursor.getDay(); // 0=Sun, 1..5=Mon..Fri, 6=Sat
    const ymd = toYmdLocal(cursor);
    if (dow >= 1 && dow <= 5) {
      if (holidayDateSet.has(ymd)) {
        holidayWeekdaysCount++;
      } else {
        workingDaysCount++;
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return { workingDaysCount, holidayWeekdaysCount, holidaysInPeriod, holidayDateSet };
}

function getRecordResolvedEndYmd(b: BreakdownRecord, effectiveStatus: string, now: Date): string {
  const isReady = isStatusReadyEquivalent(effectiveStatus);
  if (!isReady) {
    return toYmdLocal(now);
  }
  const latest = getLatestUpdateEntry(b);
  const candidate =
    normalizeDateToYmd(b.endDate) ||
    normalizeDateToYmd(latest?.endDate) ||
    normalizeDateToYmd(latest?.finishJob) ||
    normalizeDateToYmd(b.completedAt) ||
    normalizeDateToYmd(latest?.createdAt) ||
    normalizeDateToYmd(b.tanggal);
  return candidate || toYmdLocal(now);
}

/**
 * Hitung jam breakdown efektif berdasarkan kalender kerja Senin–Jumat (8 jam/hari, libur tanggal merah)
 * yang beririsan dengan periode filter [periodStartYmd, periodEndYmd].
 */
function computeWorkingBreakdownHoursInPeriod(
  b: BreakdownRecord,
  effectiveStatus: string,
  periodStartYmd: string,
  periodEndYmd: string,
  holidayDateSet: Set<string>,
  now: Date
): { hours: number; resolvedEndYmd: string } {
  const bdStartYmd = getEffectiveBreakdownStartYmd(b);
  const resolvedEndYmd = getRecordResolvedEndYmd(b, effectiveStatus, now);
  if (!bdStartYmd || isStatusPlanning(effectiveStatus)) {
    return { hours: 0, resolvedEndYmd };
  }

  const effectiveStartYmd = bdStartYmd > periodStartYmd ? bdStartYmd : periodStartYmd;
  const maxAllowedEnd = !isStatusReadyEquivalent(effectiveStatus) && toYmdLocal(now) < periodEndYmd
    ? toYmdLocal(now)
    : periodEndYmd;
  const effectiveEndYmd = resolvedEndYmd < maxAllowedEnd ? resolvedEndYmd : maxAllowedEnd;

  if (effectiveStartYmd > effectiveEndYmd) {
    return { hours: 0, resolvedEndYmd };
  }

  const startDate = parseYmdLocal(effectiveStartYmd);
  const endDate = parseYmdLocal(effectiveEndYmd);
  if (!startDate || !endDate) {
    return { hours: 0, resolvedEndYmd };
  }

  // Hitung jumlah hari kerja dalam irisan breakdown vs periode
  let overlapWorkingDays = 0;
  const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
  const endTs = endDate.getTime();
  while (cursor.getTime() <= endTs) {
    const dow = cursor.getDay();
    const ymd = toYmdLocal(cursor);
    if (dow >= 1 && dow <= 5 && !holidayDateSet.has(ymd)) {
      overlapWorkingDays++;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  if (overlapWorkingDays === 0) {
    return { hours: 0, resolvedEndYmd };
  }

  // Kasus 1 hari kerja yang sama (misal perbaikan selesai di hari yang sama)
  if (bdStartYmd === resolvedEndYmd && overlapWorkingDays === 1) {
    if (b.downtimeHours && b.downtimeHours > 0) {
      return { hours: Math.min(8, Number(b.downtimeHours)), resolvedEndYmd };
    }
    const latest = getLatestUpdateEntry(b);
    const startMs = parseDateTimeMs(bdStartYmd, getEffectiveBreakdownStartTime(b), 7);
    const endTimeStr = latest?.jamFinish || b.jamFinish || '';
    const endMs = endTimeStr
      ? parseDateTimeMs(resolvedEndYmd, endTimeStr, 16)
      : b.completedAt
      ? new Date(b.completedAt).getTime()
      : now.getTime();

    if (startMs !== null && endMs !== null && !isNaN(endMs)) {
      const diffHrs = Math.max(0.5, (endMs - startMs) / (1000 * 60 * 60));
      return { hours: Number(Math.min(8, diffHrs).toFixed(1)), resolvedEndYmd };
    }
    return { hours: 8, resolvedEndYmd };
  }

  // Kasus multi-hari: maksimal 8 jam per hari kerja Senin-Jumat non-libur
  const maxPossibleWorkingHours = overlapWorkingDays * 8;
  if (
    b.downtimeHours &&
    b.downtimeHours > 0 &&
    bdStartYmd >= periodStartYmd &&
    resolvedEndYmd <= periodEndYmd
  ) {
    return {
      hours: Number(Math.min(maxPossibleWorkingHours, b.downtimeHours).toFixed(1)),
      resolvedEndYmd,
    };
  }

  return { hours: maxPossibleWorkingHours, resolvedEndYmd };
}

export function computeMaintenanceAnalytics({
  breakdowns,
  units,
  filters,
  holidayConfig,
  now = new Date(),
}: {
  breakdowns: BreakdownRecord[];
  units: AssetUnit[];
  filters: MaintenanceFilterParams;
  holidayConfig: HolidayCalendarConfig;
  now?: Date;
}): MaintenanceAnalyticsResult {
  const { startYmd: periodStartYmd, endYmd: periodEndYmd, label: periodLabel } = resolvePeriodRange(
    filters,
    breakdowns,
    now
  );

  const {
    workingDaysCount,
    holidayWeekdaysCount,
    holidaysInPeriod,
    holidayDateSet,
  } = countWorkingDaysInRangeMultiYear(periodStartYmd, periodEndYmd, holidayConfig);

  const hoursPerUnitInPeriod = workingDaysCount * 8;

  // Map status terkini setiap unit (dari seluruh breakdown unit tersebut)
  // Aturan: LIMIT OPERASI dimasukkan ke dalam Unit READY
  const unitStatusMap = new Map<
    string,
    { statusEfektif: 'READY' | 'BREAKDOWN'; isLimitOperasi: boolean }
  >();

  units.forEach((u) => {
    const cnKey = u.cnNew.toLowerCase().trim();
    const related = breakdowns.filter(
      (b) => (b.noUnit || '').toLowerCase().trim() === cnKey
    );
    let hasActiveBd = false;
    let hasLimitOps = false;
    related.forEach((b) => {
      const eff = getEffectiveBreakdownStatus(b);
      if (eff === 'PLANNING') return;
      if (eff === 'BREAKDOWN') hasActiveBd = true;
      else if (eff === 'LIMIT OPERASI') hasLimitOps = true;
    });
    unitStatusMap.set(cnKey, {
      statusEfektif: hasActiveBd ? 'BREAKDOWN' : 'READY',
      isLimitOperasi: !hasActiveBd && hasLimitOps,
    });
  });

  // Filter Unit sesuai Jenis, No Unit, dan Status (Ready + Limit Operasi vs Breakdown)
  const filteredUnits = units.filter((u) => {
    if (filters.filterJenis !== 'ALL' && (u.jenis || '').trim() !== filters.filterJenis) {
      return false;
    }
    if (filters.filterNoUnit !== 'ALL' && (u.cnNew || '').trim() !== filters.filterNoUnit) {
      return false;
    }
    const stInfo = unitStatusMap.get(u.cnNew.toLowerCase().trim());
    const st = stInfo?.statusEfektif || 'READY';
    if (filters.filterStatus === 'READY' && st !== 'READY') return false;
    if (filters.filterStatus === 'BREAKDOWN' && st !== 'BREAKDOWN') return false;
    return true;
  });

  let readyUnitsCount = 0;
  let limitOperasiUnitsCount = 0;
  let breakdownUnitsCount = 0;
  filteredUnits.forEach((u) => {
    const info = unitStatusMap.get(u.cnNew.toLowerCase().trim());
    if (info?.statusEfektif === 'BREAKDOWN') {
      breakdownUnitsCount++;
    } else {
      readyUnitsCount++;
      if (info?.isLimitOperasi) limitOperasiUnitsCount++;
    }
  });

  // Build map jenis per CN unit untuk fallback jika record breakdown belum punya jenis
  const unitJenisMap = new Map<string, string>();
  units.forEach((u) => unitJenisMap.set(u.cnNew.toLowerCase().trim(), u.jenis || 'Lainnya'));

  // Filter Breakdown Records sesuai 4 dimensi: Periode, Jenis, No Unit, Status
  const filteredBreakdowns: BreakdownWithComputed[] = [];
  breakdowns.forEach((b) => {
    const effectiveStatus = getEffectiveBreakdownStatus(b);
    // Record berstatus PLANNING (Backlog belum dieksekusi) TIDAK dihitung ke Breakdown/Downtime/PA
    if (isStatusPlanning(effectiveStatus)) {
      return;
    }

    const bdDate = getEffectiveBreakdownStartYmd(b);
    const isReadyEquivalent = isStatusReadyEquivalent(effectiveStatus);
    const isLimitOperasi = effectiveStatus === 'LIMIT OPERASI';
    const resolvedEndYmd = getRecordResolvedEndYmd(b, effectiveStatus, now);

    // Filter Jenis
    const resolvedJenis = (b.jenis || unitJenisMap.get((b.noUnit || '').toLowerCase().trim()) || 'Lainnya').trim();
    if (filters.filterJenis !== 'ALL' && resolvedJenis !== filters.filterJenis) {
      return;
    }

    // Filter No Unit
    if (filters.filterNoUnit !== 'ALL' && (b.noUnit || '').trim() !== filters.filterNoUnit) {
      return;
    }

    // Filter Status (Limit Operasi masuk Ready)
    if (filters.filterStatus === 'READY' && !isReadyEquivalent) return;
    if (filters.filterStatus === 'BREAKDOWN' && isReadyEquivalent) return;

    // Filter Periode: beririsan dengan [periodStartYmd, periodEndYmd]
    if (bdDate) {
      const overlaps =
        bdDate <= periodEndYmd &&
        (resolvedEndYmd >= periodStartYmd || !isReadyEquivalent);
      if (!overlaps) return;
    }

    const { hours: periodBreakdownHours } = computeWorkingBreakdownHoursInPeriod(
      b,
      effectiveStatus,
      periodStartYmd,
      periodEndYmd,
      holidayDateSet,
      now
    );

    filteredBreakdowns.push({
      ...b,
      jenis: resolvedJenis,
      effectiveStatus,
      isReadyEquivalent,
      isLimitOperasi,
      periodBreakdownHours,
      resolvedEndYmd,
    });
  });

  // Sort filtered breakdowns newest first
  filteredBreakdowns.sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));

  // PA per Unit
  const unitPaListAll: UnitPaItem[] = filteredUnits.map((u) => {
    const cnKey = u.cnNew.toLowerCase().trim();
    const unitBds = filteredBreakdowns.filter(
      (b) => (b.noUnit || '').toLowerCase().trim() === cnKey
    );
    const rawSum = unitBds.reduce((acc, r) => acc + r.periodBreakdownHours, 0);
    const downtimeHours = Number(Math.min(hoursPerUnitInPeriod, rawSum).toFixed(1));
    const operatingHours = Number(Math.max(0, hoursPerUnitInPeriod - downtimeHours).toFixed(1));
    const paNum =
      hoursPerUnitInPeriod > 0
        ? Math.min(100, Math.max(0, ((hoursPerUnitInPeriod - downtimeHours) / hoursPerUnitInPeriod) * 100))
        : 100;
    const stInfo = unitStatusMap.get(cnKey);

    return {
      cn: u.cnNew,
      nama: u.namaAlat,
      jenis: u.jenis,
      statusEfektif: stInfo?.statusEfektif || 'READY',
      isLimitOperasi: stInfo?.isLimitOperasi || false,
      isBreakdownNow: stInfo?.statusEfektif === 'BREAKDOWN',
      breakdownCount: unitBds.length,
      workingHours: hoursPerUnitInPeriod,
      operatingHours,
      downtimeHours,
      pa: paNum.toFixed(1),
      paNum,
      records: unitBds,
    };
  });

  // Top 10 Unit PA (urut PA terendah / jam breakdown terbanyak)
  const top10UnitPa = [...unitPaListAll]
    .sort((a, b) => {
      if (a.paNum !== b.paNum) return a.paNum - b.paNum;
      if (b.downtimeHours !== a.downtimeHours) return b.downtimeHours - a.downtimeHours;
      return b.breakdownCount - a.breakdownCount;
    })
    .slice(0, 10);

  // KPI Fleet Totals
  const totalWorkingHours = filteredUnits.length * hoursPerUnitInPeriod;
  const totalBreakdownHours = Number(
    unitPaListAll.reduce((acc, u) => acc + u.downtimeHours, 0).toFixed(1)
  );
  const totalOperatingHours = Number(Math.max(0, totalWorkingHours - totalBreakdownHours).toFixed(1));
  const paNum =
    totalWorkingHours > 0
      ? Math.min(100, Math.max(0, ((totalWorkingHours - totalBreakdownHours) / totalWorkingHours) * 100))
      : 100;
  const paPercentage = paNum.toFixed(1);

  // Jumlah No Notifikasi unik pada periode & filter
  const notifSet = new Set<string>();
  filteredBreakdowns.forEach((b) => {
    notifSet.add(b.noNotifikasi || b.id);
  });
  const uniqueNotifCount = notifSet.size;

  // MTBF = Jam Operasi / Jumlah No Notif
  const mtbfHours =
    uniqueNotifCount > 0
      ? Number((totalOperatingHours / uniqueNotifCount).toFixed(1))
      : totalOperatingHours;

  // MTTR: Prosentase Jam Beroperasi vs Total Jam Breakdown & rata-rata jam perbaikan
  const mttrOperatingPct =
    totalWorkingHours > 0
      ? ((totalOperatingHours / totalWorkingHours) * 100).toFixed(1)
      : '100.0';
  const mttrBreakdownPct =
    totalWorkingHours > 0
      ? ((totalBreakdownHours / totalWorkingHours) * 100).toFixed(1)
      : '0.0';
  const mttrAvgRepairHours =
    uniqueNotifCount > 0
      ? Number((totalBreakdownHours / uniqueNotifCount).toFixed(1))
      : 0;

  // Top 10 Pareto Component
  const compMap = new Map<string, BreakdownWithComputed[]>();
  filteredBreakdowns.forEach((b) => {
    const comp = (b.component || 'Other').trim();
    const arr = compMap.get(comp) || [];
    arr.push(b);
    compMap.set(comp, arr);
  });
  const totalBdLen = filteredBreakdowns.length || 1;
  const top10ParetoComponent: ParetoComponentItem[] = Array.from(compMap.entries())
    .map(([component, records]) => ({
      component,
      count: records.length,
      percentage: ((records.length / totalBdLen) * 100).toFixed(1),
      totalHours: Number(records.reduce((s, r) => s + r.periodBreakdownHours, 0).toFixed(1)),
      records,
    }))
    .sort((a, b) => b.count - a.count || b.totalHours - a.totalHours)
    .slice(0, 10);

  // Bottleneck: Hitung SEMUA riwayat pengisian di Update Breakdown (riwayatUpdate)
  const bottleneckMap = new Map<string, BottleneckUpdateRecordRef[]>();
  let totalBottleneckEntries = 0;

  filteredBreakdowns.forEach((b) => {
    const updates = b.riwayatUpdate;
    if (updates && updates.length > 0) {
      updates.forEach((upd) => {
        const prog = (upd.progress || b.progress || 'On Progress').trim();
        const arr = bottleneckMap.get(prog) || [];
        arr.push({
          breakdownId: b.id,
          noNotifikasi: b.noNotifikasi || '-',
          tanggal: b.tanggal,
          updateDate: normalizeDateToYmd(upd.tanggal || upd.startJob || upd.createdAt) || b.tanggal,
          noUnit: b.noUnit,
          namaAlat: b.namaAlat || b.noLama || '-',
          jenis: b.jenis || '-',
          progress: prog,
          statusUnitEfektif: b.effectiveStatus,
          detailKerusakan: upd.detailKerusakan || b.detailProblem || '-',
          updatedBy: upd.updatedBy || 'Mekanik',
          createdAt: upd.createdAt || '',
          periodBreakdownHours: b.periodBreakdownHours,
        });
        bottleneckMap.set(prog, arr);
        totalBottleneckEntries++;
      });
    } else {
      const prog = (b.progress || 'On Progress').trim();
      const arr = bottleneckMap.get(prog) || [];
      arr.push({
        breakdownId: b.id,
        noNotifikasi: b.noNotifikasi || '-',
        tanggal: b.tanggal,
        updateDate: b.tanggal,
        noUnit: b.noUnit,
        namaAlat: b.namaAlat || b.noLama || '-',
        jenis: b.jenis || '-',
        progress: prog,
        statusUnitEfektif: b.effectiveStatus,
        detailKerusakan: b.detailKerusakan || b.detailProblem || '-',
        updatedBy: b.pelapor || 'Admin',
        createdAt: b.createdAt || '',
        periodBreakdownHours: b.periodBreakdownHours,
      });
      bottleneckMap.set(prog, arr);
      totalBottleneckEntries++;
    }
  });

  const denomBottleneck = totalBottleneckEntries || 1;
  const maxBottleneckCount = Math.max(
    ...Array.from(bottleneckMap.values()).map((v) => v.length),
    1
  );
  const top10BottleneckProgress: BottleneckProgressItem[] = Array.from(bottleneckMap.entries())
    .map(([progress, entries]) => ({
      progress,
      count: entries.length,
      percentage: ((entries.length / denomBottleneck) * 100).toFixed(1),
      barPercent: Math.round((entries.length / maxBottleneckCount) * 100),
      entries: [...entries].sort((x, y) => (y.createdAt || y.updateDate).localeCompare(x.createdAt || x.updateDate)),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  // Top 10 Kerusakan by Jenis
  const jenisMap = new Map<string, BreakdownWithComputed[]>();
  filteredBreakdowns.forEach((b) => {
    const j = (b.jenis || 'Lainnya').trim();
    const arr = jenisMap.get(j) || [];
    arr.push(b);
    jenisMap.set(j, arr);
  });
  const maxJenisCount = Math.max(
    ...Array.from(jenisMap.values()).map((v) => v.length),
    1
  );
  const top10RusakByJenis: JenisBreakdownItem[] = Array.from(jenisMap.entries())
    .map(([jenis, records]) => ({
      jenis,
      count: records.length,
      totalHours: Number(records.reduce((s, r) => s + r.periodBreakdownHours, 0).toFixed(1)),
      barPercent: Math.round((records.length / maxJenisCount) * 100),
      records,
    }))
    .sort((a, b) => b.count - a.count || b.totalHours - a.totalHours)
    .slice(0, 10);

  // Top 10 Unit Sering Rusak by No Unit
  const noUnitMap = new Map<string, BreakdownWithComputed[]>();
  filteredBreakdowns.forEach((b) => {
    const u = (b.noUnit || 'Unknown').trim();
    const arr = noUnitMap.get(u) || [];
    arr.push(b);
    noUnitMap.set(u, arr);
  });
  const maxNoUnitCount = Math.max(
    ...Array.from(noUnitMap.values()).map((v) => v.length),
    1
  );
  const top10RusakByNoUnit: NoUnitBreakdownItem[] = Array.from(noUnitMap.entries())
    .map(([noUnit, records]) => ({
      noUnit,
      namaAlat: records[0]?.namaAlat || records[0]?.noLama || '-',
      jenis: records[0]?.jenis || '-',
      count: records.length,
      totalHours: Number(records.reduce((s, r) => s + r.periodBreakdownHours, 0).toFixed(1)),
      barPercent: Math.round((records.length / maxNoUnitCount) * 100),
      records,
    }))
    .sort((a, b) => b.count - a.count || b.totalHours - a.totalHours)
    .slice(0, 10);

  return {
    periodLabel,
    periodStartYmd,
    periodEndYmd,
    workingDaysCount,
    holidayWeekdaysCount,
    holidaysInPeriod,
    hoursPerUnitInPeriod,
    filteredUnitsCount: filteredUnits.length,
    readyUnitsCount,
    limitOperasiUnitsCount,
    breakdownUnitsCount,
    totalWorkingHours,
    totalBreakdownHours,
    totalOperatingHours,
    paPercentage,
    paNum,
    uniqueNotifCount,
    mtbfHours,
    mttrOperatingPct,
    mttrBreakdownPct,
    mttrAvgRepairHours,
    filteredBreakdowns,
    unitPaListAll,
    top10UnitPa,
    top10ParetoComponent,
    top10BottleneckProgress,
    totalBottleneckEntries,
    top10RusakByJenis,
    top10RusakByNoUnit,
  };
}
