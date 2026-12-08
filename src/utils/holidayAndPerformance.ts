import {
  CatatanHarianManpowerRecord,
  HolidayCalendarConfig,
  HolidayDateItem,
  ManpowerData,
} from '../types';

// Preset Hari Libur Nasional Indonesia (2025 - 2027)
const PRESET_INDONESIA_HOLIDAYS: Record<number, { date: string; name: string }[]> = {
  2025: [
    { date: '2025-01-01', name: 'Tahun Baru Masehi 2025' },
    { date: '2025-01-27', name: 'Isra Mikraj Nabi Muhammad SAW' },
    { date: '2025-01-29', name: 'Tahun Baru Imlek 2576' },
    { date: '2025-03-29', name: 'Hari Suci Nyepi 1947' },
    { date: '2025-03-31', name: 'Hari Raya Idul Fitri 1446 H' },
    { date: '2025-04-01', name: 'Hari Raya Idul Fitri 1446 H (Hari Ke-2)' },
    { date: '2025-04-18', name: 'Wafat Yesus Kristus' },
    { date: '2025-05-01', name: 'Hari Buruh Internasional' },
    { date: '2025-05-12', name: 'Hari Raya Waisak 2569 BE' },
    { date: '2025-05-29', name: 'Kenaikan Yesus Kristus' },
    { date: '2025-06-01', name: 'Hari Lahir Pancasila' },
    { date: '2025-06-06', name: 'Hari Raya Idul Adha 1446 H' },
    { date: '2025-06-27', name: 'Tahun Baru Islam 1447 H' },
    { date: '2025-08-17', name: 'Hari Kemerdekaan RI Ke-80' },
    { date: '2025-09-05', name: 'Maulid Nabi Muhammad SAW' },
    { date: '2025-12-25', name: 'Hari Raya Natal' },
  ],
  2026: [
    { date: '2026-01-01', name: 'Tahun Baru Masehi 2026' },
    { date: '2026-01-16', name: 'Isra Mikraj Nabi Muhammad SAW' },
    { date: '2026-02-17', name: 'Tahun Baru Imlek 2577' },
    { date: '2026-03-19', name: 'Hari Suci Nyepi 1948' },
    { date: '2026-03-20', name: 'Hari Raya Idul Fitri 1447 H (Hari Ke-1)' },
    { date: '2026-03-21', name: 'Hari Raya Idul Fitri 1447 H (Hari Ke-2)' },
    { date: '2026-04-03', name: 'Wafat Yesus Kristus' },
    { date: '2026-05-01', name: 'Hari Buruh Internasional' },
    { date: '2026-05-14', name: 'Kenaikan Yesus Kristus' },
    { date: '2026-05-27', name: 'Hari Raya Idul Adha 1447 H' },
    { date: '2026-05-31', name: 'Hari Raya Waisak 2570 BE' },
    { date: '2026-06-01', name: 'Hari Lahir Pancasila' },
    { date: '2026-06-16', name: 'Tahun Baru Islam 1448 H' },
    { date: '2026-08-17', name: 'Hari Kemerdekaan RI Ke-81' },
    { date: '2026-08-25', name: 'Maulid Nabi Muhammad SAW' },
    { date: '2026-12-25', name: 'Hari Raya Natal' },
  ],
  2027: [
    { date: '2027-01-01', name: 'Tahun Baru Masehi 2027' },
    { date: '2027-01-05', name: 'Isra Mikraj Nabi Muhammad SAW' },
    { date: '2027-02-06', name: 'Tahun Baru Imlek 2578' },
    { date: '2027-03-08', name: 'Hari Suci Nyepi 1949' },
    { date: '2027-03-10', name: 'Hari Raya Idul Fitri 1448 H (Hari Ke-1)' },
    { date: '2027-03-11', name: 'Hari Raya Idul Fitri 1448 H (Hari Ke-2)' },
    { date: '2027-03-26', name: 'Wafat Yesus Kristus' },
    { date: '2027-05-01', name: 'Hari Buruh Internasional' },
    { date: '2027-05-06', name: 'Kenaikan Yesus Kristus' },
    { date: '2027-05-17', name: 'Hari Raya Idul Adha 1448 H' },
    { date: '2027-05-20', name: 'Hari Raya Waisak 2571 BE' },
    { date: '2027-06-01', name: 'Hari Lahir Pancasila' },
    { date: '2027-06-06', name: 'Tahun Baru Islam 1449 H' },
    { date: '2027-08-15', name: 'Maulid Nabi Muhammad SAW' },
    { date: '2027-08-17', name: 'Hari Kemerdekaan RI Ke-82' },
    { date: '2027-12-25', name: 'Hari Raya Natal' },
  ],
};

export function getPresetHolidaysForYear(year: number): HolidayDateItem[] {
  const list = PRESET_INDONESIA_HOLIDAYS[year];
  if (list) {
    return list.map((h) => ({
      id: `preset-${h.date}`,
      date: h.date,
      name: h.name,
      source: 'PRESET' as const,
    }));
  }
  // Fallback hari libur tetap nasional untuk tahun lain
  return [
    { id: `preset-${year}-01-01`, date: `${year}-01-01`, name: `Tahun Baru Masehi ${year}`, source: 'PRESET' },
    { id: `preset-${year}-05-01`, date: `${year}-05-01`, name: 'Hari Buruh Internasional', source: 'PRESET' },
    { id: `preset-${year}-06-01`, date: `${year}-06-01`, name: 'Hari Lahir Pancasila', source: 'PRESET' },
    { id: `preset-${year}-08-17`, date: `${year}-08-17`, name: 'Hari Kemerdekaan RI', source: 'PRESET' },
    { id: `preset-${year}-12-25`, date: `${year}-12-25`, name: 'Hari Raya Natal', source: 'PRESET' },
  ];
}

export function getEffectiveHolidaysForYear(
  year: number,
  config: HolidayCalendarConfig
): HolidayDateItem[] {
  const removedSet = new Set(config.removedPresetDates || []);
  const byDate = new Map<string, HolidayDateItem>();

  getPresetHolidaysForYear(year).forEach((item) => {
    if (!removedSet.has(item.date)) {
      byDate.set(item.date, item);
    }
  });

  (config.customHolidays || []).forEach((item) => {
    if (String(item.date || '').startsWith(`${year}-`)) {
      byDate.set(item.date, { ...item, source: 'MANUAL' });
    }
  });

  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function normalizeDateToYmd(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const dmyMatch = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }
  return '';
}

export function toYmdLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseYmdLocal(ymd: string): Date | null {
  const clean = normalizeDateToYmd(ymd);
  if (!clean) return null;
  const [y, m, d] = clean.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

export interface TenureInfo {
  joinDateYmd: string;
  years: number;
  months: number;
  totalMonths: number;
  label: string;
  isOneYearPlus: boolean;
}

export function calculateTenureFromJoinDate(
  tglMasukKerja?: string,
  refDate: Date = new Date()
): TenureInfo {
  const joinYmd = normalizeDateToYmd(tglMasukKerja);
  const joinDate = parseYmdLocal(joinYmd);
  if (!joinDate) {
    return {
      joinDateYmd: '',
      years: 0,
      months: 0,
      totalMonths: 0,
      label: 'Belum diisi',
      isOneYearPlus: false,
    };
  }

  const ref = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  if (joinDate > ref) {
    return {
      joinDateYmd: joinYmd,
      years: 0,
      months: 0,
      totalMonths: 0,
      label: 'Belum Mulai',
      isOneYearPlus: false,
    };
  }

  let totalMonths =
    (ref.getFullYear() - joinDate.getFullYear()) * 12 +
    (ref.getMonth() - joinDate.getMonth());
  if (ref.getDate() < joinDate.getDate()) {
    totalMonths = Math.max(0, totalMonths - 1);
  }

  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;

  let label = '';
  if (years > 0 && months > 0) label = `${years} Thn ${months} Bln`;
  else if (years > 0) label = `${years} Thn`;
  else if (months > 0) label = `${months} Bln`;
  else label = '< 1 Bln';

  return {
    joinDateYmd: joinYmd,
    years,
    months,
    totalMonths,
    label,
    isOneYearPlus: totalMonths >= 12,
  };
}

export function parseOvertimeHoursFromRecord(rec: CatatanHarianManpowerRecord): number {
  if (rec.durasiLembur) {
    const jamMatch = String(rec.durasiLembur).match(/(\d+(?:[.,]\d+)?)\s*Jam/i);
    const mntMatch = String(rec.durasiLembur).match(/(\d+)\s*Mnt/i);
    const j = jamMatch ? parseFloat(jamMatch[1].replace(',', '.')) : 0;
    const m = mntMatch ? parseInt(mntMatch[1], 10) / 60 : 0;
    if (j > 0 || m > 0) return parseFloat((j + m).toFixed(1));
  }

  if (rec.jamStart && rec.jamStop) {
    const [sh, sm] = rec.jamStart.split(':').map((n) => parseInt(n, 10) || 0);
    const [eh, em] = rec.jamStop.split(':').map((n) => parseInt(n, 10) || 0);
    let startMin = sh * 60 + sm;
    let stopMin = eh * 60 + em;
    if (stopMin < startMin) stopMin += 24 * 60;
    const diffH = Math.max(0, (stopMin - startMin) / 60);
    return parseFloat(diffH.toFixed(1));
  }
  return 0;
}

export interface MonthlyPerformanceRow {
  monthIndex: number; // 0..11
  monthLabel: string;
  hariKerja: number;
  hadirNormal: number;
  ijin: number;
  sakit: number;
  alpha: number;
  cuti: number;
  dinasLuar: number;
  tukarJam: number;
  lemburTotal: number;
  lemburLibur: number;
  lemburHours: number;
  performancePct: number;
}

export interface EmployeeAnnualPerformance {
  manpower: ManpowerData;
  year: number;
  tenure: TenureInfo;
  effectiveStartYmd: string;
  effectiveEndYmd: string;
  hariKerjaEfektif: number;
  kehadiranNormal: number;
  hadirCatatanCount: number;
  ijinCount: number;
  sakitCount: number;
  alphaCount: number;
  cutiCount: number;
  dinasLuarCount: number;
  tukarJamCount: number;
  lemburTotalCount: number;
  lemburHariKerjaCount: number;
  lemburLiburCount: number;      // Tanggal merah atau Sabtu/Minggu
  totalLemburHours: number;
  totalTidakMasukNonCuti: number; // Ijin + Sakit + Alpha
  jatahCutiTahunan: number;       // Input manual per karyawan (0 = tidak dapat)
  cutiTerpakai: number;           // Otomatis dari catatan berstatus Cuti
  sisaCuti: number;               // max(0, jatahCutiTahunan - cutiTerpakai)
  overCuti: number;               // max(0, cutiTerpakai - jatahCutiTahunan)
  performancePct: number;         // ((kehadiranNormal + lemburLiburCount) / hariKerjaEfektif) * 100
  monthlyBreakdown: MonthlyPerformanceRow[];
  recordsInYear: (CatatanHarianManpowerRecord & {
    isHolidayOrWeekend: boolean;
    holidayName?: string;
    parsedHours: number;
  })[];
}

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function isAbsentNonCuti(ket: string): 'IJIN' | 'SAKIT' | 'ALPHA' | null {
  const k = ket.trim().toLowerCase();
  if (k === 'ijin' || k === 'izin') return 'IJIN';
  if (k === 'sakit') return 'SAKIT';
  if (k.startsWith('alpha') || k.includes('tanpa keterangan')) return 'ALPHA';
  return null;
}

export function countWorkingDaysInRange(
  startDate: Date,
  endDate: Date,
  holidayDateSet: Set<string>
): { total: number; byMonth: number[] } {
  const byMonth = Array(12).fill(0);
  if (startDate > endDate) return { total: 0, byMonth };

  let total = 0;
  const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
  const endTs = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate()).getTime();

  while (cursor.getTime() <= endTs) {
    const dayOfWeek = cursor.getDay(); // 0=Min, 1=Sen .. 5=Jum, 6=Sab
    const ymd = toYmdLocal(cursor);
    if (dayOfWeek >= 1 && dayOfWeek <= 5 && !holidayDateSet.has(ymd)) {
      total++;
      byMonth[cursor.getMonth()]++;
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return { total, byMonth };
}

export function computeAllEmployeesPerformance({
  manpowerList,
  dailyLogs,
  year,
  holidayConfig,
  today = new Date(),
}: {
  manpowerList: ManpowerData[];
  dailyLogs: CatatanHarianManpowerRecord[];
  year: number;
  holidayConfig: HolidayCalendarConfig;
  today?: Date;
}): {
  employees: EmployeeAnnualPerformance[];
  effectiveHolidays: HolidayDateItem[];
  companyWorkingDaysInYear: number;
} {
  const effectiveHolidays = getEffectiveHolidaysForYear(year, holidayConfig);
  const holidayByDate = new Map<string, string>();
  effectiveHolidays.forEach((h) => holidayByDate.set(h.date, h.name));
  const holidayDateSet = new Set(holidayByDate.keys());

  const yearStart = new Date(year, 0, 1);
  const yearEndRaw = new Date(year, 11, 31);
  const todayClean = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  const isCurrentYear = year === todayClean.getFullYear();
  const effectiveYearEnd =
    year > todayClean.getFullYear()
      ? new Date(year, 0, 0) // Tahun mendatang belum berjalan
      : isCurrentYear
        ? todayClean
        : yearEndRaw;

  const companyWorkingDaysInYear = countWorkingDaysInRange(
    yearStart,
    effectiveYearEnd,
    holidayDateSet
  ).total;

  // Normalisasi matching catatan harian -> manpower
  const logsInYear = (dailyLogs || []).filter((log) => {
    const ymd = normalizeDateToYmd(log.tanggal);
    return ymd.startsWith(`${year}-`);
  });

  const logsByManpowerId = new Map<string, CatatanHarianManpowerRecord[]>();
  const logsByNormName = new Map<string, CatatanHarianManpowerRecord[]>();

  logsInYear.forEach((log) => {
    if (log.manpowerId) {
      if (!logsByManpowerId.has(log.manpowerId)) logsByManpowerId.set(log.manpowerId, []);
      logsByManpowerId.get(log.manpowerId)!.push(log);
    }
    const normName = String(log.nama || '').trim().toLowerCase();
    if (normName) {
      if (!logsByNormName.has(normName)) logsByNormName.set(normName, []);
      logsByNormName.get(normName)!.push(log);
    }
  });

  const employees: EmployeeAnnualPerformance[] = (manpowerList || []).map((mp) => {
    const normName = String(mp.nama || '').trim().toLowerCase();
    const matchedMap = new Map<string, CatatanHarianManpowerRecord>();

    (logsByManpowerId.get(mp.id) || []).forEach((l) => matchedMap.set(l.id, l));
    if (normName) {
      (logsByNormName.get(normName) || []).forEach((l) => {
        if (!l.manpowerId || l.manpowerId === mp.id) {
          matchedMap.set(l.id, l);
        }
      });
    }

    const empLogs = Array.from(matchedMap.values()).sort((a, b) =>
      String(a.tanggal || '').localeCompare(String(b.tanggal || ''))
    );

    const tenure = calculateTenureFromJoinDate(mp.tglMasukKerja, todayClean);
    const joinDateObj = parseYmdLocal(mp.tglMasukKerja || '');

    // Tentukan rentang hari kerja efektif untuk karyawan ini (tidak dihitung absen sebelum Join Date)
    let empStart = yearStart;
    if (joinDateObj && joinDateObj > yearStart) {
      empStart = joinDateObj;
    }

    const workingDaysCalc = countWorkingDaysInRange(empStart, effectiveYearEnd, holidayDateSet);
    const hariKerjaEfektif = workingDaysCalc.total;

    // Resolusi per tanggal agar 1 tanggal tidak double-count penalti absensi atau bonus libur
    const ijinDates = new Set<string>();
    const sakitDates = new Set<string>();
    const alphaDates = new Set<string>();
    const cutiDates = new Set<string>();
    const hadirDates = new Set<string>();
    const dinasLuarDates = new Set<string>();
    const tukarJamDates = new Set<string>();
    const lemburDates = new Set<string>();
    const lemburLiburDates = new Set<string>();
    const lemburHariKerjaDates = new Set<string>();

    let totalLemburHours = 0;

    // Tracking per bulan
    const monthStats = Array.from({ length: 12 }, (_, idx) => ({
      ijinDates: new Set<string>(),
      sakitDates: new Set<string>(),
      alphaDates: new Set<string>(),
      cutiDates: new Set<string>(),
      dinasLuarDates: new Set<string>(),
      tukarJamDates: new Set<string>(),
      lemburDates: new Set<string>(),
      lemburLiburDates: new Set<string>(),
      lemburHours: 0,
    }));

    const enrichedLogs = empLogs.map((rec) => {
      const ymd = normalizeDateToYmd(rec.tanggal);
      const dObj = parseYmdLocal(ymd);
      const dayOfWeek = dObj ? dObj.getDay() : 1;
      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
      const holidayName = holidayByDate.get(ymd);
      const isHolidayOrWeekend = Boolean(holidayName) || isWeekend;
      const monthIdx = dObj ? dObj.getMonth() : -1;
      const parsedHours = parseOvertimeHoursFromRecord(rec);

      const ket = String(rec.keterangan || '').trim();
      const ketLower = ket.toLowerCase();
      const absentKind = isAbsentNonCuti(ket);

      if (absentKind === 'IJIN') {
        // Hanya dihitung tidak masuk pada hari kerja efektif
        if (!isHolidayOrWeekend) {
          ijinDates.add(ymd);
          if (monthIdx >= 0) monthStats[monthIdx].ijinDates.add(ymd);
        }
      } else if (absentKind === 'SAKIT') {
        if (!isHolidayOrWeekend) {
          sakitDates.add(ymd);
          if (monthIdx >= 0) monthStats[monthIdx].sakitDates.add(ymd);
        }
      } else if (absentKind === 'ALPHA') {
        if (!isHolidayOrWeekend) {
          alphaDates.add(ymd);
          if (monthIdx >= 0) monthStats[monthIdx].alphaDates.add(ymd);
        }
      } else if (ketLower === 'cuti') {
        // Cuti standar memotong jatah cuti (tidak mengurangi persentase performa)
        if (!isHolidayOrWeekend) {
          cutiDates.add(ymd);
          if (monthIdx >= 0) monthStats[monthIdx].cutiDates.add(ymd);
        }
      } else if (ketLower === 'lembur') {
        lemburDates.add(ymd);
        totalLemburHours += parsedHours;
        if (monthIdx >= 0) {
          monthStats[monthIdx].lemburDates.add(ymd);
          monthStats[monthIdx].lemburHours += parsedHours;
        }
        if (isHolidayOrWeekend) {
          lemburLiburDates.add(ymd);
          if (monthIdx >= 0) monthStats[monthIdx].lemburLiburDates.add(ymd);
        } else {
          lemburHariKerjaDates.add(ymd);
        }
      } else if (ketLower === 'dinas luar') {
        dinasLuarDates.add(ymd);
        if (monthIdx >= 0) monthStats[monthIdx].dinasLuarDates.add(ymd);
        if (isHolidayOrWeekend) {
          lemburLiburDates.add(ymd);
          if (monthIdx >= 0) monthStats[monthIdx].lemburLiburDates.add(ymd);
        }
      } else if (ketLower === 'tukar jam') {
        tukarJamDates.add(ymd);
        if (monthIdx >= 0) monthStats[monthIdx].tukarJamDates.add(ymd);
      } else if (ketLower === 'hadir') {
        hadirDates.add(ymd);
        if (isHolidayOrWeekend) {
          lemburLiburDates.add(ymd);
          if (monthIdx >= 0) monthStats[monthIdx].lemburLiburDates.add(ymd);
        }
      }

      return {
        ...rec,
        isHolidayOrWeekend,
        holidayName: holidayName || (isWeekend ? (dayOfWeek === 0 ? 'Hari Minggu' : 'Hari Sabtu') : undefined),
        parsedHours,
      };
    });

    // Pastikan jika 1 tanggal tercatat ganda dengan status berbeda, penalti tidak ganda
    const nonCutiAbsentDates = new Set<string>([...ijinDates, ...sakitDates, ...alphaDates]);
    const totalTidakMasukNonCuti = nonCutiAbsentDates.size;
    const kehadiranNormal = Math.max(0, hariKerjaEfektif - totalTidakMasukNonCuti);
    const lemburLiburCount = lemburLiburDates.size;

    const performancePct =
      hariKerjaEfektif > 0
        ? parseFloat((((kehadiranNormal + lemburLiburCount) / hariKerjaEfektif) * 100).toFixed(1))
        : lemburLiburCount > 0
          ? 100
          : 0;

    const jatahCutiTahunan = Math.max(0, Number(mp.jatahCutiTahunan || 0));
    const cutiTerpakai = cutiDates.size;
    const sisaCuti = Math.max(0, jatahCutiTahunan - cutiTerpakai);
    const overCuti = Math.max(0, cutiTerpakai - jatahCutiTahunan);

    const monthlyBreakdown: MonthlyPerformanceRow[] = MONTH_NAMES_ID.map((monthLabel, mIdx) => {
      const m = monthStats[mIdx];
      const hk = workingDaysCalc.byMonth[mIdx];
      const absNonCuti = new Set([
        ...m.ijinDates,
        ...m.sakitDates,
        ...m.alphaDates,
      ]).size;
      const hadirM = Math.max(0, hk - absNonCuti);
      const lemburLiburM = m.lemburLiburDates.size;
      const perfM =
        hk > 0
          ? parseFloat((((hadirM + lemburLiburM) / hk) * 100).toFixed(1))
          : lemburLiburM > 0
            ? 100
            : 0;

      return {
        monthIndex: mIdx,
        monthLabel,
        hariKerja: hk,
        hadirNormal: hadirM,
        ijin: m.ijinDates.size,
        sakit: m.sakitDates.size,
        alpha: m.alphaDates.size,
        cuti: m.cutiDates.size,
        dinasLuar: m.dinasLuarDates.size,
        tukarJam: m.tukarJamDates.size,
        lemburTotal: m.lemburDates.size,
        lemburLibur: lemburLiburM,
        lemburHours: parseFloat(m.lemburHours.toFixed(1)),
        performancePct: perfM,
      };
    });

    return {
      manpower: mp,
      year,
      tenure,
      effectiveStartYmd: toYmdLocal(empStart),
      effectiveEndYmd: toYmdLocal(effectiveYearEnd),
      hariKerjaEfektif,
      kehadiranNormal,
      hadirCatatanCount: hadirDates.size,
      ijinCount: ijinDates.size,
      sakitCount: sakitDates.size,
      alphaCount: alphaDates.size,
      cutiCount: cutiTerpakai,
      dinasLuarCount: dinasLuarDates.size,
      tukarJamCount: tukarJamDates.size,
      lemburTotalCount: lemburDates.size,
      lemburHariKerjaCount: lemburHariKerjaDates.size,
      lemburLiburCount,
      totalLemburHours: parseFloat(totalLemburHours.toFixed(1)),
      totalTidakMasukNonCuti,
      jatahCutiTahunan,
      cutiTerpakai,
      sisaCuti,
      overCuti,
      performancePct,
      monthlyBreakdown,
      recordsInYear: [...enrichedLogs].reverse(), // Terbaru di atas
    };
  });

  return {
    employees,
    effectiveHolidays,
    companyWorkingDaysInYear,
  };
}
