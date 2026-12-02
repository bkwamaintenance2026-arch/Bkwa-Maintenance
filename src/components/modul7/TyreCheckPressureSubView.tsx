import React, { useState, useMemo, useEffect } from 'react';
import {
  AssetUnit,
  HeavyEquipment,
  TyrePressureCheckRecord,
  TyrePressureReading,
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
import { generateTyrePressureCheckPDF } from '../../utils/modulePdfGenerators';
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
  prevPsi: number | null;
  prevTanggal: string | null;
  prevHmKm: number | null;
  delta: number | null;
}

interface EnrichedCheckRecord extends TyrePressureCheckRecord {
  enrichedReadings: EnrichedReading[];
  dropCount: number;
  sharpDropCount: number;
  minDelta: number | null;
}

// Deteksi unit beroda (kecuali unit crawler/track/crusher)
export function isWheeledUnitForPressure(u: any): boolean {
  if (!u) return false;
  const j = (u.jenis || u.category || '').toLowerCase();
  const cn = (u.cnNew || u.codeNumber || u.kodeUnit || '').toLowerCase();

  if (j.includes('excavator') || j.includes('exca') || cn.startsWith('ex') || cn.startsWith('pc')) return false;
  if (j.includes('bulldozer') || j.includes('dozer') || cn.startsWith('bd') || cn.startsWith('dz')) return false;
  if (j.includes('crusher') || j.includes('stone') || cn.startsWith('cr')) return false;

  return true;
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

function inferWheelLayoutFromUnit(u: any): WheelLayoutType {
  const text = `${u?.jenis || ''} ${u?.namaAlat || ''} ${u?.modelUnit || ''} ${u?.cnNew || ''}`.toLowerCase();
  if (
    text.includes('tronton') ||
    text.includes('10 roda') ||
    text.includes('6x4') ||
    text.includes('adt') ||
    text.includes('fm260') ||
    text.includes('fm 260') ||
    text.includes('quest') ||
    text.includes('fuso') ||
    text.includes('hino 500')
  ) {
    return '10_WHEELS';
  }
  if (
    text.includes('loader') ||
    text.includes('grader') ||
    text.includes('lv') ||
    text.includes('light') ||
    text.includes('hilux') ||
    text.includes('triton') ||
    text.includes('pickup') ||
    text.includes('support')
  ) {
    return '4_WHEELS';
  }
  if (text.includes('dump') || text.includes('dt') || text.includes('engkel') || text.includes('canter')) {
    return '6_WHEELS';
  }
  return '10_WHEELS';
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

  // Filter & Sort States
  const [searchTerm, setSearchTerm] = useState('');
  const [filterUnit, setFilterUnit] = useState<string>('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [deltaFilter, setDeltaFilter] = useState<'ALL' | 'DROP' | 'SHARP_DROP'>('ALL');
  const [sortBy, setSortBy] = useState<'DATE_DESC' | 'DATE_ASC' | 'UNIT_ASC' | 'DROP_DESC'>('DATE_DESC');

  // Form Modal States
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<TyrePressureCheckRecord | null>(null);
  const [formTanggal, setFormTanggal] = useState(() => new Date().toISOString().split('T')[0]);
  const [formCnNew, setFormCnNew] = useState('');
  const [formHmKm, setFormHmKm] = useState<string>('');
  const [formLayout, setFormLayout] = useState<WheelLayoutType>('10_WHEELS');
  const [psiInputs, setPsiInputs] = useState<Record<string, string>>({});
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

  // Daftar unit beroda dari Modul 1
  const wheeledUnits = useMemo(() => {
    const filtered = units.filter(isWheeledUnitForPressure);
    const list = filtered.length > 0 ? filtered : units;
    return [...list].sort((a, b) => getUnitCn(a).localeCompare(getUnitCn(b)));
  }, [units]);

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
        let minDelta: number | null = null;

        const enrichedReadings: EnrichedReading[] = rec.readings.map((r) => {
          const prev = latestByPos.get(r.positionCode);
          const prevPsi = prev ? prev.psi : null;
          const delta = prevPsi !== null ? Number((r.psi - prevPsi).toFixed(1)) : null;

          if (delta !== null) {
            if (delta < 0) dropCount++;
            if (delta <= -10) sharpDropCount++;
            if (minDelta === null || delta < minDelta) minDelta = delta;
          }

          return {
            ...r,
            prevPsi,
            prevTanggal: prev ? prev.tanggal : null,
            prevHmKm: prev ? prev.hmKm : null,
            delta,
          };
        });

        // Update tracker untuk pemeriksaan berikutnya
        rec.readings.forEach((r) => {
          latestByPos.set(r.positionCode, {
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
          minDelta,
        });
      });
    });

    return pressureChecks
      .map((rec) => enrichedMap.get(rec.id))
      .filter((x): x is EnrichedCheckRecord => Boolean(x));
  }, [pressureChecks]);

  // Ringkasan status terkini per unit (untuk KPI monitoring)
  const monitoringStats = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    const latestPerUnit = new Map<string, EnrichedCheckRecord>();
    const sortedAsc = [...enrichedChecks].sort(compareChecksChrono);
    sortedAsc.forEach((rec) => {
      latestPerUnit.set(rec.cnNew.trim().toUpperCase(), rec);
    });

    let activeDropPositions = 0;
    let activeSharpDropPositions = 0;
    latestPerUnit.forEach((rec) => {
      activeDropPositions += rec.dropCount;
      activeSharpDropPositions += rec.sharpDropCount;
    });

    const todayChecks = enrichedChecks.filter((r) => r.tanggal === todayStr).length;

    return {
      totalChecks: enrichedChecks.length,
      monitoredUnitsCount: latestPerUnit.size,
      activeDropPositions,
      activeSharpDropPositions,
      todayChecks,
    };
  }, [enrichedChecks]);

  // Filtered & Sorted list for table
  const filteredChecks = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = enrichedChecks.filter((rec) => {
      if (filterUnit !== 'ALL' && rec.cnNew !== filterUnit) return false;
      if (startDate && rec.tanggal < startDate) return false;
      if (endDate && rec.tanggal > endDate) return false;
      if (deltaFilter === 'DROP' && rec.dropCount === 0) return false;
      if (deltaFilter === 'SHARP_DROP' && rec.sharpDropCount === 0) return false;
      if (q) {
        const hay = `${rec.cnNew} ${rec.namaAlat} ${rec.tanggal}`.toLowerCase();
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
  }, [enrichedChecks, filterUnit, startDate, endDate, deltaFilter, searchTerm, sortBy]);

  // Daftar unit yang pernah dicek (untuk dropdown filter)
  const unitOptionsForFilter = useMemo(() => {
    const map = new Map<string, string>();
    wheeledUnits.forEach((u) => {
      const cn = getUnitCn(u);
      if (cn) map.set(cn, getUnitName(u));
    });
    enrichedChecks.forEach((c) => {
      if (c.cnNew && !map.has(c.cnNew)) map.set(c.cnNew, c.namaAlat);
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [wheeledUnits, enrichedChecks]);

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
        if (editingRecord && rec.tanggal === editingRecord.tanggal && (rec.createdAt || '') >= (editingRecord.createdAt || '')) {
          return false;
        }
        return true;
      })
      .sort(compareChecksChrono);

    candidates.forEach((rec) => {
      rec.readings.forEach((r) => {
        map.set(r.positionCode, {
          psi: r.psi,
          tanggal: rec.tanggal,
          hmKm: rec.hmKm,
        });
      });
    });

    return map;
  }, [formCnNew, formTanggal, pressureChecks, editingRecord]);

  const handleSelectFormUnit = (cn: string) => {
    setFormCnNew(cn);
    setFormError('');
    if (!cn) return;

    // Cek history unit sebelumnya untuk layout roda & referensi HM/KM terakhir
    const unitHistory = pressureChecks
      .filter((r) => r.cnNew.trim().toUpperCase() === cn.trim().toUpperCase())
      .sort(compareChecksChrono);

    if (unitHistory.length > 0) {
      const latest = unitHistory[unitHistory.length - 1];
      setFormLayout(latest.wheelLayout);
      if (!formHmKm) {
        setFormHmKm(String(latest.hmKm || ''));
      }
    } else {
      const foundUnit = wheeledUnits.find((u) => getUnitCn(u) === cn);
      if (foundUnit) {
        setFormLayout(inferWheelLayoutFromUnit(foundUnit));
        const hm = (foundUnit as any).hourMeter || (foundUnit as any).hmKm || (foundUnit as any).currentHours;
        if (hm && !formHmKm) setFormHmKm(String(hm));
      }
    }
  };

  const handleOpenCreateModal = () => {
    if (!canInsert) return;
    setEditingRecord(null);
    setFormTanggal(new Date().toISOString().split('T')[0]);
    const defaultUnit = wheeledUnits[0];
    const defaultCn = defaultUnit ? getUnitCn(defaultUnit) : '';
    setFormCnNew(defaultCn);
    setFormHmKm('');
    setPsiInputs({});
    setFormError('');

    if (defaultCn) {
      const unitHistory = pressureChecks
        .filter((r) => r.cnNew.trim().toUpperCase() === defaultCn.trim().toUpperCase())
        .sort(compareChecksChrono);
      if (unitHistory.length > 0) {
        setFormLayout(unitHistory[unitHistory.length - 1].wheelLayout);
      } else {
        setFormLayout(inferWheelLayoutFromUnit(defaultUnit));
      }
    } else {
      setFormLayout('10_WHEELS');
    }
    setShowFormModal(true);
  };

  const handleOpenEditModal = (rec: TyrePressureCheckRecord) => {
    if (!canEdit) return;
    setEditingRecord(rec);
    setFormTanggal(rec.tanggal);
    setFormCnNew(rec.cnNew);
    setFormHmKm(String(rec.hmKm));
    setFormLayout(rec.wheelLayout);
    const map: Record<string, string> = {};
    rec.readings.forEach((r) => {
      map[r.positionCode] = String(r.psi);
    });
    setPsiInputs(map);
    setFormError('');
    setShowFormModal(true);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formTanggal) {
      setFormError('Tanggal wajib diisi.');
      return;
    }
    if (!formCnNew) {
      setFormError('Unit wajib dipilih.');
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
        setFormError(`Nilai PSI pada posisi ${pos.positionCode} tidak valid (1 - 300 PSI).`);
        return;
      }
      readings.push({
        positionCode: pos.positionCode,
        positionLabel: pos.positionLabel,
        psi: numVal,
      });
    }

    if (readings.length === 0) {
      setFormError('Isi minimal satu posisi ban dengan nilai PSI.');
      return;
    }

    const matchedUnit = wheeledUnits.find((u) => getUnitCn(u) === formCnNew);
    const namaAlat = matchedUnit ? getUnitName(matchedUnit) : editingRecord?.namaAlat || formCnNew;

    const res = onSavePressureCheck(
      {
        tanggal: formTanggal,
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
      r.readings.forEach((rd) => {
        if (!seenCodes.has(rd.positionCode)) {
          seenCodes.add(rd.positionCode);
          extraCodes.push(rd.positionCode);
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
    const filterParts: string[] = [];
    filterParts.push(filterUnit === 'ALL' ? 'Semua Unit' : `Unit ${filterUnit}`);
    if (startDate || endDate) {
      filterParts.push(`${startDate || 'Awal'} s/d ${endDate || 'Kini'}`);
    }
    if (deltaFilter === 'DROP') filterParts.push('Ada Penurunan PSI');
    if (deltaFilter === 'SHARP_DROP') filterParts.push('Turun >= 10 PSI');

    const unitSet = new Set(filteredChecks.map((r) => r.cnNew));
    const totalDrops = filteredChecks.reduce((acc, r) => acc + r.dropCount, 0);
    const totalSharp = filteredChecks.reduce((acc, r) => acc + r.sharpDropCount, 0);

    const generated = generateTyrePressureCheckPDF({
      records: filteredChecks.map((r) => {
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
            return `${rd.positionCode}: ${rd.psi} (${deltaText})`;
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
        totalChecks: filteredChecks.length,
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
      <div className="bg-stone-900 border border-stone-800 rounded-xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-stone-800">
          <div>
            <h2 className="text-lg font-bold text-stone-100 tracking-tight">
              Check Pressure Ban Armada
            </h2>
            <p className="text-xs text-stone-400 mt-1">
              Pencatatan tekanan angin per unit dan perbandingan langsung dengan pengukuran sebelumnya.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canExport && (
              <button
                type="button"
                onClick={handleOpenPrintPreview}
                disabled={filteredChecks.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 disabled:opacity-40 text-stone-100 border border-stone-700 text-xs font-semibold transition whitespace-nowrap shrink-0"
              >
                <Printer className="w-4 h-4 text-amber-400" />
                <span>Print Preview (PDF / JPG)</span>
              </button>
            )}
            {canInsert && (
              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Input Check Pressure</span>
              </button>
            )}
          </div>
        </div>

        {/* 4 Metric Strip (Single-level hairline grid, tabular numerals) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-5">
          <div className="p-3.5 rounded-lg bg-stone-950/60 border border-stone-800">
            <div className="text-xs text-stone-400">Total Sesi Check</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-stone-100 mt-1">
              {monitoringStats.totalChecks}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Hari ini · <span className="font-mono tabular-nums text-stone-300">{monitoringStats.todayChecks}</span> sesi
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-stone-950/60 border border-stone-800">
            <div className="text-xs text-stone-400">Unit Terpantau</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-stone-100 mt-1">
              {monitoringStats.monitoredUnitsCount}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Dari <span className="font-mono tabular-nums text-stone-300">{wheeledUnits.length}</span> unit beroda
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-stone-950/60 border border-stone-800">
            <div className="text-xs text-stone-400">Ban Turun Tekanan</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-amber-400 mt-1">
              {monitoringStats.activeDropPositions}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Posisi turun pada check terbaru
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-stone-950/60 border border-stone-800">
            <div className="text-xs text-stone-400">Turun Tajam (&ge; 10 PSI)</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-rose-400 mt-1">
              {monitoringStats.activeSharpDropPositions}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5">
              Perlu cek kebocoran / pentil
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-stone-900 border border-stone-800 rounded-xl p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {/* Search */}
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari CN unit, nama alat, tanggal..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 placeholder-stone-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          {/* Filter Unit */}
          <select
            value={filterUnit}
            onChange={(e) => setFilterUnit(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 focus:outline-none focus:border-emerald-500"
          >
            <option value="ALL">Semua Unit</option>
            {unitOptionsForFilter.map(([cn, name]) => (
              <option key={cn} value={cn}>
                {cn} · {name}
              </option>
            ))}
          </select>

          {/* Date Range */}
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            aria-label="Tanggal mulai"
            className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 font-mono focus:outline-none focus:border-emerald-500"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            aria-label="Tanggal akhir"
            className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 font-mono focus:outline-none focus:border-emerald-500"
          />

          {/* Sort */}
          <div className="flex items-center gap-2">
            <ArrowUpDown className="w-4 h-4 text-stone-500 shrink-0" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-stone-100 focus:outline-none focus:border-emerald-500"
            >
              <option value="DATE_DESC">Terbaru</option>
              <option value="DATE_ASC">Terlama</option>
              <option value="DROP_DESC">Penurunan Terbesar</option>
              <option value="UNIT_ASC">Urut Unit (A-Z)</option>
            </select>
          </div>
        </div>

        {/* Segmented Kondisi Delta Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3 mt-3 pt-3 border-t border-stone-800/80">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-stone-950 border border-stone-800">
            <button
              type="button"
              onClick={() => setDeltaFilter('ALL')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition whitespace-nowrap ${
                deltaFilter === 'ALL'
                  ? 'bg-stone-800 text-stone-100'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Semua Data
            </button>
            <button
              type="button"
              onClick={() => setDeltaFilter('DROP')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition whitespace-nowrap ${
                deltaFilter === 'DROP'
                  ? 'bg-amber-600/30 text-amber-200 border border-amber-500/40'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Ada Penurunan PSI
            </button>
            <button
              type="button"
              onClick={() => setDeltaFilter('SHARP_DROP')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition whitespace-nowrap ${
                deltaFilter === 'SHARP_DROP'
                  ? 'bg-rose-600/30 text-rose-200 border border-rose-500/40'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Turun &ge; 10 PSI
            </button>
          </div>

          <div className="text-xs text-stone-400 font-mono tabular-nums">
            Menampilkan {filteredChecks.length} dari {enrichedChecks.length} pemeriksaan
          </div>
        </div>
      </div>

      {/* Monitoring & Comparison Table */}
      <div className="bg-stone-900 border border-stone-800 rounded-xl overflow-hidden">
        {filteredChecks.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <Gauge className="w-10 h-10 text-stone-600 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-stone-200">
              {enrichedChecks.length === 0
                ? 'Belum ada data Check Pressure'
                : 'Tidak ada data yang cocok dengan filter'}
            </h3>
            <p className="text-xs text-stone-400 mt-1 max-w-md mx-auto">
              {enrichedChecks.length === 0
                ? 'Mulai catat tekanan angin ban per unit untuk memantau selisih PSI dari pengukuran sebelumnya.'
                : 'Ubah kata kunci pencarian, pilihan unit, atau rentang tanggal untuk melihat catatan lain.'}
            </p>
            {enrichedChecks.length === 0 && canInsert && (
              <button
                type="button"
                onClick={handleOpenCreateModal}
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
                  <th className="py-3 px-4 whitespace-nowrap">Unit · HM/KM</th>
                  <th className="py-3 px-4">Hasil Check PSI &amp; Perbandingan Sebelumnya</th>
                  <th className="py-3 px-4 whitespace-nowrap">Ringkasan</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-800/80 text-xs">
                {filteredChecks.map((rec) => {
                  const layoutLabel = TYRE_PRESSURE_LAYOUTS[rec.wheelLayout]?.shortLabel || rec.wheelLayout;
                  return (
                    <tr key={rec.id} className="hover:bg-stone-800/30 transition-colors align-top">
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono tabular-nums text-stone-200">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-stone-500" />
                          <span>{rec.tanggal}</span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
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

                            return (
                              <div
                                key={rd.positionCode}
                                className={`px-2.5 py-1.5 rounded-lg border ${toneClass}`}
                              >
                                <div className="flex items-center justify-between gap-1 text-[10px] text-stone-400">
                                  <span className="font-semibold text-stone-300">{rd.positionCode}</span>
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
                              </div>
                            );
                          })}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {rec.sharpDropCount > 0 ? (
                          <div className="inline-flex items-center gap-1.5 text-rose-300 font-medium">
                            <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            <span>
                              Turun Tajam ({rec.sharpDropCount} ban)
                            </span>
                          </div>
                        ) : rec.dropCount > 0 ? (
                          <div className="inline-flex items-center gap-1.5 text-amber-300 font-medium">
                            <TrendingDown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            <span>
                              Turun Ringan ({rec.dropCount} ban)
                            </span>
                          </div>
                        ) : rec.minDelta === null ? (
                          <span className="text-stone-400">Data Awal</span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span>Stabil / Naik</span>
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

      {/* Modal Form Input / Edit Check Pressure */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-stone-900 border border-stone-700 rounded-xl w-full max-w-4xl shadow-2xl my-auto overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-stone-800">
              <div>
                <h3 className="text-base font-bold text-stone-100">
                  {editingRecord ? `Edit Check Pressure · ${editingRecord.cnNew}` : 'Input Check Pressure Ban'}
                </h3>
                <p className="text-xs text-stone-400 mt-0.5">
                  Pilih unit, isi HM/KM, dan masukkan PSI untuk posisi ban yang diperiksa.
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

            <form onSubmit={handleSubmitForm} className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-500/50 text-xs text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Baris Identitas Minimalis: Tanggal, Unit, HM/KM */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                    Pilih Unit (Modul 1)
                  </label>
                  <select
                    value={formCnNew}
                    onChange={(e) => handleSelectFormUnit(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-xs text-stone-100 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">-- Pilih Unit --</option>
                    {wheeledUnits.map((u) => {
                      const cn = getUnitCn(u);
                      return (
                        <option key={u.id || cn} value={cn}>
                          {cn} · {getUnitName(u)}
                        </option>
                      );
                    })}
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
                      onClick={() => setFormLayout(layoutKey)}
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

              {/* Grid Input PSI per As Roda (Kiri vs Kanan) */}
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

                    return (
                      <div
                        key={pos.positionCode}
                        className="p-3 rounded-lg bg-stone-950 border border-stone-800 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-stone-100">{pos.positionCode}</div>
                            <div className="text-[11px] text-stone-400">{pos.positionLabel}</div>
                          </div>
                          {prev && (
                            <div className="text-right font-mono tabular-nums">
                              <div className="text-[11px] text-stone-300">Sblm: {prev.psi} PSI</div>
                              <div className="text-[10px] text-stone-500">{prev.tanggal}</div>
                            </div>
                          )}
                        </div>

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
                            placeholder={prev ? `Terakhir ${prev.psi}` : 'Isi PSI'}
                            className="w-full pr-11 pl-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-sm font-mono tabular-nums font-bold text-stone-100 placeholder-stone-600 focus:outline-none focus:border-emerald-500"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-stone-500">
                            PSI
                          </span>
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
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="space-y-2">
                          <div className="text-[11px] text-stone-500">Sisi Kiri (Left)</div>
                          <div className={`grid gap-2.5 ${axle.left.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                            {axle.left.map(renderWheelSlot)}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <div className="text-[11px] text-stone-500">Sisi Kanan (Right)</div>
                          <div className={`grid gap-2.5 ${axle.right.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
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
                          <div className="text-[10px] font-normal text-stone-500">{col.label}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-800">
                    {trendData.rowsDesc.map((row) => {
                      const map = new Map<string, EnrichedReading>(
                        row.enrichedReadings.map((r) => [r.positionCode, r])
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
                                <div className="font-bold text-stone-100">{rd.psi}</div>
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
        subtitle="PT BATU KALI WELANG AMPUH · Monitoring Selisih Tekanan Angin"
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
