import React, { useState, useMemo, useEffect } from 'react';
import {
  AssetUnit,
  HeavyEquipment,
  TyrePressureCheckRecord,
  TyrePressureReading,
  TyrePressureAllowedJenis,
  TyrePressureStatus,
  TYRE_PRESSURE_ALLOWED_JENIS,
  TYRE_PRESSURE_STATUS_OPTIONS,
  TYRE_PRESSURE_STANDARDS,
  WheelLayoutType,
  TYRE_PRESSURE_LAYOUTS,
  UserAccount,
} from '../../types';
import {
  isDeveloper,
  canUserInsertModule,
  canUserEditModule,
  canUserDeleteModule,
  canUserExportModule,
} from '../../utils/storage';
import {
  generateTyrePressureCheckPDF,
  generateTyrePressureMonthlyMatrixPDF,
} from '../../utils/modulePdfGenerators';
import { PdfPreviewModal } from '../common/PdfPreviewModal';
import {
  Gauge,
  Plus,
  Search,
  Edit3,
  Trash2,
  Calendar,
  TrendingDown,
  TrendingUp,
  Minus,
  Printer,
  X,
  CheckCircle2,
  AlertTriangle,
  History,
  ArrowUpDown,
  Truck,
  ThermometerSnowflake,
  Flame,
  Table2,
  ListChecks,
} from 'lucide-react';

interface TyreCheckPressureSubViewProps {
  units: (AssetUnit | HeavyEquipment)[];
  pressureChecks: TyrePressureCheckRecord[];
  currentUser: UserAccount;
  onSavePressureCheck: (
    data: Omit<TyrePressureCheckRecord, 'id' | 'createdAt' | 'updatedAt'>,
    idToEdit?: string
  ) => { success: boolean; message: string; record?: TyrePressureCheckRecord };
  onDeletePressureCheck: (id: string) => { success: boolean; message: string };
}

interface EnrichedReading extends TyrePressureReading {
  normalizedCode: string;
  prevPsi: number | null;
  prevTanggal: string | null;
  prevHmKm: number | null;
  delta: number | null;
}

interface EnrichedCheckRecord extends TyrePressureCheckRecord {
  enrichedReadings: EnrichedReading[];
  dropCount: number;
  sharpDropCount: number;
  addedAirCount: number;
  minDelta: number | null;
}

interface WheeledUnitInfo {
  id: string;
  cnNew: string;
  namaAlat: string;
  jenisAsli: string;
  jenisKategori: TyrePressureAllowedJenis;
  rawUnit: any;
}

function getUnitCn(u: any): string {
  return String(u?.cnNew || u?.codeNumber || u?.kodeUnit || '').trim();
}

function getUnitName(u: any): string {
  if (u?.namaAlat) return String(u.namaAlat).trim();
  const b = u?.brandMerk || u?.brand || '';
  const m = u?.modelUnit || u?.model || '';
  return `${b} ${m}`.trim() || getUnitCn(u) || 'Unit Operasional';
}

// Klasifikasi unit dari Modul 1 khusus Dump Truck, Support, dan Wheel Loader saja
export function classifyPressureUnitJenis(u: any): TyrePressureAllowedJenis | null {
  if (!u) return null;
  const j = String(u.jenis || u.category || '').toLowerCase().trim();
  const nama = String(u.namaAlat || '').toLowerCase().trim();
  const combined = `${j} ${nama}`;

  // Kecualikan unit crawler/plant
  if (
    j.includes('excavator') ||
    j.includes('exca') ||
    j.includes('bulldozer') ||
    j.includes('dozer') ||
    j.includes('crusher') ||
    j.includes('genset') ||
    j.includes('vibro')
  ) {
    return null;
  }

  if (j.includes('wheel loader') || j.includes('loader') || nama.includes('wheel loader')) {
    return 'Wheel Loader';
  }
  if (j.includes('dump truck') || j.includes('dump') || j === 'dt') {
    return 'Dump Truck';
  }
  if (
    j.includes('support') ||
    j.includes('utility') ||
    j.includes('light vehicle') ||
    j === 'lv' ||
    j.includes('water truck') ||
    j.includes('fuel truck') ||
    combined.includes('support')
  ) {
    return 'Support';
  }
  return null;
}

function inferWheelLayout(jenisKategori: TyrePressureAllowedJenis, u?: any): WheelLayoutType {
  const text = `${u?.jenis || ''} ${u?.namaAlat || ''} ${u?.modelUnit || ''} ${u?.cnNew || ''}`.toLowerCase();
  if (jenisKategori === 'Wheel Loader') return '4_WHEELS';
  if (jenisKategori === 'Support') {
    if (text.includes('truck') || text.includes('fuso') || text.includes('canter') || text.includes('engkel') || text.includes('water') || text.includes('fuel')) {
      return text.includes('tronton') || text.includes('6x4') || text.includes('10 roda') ? '10_WHEELS' : '6_WHEELS';
    }
    return '4_WHEELS';
  }
  // Dump Truck
  if (text.includes('engkel') || text.includes('canter') || text.includes('4x2') || text.includes('6 roda')) {
    return '6_WHEELS';
  }
  return '10_WHEELS';
}

// Normalisasi kode posisi lama (FL/FR/ML-OUT/RL-OUT) ke sistem #1 - #10
function normalizePositionCode(code: string, layout: WheelLayoutType): string {
  const c = String(code || '').trim().toUpperCase();
  if (c.startsWith('#')) return c;
  if (c === 'FL') return '#1';
  if (c === 'FR') return '#2';
  if (layout === '4_WHEELS') {
    if (c === 'RL' || c === 'POS-3') return '#3';
    if (c === 'RR' || c === 'POS-4') return '#4';
    if (c === 'POS-1') return '#1';
    if (c === 'POS-2') return '#2';
  }
  if (layout === '6_WHEELS') {
    if (c === 'RL-OUT' || c === 'RL1') return '#3';
    if (c === 'RL-IN' || c === 'RL2') return '#4';
    if (c === 'RR-IN' || c === 'RR2') return '#5';
    if (c === 'RR-OUT' || c === 'RR1') return '#6';
  }
  if (c === 'ML-OUT') return '#3';
  if (c === 'ML-IN') return '#4';
  if (c === 'MR-IN') return '#5';
  if (c === 'MR-OUT') return '#6';
  if (c === 'RL-OUT' || c === 'RL1') return '#7';
  if (c === 'RL-IN' || c === 'RL2') return '#8';
  if (c === 'RR-IN' || c === 'RR2') return '#9';
  if (c === 'RR-OUT' || c === 'RR1') return '#10';
  return code;
}

function compareChecksChrono(a: TyrePressureCheckRecord, b: TyrePressureCheckRecord): number {
  const dateDiff = a.tanggal.localeCompare(b.tanggal);
  if (dateDiff !== 0) return dateDiff;
  const hmDiff = (a.hmKm || 0) - (b.hmKm || 0);
  if (hmDiff !== 0) return hmDiff;
  return (a.createdAt || '').localeCompare(b.createdAt || '');
}

function getFlatPositions(layout: WheelLayoutType) {
  const def = TYRE_PRESSURE_LAYOUTS[layout] || TYRE_PRESSURE_LAYOUTS['10_WHEELS'];
  return def.axles.flatMap((axle) => [...axle.left, ...axle.right]);
}

function formatMonthLabel(monthStr: string): string {
  const [y, m] = monthStr.split('-').map(Number);
  if (!y || !m) return monthStr;
  const date = new Date(y, m - 1, 1);
  return date.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}

export const TyreCheckPressureSubView: React.FC<TyreCheckPressureSubViewProps> = ({
  units,
  pressureChecks,
  currentUser,
  onSavePressureCheck,
  onDeletePressureCheck,
}) => {
  const isDev = isDeveloper(currentUser);
  const canInsert = isDev || canUserInsertModule(currentUser, 7);
  const canEdit = isDev || canUserEditModule(currentUser, 7);
  const canDelete = isDev || canUserDeleteModule(currentUser, 7);
  const canExport = isDev || canUserExportModule(currentUser, 7);

  // View Mode: Default ke Tabel Kalender Tgl 1-31
  const [viewMode, setViewMode] = useState<'MATRIX_31' | 'SESSION_LIST'>('MATRIX_31');

  // Filter & Sort States
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7)); // YYYY-MM
  const [filterJenis, setFilterJenis] = useState<'ALL' | TyrePressureAllowedJenis>('ALL');
  const [filterUnit, setFilterUnit] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyCheckedUnitsInMonth, setOnlyCheckedUnitsInMonth] = useState(false);

  // Session List extra filters
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [deltaFilter, setDeltaFilter] = useState<'ALL' | 'DROP' | 'SHARP_DROP'>('ALL');
  const [sortBy, setSortBy] = useState<'DATE_DESC' | 'DATE_ASC' | 'UNIT_ASC' | 'DROP_DESC'>('DATE_DESC');

  // Form Modal States (2-Step Unit: Jenis -> No Unit)
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<TyrePressureCheckRecord | null>(null);
  const [formTanggal, setFormTanggal] = useState(() => new Date().toISOString().split('T')[0]);
  const [formJenis, setFormJenis] = useState<TyrePressureAllowedJenis | ''>('');
  const [formCnNew, setFormCnNew] = useState('');
  const [formHmKm, setFormHmKm] = useState<string>('');
  const [formLayout, setFormLayout] = useState<WheelLayoutType>('10_WHEELS');
  const [psiInputs, setPsiInputs] = useState<Record<string, string>>({});
  const [statusInputs, setStatusInputs] = useState<Record<string, TyrePressureStatus>>({});
  const [formError, setFormError] = useState('');

  // History / Trend Modal State
  const [trendUnitCn, setTrendUnitCn] = useState<string | null>(null);

  // Delete Confirmation Modal State
  const [deleteTarget, setDeleteTarget] = useState<TyrePressureCheckRecord | null>(null);

  // PDF/JPG Print Preview State
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [pdfPreviewData, setPdfPreviewData] = useState<{
    blobUrl: string;
    filename: string;
    download: () => void;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (pdfPreviewData?.blobUrl) {
        URL.revokeObjectURL(pdfPreviewData.blobUrl);
      }
    };
  }, [pdfPreviewData]);

  // Unit Modul 1 khusus Dump Truck, Support, dan Wheel Loader saja
  const allowedUnits = useMemo<WheeledUnitInfo[]>(() => {
    const result: WheeledUnitInfo[] = [];
    const seenCn = new Set<string>();

    (units || []).forEach((u) => {
      const jenisKategori = classifyPressureUnitJenis(u);
      const cnNew = getUnitCn(u);
      if (!jenisKategori || !cnNew) return;
      const upperCn = cnNew.toUpperCase();
      if (seenCn.has(upperCn)) return;
      seenCn.add(upperCn);

      result.push({
        id: String((u as any).id || cnNew),
        cnNew,
        namaAlat: getUnitName(u),
        jenisAsli: String((u as any).jenis || jenisKategori),
        jenisKategori,
        rawUnit: u,
      });
    });

    return result.sort((a, b) => a.cnNew.localeCompare(b.cnNew));
  }, [units]);

  // Map unit lookup by CN
  const unitInfoByCn = useMemo(() => {
    const map = new Map<string, WheeledUnitInfo>();
    allowedUnits.forEach((u) => map.set(u.cnNew.toUpperCase(), u));
    return map;
  }, [allowedUnits]);

  // Enrich setiap record dengan perbandingan PSI terhadap pengukuran sebelumnya pada unit & posisi yang sama
  const enrichedChecks = useMemo<EnrichedCheckRecord[]>(() => {
    const byUnit = new Map<string, TyrePressureCheckRecord[]>();
    pressureChecks.forEach((rec) => {
      const key = rec.cnNew.trim().toUpperCase();
      if (!byUnit.has(key)) byUnit.set(key, []);
      byUnit.get(key)!.push(rec);
    });

    const enrichedMap = new Map<string, EnrichedCheckRecord>();

    byUnit.forEach((unitRecords) => {
      const sortedAsc = [...unitRecords].sort(compareChecksChrono);
      const latestByPos = new Map<string, { psi: number; tanggal: string; hmKm: number }>();

      sortedAsc.forEach((rec) => {
        let dropCount = 0;
        let sharpDropCount = 0;
        let addedAirCount = 0;
        let minDelta: number | null = null;

        const enrichedReadings: EnrichedReading[] = rec.readings.map((r) => {
          const normCode = normalizePositionCode(r.positionCode, rec.wheelLayout);
          const prev = latestByPos.get(normCode);
          const prevPsi = prev ? prev.psi : null;
          const delta = prevPsi !== null ? Number((r.psi - prevPsi).toFixed(1)) : null;

          if (r.status === 'OK_TAMBAH_ANGIN') addedAirCount++;

          if (delta !== null) {
            if (delta < 0) dropCount++;
            if (delta <= -10) sharpDropCount++;
            if (minDelta === null || delta < minDelta) minDelta = delta;
          }

          return {
            ...r,
            positionCode: normCode,
            normalizedCode: normCode,
            status: r.status || 'OK_SESUAI',
            prevPsi,
            prevTanggal: prev ? prev.tanggal : null,
            prevHmKm: prev ? prev.hmKm : null,
            delta,
          };
        });

        rec.readings.forEach((r) => {
          const normCode = normalizePositionCode(r.positionCode, rec.wheelLayout);
          latestByPos.set(normCode, {
            psi: r.psi,
            tanggal: rec.tanggal,
            hmKm: rec.hmKm,
          });
        });

        enrichedMap.set(rec.id, {
          ...rec,
          enrichedReadings,
          dropCount,
          sharpDropCount,
          addedAirCount,
          minDelta,
        });
      });
    });

    return pressureChecks
      .map((rec) => enrichedMap.get(rec.id))
      .filter((x): x is EnrichedCheckRecord => Boolean(x));
  }, [pressureChecks]);

  // Ringkasan KPI monitoring
  const monitoringStats = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    const latestPerUnit = new Map<string, EnrichedCheckRecord>();
    const sortedAsc = [...enrichedChecks].sort(compareChecksChrono);
    sortedAsc.forEach((rec) => {
      latestPerUnit.set(rec.cnNew.trim().toUpperCase(), rec);
    });

    let activeDropPositions = 0;
    let activeAddedAirPositions = 0;
    latestPerUnit.forEach((rec) => {
      activeDropPositions += rec.dropCount;
      activeAddedAirPositions += rec.addedAirCount;
    });

    const todayChecks = enrichedChecks.filter((r) => r.tanggal === todayStr).length;

    return {
      totalChecks: enrichedChecks.length,
      monitoredUnitsCount: latestPerUnit.size,
      activeDropPositions,
      activeAddedAirPositions,
      todayChecks,
    };
  }, [enrichedChecks]);

  // Filter unit untuk dropdown filter tabel
  const unitOptionsForFilter = useMemo(() => {
    return allowedUnits.filter((u) => filterJenis === 'ALL' || u.jenisKategori === filterJenis);
  }, [allowedUnits, filterJenis]);

  // Reset filterUnit jika ganti filterJenis dan unit tidak termasuk
  useEffect(() => {
    if (filterUnit !== 'ALL') {
      const info = unitInfoByCn.get(filterUnit.toUpperCase());
      if (filterJenis !== 'ALL' && info && info.jenisKategori !== filterJenis) {
        setFilterUnit('ALL');
      }
    }
  }, [filterJenis, filterUnit, unitInfoByCn]);

  // =========================================================================
  // DATA MATRIKS KALENDER TANGGAL 1 - 31 (Baris = Unit x Posisi, Kolom = Tgl 1..31)
  // =========================================================================
  const monthlyMatrixUnits = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const monthPrefix = selectedMonth; // YYYY-MM

    // Kelompokkan semua record per unit
    const checksByUnit = new Map<string, EnrichedCheckRecord[]>();
    enrichedChecks.forEach((rec) => {
      const key = rec.cnNew.trim().toUpperCase();
      if (!checksByUnit.has(key)) checksByUnit.set(key, []);
      checksByUnit.get(key)!.push(rec);
    });

    // Gabungkan unit Modul 1 + unit historis yang mungkin belum ada di Modul 1
    const candidateUnits = new Map<string, { cnNew: string; namaAlat: string; jenisKategori: string; rawUnit?: any }>();
    allowedUnits.forEach((u) => {
      candidateUnits.set(u.cnNew.toUpperCase(), {
        cnNew: u.cnNew,
        namaAlat: u.namaAlat,
        jenisKategori: u.jenisKategori,
        rawUnit: u.rawUnit,
      });
    });

    const rows: Array<{
      cnNew: string;
      namaAlat: string;
      jenisKategori: string;
      layout: WheelLayoutType;
      hasMonthData: boolean;
      positions: Array<{
        positionCode: string;
        positionLabel: string;
        prevMonthReading: { psi: number; tanggal: string; status?: TyrePressureStatus } | null;
        days: Array<{
          day: number;
          dateStr: string;
          record?: EnrichedCheckRecord;
          reading?: EnrichedReading;
        }>;
      }>;
    }> = [];

    candidateUnits.forEach((u, upperCn) => {
      if (filterJenis !== 'ALL' && u.jenisKategori !== filterJenis) return;
      if (filterUnit !== 'ALL' && u.cnNew !== filterUnit) return;
      if (q) {
        const hay = `${u.cnNew} ${u.namaAlat} ${u.jenisKategori}`.toLowerCase();
        if (!hay.includes(q)) return;
      }

      const unitChecks = (checksByUnit.get(upperCn) || []).sort(compareChecksChrono);
      const monthChecks = unitChecks.filter((c) => c.tanggal.startsWith(monthPrefix));
      const priorChecks = unitChecks.filter((c) => c.tanggal < `${monthPrefix}-01`);

      if (onlyCheckedUnitsInMonth && monthChecks.length === 0) return;

      // Tentukan layout roda unit (prioritas: check di bulan ini -> check sebelumnya -> inferensi jenis unit)
      let layout: WheelLayoutType;
      if (monthChecks.length > 0) {
        layout = monthChecks[monthChecks.length - 1].wheelLayout;
      } else if (priorChecks.length > 0) {
        layout = priorChecks[priorChecks.length - 1].wheelLayout;
      } else {
        layout = inferWheelLayout(u.jenisKategori as TyrePressureAllowedJenis, u.rawUnit);
      }

      const layoutPositions = getFlatPositions(layout);

      // Index check per hari (1..31): jika di satu hari ada >1 check, ambil yang terbaru
      const checkByDay = new Map<number, EnrichedCheckRecord>();
      monthChecks.forEach((c) => {
        const dayPart = Number(c.tanggal.split('-')[2]);
        if (dayPart >= 1 && dayPart <= 31) {
          checkByDay.set(dayPart, c);
        }
      });

      const positions = layoutPositions.map((pos) => {
        // Cari nilai PSI terakhir sebelum bulan ini untuk kolom "Sblm"
        let prevMonthReading: { psi: number; tanggal: string; status?: TyrePressureStatus } | null = null;
        for (let i = priorChecks.length - 1; i >= 0; i--) {
          const match = priorChecks[i].enrichedReadings.find((r) => r.normalizedCode === pos.positionCode);
          if (match) {
            prevMonthReading = {
              psi: match.psi,
              tanggal: priorChecks[i].tanggal,
              status: match.status,
            };
            break;
          }
        }

        const days = Array.from({ length: 31 }, (_, idx) => {
          const dayNum = idx + 1;
          const dateStr = `${monthPrefix}-${String(dayNum).padStart(2, '0')}`;
          const dayRec = checkByDay.get(dayNum);
          const dayReading = dayRec?.enrichedReadings.find((r) => r.normalizedCode === pos.positionCode);
          return {
            day: dayNum,
            dateStr,
            record: dayRec,
            reading: dayReading,
          };
        });

        return {
          positionCode: pos.positionCode,
          positionLabel: pos.positionLabel,
          prevMonthReading,
          days,
        };
      });

      rows.push({
        cnNew: u.cnNew,
        namaAlat: u.namaAlat,
        jenisKategori: u.jenisKategori,
        layout,
        hasMonthData: monthChecks.length > 0,
        positions,
      });
    });

    // Unit yang sudah ada data bulan ini diletakkan paling atas, lalu urut CN
    return rows.sort((a, b) => {
      if (a.hasMonthData !== b.hasMonthData) return a.hasMonthData ? -1 : 1;
      return a.cnNew.localeCompare(b.cnNew);
    });
  }, [allowedUnits, enrichedChecks, selectedMonth, filterJenis, filterUnit, searchTerm, onlyCheckedUnitsInMonth]);

  // =========================================================================
  // DATA DAFTAR SESI INPUT (Secondary View)
  // =========================================================================
  const filteredSessions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = enrichedChecks.filter((rec) => {
      const unitMeta = unitInfoByCn.get(rec.cnNew.toUpperCase());
      const resolvedJenis = rec.jenisUnit || unitMeta?.jenisKategori || '';
      if (filterJenis !== 'ALL' && resolvedJenis !== filterJenis) return false;
      if (filterUnit !== 'ALL' && rec.cnNew !== filterUnit) return false;
      if (startDate && rec.tanggal < startDate) return false;
      if (endDate && rec.tanggal > endDate) return false;
      if (deltaFilter === 'DROP' && rec.dropCount === 0) return false;
      if (deltaFilter === 'SHARP_DROP' && rec.sharpDropCount === 0) return false;
      if (q) {
        const hay = `${rec.cnNew} ${rec.namaAlat} ${resolvedJenis} ${rec.tanggal}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'DATE_ASC') return compareChecksChrono(a, b);
      if (sortBy === 'UNIT_ASC') {
        const uCmp = a.cnNew.localeCompare(b.cnNew);
        return uCmp !== 0 ? uCmp : compareChecksChrono(b, a);
      }
      if (sortBy === 'DROP_DESC') {
        const dA = a.minDelta ?? 999;
        const dB = b.minDelta ?? 999;
        if (dA !== dB) return dA - dB;
        return compareChecksChrono(b, a);
      }
      return compareChecksChrono(b, a);
    });
  }, [enrichedChecks, unitInfoByCn, filterJenis, filterUnit, startDate, endDate, deltaFilter, searchTerm, sortBy]);

  // =========================================================================
  // FORM LOGIC (PILIH JENIS DULU -> BARU PILIH NO UNIT)
  // =========================================================================
  const unitsForSelectedFormJenis = useMemo(() => {
    if (!formJenis) return [];
    return allowedUnits.filter((u) => u.jenisKategori === formJenis);
  }, [allowedUnits, formJenis]);

  // Hitung PSI Sebelumnya untuk form (berdasarkan unit, tanggal, dan kecuali record yang sedang diedit)
  const previousReadingsForForm = useMemo(() => {
    const map = new Map<string, { psi: number; tanggal: string; hmKm: number }>();
    if (!formCnNew) return map;

    const targetUnit = formCnNew.trim().toUpperCase();
    const candidates = pressureChecks
      .filter((rec) => {
        if (editingRecord && rec.id === editingRecord.id) return false;
        if (rec.cnNew.trim().toUpperCase() !== targetUnit) return false;
        if (formTanggal && rec.tanggal > formTanggal) return false;
        if (
          editingRecord &&
          rec.tanggal === editingRecord.tanggal &&
          (rec.createdAt || '') >= (editingRecord.createdAt || '')
        ) {
          return false;
        }
        return true;
      })
      .sort(compareChecksChrono);

    candidates.forEach((rec) => {
      rec.readings.forEach((r) => {
        const norm = normalizePositionCode(r.positionCode, rec.wheelLayout);
        map.set(norm, {
          psi: r.psi,
          tanggal: rec.tanggal,
          hmKm: rec.hmKm,
        });
      });
    });

    return map;
  }, [formCnNew, formTanggal, pressureChecks, editingRecord]);

  const applyDefaultStatusesForLayout = (layout: WheelLayoutType) => {
    const nextStatuses: Record<string, TyrePressureStatus> = {};
    getFlatPositions(layout).forEach((pos) => {
      nextStatuses[pos.positionCode] = 'OK_SESUAI';
    });
    setStatusInputs(nextStatuses);
  };

  const handleSelectFormJenis = (jenisVal: TyrePressureAllowedJenis | '') => {
    setFormJenis(jenisVal);
    setFormCnNew('');
    setFormHmKm('');
    setPsiInputs({});
    setFormError('');
    if (jenisVal) {
      const defaultLayout = inferWheelLayout(jenisVal);
      setFormLayout(defaultLayout);
      applyDefaultStatusesForLayout(defaultLayout);
    }
  };

  const handleSelectFormUnit = (cn: string) => {
    setFormCnNew(cn);
    setFormError('');
    if (!cn) return;

    const unitMeta = unitInfoByCn.get(cn.toUpperCase());
    const unitHistory = pressureChecks
      .filter((r) => r.cnNew.trim().toUpperCase() === cn.trim().toUpperCase())
      .sort(compareChecksChrono);

    if (unitHistory.length > 0) {
      const latest = unitHistory[unitHistory.length - 1];
      setFormLayout(latest.wheelLayout);
      applyDefaultStatusesForLayout(latest.wheelLayout);
      setFormHmKm(String(latest.hmKm || ''));
    } else if (unitMeta) {
      const inferred = inferWheelLayout(unitMeta.jenisKategori, unitMeta.rawUnit);
      setFormLayout(inferred);
      applyDefaultStatusesForLayout(inferred);
      const hm =
        unitMeta.rawUnit?.hourMeter ||
        unitMeta.rawUnit?.hmKm ||
        unitMeta.rawUnit?.currentHours ||
        '';
      setFormHmKm(hm ? String(hm) : '');
    }
  };

  const handleOpenCreateModal = (prefill?: { jenis?: TyrePressureAllowedJenis; cnNew?: string; tanggal?: string }) => {
    if (!canInsert) return;
    setEditingRecord(null);
    setFormTanggal(prefill?.tanggal || new Date().toISOString().split('T')[0]);
    setPsiInputs({});
    setFormError('');

    if (prefill?.cnNew) {
      const info = unitInfoByCn.get(prefill.cnNew.toUpperCase());
      const resolvedJenis = prefill.jenis || info?.jenisKategori || '';
      setFormJenis(resolvedJenis);
      setFormCnNew(prefill.cnNew);
      const unitHistory = pressureChecks
        .filter((r) => r.cnNew.trim().toUpperCase() === prefill.cnNew!.toUpperCase())
        .sort(compareChecksChrono);
      const layout =
        unitHistory.length > 0
          ? unitHistory[unitHistory.length - 1].wheelLayout
          : resolvedJenis
            ? inferWheelLayout(resolvedJenis, info?.rawUnit)
            : '10_WHEELS';
      setFormLayout(layout);
      applyDefaultStatusesForLayout(layout);
      setFormHmKm(unitHistory.length > 0 ? String(unitHistory[unitHistory.length - 1].hmKm || '') : '');
    } else {
      const defaultJenis: TyrePressureAllowedJenis | '' =
        filterJenis !== 'ALL' ? filterJenis : '';
      setFormJenis(defaultJenis);
      setFormCnNew('');
      setFormHmKm('');
      const layout: WheelLayoutType = defaultJenis ? inferWheelLayout(defaultJenis) : '10_WHEELS';
      setFormLayout(layout);
      applyDefaultStatusesForLayout(layout);
    }

    setShowFormModal(true);
  };

  const handleOpenEditModal = (rec: TyrePressureCheckRecord) => {
    if (!canEdit) return;
    setEditingRecord(rec);
    setFormTanggal(rec.tanggal);

    const info = unitInfoByCn.get(rec.cnNew.toUpperCase());
    const resolvedJenis =
      (TYRE_PRESSURE_ALLOWED_JENIS.includes(rec.jenisUnit as any)
        ? (rec.jenisUnit as TyrePressureAllowedJenis)
        : info?.jenisKategori) || 'Dump Truck';

    setFormJenis(resolvedJenis);
    setFormCnNew(rec.cnNew);
    setFormHmKm(String(rec.hmKm));
    setFormLayout(rec.wheelLayout);

    const pMap: Record<string, string> = {};
    const sMap: Record<string, TyrePressureStatus> = {};
    getFlatPositions(rec.wheelLayout).forEach((pos) => {
      sMap[pos.positionCode] = 'OK_SESUAI';
    });

    rec.readings.forEach((r) => {
      const norm = normalizePositionCode(r.positionCode, rec.wheelLayout);
      pMap[norm] = String(r.psi);
      sMap[norm] = r.status === 'OK_TAMBAH_ANGIN' ? 'OK_TAMBAH_ANGIN' : 'OK_SESUAI';
    });

    setPsiInputs(pMap);
    setStatusInputs(sMap);
    setFormError('');
    setShowFormModal(true);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formTanggal) {
      setFormError('Tanggal pengecekan wajib diisi.');
      return;
    }
    if (!formJenis) {
      setFormError('Pilih Jenis Unit terlebih dahulu.');
      return;
    }
    if (!formCnNew) {
      setFormError('Pilih No Unit terlebih dahulu.');
      return;
    }
    const hmNum = Number(formHmKm);
    if (formHmKm === '' || Number.isNaN(hmNum) || hmNum < 0) {
      setFormError('HM/KM harus diisi angka yang valid (minimal 0).');
      return;
    }

    const positions = getFlatPositions(formLayout);
    const readings: TyrePressureReading[] = [];
    for (const pos of positions) {
      const rawVal = (psiInputs[pos.positionCode] || '').trim();
      if (!rawVal) continue;
      const numVal = Number(rawVal);
      if (Number.isNaN(numVal) || numVal <= 0 || numVal > 300) {
        setFormError(`Nilai PSI pada posisi ${pos.positionLabel} tidak valid (1 - 300 PSI).`);
        return;
      }
      readings.push({
        positionCode: pos.positionCode,
        positionLabel: pos.positionLabel,
        psi: numVal,
        status: statusInputs[pos.positionCode] || 'OK_SESUAI',
      });
    }

    if (readings.length === 0) {
      setFormError('Isi minimal satu posisi ban dengan nilai PSI.');
      return;
    }

    const matchedUnit = unitInfoByCn.get(formCnNew.toUpperCase());
    const namaAlat = matchedUnit ? matchedUnit.namaAlat : editingRecord?.namaAlat || formCnNew;

    const res = onSavePressureCheck(
      {
        tanggal: formTanggal,
        jenisUnit: formJenis,
        cnNew: formCnNew,
        namaAlat,
        hmKm: hmNum,
        wheelLayout: formLayout,
        readings,
        createdBy: currentUser.fullName || currentUser.username,
      },
      editingRecord?.id
    );

    if (res.success) {
      setShowFormModal(false);
    } else {
      setFormError(res.message);
    }
  };

  // Data histori untuk modal Tren Unit
  const trendData = useMemo(() => {
    if (!trendUnitCn) return null;
    const rows = enrichedChecks
      .filter((r) => r.cnNew.trim().toUpperCase() === trendUnitCn.trim().toUpperCase())
      .sort(compareChecksChrono);
    if (rows.length === 0) return null;

    const latestLayout = rows[rows.length - 1].wheelLayout;
    const layoutPos = getFlatPositions(latestLayout);
    const seenCodes = new Set(layoutPos.map((p) => p.positionCode));
    const extraCodes: string[] = [];
    rows.forEach((r) => {
      r.enrichedReadings.forEach((rd) => {
        if (!seenCodes.has(rd.normalizedCode)) {
          seenCodes.add(rd.normalizedCode);
          extraCodes.push(rd.normalizedCode);
        }
      });
    });

    const columns = [
      ...layoutPos.map((p) => ({ code: p.positionCode, label: p.positionLabel })),
      ...extraCodes.map((c) => ({ code: c, label: c })),
    ];

    return {
      cnNew: rows[rows.length - 1].cnNew,
      namaAlat: rows[rows.length - 1].namaAlat,
      rowsDesc: [...rows].reverse(),
      columns,
    };
  }, [trendUnitCn, enrichedChecks]);

  const handleOpenPrintPreview = () => {
    if (!canExport) return;

    if (viewMode === 'MATRIX_31') {
      const monthLabel = formatMonthLabel(selectedMonth);
      const filterParts = [
        filterJenis === 'ALL' ? 'Semua Jenis (DT/Support/WL)' : filterJenis,
        filterUnit === 'ALL' ? 'Semua Unit' : `Unit ${filterUnit}`,
      ];

      const matrixRows: Array<{
        cnNew: string;
        jenisUnit: string;
        positionLabel: string;
        prevMonthPsi: string;
        days: string[];
      }> = [];

      let addedAirCount = 0;
      let dropCount = 0;
      const sessionIds = new Set<string>();

      monthlyMatrixUnits.forEach((unitRow) => {
        unitRow.positions.forEach((posRow, pIdx) => {
          const days = posRow.days.map((d) => {
            if (!d.reading) return '-';
            if (d.record) sessionIds.add(d.record.id);
            if (d.reading.status === 'OK_TAMBAH_ANGIN') addedAirCount++;
            if (d.reading.delta !== null && d.reading.delta < 0) dropCount++;
            return d.reading.status === 'OK_TAMBAH_ANGIN'
              ? `${d.reading.psi}*`
              : String(d.reading.psi);
          });

          matrixRows.push({
            cnNew: pIdx === 0 ? unitRow.cnNew : '',
            jenisUnit: unitRow.jenisKategori,
            positionLabel: posRow.positionLabel,
            prevMonthPsi: posRow.prevMonthReading ? String(posRow.prevMonthReading.psi) : '-',
            days,
          });
        });
      });

      const generated = generateTyrePressureMonthlyMatrixPDF({
        monthLabel,
        filterInfo: filterParts.join(' · '),
        rows: matrixRows,
        stats: {
          totalUnits: monthlyMatrixUnits.length,
          totalSessions: sessionIds.size,
          addedAirCount,
          dropCount,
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
      return;
    }

    // SESSION_LIST mode
    const filterParts: string[] = [
      filterJenis === 'ALL' ? 'Semua Jenis' : filterJenis,
      filterUnit === 'ALL' ? 'Semua Unit' : `Unit ${filterUnit}`,
    ];
    if (startDate || endDate) {
      filterParts.push(`${startDate || 'Awal'} s/d ${endDate || 'Kini'}`);
    }
    if (deltaFilter === 'DROP') filterParts.push('Ada Penurunan PSI');
    if (deltaFilter === 'SHARP_DROP') filterParts.push('Turun >= 10 PSI');

    const unitSet = new Set(filteredSessions.map((r) => r.cnNew));
    const totalDrops = filteredSessions.reduce((acc, r) => acc + r.dropCount, 0);
    const totalSharp = filteredSessions.reduce((acc, r) => acc + r.sharpDropCount, 0);

    const generated = generateTyrePressureCheckPDF({
      records: filteredSessions.map((r) => {
        const readingsSummary = r.enrichedReadings
          .map((rd) => {
            const deltaText =
              rd.delta === null
                ? 'Awal'
                : rd.delta === 0
                  ? '0'
                  : rd.delta > 0
                    ? `+${rd.delta}`
                    : `${rd.delta}`;
            const statusText = rd.status === 'OK_TAMBAH_ANGIN' ? 'OK +Angin' : 'OK';
            return `${rd.positionCode}: ${rd.psi} (${deltaText} · ${statusText})`;
          })
          .join('  |  ');

        const worstDeltaLabel =
          r.minDelta === null
            ? 'Pengukuran Awal'
            : r.minDelta <= -10
              ? `Turun Tajam (${r.minDelta} PSI)`
              : r.minDelta < 0
                ? `Turun (${r.minDelta} PSI)`
                : 'Stabil / Aman';

        return {
          tanggal: r.tanggal,
          cnNew: r.cnNew,
          namaAlat: r.namaAlat,
          hmKm: r.hmKm,
          wheelLayoutLabel: TYRE_PRESSURE_LAYOUTS[r.wheelLayout]?.shortLabel || r.wheelLayout,
          readingsSummary,
          worstDeltaLabel,
        };
      }),
      stats: {
        totalChecks: filteredSessions.length,
        totalUnits: unitSet.size,
        dropCount: totalDrops,
        sharpDropCount: totalSharp,
      },
      filterInfo: filterParts.join(' · '),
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

  const activeLayoutDef = TYRE_PRESSURE_LAYOUTS[formLayout] || TYRE_PRESSURE_LAYOUTS['10_WHEELS'];

  return (
    <div className="space-y-5">
      {/* Header & Ringkasan KPI */}
      <div className="bg-stone-900 border border-stone-800 rounded-xl p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-stone-800">
          <div>
            <h2 className="text-lg font-bold text-stone-100 tracking-tight">
              Check Pressure Ban Armada
            </h2>
            <p className="text-xs text-stone-400 mt-1">
              Khusus unit Dump Truck, Support &amp; Wheel Loader (Modul 1) · {TYRE_PRESSURE_STANDARDS.note}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canExport && (
              <button
                type="button"
                onClick={handleOpenPrintPreview}
                disabled={viewMode === 'MATRIX_31' ? monthlyMatrixUnits.length === 0 : filteredSessions.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 disabled:opacity-40 text-stone-100 border border-stone-700 text-xs font-semibold transition whitespace-nowrap shrink-0"
              >
                <Printer className="w-4 h-4 text-amber-400" />
                <span>Print Preview (PDF / JPG)</span>
              </button>
            )}
            {canInsert && (
              <button
                type="button"
                onClick={() => handleOpenCreateModal()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Input Check Pressure</span>
              </button>
            )}
          </div>
        </div>

        {/* Standar Referensi Ringkas + 4 Metric Strip */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Reference Standard Dingin & Panas */}
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-lg bg-stone-950/60 border border-stone-800">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                <ThermometerSnowflake className="w-4 h-4 shrink-0" />
                <span>{TYRE_PRESSURE_STANDARDS.cold.title}</span>
              </div>
              <div className="mt-2 space-y-1 text-xs font-mono tabular-nums">
                <div className="flex justify-between text-stone-300">
                  <span className="text-stone-400">Depan:</span>
                  <span className="font-bold text-stone-100">{TYRE_PRESSURE_STANDARDS.cold.front}</span>
                </div>
                <div className="flex justify-between text-stone-300">
                  <span className="text-stone-400">Belakang:</span>
                  <span className="font-bold text-stone-100">{TYRE_PRESSURE_STANDARDS.cold.rear}</span>
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-stone-950/60 border border-stone-800">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <Flame className="w-4 h-4 shrink-0" />
                <span>{TYRE_PRESSURE_STANDARDS.hot.title}</span>
              </div>
              <div className="mt-2 space-y-1 text-xs font-mono tabular-nums">
                <div className="flex justify-between text-stone-300">
                  <span className="text-stone-400">Depan:</span>
                  <span className="font-bold text-stone-100">{TYRE_PRESSURE_STANDARDS.hot.front}</span>
                </div>
                <div className="flex justify-between text-stone-300">
                  <span className="text-stone-400">Belakang:</span>
                  <span className="font-bold text-stone-100">{TYRE_PRESSURE_STANDARDS.hot.rear}</span>
                </div>
              </div>
            </div>
          </div>

          {/* 4 Metric Strip */}
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-lg bg-stone-950/60 border border-stone-800">
              <div className="text-xs text-stone-400">Total Sesi</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-stone-100 mt-1">
                {monitoringStats.totalChecks}
              </div>
              <div className="text-[11px] text-stone-500 mt-0.5">
                Hari ini · <span className="font-mono tabular-nums text-stone-300">{monitoringStats.todayChecks}</span>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-stone-950/60 border border-stone-800">
              <div className="text-xs text-stone-400">Unit Terpantau</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-stone-100 mt-1">
                {monitoringStats.monitoredUnitsCount}
              </div>
              <div className="text-[11px] text-stone-500 mt-0.5">
                Dari <span className="font-mono tabular-nums text-stone-300">{allowedUnits.length}</span> unit
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-stone-950/60 border border-stone-800">
              <div className="text-xs text-stone-400">Ban Turun PSI</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-amber-400 mt-1">
                {monitoringStats.activeDropPositions}
              </div>
              <div className="text-[11px] text-stone-500 mt-0.5">
                Vs ukur sblmnya
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-stone-950/60 border border-stone-800">
              <div className="text-xs text-stone-400">Tambah Angin</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-sky-400 mt-1">
                {monitoringStats.activeAddedAirPositions}
              </div>
              <div className="text-[11px] text-stone-500 mt-0.5">
                Status +Angin terbaru
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Toolbar Filter & View Mode Switcher */}
      <div className="bg-stone-900 border border-stone-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-stone-800/80">
          {/* Switcher Tabel Tgl 1-31 vs Daftar Sesi Input */}
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-stone-950 border border-stone-800 self-start">
            <button
              type="button"
              onClick={() => setViewMode('MATRIX_31')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition whitespace-nowrap ${
                viewMode === 'MATRIX_31'
                  ? 'bg-emerald-600 text-white'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>Tabel Tgl 1–31 (Monitoring Pressure)</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('SESSION_LIST')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition whitespace-nowrap ${
                viewMode === 'SESSION_LIST'
                  ? 'bg-emerald-600 text-white'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>Daftar Sesi Input ({filteredSessions.length})</span>
            </button>
          </div>

          {viewMode === 'MATRIX_31' && (
            <label className="inline-flex items-center gap-2 text-xs text-stone-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyCheckedUnitsInMonth}
                onChange={(e) => setOnlyCheckedUnitsInMonth(e.target.checked)}
                className="rounded border-stone-700 bg-stone-950 text-emerald-500 focus:ring-emerald-500"
              />
              <span>Hanya tampilkan unit yang sudah dicek bulan ini</span>
            </label>
          )}
        </div>

        {/* Baris Filter Bersama */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {viewMode === 'MATRIX_31' ? (
            <div>
              <label className="block text-[11px] text-stone-400 mb-1">Bulan &amp; Tahun</label>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-[11px] text-stone-400 mb-1">Dari Tanggal</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[11px] text-stone-400 mb-1">Sampai Tanggal</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
            </>
          )}

          {/* Filter Jenis Unit */}
          <div>
            <label className="block text-[11px] text-stone-400 mb-1">Jenis Unit</label>
            <select
              value={filterJenis}
              onChange={(e) => setFilterJenis(e.target.value as any)}
              className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 focus:outline-none focus:border-emerald-500"
            >
              <option value="ALL">Semua Jenis (DT / Support / WL)</option>
              {TYRE_PRESSURE_ALLOWED_JENIS.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
          </div>

          {/* Filter No Unit */}
          <div>
            <label className="block text-[11px] text-stone-400 mb-1">No Unit</label>
            <select
              value={filterUnit}
              onChange={(e) => setFilterUnit(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 focus:outline-none focus:border-emerald-500"
            >
              <option value="ALL">Semua No Unit</option>
              {unitOptionsForFilter.map((u) => (
                <option key={u.cnNew} value={u.cnNew}>
                  {u.cnNew} · {u.namaAlat}
                </option>
              ))}
            </select>
          </div>

          {/* Search */}
          <div className={viewMode === 'MATRIX_31' ? 'lg:col-span-2' : ''}>
            <label className="block text-[11px] text-stone-400 mb-1">Pencarian Cepat</label>
            <div className="relative">
              <Search className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari CN unit atau nama alat..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 placeholder-stone-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {viewMode === 'MATRIX_31' ? (
            <div>
              <label className="block text-[11px] text-stone-400 mb-1">Keterangan Sel</label>
              <div className="px-3 py-2 rounded-lg bg-stone-950/70 border border-stone-800 text-[11px] text-stone-400 truncate">
                Klik sel untuk Input / Edit
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-[11px] text-stone-400 mb-1">Urutkan</label>
              <div className="flex items-center gap-1.5">
                <ArrowUpDown className="w-4 h-4 text-stone-500 shrink-0" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="w-full px-2.5 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 focus:outline-none focus:border-emerald-500"
                >
                  <option value="DATE_DESC">Terbaru</option>
                  <option value="DATE_ASC">Terlama</option>
                  <option value="DROP_DESC">Penurunan Terbesar</option>
                  <option value="UNIT_ASC">Unit A-Z</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {viewMode === 'SESSION_LIST' && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-800/70">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-stone-950 border border-stone-800">
              <button
                type="button"
                onClick={() => setDeltaFilter('ALL')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition ${
                  deltaFilter === 'ALL' ? 'bg-stone-800 text-stone-100' : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                Semua Data
              </button>
              <button
                type="button"
                onClick={() => setDeltaFilter('DROP')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition ${
                  deltaFilter === 'DROP' ? 'bg-amber-600/30 text-amber-200' : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                Ada Penurunan PSI
              </button>
              <button
                type="button"
                onClick={() => setDeltaFilter('SHARP_DROP')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition ${
                  deltaFilter === 'SHARP_DROP' ? 'bg-rose-600/30 text-rose-200' : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                Turun &ge; 10 PSI
              </button>
            </div>
            <div className="text-xs text-stone-400 font-mono tabular-nums">
              {filteredSessions.length} sesi tercatat
            </div>
          </div>
        )}
      </div>

      {/* VIEW 1: TABEL MATRIKS TANGGAL 1 - 31 (Baris Posisi & Pressure Sebelum-sebelumnya) */}
      {viewMode === 'MATRIX_31' && (
        <div className="bg-stone-900 border border-stone-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-stone-800 flex flex-wrap items-center justify-between gap-2 bg-stone-950/50">
            <div>
              <h3 className="text-sm font-bold text-stone-100">
                Tabel Monitoring Check Pressure Harian — {formatMonthLabel(selectedMonth)}
              </h3>
              <p className="text-[11px] text-stone-400">
                Kolom menampilkan tanggal 1–31; setiap baris menampilkan posisi ban (#1–#10) dan riwayat PSI sebelum-sebelumnya.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-400">
              <span className="inline-flex items-center gap-1">
                <span className="px-1.5 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 font-mono">115</span>
                <span>OK Sesuai</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="px-1.5 py-0.5 rounded bg-sky-950/60 border border-sky-500/40 text-sky-300 font-mono">115+</span>
                <span>OK +Angin</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="px-1.5 py-0.5 rounded bg-amber-950/60 border border-amber-500/40 text-amber-300 font-mono">105↓</span>
                <span>Turun PSI</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="px-1.5 py-0.5 rounded bg-rose-950/60 border border-rose-500/40 text-rose-300 font-mono">95↓↓</span>
                <span>Turun &ge;10 PSI</span>
              </span>
            </div>
          </div>

          {monthlyMatrixUnits.length === 0 ? (
            <div className="py-14 px-6 text-center">
              <Gauge className="w-10 h-10 text-stone-600 mx-auto mb-3" />
              <h3 className="text-sm font-semibold text-stone-200">
                Belum ada unit yang ditampilkan untuk filter ini
              </h3>
              <p className="text-xs text-stone-400 mt-1 max-w-md mx-auto">
                Pastikan unit Dump Truck, Support, atau Wheel Loader sudah terdaftar di Modul 1, atau nonaktifkan filter &ldquo;Hanya tampilkan unit yang sudah dicek bulan ini&rdquo;.
              </p>
              {canInsert && (
                <button
                  type="button"
                  onClick={() => handleOpenCreateModal()}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>Input Check Pressure Baru</span>
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[68vh]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-20 bg-stone-950 border-b border-stone-800">
                  <tr className="text-[11px] font-semibold text-stone-300">
                    <th className="sticky left-0 z-30 bg-stone-950 py-2.5 px-3 border-r border-stone-800 min-w-[135px] whitespace-nowrap">
                      Unit (Jenis)
                    </th>
                    <th className="sticky left-[135px] z-30 bg-stone-950 py-2.5 px-3 border-r border-stone-800 min-w-[175px] whitespace-nowrap">
                      Posisi Ban
                    </th>
                    <th className="sticky left-[310px] z-30 bg-stone-950 py-2.5 px-2.5 border-r border-stone-700 min-w-[62px] text-center whitespace-nowrap text-amber-300">
                      Sblm
                    </th>
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((dayNum) => (
                      <th
                        key={dayNum}
                        className="py-2.5 px-1.5 text-center font-mono tabular-nums min-w-[52px] border-r border-stone-800/70"
                      >
                        {String(dayNum).padStart(2, '0')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-800/80">
                  {monthlyMatrixUnits.map((unitRow) =>
                    unitRow.positions.map((posRow, posIdx) => {
                      const isFirstRowOfUnit = posIdx === 0;
                      const isLastRowOfUnit = posIdx === unitRow.positions.length - 1;
                      return (
                        <tr
                          key={`${unitRow.cnNew}-${posRow.positionCode}`}
                          className={`hover:bg-stone-800/25 transition-colors ${
                            isLastRowOfUnit ? 'border-b-2 border-stone-700' : ''
                          }`}
                        >
                          {/* Sticky Col 1: Unit */}
                          <td className="sticky left-0 z-10 bg-stone-900 py-2 px-3 border-r border-stone-800 align-top">
                            {isFirstRowOfUnit ? (
                              <div className="space-y-0.5">
                                <div className="font-bold text-stone-100 whitespace-nowrap">{unitRow.cnNew}</div>
                                <div className="text-[10px] text-emerald-400 font-medium whitespace-nowrap">
                                  {unitRow.jenisKategori}
                                </div>
                                <div className="text-[10px] text-stone-400 max-w-[115px] truncate" title={unitRow.namaAlat}>
                                  {unitRow.namaAlat}
                                </div>
                                {unitRow.hasMonthData && (
                                  <button
                                    type="button"
                                    onClick={() => setTrendUnitCn(unitRow.cnNew)}
                                    className="mt-1 inline-flex items-center gap-1 text-[10px] text-sky-400 hover:text-sky-300 font-medium"
                                  >
                                    <History className="w-3 h-3" />
                                    <span>Tren</span>
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span className="text-[10px] text-stone-600 font-mono">{unitRow.cnNew}</span>
                            )}
                          </td>

                          {/* Sticky Col 2: Posisi Ban */}
                          <td className="sticky left-[135px] z-10 bg-stone-900 py-2 px-3 border-r border-stone-800 whitespace-nowrap text-stone-200 font-medium">
                            {posRow.positionLabel}
                          </td>

                          {/* Sticky Col 3: PSI Terakhir Sebelum Bulan Ini */}
                          <td className="sticky left-[310px] z-10 bg-stone-950/90 py-2 px-2 border-r border-stone-700 text-center font-mono tabular-nums whitespace-nowrap">
                            {posRow.prevMonthReading ? (
                              <div title={`Terakhir sebelum bulan ini: ${posRow.prevMonthReading.tanggal}`}>
                                <div className="font-bold text-amber-300">{posRow.prevMonthReading.psi}</div>
                                <div className="text-[9px] text-stone-500">
                                  {posRow.prevMonthReading.tanggal.slice(5)}
                                </div>
                              </div>
                            ) : (
                              <span className="text-stone-600">-</span>
                            )}
                          </td>

                          {/* Kolom Tanggal 1 - 31 */}
                          {posRow.days.map((cell) => {
                            if (!cell.reading) {
                              return (
                                <td
                                  key={cell.day}
                                  className="py-1.5 px-1 border-r border-stone-800/60 text-center align-middle"
                                >
                                  {canInsert ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleOpenCreateModal({
                                          jenis: unitRow.jenisKategori as TyrePressureAllowedJenis,
                                          cnNew: unitRow.cnNew,
                                          tanggal: cell.dateStr,
                                        })
                                      }
                                      className="w-full h-7 rounded text-stone-700 hover:text-emerald-400 hover:bg-stone-800/70 transition text-[11px] font-mono"
                                      title={`Input Check Pressure ${unitRow.cnNew} tgl ${cell.dateStr}`}
                                    >
                                      ·
                                    </button>
                                  ) : (
                                    <span className="text-stone-700 font-mono">·</span>
                                  )}
                                </td>
                              );
                            }

                            const rd = cell.reading;
                            const isAddedAir = rd.status === 'OK_TAMBAH_ANGIN';
                            const isSharpDrop = rd.delta !== null && rd.delta <= -10;
                            const isDrop = rd.delta !== null && rd.delta < 0;

                            let cellClass = 'bg-emerald-950/45 border-emerald-500/35 text-emerald-200';
                            if (isSharpDrop) {
                              cellClass = 'bg-rose-950/60 border-rose-500/50 text-rose-200';
                            } else if (isDrop) {
                              cellClass = 'bg-amber-950/50 border-amber-500/45 text-amber-200';
                            } else if (isAddedAir) {
                              cellClass = 'bg-sky-950/50 border-sky-500/45 text-sky-200';
                            }

                            const deltaShort =
                              rd.delta === null
                                ? ''
                                : rd.delta > 0
                                  ? `+${rd.delta}`
                                  : rd.delta < 0
                                    ? `${rd.delta}`
                                    : '0';

                            const tooltipText = [
                              `${unitRow.cnNew} · ${posRow.positionLabel}`,
                              `Tgl: ${cell.dateStr} (HM/KM: ${cell.record?.hmKm?.toLocaleString('id-ID')})`,
                              `PSI: ${rd.psi} PSI${rd.prevPsi !== null ? ` (Sblm: ${rd.prevPsi}, Selisih: ${deltaShort})` : ' (Awal)'}`,
                              `Status: ${isAddedAir ? 'OK setelah penambahan angin' : 'OK - Pressure sesuai'}`,
                            ].join('\n');

                            return (
                              <td
                                key={cell.day}
                                className="py-1 px-1 border-r border-stone-800/60 text-center align-middle"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (canEdit && cell.record) {
                                      handleOpenEditModal(cell.record);
                                    } else {
                                      setTrendUnitCn(unitRow.cnNew);
                                    }
                                  }}
                                  title={tooltipText}
                                  className={`w-full px-1 py-0.5 rounded border font-mono tabular-nums transition hover:brightness-125 ${cellClass}`}
                                >
                                  <div className="text-[11px] font-bold leading-tight">
                                    {rd.psi}
                                    {isAddedAir ? '+' : ''}
                                  </div>
                                  {deltaShort !== '' && (
                                    <div className="text-[9px] leading-tight opacity-85">
                                      {deltaShort}
                                    </div>
                                  )}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: DAFTAR SESI INPUT (Edit / Hapus / Detail per Pengukuran) */}
      {viewMode === 'SESSION_LIST' && (
        <div className="bg-stone-900 border border-stone-800 rounded-xl overflow-hidden">
          {filteredSessions.length === 0 ? (
            <div className="py-14 px-6 text-center">
              <Gauge className="w-10 h-10 text-stone-600 mx-auto mb-3" />
              <h3 className="text-sm font-semibold text-stone-200">
                {enrichedChecks.length === 0
                  ? 'Belum ada data Check Pressure'
                  : 'Tidak ada data yang cocok dengan filter'}
              </h3>
              <p className="text-xs text-stone-400 mt-1 max-w-md mx-auto">
                Mulai catat tekanan angin ban per unit untuk memantau selisih PSI dari pengukuran sebelumnya.
              </p>
              {enrichedChecks.length === 0 && canInsert && (
                <button
                  type="button"
                  onClick={() => handleOpenCreateModal()}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>Catat Check Pressure Pertama</span>
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-stone-950/70 border-b border-stone-800 text-[11px] font-semibold text-stone-400">
                    <th className="py-3 px-4 whitespace-nowrap">Tanggal</th>
                    <th className="py-3 px-4 whitespace-nowrap">Jenis &amp; Unit · HM/KM</th>
                    <th className="py-3 px-4">Hasil Check PSI, Status &amp; Perbandingan Sebelumnya</th>
                    <th className="py-3 px-4 whitespace-nowrap">Ringkasan</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-800/80 text-xs">
                  {filteredSessions.map((rec) => {
                    const layoutLabel = TYRE_PRESSURE_LAYOUTS[rec.wheelLayout]?.shortLabel || rec.wheelLayout;
                    const unitMeta = unitInfoByCn.get(rec.cnNew.toUpperCase());
                    const jenisText = rec.jenisUnit || unitMeta?.jenisKategori || '-';

                    return (
                      <tr key={rec.id} className="hover:bg-stone-800/30 transition-colors align-top">
                        <td className="py-3.5 px-4 whitespace-nowrap font-mono tabular-nums text-stone-200">
                          <div className="flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-stone-500" />
                            <span>{rec.tanggal}</span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="text-[10px] font-semibold text-emerald-400">{jenisText}</div>
                          <div className="font-bold text-stone-100">{rec.cnNew}</div>
                          <div className="text-[11px] text-stone-400 mt-0.5 max-w-[180px] truncate">
                            {rec.namaAlat}
                          </div>
                          <div className="text-[11px] text-stone-400 font-mono tabular-nums mt-0.5">
                            HM/KM {rec.hmKm.toLocaleString('id-ID')} · {layoutLabel}
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                            {rec.enrichedReadings.map((rd) => {
                              let toneClass = 'bg-stone-950/80 border-stone-800 text-stone-200';
                              let deltaBadge = 'Awal';
                              let DeltaIcon = Minus;

                              if (rd.delta !== null) {
                                if (rd.delta <= -10) {
                                  toneClass = 'bg-rose-950/40 border-rose-500/40 text-rose-100';
                                  deltaBadge = `${rd.delta} PSI`;
                                  DeltaIcon = TrendingDown;
                                } else if (rd.delta < 0) {
                                  toneClass = 'bg-amber-950/35 border-amber-500/40 text-amber-100';
                                  deltaBadge = `${rd.delta} PSI`;
                                  DeltaIcon = TrendingDown;
                                } else if (rd.delta > 0) {
                                  toneClass = 'bg-emerald-950/30 border-emerald-500/35 text-emerald-100';
                                  deltaBadge = `+${rd.delta} PSI`;
                                  DeltaIcon = TrendingUp;
                                } else {
                                  toneClass = 'bg-stone-950/80 border-stone-700 text-stone-200';
                                  deltaBadge = '0 PSI';
                                  DeltaIcon = Minus;
                                }
                              }

                              const statusLabel =
                                rd.status === 'OK_TAMBAH_ANGIN'
                                  ? 'OK +Angin'
                                  : 'OK Sesuai';

                              return (
                                <div
                                  key={rd.positionCode}
                                  className={`px-2.5 py-1.5 rounded-lg border ${toneClass}`}
                                >
                                  <div className="flex items-center justify-between gap-1 text-[10px] text-stone-400">
                                    <span className="font-semibold text-stone-200">{rd.positionCode}</span>
                                    <span className="inline-flex items-center gap-0.5 font-mono tabular-nums">
                                      <DeltaIcon className="w-3 h-3" />
                                      {deltaBadge}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 flex items-baseline justify-between gap-1 font-mono tabular-nums">
                                    <span className="text-sm font-bold">{rd.psi}</span>
                                    <span className="text-[10px] text-stone-400">
                                      {rd.prevPsi !== null ? `sblm ${rd.prevPsi}` : 'baru'}
                                    </span>
                                  </div>
                                  <div className={`text-[10px] mt-0.5 truncate ${rd.status === 'OK_TAMBAH_ANGIN' ? 'text-sky-300' : 'text-stone-400'}`}>
                                    {statusLabel}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {rec.sharpDropCount > 0 ? (
                            <div className="inline-flex items-center gap-1.5 text-rose-300 font-medium">
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                              <span>Turun Tajam ({rec.sharpDropCount} ban)</span>
                            </div>
                          ) : rec.dropCount > 0 ? (
                            <div className="inline-flex items-center gap-1.5 text-amber-300 font-medium">
                              <TrendingDown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              <span>Turun ({rec.dropCount} ban)</span>
                            </div>
                          ) : rec.minDelta === null ? (
                            <span className="text-stone-400">Data Awal</span>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              <span>Stabil / Naik</span>
                            </div>
                          )}
                          {rec.addedAirCount > 0 && (
                            <div className="text-[11px] text-sky-300 mt-1">
                              +{rec.addedAirCount} ban tambah angin
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setTrendUnitCn(rec.cnNew)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 text-[11px] font-medium transition"
                              title="Lihat Tren Pengukuran Unit Ini"
                            >
                              <History className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Tren</span>
                            </button>

                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => handleOpenEditModal(rec)}
                                className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700 transition"
                                title="Edit Check Pressure"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(rec)}
                                className="p-1.5 rounded-lg bg-stone-800 hover:bg-rose-900/60 text-stone-300 hover:text-rose-200 border border-stone-700 hover:border-rose-500/40 transition"
                                title="Hapus Check Pressure"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
      )}

      {/* Modal Form Input / Edit Check Pressure */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-stone-900 border border-stone-700 rounded-xl w-full max-w-5xl shadow-2xl my-auto overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-stone-800">
              <div>
                <h3 className="text-base font-bold text-stone-100">
                  {editingRecord ? `Edit Check Pressure · ${editingRecord.cnNew}` : 'Input Check Pressure Ban'}
                </h3>
                <p className="text-xs text-stone-400 mt-0.5">
                  Pilih Jenis Unit terlebih dahulu (Dump Truck, Support, atau Wheel Loader), lalu pilih No Unit dan isi PSI tiap posisi (#1–#10).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-stone-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-5 space-y-5 max-h-[84vh] overflow-y-auto">
              {/* Header Standar Pressure Kondisi Dingin & Operasi/Panas */}
              <div className="rounded-xl bg-stone-950 border border-stone-800 p-4 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-stone-900/90 border border-stone-800">
                    <div className="flex items-center gap-2 text-xs font-bold text-sky-300">
                      <ThermometerSnowflake className="w-4 h-4 shrink-0" />
                      <span>&ldquo;{TYRE_PRESSURE_STANDARDS.cold.title}&rdquo;</span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                      <div className="px-2.5 py-1.5 rounded bg-stone-950 border border-stone-800">
                        <span className="text-stone-400">Depan: </span>
                        <span className="font-bold text-stone-100">{TYRE_PRESSURE_STANDARDS.cold.front}</span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded bg-stone-950 border border-stone-800">
                        <span className="text-stone-400">Belakang: </span>
                        <span className="font-bold text-stone-100">{TYRE_PRESSURE_STANDARDS.cold.rear}</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-stone-900/90 border border-stone-800">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                      <Flame className="w-4 h-4 shrink-0" />
                      <span>&ldquo;{TYRE_PRESSURE_STANDARDS.hot.title}&rdquo;</span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                      <div className="px-2.5 py-1.5 rounded bg-stone-950 border border-stone-800">
                        <span className="text-stone-400">Depan: </span>
                        <span className="font-bold text-stone-100">{TYRE_PRESSURE_STANDARDS.hot.front}</span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded bg-stone-950 border border-stone-800">
                        <span className="text-stone-400">Belakang: </span>
                        <span className="font-bold text-stone-100">{TYRE_PRESSURE_STANDARDS.hot.rear}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="text-xs font-semibold text-emerald-300 text-center">
                  {TYRE_PRESSURE_STANDARDS.note}
                </div>
              </div>

              {formError && (
                <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-500/50 text-xs text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Baris Identitas: Tanggal, 1. Jenis Unit, 2. No Unit, HM/KM */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1.5">
                    Tanggal Pengecekan
                  </label>
                  <input
                    type="date"
                    value={formTanggal}
                    onChange={(e) => setFormTanggal(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-xs text-stone-100 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1.5">
                    1. Pilih Jenis Unit (Modul 1)
                  </label>
                  <select
                    value={formJenis}
                    onChange={(e) => handleSelectFormJenis(e.target.value as TyrePressureAllowedJenis | '')}
                    required
                    className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-xs text-stone-100 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">-- Pilih Jenis Unit --</option>
                    {TYRE_PRESSURE_ALLOWED_JENIS.map((jenisOpt) => {
                      const count = allowedUnits.filter((u) => u.jenisKategori === jenisOpt).length;
                      return (
                        <option key={jenisOpt} value={jenisOpt}>
                          {jenisOpt} ({count} Unit)
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1.5">
                    2. Pilih No Unit
                  </label>
                  <select
                    value={formCnNew}
                    onChange={(e) => handleSelectFormUnit(e.target.value)}
                    disabled={!formJenis}
                    required
                    className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-xs text-stone-100 focus:outline-none focus:border-emerald-500 disabled:opacity-50"
                  >
                    <option value="">
                      {formJenis
                        ? unitsForSelectedFormJenis.length > 0
                          ? '-- Pilih No Unit --'
                          : `-- Tidak ada unit ${formJenis} di Modul 1 --`
                        : '-- Pilih Jenis Unit dahulu --'}
                    </option>
                    {unitsForSelectedFormJenis.map((u) => (
                      <option key={u.id} value={u.cnNew}>
                        {u.cnNew} · {u.namaAlat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1.5">
                    HM / KM Saat Ukur
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={formHmKm}
                    onChange={(e) => setFormHmKm(e.target.value)}
                    placeholder="Contoh: 12450"
                    required
                    className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-xs text-stone-100 font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Pilihan Layout Roda */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-stone-800">
                <div className="flex items-center gap-2 text-xs text-stone-300">
                  <Truck className="w-4 h-4 text-emerald-400" />
                  <span>Konfigurasi Posisi Roda:</span>
                  <span className="text-stone-400">{activeLayoutDef.label}</span>
                </div>

                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-stone-950 border border-stone-800 self-start sm:self-auto">
                  {(['4_WHEELS', '6_WHEELS', '10_WHEELS'] as WheelLayoutType[]).map((layoutKey) => (
                    <button
                      key={layoutKey}
                      type="button"
                      onClick={() => {
                        setFormLayout(layoutKey);
                        setStatusInputs((prev) => {
                          const next = { ...prev };
                          getFlatPositions(layoutKey).forEach((pos) => {
                            if (!next[pos.positionCode]) next[pos.positionCode] = 'OK_SESUAI';
                          });
                          return next;
                        });
                      }}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition whitespace-nowrap ${
                        formLayout === layoutKey
                          ? 'bg-emerald-600 text-white'
                          : 'text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      {TYRE_PRESSURE_LAYOUTS[layoutKey].shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              {/* Grid Input PSI + Status per As Roda (#1 - #10) */}
              <div className="space-y-4">
                {activeLayoutDef.axles.map((axle) => {
                  const renderWheelSlot = (pos: { positionCode: string; positionLabel: string }) => {
                    const prev = previousReadingsForForm.get(pos.positionCode);
                    const rawInput = psiInputs[pos.positionCode] || '';
                    const numInput = rawInput !== '' ? Number(rawInput) : NaN;
                    const liveDelta =
                      prev && !Number.isNaN(numInput) && numInput > 0
                        ? Number((numInput - prev.psi).toFixed(1))
                        : null;

                    let deltaColor = 'text-stone-400';
                    let deltaText = prev ? `Sblm: ${prev.psi} PSI` : 'Belum ada data sblmnya';
                    if (liveDelta !== null) {
                      if (liveDelta <= -10) {
                        deltaColor = 'text-rose-400 font-semibold';
                        deltaText = `Selisih ${liveDelta} PSI (Turun Tajam)`;
                      } else if (liveDelta < 0) {
                        deltaColor = 'text-amber-400 font-semibold';
                        deltaText = `Selisih ${liveDelta} PSI (Turun)`;
                      } else if (liveDelta > 0) {
                        deltaColor = 'text-emerald-400 font-semibold';
                        deltaText = `Selisih +${liveDelta} PSI (Naik)`;
                      } else {
                        deltaColor = 'text-stone-300 font-semibold';
                        deltaText = 'Selisih 0 PSI (Tetap)';
                      }
                    }

                    const selectedStatus: TyrePressureStatus =
                      statusInputs[pos.positionCode] || 'OK_SESUAI';

                    return (
                      <div
                        key={pos.positionCode}
                        className="p-3 rounded-lg bg-stone-950 border border-stone-800 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-xs font-bold text-stone-100 leading-snug">
                            {pos.positionLabel}
                          </div>
                          {prev && (
                            <div className="text-right font-mono tabular-nums shrink-0">
                              <div className="text-[11px] text-stone-300">Sblm: {prev.psi} PSI</div>
                              <div className="text-[10px] text-stone-500">{prev.tanggal}</div>
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {/* Input Angka PSI */}
                          <div className="relative">
                            <input
                              type="number"
                              step="0.5"
                              min="1"
                              max="300"
                              value={rawInput}
                              onChange={(e) =>
                                setPsiInputs((curr) => ({
                                  ...curr,
                                  [pos.positionCode]: e.target.value,
                                }))
                              }
                              placeholder={prev ? `${prev.psi}` : 'PSI'}
                              className="w-full pr-10 pl-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-sm font-mono tabular-nums font-bold text-stone-100 placeholder-stone-600 focus:outline-none focus:border-emerald-500"
                            />
                            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono text-stone-500">
                              PSI
                            </span>
                          </div>

                          {/* Dropdown Status per Posisi */}
                          <select
                            value={selectedStatus}
                            onChange={(e) =>
                              setStatusInputs((curr) => ({
                                ...curr,
                                [pos.positionCode]: e.target.value as TyrePressureStatus,
                              }))
                            }
                            aria-label={`Status ${pos.positionLabel}`}
                            className={`w-full px-2.5 py-2 rounded-lg border text-[11px] font-medium focus:outline-none focus:border-emerald-500 ${
                              selectedStatus === 'OK_TAMBAH_ANGIN'
                                ? 'bg-sky-950/60 border-sky-500/50 text-sky-200'
                                : 'bg-stone-900 border-stone-700 text-stone-200'
                            }`}
                          >
                            {TYRE_PRESSURE_STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className={`text-[11px] font-mono tabular-nums ${deltaColor}`}>
                          {deltaText}
                        </div>
                      </div>
                    );
                  };

                  return (
                    <div key={axle.axleTitle} className="space-y-2">
                      <div className="text-xs font-semibold text-stone-300">{axle.axleTitle}</div>
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                        <div className="space-y-2">
                          <div className="text-[11px] text-stone-500">Sisi Kiri (Left)</div>
                          <div className={`grid gap-2.5 ${axle.left.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                            {axle.left.map(renderWheelSlot)}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <div className="text-[11px] text-stone-500">Sisi Kanan (Right)</div>
                          <div className={`grid gap-2.5 ${axle.right.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                            {axle.right.map(renderWheelSlot)}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-stone-800">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-semibold transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
                >
                  {editingRecord ? 'Simpan Perubahan' : 'Simpan Check Pressure'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tren & Histori Per Unit */}
      {trendData && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-stone-900 border border-stone-700 rounded-xl w-full max-w-5xl shadow-2xl my-auto overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-stone-800">
              <div>
                <h3 className="text-base font-bold text-stone-100">
                  Riwayat &amp; Tren Pressure Angin · {trendData.cnNew}
                </h3>
                <p className="text-xs text-stone-400 mt-0.5">
                  {trendData.namaAlat} · {trendData.rowsDesc.length} kali pemeriksaan tercatat
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTrendUnitCn(null)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-stone-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 max-h-[75vh] overflow-auto">
              <div className="overflow-x-auto border border-stone-800 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-stone-950 border-b border-stone-800 text-stone-400">
                      <th className="py-2.5 px-3 whitespace-nowrap">Tanggal</th>
                      <th className="py-2.5 px-3 whitespace-nowrap text-right">HM / KM</th>
                      {trendData.columns.map((col) => (
                        <th key={col.code} className="py-2.5 px-3 whitespace-nowrap text-center">
                          <div className="font-bold text-stone-200">{col.code}</div>
                          <div className="text-[10px] font-normal text-stone-500">{col.label.replace(/^#\d+\s*-\s*/, '')}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-800">
                    {trendData.rowsDesc.map((row) => {
                      const map = new Map<string, EnrichedReading>(
                        row.enrichedReadings.map((r) => [r.normalizedCode, r])
                      );
                      return (
                        <tr key={row.id} className="hover:bg-stone-800/30">
                          <td className="py-2.5 px-3 font-mono tabular-nums text-stone-200 whitespace-nowrap">
                            {row.tanggal}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-stone-300 text-right whitespace-nowrap">
                            {row.hmKm.toLocaleString('id-ID')}
                          </td>
                          {trendData.columns.map((col) => {
                            const rd = map.get(col.code);
                            if (!rd) {
                              return (
                                <td key={col.code} className="py-2.5 px-3 text-center text-stone-600 font-mono">
                                  -
                                </td>
                              );
                            }
                            let deltaCls = 'text-stone-400';
                            if (rd.delta !== null) {
                              if (rd.delta <= -10) deltaCls = 'text-rose-400 font-semibold';
                              else if (rd.delta < 0) deltaCls = 'text-amber-400 font-semibold';
                              else if (rd.delta > 0) deltaCls = 'text-emerald-400';
                            }
                            const deltaLabel =
                              rd.delta === null
                                ? 'awal'
                                : rd.delta > 0
                                  ? `+${rd.delta}`
                                  : `${rd.delta}`;

                            return (
                              <td key={col.code} className="py-2.5 px-3 text-center font-mono tabular-nums whitespace-nowrap">
                                <div className="font-bold text-stone-100">
                                  {rd.psi}
                                  {rd.status === 'OK_TAMBAH_ANGIN' ? (
                                    <span className="text-sky-400 text-[10px] ml-0.5">+</span>
                                  ) : null}
                                </div>
                                <div className={`text-[10px] ${deltaCls}`}>{deltaLabel}</div>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-stone-900 border border-stone-700 rounded-xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-stone-100">Hapus Catatan Check Pressure?</h4>
                <p className="text-xs text-stone-400 mt-1">
                  Data pemeriksaan unit <span className="font-semibold text-stone-200">{deleteTarget.cnNew}</span> pada tanggal{' '}
                  <span className="font-mono text-stone-200">{deleteTarget.tanggal}</span> akan dihapus dan disinkronkan.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-semibold transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeletePressureCheck(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Print Preview (PDF + Simpan JPG) */}
      <PdfPreviewModal
        isOpen={showPrintPreview}
        onClose={() => setShowPrintPreview(false)}
        title="Print Preview — Check Pressure Ban (Modul 7)"
        subtitle="PT BATU KALI WELANG AMPUH · Monitoring Check Pressure Harian"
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
