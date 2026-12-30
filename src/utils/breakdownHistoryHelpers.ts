import { BreakdownRecord, BreakdownUpdateEntry } from '../types';

export interface HistoryDateTimeInfo {
  date: string;         // YYYY-MM-DD atau ''
  timeMinutes: number | null; // Menit dari 00:00 (0..1439) bila tersedia
  timeLabel: string;    // HH:mm atau ''
}

export interface WorkingDowntimeResult {
  hours: number;
  formatted: string;            // Contoh: "12,5 Jam"
  isRunning: boolean;           // true bila belum READY (dihitung sampai waktu saat ini)
  isPlanning: boolean;          // true bila status PLANNING
  startInfo: HistoryDateTimeInfo;
  endInfo: HistoryDateTimeInfo;
  includedWeekendDates: string[]; // Tanggal Sabtu/Minggu yang ikut dihitung karena ada catatan update
  tooltip: string;
}

const WORK_BLOCKS: Array<[number, number]> = [
  [7 * 60, 12 * 60],  // 07:00 - 12:00 (5 jam)
  [13 * 60, 16 * 60], // 13:00 - 16:00 (3 jam)
];

const DEFAULT_START_MINUTES = 7 * 60;  // 07:00
const DEFAULT_END_MINUTES = 16 * 60;   // 16:00

/**
 * Ekstrak tanggal format YYYY-MM-DD dari string tanggal/ISO.
 * Mendukung YYYY-MM-DD, ISO datetime, serta DD/MM/YYYY atau DD-MM-YYYY.
 */
export const parseDateStr = (value?: string | null): string => {
  if (!value) return '';
  const s = String(value).trim();
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }
  const dmyMatch = s.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
  }
  return '';
};

/**
 * Ekstrak waktu HH:mm (atau HH.mm) menjadi menit sejak 00:00.
 * Mengabaikan string tanggal agar finishJob yang berisi tanggal tidak salah dibaca sebagai jam.
 */
export const parseTimeMinutes = (value?: string | null): number | null => {
  if (!value) return null;
  const s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;

  // Jika ISO datetime, ambil bagian jam lokal
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const dt = new Date(s);
    if (!Number.isNaN(dt.getTime())) {
      return dt.getHours() * 60 + dt.getMinutes();
    }
    return null;
  }

  const m = s.match(/(\d{1,2})[:.](\d{2})/);
  if (!m) return null;
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  if (Number.isNaN(hh) || Number.isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
};

export const formatMinutesToHHMM = (minutes: number | null): string => {
  if (minutes === null || minutes < 0) return '';
  const hh = Math.floor(minutes / 60) % 24;
  const mm = Math.floor(minutes % 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
};

export const formatDowntimeHoursID = (hours: number): string => {
  const safe = Number.isFinite(hours) && hours > 0 ? hours : 0;
  return `${safe.toFixed(1).replace('.', ',')} Jam`;
};

const getUpdateSortKey = (u: BreakdownUpdateEntry): { date: string; minutes: number; createdAtMs: number } => {
  const date = parseDateStr(u.endDate) || parseDateStr(u.finishJob) || parseDateStr(u.tanggal) || parseDateStr(u.startJob) || '';
  const jamFinishMin = parseTimeMinutes(u.jamFinish) ?? parseTimeMinutes(u.finishJob);
  const jamStartMin = parseTimeMinutes(u.jamStart) ?? parseTimeMinutes(u.startJob);
  const minutes = jamFinishMin ?? jamStartMin ?? -1;
  const createdAtMs = u.createdAt ? Date.parse(u.createdAt) : NaN;
  return {
    date,
    minutes,
    createdAtMs: Number.isNaN(createdAtMs) ? 0 : createdAtMs,
  };
};

/**
 * Mengurutkan riwayatUpdate secara kronologis dari TERBARU (index 0) ke TERLAMA.
 * Aman untuk data yang tersimpan newest-first maupun oldest-first.
 */
export const getSortedUpdatesDesc = (b: BreakdownRecord): BreakdownUpdateEntry[] => {
  const updates = b.riwayatUpdate;
  if (!updates || !Array.isArray(updates) || updates.length === 0) return [];
  if (updates.length === 1) return [updates[0]];

  return updates
    .map((entry, idx) => ({ entry, idx, key: getUpdateSortKey(entry) }))
    .sort((a, c) => {
      // 1. Bandingkan tanggal update terbaru terlebih dahulu
      if (a.key.date !== c.key.date) {
        return c.key.date.localeCompare(a.key.date);
      }
      // 2. Jika tanggal sama, bandingkan jam pekerjaan (jam selesai / jam mulai)
      if (a.key.minutes !== c.key.minutes) {
        return c.key.minutes - a.key.minutes;
      }
      // 3. Jika tanggal & jam sama, bandingkan timestamp simpan (createdAt)
      if (a.key.createdAtMs !== c.key.createdAtMs) {
        return c.key.createdAtMs - a.key.createdAtMs;
      }
      // 4. Tiebreaker: di aplikasi ini update terbaru disimpan di posisi awal (index 0)
      return a.idx - c.idx;
    })
    .map((x) => x.entry);
};

export const getLatestBreakdownUpdate = (b: BreakdownRecord): BreakdownUpdateEntry | null => {
  const sorted = getSortedUpdatesDesc(b);
  return sorted.length > 0 ? sorted[0] : null;
};

export const getEffectiveBreakdownStatus = (b: BreakdownRecord): string => {
  const latest = getLatestBreakdownUpdate(b);
  return (latest?.statusUnit || b.statusUnit || 'BREAKDOWN').toUpperCase().trim();
};

export const getInitialReportDateTime = (b: BreakdownRecord): HistoryDateTimeInfo => {
  const date = parseDateStr(b.executionStartDate) || parseDateStr(b.tanggal) || '';
  const timeMinutes = parseTimeMinutes(b.executionStartTime) ?? parseTimeMinutes(b.jamBreakdown);
  return {
    date,
    timeMinutes,
    timeLabel: formatMinutesToHHMM(timeMinutes),
  };
};

export const getReadyDateTime = (b: BreakdownRecord): HistoryDateTimeInfo => {
  const sortedDesc = getSortedUpdatesDesc(b);
  const latest = sortedDesc[0] || null;
  const effectiveStatus = (latest?.statusUnit || b.statusUnit || 'BREAKDOWN').toUpperCase().trim();

  if (effectiveStatus !== 'READY') {
    return { date: '', timeMinutes: null, timeLabel: '' };
  }

  // Ambil update terbaru yang berstatus READY
  const readyEntry = sortedDesc.find((u) => (u.statusUnit || '').toUpperCase().trim() === 'READY') || null;
  if (readyEntry) {
    const date =
      parseDateStr(readyEntry.endDate) ||
      parseDateStr(readyEntry.finishJob) ||
      parseDateStr(readyEntry.tanggal) ||
      parseDateStr(readyEntry.startJob) ||
      parseDateStr(b.endDate) ||
      parseDateStr(b.completedAt) ||
      '';
    const timeMinutes =
      parseTimeMinutes(readyEntry.jamFinish) ??
      parseTimeMinutes(readyEntry.finishJob) ??
      parseTimeMinutes(b.completedAt) ??
      parseTimeMinutes(readyEntry.jamStart);
    return {
      date,
      timeMinutes,
      timeLabel: formatMinutesToHHMM(timeMinutes),
    };
  }

  // Fallback jika status record sudah READY tanpa entri riwayatUpdate
  const fallbackDate =
    parseDateStr(b.endDate) ||
    parseDateStr(b.completedAt) ||
    parseDateStr(latest?.endDate) ||
    parseDateStr(latest?.tanggal) ||
    parseDateStr(latest?.startJob) ||
    parseDateStr(b.tanggal) ||
    '';
  const fallbackTime =
    parseTimeMinutes(b.completedAt) ??
    parseTimeMinutes(b.jamFinish) ??
    parseTimeMinutes(latest?.jamFinish);
  return {
    date: fallbackDate,
    timeMinutes: fallbackTime,
    timeLabel: formatMinutesToHHMM(fallbackTime),
  };
};

const collectUpdateDates = (b: BreakdownRecord): Set<string> => {
  const dateSet = new Set<string>();
  const updates = b.riwayatUpdate;
  if (!updates || !Array.isArray(updates)) return dateSet;
  updates.forEach((u) => {
    const candidates = [u.tanggal, u.startJob, u.endDate, u.finishJob];
    candidates.forEach((c) => {
      const parsed = parseDateStr(c);
      if (parsed) dateSet.add(parsed);
    });
  });
  return dateSet;
};

const dateStrToUtcParts = (dateStr: string): [number, number, number] | null => {
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)];
};

const formatUtcDate = (d: Date): string => {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const computeOverlapMinutes = (startMin: number, endMin: number): number => {
  if (endMin <= startMin) return 0;
  let total = 0;
  for (const [blockStart, blockEnd] of WORK_BLOCKS) {
    const s = Math.max(startMin, blockStart);
    const e = Math.min(endMin, blockEnd);
    if (e > s) total += e - s;
  }
  return total;
};

/**
 * Hitung Total Downtime (Jam) berdasarkan jam kerja efektif:
 * - 07:00–12:00 & 13:00–16:00 (potong istirahat 12:00–13:00 = 8,0 Jam/hari)
 * - Sabtu & Minggu libur (0 jam), KECUALI tanggal tersebut memiliki catatan pada riwayatUpdate
 * - Unit belum berstatus READY dihitung berjalan hingga waktu saat ini
 * - Format desimal 1 angka (contoh: "12,5 Jam")
 */
export const calculateWorkingDowntime = (
  b: BreakdownRecord,
  nowDate: Date = new Date()
): WorkingDowntimeResult => {
  const startInfo = getInitialReportDateTime(b);
  const readyInfo = getReadyDateTime(b);
  const effectiveStatus = getEffectiveBreakdownStatus(b);

  if (effectiveStatus === 'PLANNING') {
    return {
      hours: 0,
      formatted: '0,0 Jam',
      isRunning: false,
      isPlanning: true,
      startInfo,
      endInfo: readyInfo,
      includedWeekendDates: [],
      tooltip: 'Status Planning Backlog (downtime belum berjalan).',
    };
  }

  const isRunning = effectiveStatus !== 'READY';

  const nowDateStr = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`;
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();

  const endInfo: HistoryDateTimeInfo = isRunning
    ? {
        date: nowDateStr,
        timeMinutes: nowMinutes,
        timeLabel: formatMinutesToHHMM(nowMinutes),
      }
    : readyInfo;

  if (!startInfo.date || !endInfo.date) {
    return {
      hours: 0,
      formatted: '0,0 Jam',
      isRunning,
      isPlanning: false,
      startInfo,
      endInfo,
      includedWeekendDates: [],
      tooltip: 'Tanggal laporan awal atau selesai belum lengkap.',
    };
  }

  const startParts = dateStrToUtcParts(startInfo.date);
  const endParts = dateStrToUtcParts(endInfo.date);
  if (!startParts || !endParts) {
    return {
      hours: 0,
      formatted: '0,0 Jam',
      isRunning,
      isPlanning: false,
      startInfo,
      endInfo,
      includedWeekendDates: [],
      tooltip: 'Format tanggal tidak valid.',
    };
  }

  const startMinEffective = startInfo.timeMinutes ?? DEFAULT_START_MINUTES;
  const endMinEffective = endInfo.timeMinutes ?? (isRunning ? nowMinutes : DEFAULT_END_MINUTES);

  const startUtc = new Date(Date.UTC(startParts[0], startParts[1] - 1, startParts[2]));
  const endUtc = new Date(Date.UTC(endParts[0], endParts[1] - 1, endParts[2]));

  if (endUtc.getTime() < startUtc.getTime() || (endUtc.getTime() === startUtc.getTime() && endMinEffective <= startMinEffective)) {
    return {
      hours: 0,
      formatted: '0,0 Jam',
      isRunning,
      isPlanning: false,
      startInfo,
      endInfo,
      includedWeekendDates: [],
      tooltip: `${startInfo.date} ${formatMinutesToHHMM(startMinEffective)} s/d ${endInfo.date} ${formatMinutesToHHMM(endMinEffective)} (0,0 Jam)`,
    };
  }

  const updateDates = collectUpdateDates(b);
  const includedWeekendDates: string[] = [];
  let totalMinutes = 0;

  const cursor = new Date(startUtc.getTime());
  const MAX_DAYS = 1825; // batas pengaman ~5 tahun
  let daysVisited = 0;

  while (cursor.getTime() <= endUtc.getTime() && daysVisited < MAX_DAYS) {
    const dateKey = formatUtcDate(cursor);
    const dayOfWeek = cursor.getUTCDay(); // 0 = Minggu, 6 = Sabtu
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    const hasWeekendUpdate = isWeekend && updateDates.has(dateKey);

    if (!isWeekend || hasWeekendUpdate) {
      if (hasWeekendUpdate) {
        includedWeekendDates.push(dateKey);
      }
      const isFirstDay = cursor.getTime() === startUtc.getTime();
      const isLastDay = cursor.getTime() === endUtc.getTime();

      const dayStartMin = isFirstDay ? startMinEffective : DEFAULT_START_MINUTES;
      const dayEndMin = isLastDay ? endMinEffective : DEFAULT_END_MINUTES;

      totalMinutes += computeOverlapMinutes(dayStartMin, dayEndMin);
    }

    cursor.setUTCDate(cursor.getUTCDate() + 1);
    daysVisited += 1;
  }

  const hours = Math.round((totalMinutes / 60) * 10) / 10;
  const formatted = formatDowntimeHoursID(hours);
  const startDisp = `${startInfo.date} ${startInfo.timeLabel || '07:00*'}`;
  const endDisp = isRunning
    ? `${endInfo.date} ${endInfo.timeLabel} (Berjalan)`
    : `${endInfo.date} ${endInfo.timeLabel || '16:00*'}`;
  const weekendNote =
    includedWeekendDates.length > 0
      ? ` • Termasuk kerja akhir pekan: ${includedWeekendDates.join(', ')}`
      : ' • Sabtu/Minggu libur (tanpa update)';

  return {
    hours,
    formatted,
    isRunning,
    isPlanning: false,
    startInfo,
    endInfo,
    includedWeekendDates,
    tooltip: `${startDisp} s/d ${endDisp} • Jam kerja 07.00–12.00 & 13.00–16.00 (8 Jam/hari)${weekendNote}`,
  };
};
