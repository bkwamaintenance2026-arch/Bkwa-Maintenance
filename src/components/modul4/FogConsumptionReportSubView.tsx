import React, { useState, useMemo, useEffect } from 'react';
import {
  AssetUnit,
  FuelDistributionRecord,
  OutFieldFuelRecord,
  OilDistributionRecord,
  GreaseDistributionRecord,
  ManpowerData,
  UserAccount,
  FuelConsumptionStandardsMap,
  FuelConsumptionStandardEntry,
} from '../../types';
import {
  computeFogConsumptionMatrix,
  FogReportCategory,
  FogConsumptionUnitRow,
  FogDailyCell,
  FuelConsumptionEvalStatus,
  formatShortDateHeader,
  formatConsumptionStatusLabel,
} from '../../utils/fogConsumptionReport';
import {
  getFuelConsumptionStandards,
  saveFuelConsumptionStandards,
  normalizeJenisUnitKey,
  makeFuelStandardStorageKey,
  parseFuelModeRange,
  isDeveloper,
  canUserExportModule,
  canUserPrintPreviewModule,
} from '../../utils/storage';
import { generateFogConsumptionReportPDF } from '../../utils/pdfGenerator';
import { PdfPreviewModal } from '../common/PdfPreviewModal';
import { FogValidationBar, useFogSignatories } from './FogValidationBar';
import { formatPeriodeLabel } from './FogDateRangeBar';
import {
  Fuel,
  Droplet,
  Package,
  SlidersHorizontal,
  Lock,
  Eye,
  FileDown,
  FileSpreadsheet,
  Search,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  X,
  Save,
  Calendar,
  TrendingUp,
  Info,
  ShieldCheck,
  Filter,
} from 'lucide-react';

interface FogConsumptionReportSubViewProps {
  units: AssetUnit[];
  fuelDistributions: FuelDistributionRecord[];
  outFieldFuelRecords: OutFieldFuelRecord[];
  oilDistributions: OilDistributionRecord[];
  greaseDistributions: GreaseDistributionRecord[];
  manpowerList: ManpowerData[];
  currentUser: UserAccount;
}

export const FogConsumptionReportSubView: React.FC<FogConsumptionReportSubViewProps> = ({
  units,
  fuelDistributions,
  outFieldFuelRecords,
  oilDistributions,
  greaseDistributions,
  manpowerList,
  currentUser,
}) => {
  const isDev = isDeveloper(currentUser);
  const canExport = isDev || canUserExportModule(currentUser, 4);
  const canPrintPreview = isDev || canUserPrintPreviewModule(currentUser, 4);

  // Default periode: Bulan berjalan saat ini (tgl 1 s/d hari ini)
  const today = new Date();
  const curY = today.getFullYear();
  const curM = String(today.getMonth() + 1).padStart(2, '0');
  const curD = String(today.getDate()).padStart(2, '0');
  const todayStr = `${curY}-${curM}-${curD}`;
  const firstDayOfMonthStr = `${curY}-${curM}-01`;

  const [category, setCategory] = useState<FogReportCategory>('FUEL');
  const [startDate, setStartDate] = useState<string>(firstDayOfMonthStr);
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [selectedJenis, setSelectedJenis] = useState<string>('ALL');
  const [selectedModel, setSelectedModel] = useState<string>('ALL');
  const [selectedUnit, setSelectedUnit] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | FuelConsumptionEvalStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyUnitsWithTransactions, setOnlyUnitsWithTransactions] = useState<boolean>(false);

  // Standar Konsumsi Fuel per Jenis & Model Unit
  const [standards, setStandards] = useState<FuelConsumptionStandardsMap>(() =>
    getFuelConsumptionStandards()
  );
  const [showStandardsModal, setShowStandardsModal] = useState(false);
  const [standardsModalSearch, setStandardsModalSearch] = useState('');
  const [modalFilterJenis, setModalFilterJenis] = useState<string>('ALL');
  const [modalFilterModel, setModalFilterModel] = useState<string>('ALL');
  const [newCustomJenis, setNewCustomJenis] = useState('');
  const [newCustomModel, setNewCustomModel] = useState('');
  const [newCustomManualModel, setNewCustomManualModel] = useState('');
  const [newCustomSMode, setNewCustomSMode] = useState('');
  const [newCustomHMode, setNewCustomHMode] = useState('');
  const [newCustomVal, setNewCustomVal] = useState('');
  const [draftStandards, setDraftStandards] = useState<
    Record<
      string,
      {
        jenisUnit: string;
        modelUnit?: string;
        value: string;
        sModeRange: string;
        hModeRange: string;
        catatan: string;
      }
    >
  >({});
  const [standardsFeedback, setStandardsFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Modal Inspect Detail Interval per Unit (View-Only)
  const [inspectedRow, setInspectedRow] = useState<FogConsumptionUnitRow | null>(null);

  // Validasi 3 Pihak & PDF Preview
  const { signatories, resolved, updateSignatories, saveSignatories } = useFogSignatories(
    manpowerList,
    currentUser
  );
  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [previewFilename, setPreviewFilename] = useState('');
  const [previewDownloadFn, setPreviewDownloadFn] = useState<(() => void) | null>(null);

  // Sinkronisasi saat standar diperbarui dari Cloud atau Developer lain
  useEffect(() => {
    const syncHandler = () => {
      setStandards(getFuelConsumptionStandards());
    };
    window.addEventListener('bkwa-fuel-standards-updated', syncHandler);
    window.addEventListener('bkwa-firestore-synced', syncHandler);
    return () => {
      window.removeEventListener('bkwa-fuel-standards-updated', syncHandler);
      window.removeEventListener('bkwa-firestore-synced', syncHandler);
    };
  }, []);

  // Hitung matriks laporan
  const matrix = useMemo(() => {
    return computeFogConsumptionMatrix({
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
      selectedModel,
      selectedUnit,
      searchQuery,
      onlyUnitsWithTransactions,
      statusFilter,
    });
  }, [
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
    selectedModel,
    selectedUnit,
    searchQuery,
    onlyUnitsWithTransactions,
    statusFilter,
  ]);

  // Daftar Model Unit yang mengikuti Jenis Unit terpilih
  const availableModelOptions = useMemo(() => {
    if (selectedJenis === 'ALL') return matrix.distinctModelUnits;
    const normJenis = normalizeJenisUnitKey(selectedJenis);
    const set = new Set<string>();
    units.forEach((u) => {
      if (normalizeJenisUnitKey(u.jenis) === normJenis && (u.modelUnit || '').trim()) {
        set.add(u.modelUnit.trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [selectedJenis, matrix.distinctModelUnits, units]);

  useEffect(() => {
    if (selectedModel !== 'ALL' && !availableModelOptions.includes(selectedModel)) {
      setSelectedModel('ALL');
    }
  }, [selectedJenis, availableModelOptions, selectedModel]);

  // Daftar No Unit yang mengikuti Jenis Unit & Model Unit terpilih agar dropdown cepat
  const availableUnitOptions = useMemo(() => {
    const normJenis = normalizeJenisUnitKey(selectedJenis);
    const normModel = normalizeJenisUnitKey(selectedModel);
    if (selectedJenis === 'ALL' && selectedModel === 'ALL') return matrix.distinctNoUnits;

    const matchingFromAssets = units
      .filter((u) => {
        if (selectedJenis !== 'ALL' && normalizeJenisUnitKey(u.jenis) !== normJenis) return false;
        if (selectedModel !== 'ALL' && normalizeJenisUnitKey(u.modelUnit) !== normModel) return false;
        return true;
      })
      .map((u) => (u.cnNew || '').trim())
      .filter((cn): cn is string => Boolean(cn));
    const set = new Set<string>(matchingFromAssets);
    matrix.rows.forEach((r) => {
      if (selectedJenis !== 'ALL' && normalizeJenisUnitKey(r.jenisUnit) !== normJenis) return;
      if (selectedModel !== 'ALL' && normalizeJenisUnitKey(r.modelUnit) !== normModel) return;
      if (r.noUnit) set.add(r.noUnit);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  }, [selectedJenis, selectedModel, matrix.distinctNoUnits, matrix.rows, units]);

  // Reset selectedUnit jika tidak cocok dengan jenis/model unit baru
  useEffect(() => {
    if (selectedUnit !== 'ALL' && !availableUnitOptions.includes(selectedUnit)) {
      setSelectedUnit('ALL');
    }
  }, [selectedJenis, selectedModel, availableUnitOptions, selectedUnit]);

  const periodeLabel = useMemo(
    () => formatPeriodeLabel(startDate, endDate),
    [startDate, endDate]
  );

  // Quick date presets
  const applyPreset = (preset: 'TODAY' | 'LAST_7' | 'THIS_MONTH' | 'LAST_MONTH' | 'ALL') => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const t = `${y}-${m}-${d}`;

    if (preset === 'TODAY') {
      setStartDate(t);
      setEndDate(t);
    } else if (preset === 'LAST_7') {
      const p = new Date();
      p.setDate(p.getDate() - 6);
      setStartDate(p.toISOString().split('T')[0]);
      setEndDate(t);
    } else if (preset === 'THIS_MONTH') {
      setStartDate(`${y}-${m}-01`);
      setEndDate(t);
    } else if (preset === 'LAST_MONTH') {
      const prev = new Date(y, now.getMonth() - 1, 1);
      const py = prev.getFullYear();
      const pm = String(prev.getMonth() + 1).padStart(2, '0');
      const lastDay = new Date(y, now.getMonth(), 0).getDate();
      setStartDate(`${py}-${pm}-01`);
      setEndDate(`${py}-${pm}-${String(lastDay).padStart(2, '0')}`);
    } else {
      setStartDate('');
      setEndDate('');
    }
  };

  const handleResetFilters = () => {
    setStartDate(firstDayOfMonthStr);
    setEndDate(todayStr);
    setSelectedJenis('ALL');
    setSelectedModel('ALL');
    setSelectedUnit('ALL');
    setStatusFilter('ALL');
    setSearchQuery('');
    setOnlyUnitsWithTransactions(false);
  };

  // Kelompokkan Jenis Unit & Model Unit terdaftar untuk Modal Standar Konsumsi (Developer)
  const jenisModelGroups = useMemo(() => {
    interface ModelBucket {
      key: string;
      jenisUnit: string;
      modelUnit: string;
      count: number;
      sampleCns: string[];
    }
    interface JenisGroup {
      jenisKey: string;
      jenisLabel: string;
      totalUnits: number;
      models: Map<string, ModelBucket>;
    }

    const groupsMap = new Map<string, JenisGroup>();

    const ensureJenisGroup = (rawJenis: string): JenisGroup => {
      const label = (rawJenis || 'Lainnya').trim() || 'Lainnya';
      const jKey = normalizeJenisUnitKey(label);
      let grp = groupsMap.get(jKey);
      if (!grp) {
        grp = {
          jenisKey: jKey,
          jenisLabel: label,
          totalUnits: 0,
          models: new Map<string, ModelBucket>(),
        };
        groupsMap.set(jKey, grp);
      }
      return grp;
    };

    units.forEach((u) => {
      const grp = ensureJenisGroup(u.jenis || 'Lainnya');
      grp.totalUnits += 1;
      const modelLabel = (u.modelUnit || '').trim();
      if (modelLabel) {
        const mKey = makeFuelStandardStorageKey(grp.jenisLabel, modelLabel);
        const cur = grp.models.get(mKey) || {
          key: mKey,
          jenisUnit: grp.jenisLabel,
          modelUnit: modelLabel,
          count: 0,
          sampleCns: [],
        };
        cur.count += 1;
        if (u.cnNew && cur.sampleCns.length < 4) {
          cur.sampleCns.push(u.cnNew);
        }
        grp.models.set(mKey, cur);
      }
    });

    matrix.distinctJenisUnits.forEach((j) => {
      ensureJenisGroup(j);
    });

    // Pastikan standar tersimpan (baik level Model maupun Jenis, termasuk model tambahan dari draft) tetap muncul
    (Object.entries(standards) as [string, FuelConsumptionStandardEntry][]).forEach(([, entry]) => {
      const grp = ensureJenisGroup(entry.jenisUnit || 'Lainnya');
      if (entry.modelUnit) {
        const mKey = makeFuelStandardStorageKey(grp.jenisLabel, entry.modelUnit);
        if (!grp.models.has(mKey)) {
          grp.models.set(mKey, {
            key: mKey,
            jenisUnit: grp.jenisLabel,
            modelUnit: entry.modelUnit,
            count: 0,
            sampleCns: [],
          });
        }
      }
    });

    return Array.from(groupsMap.values())
      .map((g) => ({
        ...g,
        modelList: Array.from(g.models.values()).sort((a, b) =>
          a.modelUnit.localeCompare(b.modelUnit, 'id')
        ),
      }))
      .sort((a, b) => a.jenisLabel.localeCompare(b.jenisLabel, 'id'));
  }, [units, matrix.distinctJenisUnits, standards]);

  // Daftar pilihan dropdown Jenis & Model Unit (mengikuti Modul 1 & standar tersimpan, seperti Modul 3)
  const modalJenisOptions = useMemo(() => {
    const FALLBACK_JENIS = [
      'EXCAVATOR',
      'DUMP TRUCK',
      'WHEEL LOADER',
      'BULLDOZER',
      'MOTOR GRADER',
      'VIBRO COMPACTOR',
      'STONE CRUSHER',
      'GENSET',
      'WATER TRUCK',
      'FUEL TRUCK',
      'CRANE',
      'FORKLIFT',
      'LIGHT VEHICLE',
    ];
    const seen = new Map<string, string>();
    const pushJenis = (raw?: string) => {
      const clean = (raw || '').trim();
      if (!clean) return;
      const key = normalizeJenisUnitKey(clean);
      if (!seen.has(key)) seen.set(key, clean);
    };
    units.forEach((u) => pushJenis(u.jenis));
    jenisModelGroups.forEach((g) => pushJenis(g.jenisLabel));
    (Object.values(draftStandards) as Array<{ jenisUnit: string }>).forEach((d) =>
      pushJenis(d.jenisUnit)
    );
    if (seen.size === 0) {
      FALLBACK_JENIS.forEach((j) => pushJenis(j));
    }
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, 'id'));
  }, [units, jenisModelGroups, draftStandards]);

  const getModelsForJenis = (jenisLabel: string): string[] => {
    const normJ = normalizeJenisUnitKey(jenisLabel);
    const seen = new Map<string, string>();
    const pushModel = (raw?: string) => {
      const clean = (raw || '').trim();
      if (!clean || clean === '-') return;
      const key = normalizeJenisUnitKey(clean);
      if (!seen.has(key)) seen.set(key, clean);
    };
    units.forEach((u) => {
      if (!normJ || jenisLabel === 'ALL' || normalizeJenisUnitKey(u.jenis) === normJ) {
        pushModel(u.modelUnit);
      }
    });
    jenisModelGroups.forEach((g) => {
      if (!normJ || jenisLabel === 'ALL' || g.jenisKey === normJ) {
        g.modelList.forEach((m) => pushModel(m.modelUnit));
      }
    });
    (Object.values(draftStandards) as Array<{ jenisUnit: string; modelUnit?: string }>).forEach(
      (d) => {
        if (
          d.modelUnit &&
          (!normJ || jenisLabel === 'ALL' || normalizeJenisUnitKey(d.jenisUnit) === normJ)
        ) {
          pushModel(d.modelUnit);
        }
      }
    );
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, 'id'));
  };

  const modalFilterModelOptions = useMemo(
    () => getModelsForJenis(modalFilterJenis),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [modalFilterJenis, units, jenisModelGroups, draftStandards]
  );

  const newCustomModelOptions = useMemo(
    () => getModelsForJenis(newCustomJenis),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [newCustomJenis, units, jenisModelGroups, draftStandards]
  );

  useEffect(() => {
    if (modalFilterModel !== 'ALL' && !modalFilterModelOptions.includes(modalFilterModel)) {
      setModalFilterModel('ALL');
    }
  }, [modalFilterJenis, modalFilterModelOptions, modalFilterModel]);

  const handleOpenStandardsModal = () => {
    if (!isDev) return;
    const nextDraft: Record<
      string,
      {
        jenisUnit: string;
        modelUnit?: string;
        value: string;
        sModeRange: string;
        hModeRange: string;
        catatan: string;
      }
    > = {};

    jenisModelGroups.forEach((grp) => {
      const existingJenis = standards[grp.jenisKey];
      nextDraft[grp.jenisKey] = {
        jenisUnit: existingJenis?.jenisUnit || grp.jenisLabel,
        value:
          existingJenis && existingJenis.maxLtrPerHm && existingJenis.maxLtrPerHm > 0
            ? String(existingJenis.maxLtrPerHm)
            : '',
        sModeRange: existingJenis?.sModeRange || '',
        hModeRange: existingJenis?.hModeRange || '',
        catatan: existingJenis?.catatan || '',
      };

      grp.modelList.forEach((m) => {
        const existingModel = standards[m.key];
        nextDraft[m.key] = {
          jenisUnit: existingModel?.jenisUnit || m.jenisUnit,
          modelUnit: existingModel?.modelUnit || m.modelUnit,
          value:
            existingModel && existingModel.maxLtrPerHm && existingModel.maxLtrPerHm > 0
              ? String(existingModel.maxLtrPerHm)
              : '',
          sModeRange: existingModel?.sModeRange || '',
          hModeRange: existingModel?.hModeRange || '',
          catatan: existingModel?.catatan || '',
        };
      });
    });

    const firstJenis = jenisModelGroups[0]?.jenisLabel || modalJenisOptions[0] || '';
    setDraftStandards(nextDraft);
    setStandardsModalSearch('');
    setModalFilterJenis('ALL');
    setModalFilterModel('ALL');
    setNewCustomJenis(firstJenis);
    setNewCustomModel('');
    setNewCustomManualModel('');
    setNewCustomSMode('');
    setNewCustomHMode('');
    setNewCustomVal('');
    setStandardsFeedback(null);
    setShowStandardsModal(true);
  };

  const handleSelectQuickJenis = (jenisVal: string) => {
    setNewCustomJenis(jenisVal);
    setNewCustomModel('');
    setNewCustomManualModel('');
    const jKey = normalizeJenisUnitKey(jenisVal);
    const existing = draftStandards[jKey];
    setNewCustomSMode(existing?.sModeRange || '');
    setNewCustomHMode(existing?.hModeRange || '');
    setNewCustomVal(existing?.value || '');
  };

  const handleSelectQuickModel = (modelVal: string) => {
    setNewCustomModel(modelVal);
    if (modelVal === '__CUSTOM__') {
      setNewCustomManualModel('');
      setNewCustomSMode('');
      setNewCustomHMode('');
      setNewCustomVal('');
      return;
    }
    setNewCustomManualModel('');
    if (!newCustomJenis.trim()) return;
    const key = modelVal
      ? makeFuelStandardStorageKey(newCustomJenis, modelVal)
      : normalizeJenisUnitKey(newCustomJenis);
    const existing = draftStandards[key];
    setNewCustomSMode(existing?.sModeRange || '');
    setNewCustomHMode(existing?.hModeRange || '');
    setNewCustomVal(existing?.value || '');
  };

  type DraftStandardItem = {
    jenisUnit: string;
    modelUnit?: string;
    value: string;
    sModeRange: string;
    hModeRange: string;
    catatan: string;
  };

  const buildStandardsMapFromDraft = (
    drafts: Record<string, DraftStandardItem>
  ): { ok: true; map: FuelConsumptionStandardsMap } | { ok: false; error: string } => {
    const toSave: FuelConsumptionStandardsMap = {};
    const now = new Date().toISOString();
    const updater = currentUser.fullName || currentUser.username || 'Developer';

    for (const [, entry] of Object.entries(drafts)) {
      const sRaw = (entry.sModeRange || '').trim();
      const hRaw = (entry.hModeRange || '').trim();
      const valRaw = String(entry.value || '').trim();

      if (sRaw && !parseFuelModeRange(sRaw)) {
        return {
          ok: false,
          error: `Format range S-Mode untuk "${entry.modelUnit || entry.jenisUnit}" tidak valid. Gunakan format seperti "38-42".`,
        };
      }
      if (hRaw && !parseFuelModeRange(hRaw)) {
        return {
          ok: false,
          error: `Format range H-Mode untuk "${entry.modelUnit || entry.jenisUnit}" tidak valid. Gunakan format seperti "44-48".`,
        };
      }

      const num = valRaw ? Number(valRaw.replace(',', '.')) : NaN;
      const hasExplicitMax = Number.isFinite(num) && num > 0;
      const sParsed = sRaw ? parseFuelModeRange(sRaw) : null;
      const hParsed = hRaw ? parseFuelModeRange(hRaw) : null;

      if (hasExplicitMax || sParsed || hParsed) {
        const canonicalKey = makeFuelStandardStorageKey(entry.jenisUnit, entry.modelUnit);
        if (!canonicalKey) continue;
        toSave[canonicalKey] = {
          jenisUnit: entry.jenisUnit,
          ...(entry.modelUnit ? { modelUnit: entry.modelUnit } : {}),
          ...(hasExplicitMax ? { maxLtrPerHm: Number(num.toFixed(2)) } : {}),
          ...(sParsed ? { sModeRange: sParsed.normalized } : {}),
          ...(hParsed ? { hModeRange: hParsed.normalized } : {}),
          catatan: entry.catatan.trim() || undefined,
          updatedAt: now,
          updatedBy: updater,
        };
      }
    }

    return { ok: true, map: toSave };
  };

  const handleAddCustomModelDraft = () => {
    const jenisClean = newCustomJenis.trim();
    const resolvedModel =
      newCustomModel === '__CUSTOM__'
        ? newCustomManualModel.trim()
        : newCustomModel.trim();
    if (!jenisClean) return;

    const sClean = newCustomSMode.trim();
    const hClean = newCustomHMode.trim();
    const valClean = newCustomVal.trim();
    const valNum = valClean ? Number(valClean.replace(',', '.')) : NaN;

    if (!sClean && !hClean && !(Number.isFinite(valNum) && valNum > 0)) {
      setStandardsFeedback({
        type: 'error',
        text: 'Isi minimal range S-Mode, H-Mode, atau nilai Maks (L/HM) terlebih dahulu sebelum klik + Terapkan.',
      });
      return;
    }

    if (sClean && !parseFuelModeRange(sClean)) {
      setStandardsFeedback({
        type: 'error',
        text: 'Format S-Mode harus berupa angka atau range seperti "38-42".',
      });
      return;
    }
    if (hClean && !parseFuelModeRange(hClean)) {
      setStandardsFeedback({
        type: 'error',
        text: 'Format H-Mode harus berupa angka atau range seperti "44-48".',
      });
      return;
    }

    const key = resolvedModel
      ? makeFuelStandardStorageKey(jenisClean, resolvedModel)
      : normalizeJenisUnitKey(jenisClean);

    const nextDraft: Record<string, DraftStandardItem> = {
      ...draftStandards,
      [key]: {
        jenisUnit: jenisClean,
        ...(resolvedModel ? { modelUnit: resolvedModel } : {}),
        value: valClean || draftStandards[key]?.value || '',
        sModeRange: sClean || draftStandards[key]?.sModeRange || '',
        hModeRange: hClean || draftStandards[key]?.hModeRange || '',
        catatan: draftStandards[key]?.catatan || '',
      },
    };
    setDraftStandards(nextDraft);

    const built = buildStandardsMapFromDraft(nextDraft);
    if (!built.ok) {
      const errMsg = 'error' in built ? built.error : 'Format standar tidak valid.';
      setStandardsFeedback({ type: 'error', text: errMsg });
      return;
    }

    const res = saveFuelConsumptionStandards(built.map, currentUser);
    if (res.success) {
      setStandards(res.standards);
      setStandardsFeedback({
        type: 'success',
        text: `Standar ${jenisClean}${resolvedModel ? ` (${resolvedModel})` : ' (Default Jenis)'} berhasil diterapkan & diperbarui ke laporan!`,
      });
      setNewCustomModel('');
      setNewCustomManualModel('');
      setNewCustomSMode('');
      setNewCustomHMode('');
      setNewCustomVal('');
    } else {
      setStandardsFeedback({ type: 'error', text: res.message });
    }
  };

  const handleSaveStandards = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isDev) return;

    // Jika user langsung mengisi bar atas tanpa klik + Terapkan terlebih dahulu, sertakan otomatis
    let effectiveDraft: Record<string, DraftStandardItem> = { ...draftStandards };
    const jenisClean = newCustomJenis.trim();
    const resolvedModel =
      newCustomModel === '__CUSTOM__'
        ? newCustomManualModel.trim()
        : newCustomModel.trim();
    const sClean = newCustomSMode.trim();
    const hClean = newCustomHMode.trim();
    const valClean = newCustomVal.trim();
    const valNum = valClean ? Number(valClean.replace(',', '.')) : NaN;

    if (jenisClean && (sClean || hClean || (Number.isFinite(valNum) && valNum > 0))) {
      const quickKey = resolvedModel
        ? makeFuelStandardStorageKey(jenisClean, resolvedModel)
        : normalizeJenisUnitKey(jenisClean);
      effectiveDraft[quickKey] = {
        jenisUnit: jenisClean,
        ...(resolvedModel ? { modelUnit: resolvedModel } : {}),
        value: valClean || effectiveDraft[quickKey]?.value || '',
        sModeRange: sClean || effectiveDraft[quickKey]?.sModeRange || '',
        hModeRange: hClean || effectiveDraft[quickKey]?.hModeRange || '',
        catatan: effectiveDraft[quickKey]?.catatan || '',
      };
      setDraftStandards(effectiveDraft);
    }

    const built = buildStandardsMapFromDraft(effectiveDraft);
    if (!built.ok) {
      const errMsg = 'error' in built ? built.error : 'Format standar tidak valid.';
      setStandardsFeedback({ type: 'error', text: errMsg });
      return;
    }

    const res = saveFuelConsumptionStandards(built.map, currentUser);
    if (res.success) {
      setStandards(res.standards);
      setStandardsFeedback({ type: 'success', text: res.message });
      setTimeout(() => {
        setShowStandardsModal(false);
        setStandardsFeedback(null);
      }, 900);
    } else {
      setStandardsFeedback({ type: 'error', text: res.message });
    }
  };

  // Print Preview & Download PDF
  const buildPdf = () => {
    const jenisFilterText =
      selectedJenis === 'ALL'
        ? selectedModel === 'ALL'
          ? 'Semua Jenis Unit'
          : `Semua Jenis • Model: ${selectedModel}`
        : selectedModel === 'ALL'
        ? selectedJenis
        : `${selectedJenis} (${selectedModel})`;

    return generateFogConsumptionReportPDF({
      category,
      periodeLabel,
      filterJenisLabel: jenisFilterText,
      filterUnitLabel: selectedUnit === 'ALL' ? 'Semua No Unit' : selectedUnit,
      dateColumns: matrix.dateColumns,
      rows: matrix.rows,
      summary: matrix.summary,
      signatories,
      currentUser,
    });
  };

  const handleOpenPdfPreview = () => {
    if (!canPrintPreview) return;
    if (previewPdfUrl) URL.revokeObjectURL(previewPdfUrl);
    const res = buildPdf();
    setPreviewPdfUrl(res.blobUrl);
    setPreviewFilename(res.filename);
    setPreviewDownloadFn(() => res.download);
    setShowPdfPreview(true);
  };

  const handleDirectDownloadPdf = () => {
    if (!canExport) return;
    const res = buildPdf();
    res.download();
    setTimeout(() => URL.revokeObjectURL(res.blobUrl), 3000);
  };

  // Export CSV
  const handleExportCsv = () => {
    if (!canExport) return;
    const sep = ',';
    const esc = (val: unknown) => {
      const s = String(val ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };
    const unitSatuan = category === 'GREASE' ? 'Kg' : 'Ltr';

    const dateHeaders = matrix.dateColumns.flatMap((d) => [
      `${d} Qty (${unitSatuan})`,
      `${d} HM`,
      ...(category === 'FUEL' ? [`${d} Rasio (Ltr/HM)`] : []),
    ]);

    const tailHeaders =
      category === 'FUEL'
        ? [
            `Total Qty (${unitSatuan})`,
            'HM Sebelumnya',
            'HM Terakhir',
            'Selisih HM',
            'Qty Isi Terakhir (Ltr)',
            'Aktual Konsumsi (Ltr/HM)',
            'Standar S-Mode (Ltr/HM)',
            'Standar H-Mode (Ltr/HM)',
            'Standar Maks (Ltr/HM)',
            'Acuan Standar',
            'Status Evaluasi',
            'Kejadian Boros Periode',
            'Kejadian Anomali HM Periode',
          ]
        : [
            `Total Qty (${unitSatuan})`,
            'Jumlah Pengisian',
            'HM Awal Periode',
            'HM Akhir Periode',
            'Varian Terpakai',
          ];

    const headers = ['No', 'No Unit', 'Jenis Unit', 'Model Unit', 'Nama Alat', ...dateHeaders, ...tailHeaders];
    const lines = [headers.map(esc).join(sep)];

    matrix.rows.forEach((r, idx) => {
      const dayCols = matrix.dateColumns.flatMap((d) => {
        const c = r.dailyCells[d];
        if (!c) {
          return category === 'FUEL' ? ['', '', ''] : ['', ''];
        }
        return [
          c.totalQty,
          c.latestHm ?? '',
          ...(category === 'FUEL'
            ? [c.hasHmAnomaly ? 'ANOMALI HM' : c.maxRatioOnDay !== null ? c.maxRatioOnDay.toFixed(2) : '']
            : []),
        ];
      });

      const tailCols =
        category === 'FUEL'
          ? [
              r.totalQtyPeriod,
              r.lastPrevHm ?? '',
              r.lastHm ?? '',
              r.lastDeltaHm ?? '',
              r.lastFillQty ?? '',
              r.actualConsumption !== null ? r.actualConsumption.toFixed(2) : '',
              r.standardSModeRange || '-',
              r.standardHModeRange || '-',
              r.standardLimit !== null ? r.standardLimit.toFixed(2) : '',
              r.standardSource === 'MODEL' ? 'Per Model' : r.standardSource === 'JENIS' ? 'Default Jenis' : '-',
              formatConsumptionStatusLabel(r.status),
              r.periodBorosCount,
              r.periodAnomalyHmCount,
            ]
          : [
              r.totalQtyPeriod,
              r.fillCountPeriod,
              r.firstHmPeriod ?? '',
              r.lastHmPeriod ?? '',
              r.variantsUsed.join('; '),
            ];

      lines.push([idx + 1, r.noUnit, r.jenisUnit, r.modelUnit, r.namaAlat, ...dayCols, ...tailCols].map(esc).join(sep));
    });

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Report_Konsumsi_${category}_PT_BKWA_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  // Detail histori interval unit terpilih (untuk modal inspeksi View-Only)
  const inspectedIntervals = useMemo(() => {
    if (!inspectedRow) return [];
    const list: Array<{
      tanggal: string;
      jam: string;
      prevTanggal: string;
      prevHm: number;
      currHm: number;
      deltaHm: number;
      qty: number;
      ratio: number | null;
      isHmAnomaly: boolean;
      isOverStandard: boolean;
      sourceLabel: string;
    }> = [];
    (Object.values(inspectedRow.dailyCells) as FogDailyCell[]).forEach((cell) => {
      cell.intervals.forEach((iv) => list.push(iv));
    });
    return list.sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.jam.localeCompare(b.jam));
  }, [inspectedRow]);

  const unitSatuan = category === 'GREASE' ? 'Kg' : 'Ltr';

  const renderStatusBadge = (row: FogConsumptionUnitRow) => {
    if (row.status === 'WAJAR') {
      return (
        <div className="flex flex-col items-center gap-0.5">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-mono font-black uppercase">
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            <span>Wajar</span>
          </span>
          {(row.periodBorosCount > 0 || row.periodAnomalyHmCount > 0) && (
            <span className="text-[9px] font-mono text-amber-400 font-bold whitespace-nowrap">
              {row.periodBorosCount > 0 ? `${row.periodBorosCount}x boros sblm` : `${row.periodAnomalyHmCount}x anomali HM`}
            </span>
          )}
        </div>
      );
    }
    if (row.status === 'BOROS') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-400 border border-rose-500/40 text-[10px] font-mono font-black uppercase">
          <XCircle className="w-3 h-3 shrink-0" />
          <span>Boros</span>
        </span>
      );
    }
    if (row.status === 'ANOMALY_HM') {
      return (
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-mono font-black uppercase"
          title="HM pengisian terakhir <= HM pengisian sebelumnya"
        >
          <AlertTriangle className="w-3 h-3 shrink-0" />
          <span>Anomali HM</span>
        </span>
      );
    }
    if (row.status === 'NO_STANDARD') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-300 border border-blue-500/30 text-[10px] font-mono font-bold">
          <HelpCircle className="w-3 h-3 shrink-0" />
          <span>Belum Ada Std</span>
        </span>
      );
    }
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-stone-800 text-stone-400 border border-stone-700 text-[10px] font-mono font-semibold"
        title="Minimal butuh 2 catatan HM > 0 untuk menghitung selisih HM"
      >
        <Info className="w-3 h-3 shrink-0" />
        <span>Belum Ada Data HM</span>
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* ========================================================================= */}
      {/* 1. HEADER BANNER & MODE SELECTOR + ACTION BUTTONS */}
      {/* ========================================================================= */}
      <div className="bg-stone-900/90 border border-stone-800 rounded-3xl p-5 sm:p-6 shadow-2xl relative overflow-hidden">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md text-[10px] font-mono font-black bg-amber-500/20 text-amber-400 border border-amber-500/30 uppercase">
                Report Konsumsi FOG
              </span>
              {isDev ? (
                <span className="px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  <span>Developer: Akses Standar Fuel</span>
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-stone-800 text-stone-300 border border-stone-700 flex items-center gap-1">
                  <Lock className="w-3 h-3 text-stone-400" />
                  <span>View-Only Report</span>
                </span>
              )}
            </div>

            <h2 className="text-lg sm:text-xl font-black text-stone-100 font-mono tracking-wide uppercase flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-amber-400 shrink-0" />
              <span>LAPORAN HARIAN &amp; EVALUASI KONSUMSI FOG PER UNIT</span>
            </h2>
            <p className="text-xs text-stone-400 max-w-3xl leading-relaxed">
              Menggabungkan seluruh pengisian dari <strong>Distribution Fuel</strong>,{' '}
              <strong>Out Field Fuel (SPBU Luar)</strong>, <strong>Distribution Oli</strong>, dan{' '}
              <strong>Grease</strong> (termasuk Dump Truck). Evaluasi Fuel dihitung dari{' '}
              <strong className="text-amber-300">
                Qty Terakhir ÷ (HM Terakhir − HM Pengisian Sebelumnya)
              </strong>{' '}
              agar anomali langsung terdeteksi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isDev ? (
              <button
                id="btn-open-fuel-standards-modal"
                type="button"
                onClick={handleOpenStandardsModal}
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-mono font-black text-xs transition shadow-lg shadow-amber-500/20 whitespace-nowrap"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>Atur Standar Konsumsi Fuel</span>
              </button>
            ) : (
              <div
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-950 border border-stone-800 text-stone-400 text-[11px] font-mono whitespace-nowrap"
                title="Pengisian standar konsumsi hanya dapat dilakukan oleh akun Developer"
              >
                <Lock className="w-3.5 h-3.5 text-stone-500" />
                <span>Standar: Khusus Developer</span>
              </div>
            )}

            {canPrintPreview && (
              <button
                id="btn-preview-pdf-fog-consumption"
                type="button"
                onClick={handleOpenPdfPreview}
                className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-100 border border-stone-700 font-mono font-bold text-xs transition whitespace-nowrap"
              >
                <Eye className="w-4 h-4 text-amber-400" />
                <span>Preview PDF</span>
              </button>
            )}

            {canExport && (
              <>
                <button
                  id="btn-download-pdf-fog-consumption"
                  type="button"
                  onClick={handleDirectDownloadPdf}
                  className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-mono font-bold text-xs transition whitespace-nowrap"
                >
                  <FileDown className="w-4 h-4" />
                  <span>PDF</span>
                </button>
                <button
                  id="btn-export-csv-fog-consumption"
                  type="button"
                  onClick={handleExportCsv}
                  className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 border border-blue-500/30 font-mono font-bold text-xs transition whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>CSV</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Selector Kategori: Fuel | Oli | Grease */}
        <div className="mt-5 pt-4 border-t border-stone-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex p-1 bg-stone-950 border border-stone-800 rounded-xl gap-1 w-fit">
            <button
              id="btn-fog-mode-fuel"
              type="button"
              onClick={() => setCategory('FUEL')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-mono font-bold transition ${
                category === 'FUEL'
                  ? 'bg-amber-500 text-stone-950 shadow'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <Fuel className="w-3.5 h-3.5" />
              <span>FUEL (Solar)</span>
            </button>

            <button
              id="btn-fog-mode-oil"
              type="button"
              onClick={() => setCategory('OIL')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-mono font-bold transition ${
                category === 'OIL'
                  ? 'bg-emerald-500 text-stone-950 shadow'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <Droplet className="w-3.5 h-3.5" />
              <span>OLI (Pelumas)</span>
            </button>

            <button
              id="btn-fog-mode-grease"
              type="button"
              onClick={() => setCategory('GREASE')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-mono font-bold transition ${
                category === 'GREASE'
                  ? 'bg-yellow-500 text-stone-950 shadow'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>GREASE (Gemuk)</span>
            </button>
          </div>

          <div className="text-[11px] font-mono text-stone-400 flex flex-wrap items-center gap-3">
            <span>
              Periode: <strong className="text-stone-200">{periodeLabel}</strong>
            </span>
            <span>•</span>
            <span>
              Kolom Tanggal:{' '}
              <strong className="text-amber-400">{matrix.dateColumns.length} hari</strong>
              {matrix.isCompactDateMode && ' (hanya tgl bertransaksi)'}
            </span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. KPI RINGKASAN */}
      {/* ========================================================================= */}
      {category === 'FUEL' ? (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-4">
            <div className="text-[10px] font-mono uppercase text-stone-400 font-bold">
              Unit Tampil (Aktif)
            </div>
            <div className="mt-1 text-2xl font-black font-mono tabular-nums text-stone-100">
              {matrix.summary.totalUnits}
              <span className="text-xs font-normal text-stone-400 ml-1.5">
                ({matrix.summary.unitsWithActivity} isi)
              </span>
            </div>
          </div>

          <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-4">
            <div className="text-[10px] font-mono uppercase text-amber-400 font-bold">
              Total Solar Terdistribusi
            </div>
            <div className="mt-1 text-2xl font-black font-mono tabular-nums text-amber-400">
              {matrix.summary.totalQtyAll.toLocaleString('id-ID')}{' '}
              <span className="text-xs font-normal text-stone-400">Ltr</span>
            </div>
          </div>

          <div className="bg-stone-900/90 border border-emerald-500/30 rounded-2xl p-4">
            <div className="text-[10px] font-mono uppercase text-emerald-400 font-bold">
              Konsumsi Wajar
            </div>
            <div className="mt-1 text-2xl font-black font-mono tabular-nums text-emerald-400">
              {matrix.summary.wajarCount}{' '}
              <span className="text-xs font-normal text-stone-400">Unit</span>
            </div>
          </div>

          <div className="bg-stone-900/90 border border-rose-500/30 rounded-2xl p-4">
            <div className="text-[10px] font-mono uppercase text-rose-400 font-bold">
              Boros / Anomali HM
            </div>
            <div className="mt-1 text-2xl font-black font-mono tabular-nums text-rose-400">
              {matrix.summary.borosCount}{' '}
              <span className="text-xs font-normal text-stone-400">Boros</span>
              <span className="text-sm text-amber-400 ml-2">
                / {matrix.summary.anomalyHmCount} HM!
              </span>
            </div>
          </div>

          <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-4 col-span-2 lg:col-span-1">
            <div className="text-[10px] font-mono uppercase text-stone-400 font-bold">
              Belum Ada HM / Std
            </div>
            <div className="mt-1 text-2xl font-black font-mono tabular-nums text-stone-300">
              {matrix.summary.noHmCount}{' '}
              <span className="text-xs font-normal text-stone-500">No HM</span>
              {matrix.summary.noStandardCount > 0 && (
                <span className="text-xs text-blue-400 ml-2">
                  • {matrix.summary.noStandardCount} No Std
                </span>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-4">
            <div className="text-[10px] font-mono uppercase text-stone-400 font-bold">
              Total Unit Terdaftar / Tampil
            </div>
            <div className="mt-1 text-2xl font-black font-mono tabular-nums text-stone-100">
              {matrix.summary.totalUnits} <span className="text-xs text-stone-400">Unit</span>
            </div>
          </div>
          <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-4">
            <div className="text-[10px] font-mono uppercase text-blue-400 font-bold">
              Unit Mengisi di Periode Ini
            </div>
            <div className="mt-1 text-2xl font-black font-mono tabular-nums text-blue-400">
              {matrix.summary.unitsWithActivity}{' '}
              <span className="text-xs text-stone-400">Unit</span>
            </div>
          </div>
          <div className="bg-stone-900/90 border border-emerald-500/30 rounded-2xl p-4">
            <div className="text-[10px] font-mono uppercase text-emerald-400 font-bold">
              Total Pemakaian {category === 'OIL' ? 'Oli' : 'Grease'}
            </div>
            <div className="mt-1 text-2xl font-black font-mono tabular-nums text-emerald-400">
              {matrix.summary.totalQtyAll.toLocaleString('id-ID')}{' '}
              <span className="text-xs text-stone-400">{unitSatuan}</span>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. FILTER JENIS UNIT, NO UNIT, TANGGAL & PENCARIAN */}
      {/* ========================================================================= */}
      <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-4 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-stone-800">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-mono font-bold uppercase text-stone-100">
              Filter Laporan &amp; Pencetakan
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-mono text-stone-500 uppercase mr-1">Cepat:</span>
            {[
              { id: 'TODAY', label: 'Hari Ini' },
              { id: 'LAST_7', label: '7 Hari' },
              { id: 'THIS_MONTH', label: 'Bulan Berjalan' },
              { id: 'LAST_MONTH', label: 'Bulan Lalu' },
              { id: 'ALL', label: 'Semua Tgl' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id as any)}
                className="px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700 transition"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {/* Tanggal Mulai */}
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-stone-400 mb-1">
              Dari Tanggal
            </label>
            <div className="relative">
              <input
                id="filter-fog-report-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-xs font-mono text-stone-200 focus:outline-none focus:border-amber-500"
              />
              <Calendar className="w-3.5 h-3.5 text-stone-500 absolute right-3 top-2.5 pointer-events-none" />
            </div>
          </div>

          {/* Tanggal Selesai */}
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-stone-400 mb-1">
              Sampai Tanggal
            </label>
            <div className="relative">
              <input
                id="filter-fog-report-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-xs font-mono text-stone-200 focus:outline-none focus:border-amber-500"
              />
              <Calendar className="w-3.5 h-3.5 text-stone-500 absolute right-3 top-2.5 pointer-events-none" />
            </div>
          </div>

          {/* Filter Jenis Unit */}
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-amber-400 mb-1">
              Jenis Unit
            </label>
            <select
              id="filter-fog-report-jenis"
              value={selectedJenis}
              onChange={(e) => setSelectedJenis(e.target.value)}
              className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-xs font-mono text-stone-200 focus:outline-none focus:border-amber-500 cursor-pointer"
            >
              <option value="ALL">Semua Jenis ({matrix.distinctJenisUnits.length})</option>
              {matrix.distinctJenisUnits.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
          </div>

          {/* Filter Model Unit */}
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-amber-400 mb-1">
              Model Unit
            </label>
            <select
              id="filter-fog-report-model"
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-xs font-mono text-stone-200 focus:outline-none focus:border-amber-500 cursor-pointer"
            >
              <option value="ALL">Semua Model ({availableModelOptions.length})</option>
              {availableModelOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {/* Filter No Unit */}
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-amber-400 mb-1">
              No Unit (CN)
            </label>
            <select
              id="filter-fog-report-unit"
              value={selectedUnit}
              onChange={(e) => setSelectedUnit(e.target.value)}
              className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-2 text-xs font-mono text-stone-200 focus:outline-none focus:border-amber-500 cursor-pointer"
            >
              <option value="ALL">Semua No Unit ({availableUnitOptions.length})</option>
              {availableUnitOptions.map((cn) => (
                <option key={cn} value={cn}>
                  {cn}
                </option>
              ))}
            </select>
          </div>

          {/* Pencarian */}
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-stone-400 mb-1">
              Cari Cepat
            </label>
            <div className="relative">
              <input
                id="filter-fog-report-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="CN / Model / Alat..."
                className="w-full bg-stone-950 border border-stone-800 rounded-xl pl-8 pr-7 py-2 text-xs font-mono text-stone-200 placeholder-stone-600 focus:outline-none focus:border-amber-500"
              />
              <Search className="w-3.5 h-3.5 text-stone-500 absolute left-2.5 top-2.5 pointer-events-none" />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-2.5 text-stone-500 hover:text-stone-300"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-[11px] font-mono">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 cursor-pointer text-stone-300 select-none">
              <input
                type="checkbox"
                checked={onlyUnitsWithTransactions}
                onChange={(e) => setOnlyUnitsWithTransactions(e.target.checked)}
                className="rounded border-stone-700 bg-stone-950 text-amber-500 focus:ring-amber-500"
              />
              <span>Hanya tampilkan unit yang ada pengisian di periode ini</span>
            </label>

            {category === 'FUEL' && (
              <div className="flex items-center gap-1.5">
                <span className="text-stone-500">Status:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="bg-stone-950 border border-stone-800 rounded-lg px-2 py-1 text-[11px] font-mono text-stone-200 focus:outline-none focus:border-amber-500"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="WAJAR">Wajar</option>
                  <option value="BOROS">Boros</option>
                  <option value="ANOMALY_HM">Anomali HM</option>
                  <option value="NO_HM">Belum Ada Data HM</option>
                  <option value="NO_STANDARD">Standar Belum Diatur</option>
                </select>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleResetFilters}
            className="flex items-center gap-1 text-stone-400 hover:text-amber-400 transition"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Filter</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 4. VALIDASI 3 PIHAK FOG (UNTUK TANDA TANGAN PDF) */}
      {/* ========================================================================= */}
      <FogValidationBar
        manpowerList={manpowerList}
        signatories={signatories}
        administrasiList={resolved.administrasiList}
        kabagList={resolved.kabagList}
        onChange={updateSignatories}
        onSave={saveSignatories}
        accentColor={category === 'OIL' ? 'emerald' : 'amber'}
      />

      {/* ========================================================================= */}
      {/* 5. TABEL MATRIKS HARIAN PER NO UNIT */}
      {/* ========================================================================= */}
      <div className="bg-stone-900/95 border border-stone-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-stone-800 bg-stone-950/70 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-mono font-bold text-stone-200">
            MATRIKS HARIAN KONSUMSI {category === 'FUEL' ? 'FUEL SOLAR' : category === 'OIL' ? 'OLI' : 'GREASE'}{' '}
            <span className="text-stone-500 font-normal ml-1">
              ({matrix.rows.length} baris No Unit • klik baris unit untuk rincian interval)
            </span>
          </div>
          {category === 'FUEL' && (
            <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono text-stone-400">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/40 border border-emerald-500 inline-block" />
                Wajar
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500/40 border border-rose-500 inline-block" />
                Boros (&gt; Standar)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/40 border border-amber-500 inline-block" />
                Anomali HM (HM &le; sblm)
              </span>
            </div>
          )}
        </div>

        <div className="overflow-x-auto max-h-[68vh] overflow-y-auto scrollbar-thin">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-30 bg-stone-950 text-[10px] font-mono uppercase text-stone-300 border-b border-stone-800">
              <tr>
                <th className="sticky left-0 z-40 bg-stone-950 px-2.5 py-2.5 border-r border-stone-800 text-center w-[42px] min-w-[42px]">
                  No
                </th>
                <th className="sticky left-[42px] z-40 bg-stone-950 px-3 py-2.5 border-r border-stone-800 w-[108px] min-w-[108px]">
                  No Unit
                </th>
                <th className="sticky left-[150px] z-40 bg-stone-950 px-3 py-2.5 border-r border-stone-700 w-[150px] min-w-[150px] shadow-[2px_0_6px_rgba(0,0,0,0.35)]">
                  Jenis / Model Unit
                </th>

                {matrix.dateColumns.map((tgl) => (
                  <th
                    key={tgl}
                    className="px-2 py-2 border-r border-stone-800/80 text-center min-w-[88px] whitespace-nowrap"
                    title={tgl}
                  >
                    <div>{formatShortDateHeader(tgl)}</div>
                    <div className="text-[9px] font-normal text-stone-500">
                      Qty / HM
                    </div>
                  </th>
                ))}

                {/* Kolom Evaluasi Akhir */}
                <th className="px-3 py-2.5 border-l border-stone-700 bg-stone-950 text-right min-w-[92px] whitespace-nowrap">
                  Total Qty
                  <div className="text-[9px] font-normal text-stone-500">({unitSatuan})</div>
                </th>

                {category === 'FUEL' ? (
                  <>
                    <th className="px-3 py-2.5 border-l border-stone-800 bg-stone-950 text-right min-w-[140px] whitespace-nowrap">
                      Interval HM Terakhir
                      <div className="text-[9px] font-normal text-stone-500">
                        Seblm → Akhir (ΔHM)
                      </div>
                    </th>
                    <th className="px-3 py-2.5 border-l border-stone-800 bg-stone-950 text-right min-w-[82px] whitespace-nowrap">
                      Qty Akhir
                      <div className="text-[9px] font-normal text-stone-500">(Ltr)</div>
                    </th>
                    <th className="px-3 py-2.5 border-l border-stone-800 bg-stone-950 text-right min-w-[96px] whitespace-nowrap text-amber-300">
                      Aktual
                      <div className="text-[9px] font-normal text-stone-400">(Ltr / HM)</div>
                    </th>
                    <th className="px-3 py-2.5 border-l border-stone-800 bg-stone-950 text-center min-w-[84px] whitespace-nowrap text-sky-300">
                      S-Mode
                      <div className="text-[9px] font-normal text-stone-400">(Range L/HM)</div>
                    </th>
                    <th className="px-3 py-2.5 border-l border-stone-800 bg-stone-950 text-center min-w-[84px] whitespace-nowrap text-amber-300">
                      H-Mode
                      <div className="text-[9px] font-normal text-stone-400">(Range L/HM)</div>
                    </th>
                    <th className="px-3 py-2.5 border-l border-stone-800 bg-stone-950 text-right min-w-[96px] whitespace-nowrap text-blue-300">
                      Standar
                      <div className="text-[9px] font-normal text-stone-400">(Maks Ltr/HM)</div>
                    </th>
                    <th className="px-3 py-2.5 border-l border-stone-800 bg-stone-950 text-center min-w-[138px] whitespace-nowrap">
                      Status
                    </th>
                  </>
                ) : (
                  <>
                    <th className="px-3 py-2.5 border-l border-stone-800 bg-stone-950 text-center min-w-[74px] whitespace-nowrap">
                      Jml Isi
                    </th>
                    <th className="px-3 py-2.5 border-l border-stone-800 bg-stone-950 text-right min-w-[125px] whitespace-nowrap">
                      HM Awal → Akhir
                    </th>
                    <th className="px-3 py-2.5 border-l border-stone-800 bg-stone-950 text-left min-w-[160px]">
                      Varian Terpakai
                    </th>
                  </>
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-stone-800/80 text-xs">
              {matrix.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={matrix.dateColumns.length + (category === 'FUEL' ? 11 : 7)}
                    className="py-12 text-center text-stone-400 font-mono"
                  >
                    <div className="space-y-2">
                      <p>Tidak ada unit atau data transaksi yang sesuai filter aktif.</p>
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-amber-400 text-xs font-bold"
                      >
                        Reset Filter ke Bulan Berjalan
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                matrix.rows.map((row, idx) => (
                  <tr
                    key={row.unitKey}
                    onClick={() => setInspectedRow(row)}
                    className="group hover:bg-stone-800/50 transition-colors cursor-pointer"
                  >
                    <td className="sticky left-0 z-20 bg-stone-900 group-hover:bg-stone-800 px-2.5 py-2 border-r border-stone-800 text-center font-mono tabular-nums text-stone-500">
                      {idx + 1}
                    </td>
                    <td className="sticky left-[42px] z-20 bg-stone-900 group-hover:bg-stone-800 px-3 py-2 border-r border-stone-800 font-mono font-black text-amber-300 whitespace-nowrap">
                      <div>{row.noUnit}</div>
                      <div className="text-[9px] font-normal text-stone-500 truncate max-w-[96px]">
                        {row.namaAlat}
                      </div>
                    </td>
                    <td className="sticky left-[150px] z-20 bg-stone-900 group-hover:bg-stone-800 px-3 py-2 border-r border-stone-700 font-mono whitespace-nowrap shadow-[2px_0_6px_rgba(0,0,0,0.3)]">
                      <div className="text-[11px] font-semibold text-stone-200">{row.jenisUnit}</div>
                      <div className="text-[10px] text-amber-300/90">
                        {row.modelUnit !== '-' ? row.modelUnit : <span className="text-stone-500">Tanpa model</span>}
                      </div>
                    </td>

                    {/* Sel per Tanggal */}
                    {matrix.dateColumns.map((tgl) => {
                      const cell = row.dailyCells[tgl];
                      if (!cell) {
                        return (
                          <td
                            key={tgl}
                            className="px-2 py-2 border-r border-stone-800/60 text-center font-mono text-stone-700"
                          >
                            -
                          </td>
                        );
                      }

                      const cellBg = cell.hasHmAnomaly
                        ? 'bg-amber-500/15 border-amber-500/40'
                        : cell.hasOverStandard
                        ? 'bg-rose-500/15 border-rose-500/40'
                        : 'bg-stone-950/30';

                      const tooltipLines = [
                        `Unit: ${row.noUnit} (${tgl})`,
                        `Qty: ${cell.totalQty.toLocaleString('id-ID')} ${unitSatuan} (${cell.fillCount}x isi)`,
                        `HM: ${cell.latestHm !== null ? cell.latestHm.toLocaleString('id-ID') : 'Belum ada HM'}`,
                        `Sumber: ${cell.sources.join(', ') || '-'}`,
                        ...cell.intervals.map((iv) =>
                          iv.isHmAnomaly
                            ? `Anomali HM: ${iv.prevHm} -> ${iv.currHm} (Δ ${iv.deltaHm})`
                            : `Interval: ${iv.prevHm} -> ${iv.currHm} (Δ ${iv.deltaHm} HM) | ${iv.qty} L / ${iv.deltaHm} = ${iv.ratio?.toFixed(2)} L/HM`
                        ),
                      ].join('\n');

                      return (
                        <td
                          key={tgl}
                          title={tooltipLines}
                          className={`px-2 py-1.5 border-r border-stone-800/70 text-center font-mono tabular-nums align-middle ${cellBg}`}
                        >
                          <div className="text-[11px] font-bold text-stone-100 leading-tight">
                            {cell.totalQty.toLocaleString('id-ID')}{' '}
                            <span className="text-[9px] font-normal text-stone-400">
                              {unitSatuan === 'Ltr' ? 'L' : 'Kg'}
                            </span>
                          </div>
                          <div className="text-[10px] text-stone-400 leading-tight mt-0.5">
                            {cell.latestHm !== null
                              ? `HM ${cell.latestHm.toLocaleString('id-ID')}`
                              : 'HM -'}
                          </div>
                          {category === 'FUEL' && cell.hasHmAnomaly && (
                            <div className="text-[9px] font-black text-amber-400 leading-tight mt-0.5">
                              HM!
                            </div>
                          )}
                          {category === 'FUEL' && !cell.hasHmAnomaly && cell.maxRatioOnDay !== null && (
                            <div
                              className={`text-[9px] font-bold leading-tight mt-0.5 ${
                                cell.hasOverStandard ? 'text-rose-400' : 'text-emerald-400/90'
                              }`}
                            >
                              {cell.maxRatioOnDay.toFixed(1)}/HM
                            </div>
                          )}
                        </td>
                      );
                    })}

                    {/* Total Qty Periode */}
                    <td className="px-3 py-2 border-l border-stone-700 text-right font-mono tabular-nums font-black text-stone-100 whitespace-nowrap bg-stone-950/40">
                      {row.totalQtyPeriod > 0 ? row.totalQtyPeriod.toLocaleString('id-ID') : '-'}
                    </td>

                    {category === 'FUEL' ? (
                      <>
                        <td className="px-3 py-2 border-l border-stone-800 text-right font-mono tabular-nums whitespace-nowrap bg-stone-950/30">
                          {row.lastPrevHm !== null && row.lastHm !== null ? (
                            <div>
                              <div className="text-[11px] text-stone-200">
                                {row.lastPrevHm.toLocaleString('id-ID')} →{' '}
                                <strong>{row.lastHm.toLocaleString('id-ID')}</strong>
                              </div>
                              <div
                                className={`text-[10px] font-bold ${
                                  (row.lastDeltaHm ?? 0) <= 0 ? 'text-amber-400' : 'text-emerald-400'
                                }`}
                              >
                                Δ {row.lastDeltaHm?.toLocaleString('id-ID')} HM
                              </div>
                            </div>
                          ) : row.lastHm !== null ? (
                            <span className="text-[10px] text-stone-400">
                              1x HM: {row.lastHm.toLocaleString('id-ID')}
                            </span>
                          ) : (
                            <span className="text-stone-600">-</span>
                          )}
                        </td>

                        <td className="px-3 py-2 border-l border-stone-800 text-right font-mono tabular-nums text-stone-200 whitespace-nowrap bg-stone-950/30">
                          {row.lastFillQty !== null ? row.lastFillQty.toLocaleString('id-ID') : '-'}
                        </td>

                        <td
                          className={`px-3 py-2 border-l border-stone-800 text-right font-mono tabular-nums font-black whitespace-nowrap bg-stone-950/40 ${
                            row.status === 'BOROS'
                              ? 'text-rose-400'
                              : row.status === 'WAJAR'
                              ? 'text-emerald-400'
                              : row.status === 'ANOMALY_HM'
                              ? 'text-amber-400'
                              : 'text-stone-500'
                          }`}
                        >
                          {row.actualConsumption !== null ? row.actualConsumption.toFixed(2) : '-'}
                        </td>

                        <td className="px-3 py-2 border-l border-stone-800 text-center font-mono tabular-nums text-sky-300 font-bold whitespace-nowrap bg-stone-950/30">
                          {row.standardSModeRange || <span className="text-stone-600 font-normal">-</span>}
                        </td>

                        <td className="px-3 py-2 border-l border-stone-800 text-center font-mono tabular-nums text-amber-300 font-bold whitespace-nowrap bg-stone-950/30">
                          {row.standardHModeRange || <span className="text-stone-600 font-normal">-</span>}
                        </td>

                        <td className="px-3 py-2 border-l border-stone-800 text-right font-mono tabular-nums text-blue-300 font-bold whitespace-nowrap bg-stone-950/40">
                          <div>{row.standardLimit !== null ? row.standardLimit.toFixed(2) : '-'}</div>
                          {row.standardSource && (
                            <div
                              className={`text-[9px] font-normal ${
                                row.standardSource === 'MODEL' ? 'text-amber-400/90' : 'text-stone-500'
                              }`}
                            >
                              {row.standardSource === 'MODEL' ? 'per Model' : 'def. Jenis'}
                            </div>
                          )}
                        </td>

                        <td className="px-3 py-2 border-l border-stone-800 text-center whitespace-nowrap bg-stone-950/40">
                          {renderStatusBadge(row)}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-3 py-2 border-l border-stone-800 text-center font-mono tabular-nums text-stone-300 bg-stone-950/30">
                          {row.fillCountPeriod}x
                        </td>
                        <td className="px-3 py-2 border-l border-stone-800 text-right font-mono tabular-nums text-stone-300 whitespace-nowrap bg-stone-950/30">
                          {row.firstHmPeriod !== null && row.lastHmPeriod !== null
                            ? `${row.firstHmPeriod.toLocaleString('id-ID')} → ${row.lastHmPeriod.toLocaleString('id-ID')}`
                            : '-'}
                        </td>
                        <td className="px-3 py-2 border-l border-stone-800 text-left font-mono text-[11px] text-stone-300 bg-stone-950/30">
                          {row.variantsUsed.length > 0 ? row.variantsUsed.join(', ') : '-'}
                        </td>
                      </>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 6. MODAL PENGATURAN STANDAR KONSUMSI FUEL PER MODEL & JENIS UNIT (DEVELOPER) */}
      {/* ========================================================================= */}
      {showStandardsModal && isDev && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm overflow-y-auto overscroll-contain">
          <div className="bg-stone-900 border border-stone-800 rounded-2xl sm:rounded-3xl w-full max-w-5xl shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col my-auto">
            <div className="shrink-0 flex items-center justify-between p-4 border-b border-stone-800 bg-stone-950">
              <div className="flex items-center gap-2 min-w-0">
                <SlidersHorizontal className="w-4 h-4 text-amber-400 shrink-0" />
                <h3 className="text-xs sm:text-sm font-black text-stone-100 font-mono uppercase truncate">
                  Standar Konsumsi Fuel Per Model &amp; Jenis Unit (Developer)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowStandardsModal(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStandards} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px] leading-relaxed">
                  Atur standar konsumsi solar (<strong>Liter per HM</strong>) berdasarkan{' '}
                  <strong>Jenis Unit</strong> &amp; <strong>Model Unit</strong> (referensi Modul 1 Master Aset),
                  termasuk range <strong>S-Mode</strong> dan <strong>H-Mode</strong> (mis.{' '}
                  <span className="font-mono font-bold text-amber-300">38-42</span>). Jika kolom{' '}
                  <strong>Maks (Ltr/HM)</strong> dikosongkan, sistem otomatis memakai batas atas dari{' '}
                  <strong>H-Mode</strong> (atau <strong>S-Mode</strong>).
                </div>

                {standardsFeedback && (
                  <div
                    className={`p-3 rounded-xl border text-xs font-mono ${
                      standardsFeedback.type === 'success'
                        ? 'bg-emerald-950/70 border-emerald-700 text-emerald-300'
                        : 'bg-rose-950/70 border-rose-700 text-rose-300'
                    }`}
                  >
                    {standardsFeedback.text}
                  </div>
                )}

                {/* Filter Daftar + Tambah / Atur Cepat via Dropdown Jenis & Model (Reff Modul 1 & Modul 3) */}
                <div className="space-y-3 p-3.5 rounded-xl bg-stone-950 border border-stone-800">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                    <div className="md:col-span-4">
                      <label className="block text-[10px] font-mono font-bold uppercase text-amber-400 mb-1">
                        Filter Jenis Unit (Reff Modul 1)
                      </label>
                      <select
                        value={modalFilterJenis}
                        onChange={(e) => setModalFilterJenis(e.target.value)}
                        className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-stone-200 focus:outline-none focus:border-amber-500 cursor-pointer"
                      >
                        <option value="ALL">Semua Jenis Unit ({modalJenisOptions.length})</option>
                        {modalJenisOptions.map((j) => (
                          <option key={j} value={j}>
                            {j}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-4">
                      <label className="block text-[10px] font-mono font-bold uppercase text-amber-400 mb-1">
                        Filter Model Unit (Reff Modul 1)
                      </label>
                      <select
                        value={modalFilterModel}
                        onChange={(e) => setModalFilterModel(e.target.value)}
                        className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-stone-200 focus:outline-none focus:border-amber-500 cursor-pointer"
                      >
                        <option value="ALL">Semua Model Unit ({modalFilterModelOptions.length})</option>
                        {modalFilterModelOptions.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-4">
                      <label className="block text-[10px] font-mono text-stone-400 mb-1">
                        Cari Cepat di Daftar
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          value={standardsModalSearch}
                          onChange={(e) => setStandardsModalSearch(e.target.value)}
                          placeholder="Ketik PC200, Excavator..."
                          className="w-full bg-stone-900 border border-stone-700 rounded-lg pl-7 pr-7 py-1.5 text-xs font-mono text-stone-200 focus:outline-none focus:border-amber-500"
                        />
                        <Search className="w-3.5 h-3.5 text-stone-500 absolute left-2 top-2 pointer-events-none" />
                        {(standardsModalSearch || modalFilterJenis !== 'ALL' || modalFilterModel !== 'ALL') && (
                          <button
                            type="button"
                            onClick={() => {
                              setStandardsModalSearch('');
                              setModalFilterJenis('ALL');
                              setModalFilterModel('ALL');
                            }}
                            title="Reset filter daftar"
                            className="absolute right-2 top-2 text-stone-400 hover:text-amber-400"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-stone-800/80">
                    <div className="text-[10px] font-mono font-bold uppercase text-stone-400 mb-2">
                      Pilih / Tambah Standar per Jenis &amp; Model Unit
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                      <div className="md:col-span-3">
                        <label className="block text-[10px] font-mono text-stone-400 mb-1">
                          Jenis Unit (Reff Modul 1)
                        </label>
                        <select
                          value={newCustomJenis}
                          onChange={(e) => handleSelectQuickJenis(e.target.value)}
                          className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-stone-200 focus:outline-none focus:border-amber-500 cursor-pointer"
                        >
                          <option value="">-- Pilih Jenis Unit --</option>
                          {modalJenisOptions.map((j) => (
                            <option key={j} value={j}>
                              {j}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="md:col-span-3">
                        <label className="block text-[10px] font-mono text-stone-400 mb-1">
                          Model Unit (Reff Modul 1)
                        </label>
                        <select
                          value={newCustomModel}
                          onChange={(e) => handleSelectQuickModel(e.target.value)}
                          disabled={!newCustomJenis}
                          className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-stone-200 disabled:opacity-50 focus:outline-none focus:border-amber-500 cursor-pointer"
                        >
                          <option value="">-- Default Jenis (Semua Model) --</option>
                          {newCustomModelOptions.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                          <option value="__CUSTOM__">+ Input Model Manual Baru...</option>
                        </select>
                        {newCustomModel === '__CUSTOM__' && (
                          <input
                            type="text"
                            value={newCustomManualModel}
                            onChange={(e) => setNewCustomManualModel(e.target.value)}
                            placeholder="Ketik nama model baru (mis. PC300-8)"
                            className="mt-1.5 w-full bg-stone-900 border border-amber-500/60 rounded-lg px-2.5 py-1.5 text-xs font-mono text-amber-200 focus:outline-none focus:border-amber-400"
                          />
                        )}
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-[10px] font-mono text-sky-400 mb-1">
                          S-Mode (Range)
                        </label>
                        <input
                          type="text"
                          value={newCustomSMode}
                          onChange={(e) => setNewCustomSMode(e.target.value)}
                          placeholder="Mis. 38-42"
                          className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-sky-300 focus:outline-none focus:border-sky-400"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-[10px] font-mono text-amber-400 mb-1">
                          H-Mode (Range)
                        </label>
                        <input
                          type="text"
                          value={newCustomHMode}
                          onChange={(e) => setNewCustomHMode(e.target.value)}
                          placeholder="Mis. 44-48"
                          className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-amber-300 focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      <div className="md:col-span-2 flex gap-1.5 items-end">
                        <div className="flex-1 min-w-0">
                          <label className="block text-[10px] font-mono text-stone-400 mb-1">
                            Maks (L/HM)
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            value={newCustomVal}
                            onChange={(e) => setNewCustomVal(e.target.value)}
                            placeholder="Auto"
                            className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2 py-1.5 text-xs font-mono tabular-nums text-blue-300 focus:outline-none focus:border-amber-500"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleAddCustomModelDraft}
                          disabled={
                            !newCustomJenis.trim() ||
                            (newCustomModel === '__CUSTOM__' && !newCustomManualModel.trim())
                          }
                          title="Tambahkan atau perbarui aturan di daftar"
                          className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-stone-950 font-mono font-black text-xs shrink-0 whitespace-nowrap"
                        >
                          + Terapkan
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Daftar Grouped Jenis Unit -> Model Unit */}
                <div className="space-y-3">
                  {(() => {
                    const qMod = standardsModalSearch.trim().toLowerCase();
                    const filterJKey =
                      modalFilterJenis !== 'ALL' ? normalizeJenisUnitKey(modalFilterJenis) : '';
                    const filterMKey =
                      modalFilterModel !== 'ALL' ? normalizeJenisUnitKey(modalFilterModel) : '';

                    const mergedGroups = new Map<
                      string,
                      {
                        jenisKey: string;
                        jenisLabel: string;
                        totalUnits: number;
                        models: Map<
                          string,
                          {
                            key: string;
                            jenisUnit: string;
                            modelUnit: string;
                            count: number;
                            sampleCns: string[];
                          }
                        >;
                      }
                    >();

                    jenisModelGroups.forEach((g) => {
                      const mMap = new Map<
                        string,
                        {
                          key: string;
                          jenisUnit: string;
                          modelUnit: string;
                          count: number;
                          sampleCns: string[];
                        }
                      >();
                      g.modelList.forEach((m) => mMap.set(m.key, m));
                      mergedGroups.set(g.jenisKey, {
                        jenisKey: g.jenisKey,
                        jenisLabel: g.jenisLabel,
                        totalUnits: g.totalUnits,
                        models: mMap,
                      });
                    });

                    (
                      Object.entries(draftStandards) as [
                        string,
                        {
                          jenisUnit: string;
                          modelUnit?: string;
                          value: string;
                          sModeRange: string;
                          hModeRange: string;
                          catatan: string;
                        },
                      ][]
                    ).forEach(([k, entry]) => {
                      const jKey = normalizeJenisUnitKey(entry.jenisUnit);
                      if (!mergedGroups.has(jKey)) {
                        mergedGroups.set(jKey, {
                          jenisKey: jKey,
                          jenisLabel: entry.jenisUnit,
                          totalUnits: 0,
                          models: new Map(),
                        });
                      }
                      const grp = mergedGroups.get(jKey)!;
                      if (entry.modelUnit && !grp.models.has(k)) {
                        grp.models.set(k, {
                          key: k,
                          jenisUnit: grp.jenisLabel,
                          modelUnit: entry.modelUnit,
                          count: 0,
                          sampleCns: [],
                        });
                      }
                    });

                    const groupArr = Array.from(mergedGroups.values())
                      .filter((g) => !filterJKey || g.jenisKey === filterJKey)
                      .map((g) => {
                        const allModels = Array.from(g.models.values()).sort((a, b) =>
                          a.modelUnit.localeCompare(b.modelUnit, 'id')
                        );
                        const visibleModels = allModels.filter((m) => {
                          if (filterMKey && normalizeJenisUnitKey(m.modelUnit) !== filterMKey) {
                            return false;
                          }
                          if (qMod && !g.jenisLabel.toLowerCase().includes(qMod)) {
                            return m.modelUnit.toLowerCase().includes(qMod);
                          }
                          return true;
                        });
                        return {
                          ...g,
                          modelList: visibleModels,
                          totalModelCount: allModels.length,
                        };
                      })
                      .filter((g) => {
                        if (filterMKey && g.modelList.length === 0) return false;
                        if (!qMod) return true;
                        if (g.jenisLabel.toLowerCase().includes(qMod)) return true;
                        return g.modelList.length > 0;
                      })
                      .sort((a, b) => a.jenisLabel.localeCompare(b.jenisLabel, 'id'));

                    if (groupArr.length === 0) {
                      return (
                        <div className="p-6 text-center rounded-xl bg-stone-950 border border-stone-800 text-stone-400 font-mono">
                          Tidak ada Jenis atau Model Unit yang cocok dengan filter atau pencarian.
                        </div>
                      );
                    }

                    return groupArr.map((grp) => {
                      const jenisDraft = draftStandards[grp.jenisKey] || {
                        jenisUnit: grp.jenisLabel,
                        value: '',
                        sModeRange: '',
                        hModeRange: '',
                        catatan: '',
                      };

                      return (
                        <div
                          key={grp.jenisKey}
                          className="rounded-2xl bg-stone-950/75 border border-stone-800 overflow-hidden"
                        >
                          {/* Header Jenis Unit + Default Fallback */}
                          <div className="p-3 bg-stone-950 border-b border-stone-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                            <div className="sm:col-span-3">
                              <div className="font-mono font-black text-amber-400 text-xs uppercase">
                                {grp.jenisLabel}
                              </div>
                              <div className="text-[10px] font-mono text-stone-500">
                                {grp.totalUnits} unit • {grp.totalModelCount} model • Default Jenis
                              </div>
                            </div>

                            <div className="sm:col-span-2">
                              <label className="block text-[9px] font-mono text-sky-400 mb-0.5">
                                S-Mode (Range)
                              </label>
                              <input
                                type="text"
                                placeholder="Mis. 38-42"
                                value={jenisDraft.sModeRange}
                                onChange={(e) =>
                                  setDraftStandards((prev) => ({
                                    ...prev,
                                    [grp.jenisKey]: {
                                      ...jenisDraft,
                                      jenisUnit: grp.jenisLabel,
                                      sModeRange: e.target.value,
                                    },
                                  }))
                                }
                                className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold tabular-nums text-sky-300 focus:outline-none focus:border-sky-400"
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <label className="block text-[9px] font-mono text-amber-400 mb-0.5">
                                H-Mode (Range)
                              </label>
                              <input
                                type="text"
                                placeholder="Mis. 44-48"
                                value={jenisDraft.hModeRange}
                                onChange={(e) =>
                                  setDraftStandards((prev) => ({
                                    ...prev,
                                    [grp.jenisKey]: {
                                      ...jenisDraft,
                                      jenisUnit: grp.jenisLabel,
                                      hModeRange: e.target.value,
                                    },
                                  }))
                                }
                                className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold tabular-nums text-amber-300 focus:outline-none focus:border-amber-500"
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <label className="block text-[9px] font-mono text-stone-400 mb-0.5">
                                Maks (Ltr/HM)
                              </label>
                              <input
                                type="number"
                                step="0.1"
                                min="0"
                                placeholder="Auto/Opsional"
                                value={jenisDraft.value}
                                onChange={(e) =>
                                  setDraftStandards((prev) => ({
                                    ...prev,
                                    [grp.jenisKey]: {
                                      ...jenisDraft,
                                      jenisUnit: grp.jenisLabel,
                                      value: e.target.value,
                                    },
                                  }))
                                }
                                className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold tabular-nums text-blue-300 focus:outline-none focus:border-amber-500"
                              />
                            </div>

                            <div className="sm:col-span-3">
                              <label className="block text-[9px] font-mono text-stone-400 mb-0.5">
                                Catatan Default Jenis
                              </label>
                              <input
                                type="text"
                                placeholder="Jika unit tanpa model"
                                value={jenisDraft.catatan}
                                onChange={(e) =>
                                  setDraftStandards((prev) => ({
                                    ...prev,
                                    [grp.jenisKey]: {
                                      ...jenisDraft,
                                      jenisUnit: grp.jenisLabel,
                                      catatan: e.target.value,
                                    },
                                  }))
                                }
                                className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-stone-300 focus:outline-none focus:border-amber-500"
                              />
                            </div>
                          </div>

                          {/* Daftar Model Unit di bawah Jenis ini */}
                          {grp.modelList.length === 0 ? (
                            <div className="px-3 py-2 text-[10px] font-mono text-stone-500 italic">
                              Belum ada Model Unit yang cocok — Anda bisa isi Default Jenis di atas atau pilih &amp; tambah Model lewat dropdown.
                            </div>
                          ) : (
                            <div className="divide-y divide-stone-800/70">
                              {grp.modelList.map((m) => {
                                const mDraft = draftStandards[m.key] || {
                                  jenisUnit: grp.jenisLabel,
                                  modelUnit: m.modelUnit,
                                  value: '',
                                  sModeRange: '',
                                  hModeRange: '',
                                  catatan: '',
                                };
                                return (
                                  <div
                                    key={m.key}
                                    className="px-3 py-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center hover:bg-stone-900/50"
                                  >
                                    <div className="sm:col-span-3 pl-2 border-l-2 border-amber-500/50">
                                      <div className="font-mono font-bold text-stone-100 text-xs">
                                        Model: <span className="text-amber-300">{m.modelUnit}</span>
                                      </div>
                                      <div className="text-[10px] font-mono text-stone-500 truncate">
                                        {m.count > 0
                                          ? `${m.count} unit (${m.sampleCns.join(', ')}${m.count > m.sampleCns.length ? ', ...' : ''})`
                                          : 'Model tambahan'}
                                      </div>
                                    </div>

                                    <div className="sm:col-span-2">
                                      <label className="block text-[9px] font-mono text-sky-400 mb-0.5">
                                        S-Mode (Range)
                                      </label>
                                      <input
                                        type="text"
                                        placeholder="Mis. 38-42"
                                        value={mDraft.sModeRange}
                                        onChange={(e) =>
                                          setDraftStandards((prev) => ({
                                            ...prev,
                                            [m.key]: {
                                              ...mDraft,
                                              jenisUnit: grp.jenisLabel,
                                              modelUnit: m.modelUnit,
                                              sModeRange: e.target.value,
                                            },
                                          }))
                                        }
                                        className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold tabular-nums text-sky-300 focus:outline-none focus:border-sky-400"
                                      />
                                    </div>

                                    <div className="sm:col-span-2">
                                      <label className="block text-[9px] font-mono text-amber-400 mb-0.5">
                                        H-Mode (Range)
                                      </label>
                                      <input
                                        type="text"
                                        placeholder="Mis. 44-48"
                                        value={mDraft.hModeRange}
                                        onChange={(e) =>
                                          setDraftStandards((prev) => ({
                                            ...prev,
                                            [m.key]: {
                                              ...mDraft,
                                              jenisUnit: grp.jenisLabel,
                                              modelUnit: m.modelUnit,
                                              hModeRange: e.target.value,
                                            },
                                          }))
                                        }
                                        className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold tabular-nums text-amber-300 focus:outline-none focus:border-amber-500"
                                      />
                                    </div>

                                    <div className="sm:col-span-2">
                                      <label className="block text-[9px] font-mono text-stone-400 mb-0.5">
                                        Maks (Ltr/HM)
                                      </label>
                                      <input
                                        type="number"
                                        step="0.1"
                                        min="0"
                                        placeholder="Auto/Opsional"
                                        value={mDraft.value}
                                        onChange={(e) =>
                                          setDraftStandards((prev) => ({
                                            ...prev,
                                            [m.key]: {
                                              ...mDraft,
                                              jenisUnit: grp.jenisLabel,
                                              modelUnit: m.modelUnit,
                                              value: e.target.value,
                                            },
                                          }))
                                        }
                                        className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold tabular-nums text-blue-300 focus:outline-none focus:border-amber-500"
                                      />
                                    </div>

                                    <div className="sm:col-span-3">
                                      <label className="block text-[9px] font-mono text-stone-400 mb-0.5">
                                        Catatan Model
                                      </label>
                                      <input
                                        type="text"
                                        placeholder="Mis. Engine SAA6D107"
                                        value={mDraft.catatan}
                                        onChange={(e) =>
                                          setDraftStandards((prev) => ({
                                            ...prev,
                                            [m.key]: {
                                              ...mDraft,
                                              jenisUnit: grp.jenisLabel,
                                              modelUnit: m.modelUnit,
                                              catatan: e.target.value,
                                            },
                                          }))
                                        }
                                        className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-stone-200 focus:outline-none focus:border-amber-500"
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>

              <div className="shrink-0 flex items-center justify-end gap-2 px-4 sm:px-5 py-3 border-t border-stone-800 bg-stone-950">
                <button
                  type="button"
                  onClick={() => setShowStandardsModal(false)}
                  className="px-4 py-2 rounded-xl bg-stone-800 text-stone-300 text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  Batal
                </button>
                <button
                  id="btn-save-fuel-standards"
                  type="submit"
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-mono font-black text-xs transition shadow whitespace-nowrap shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Simpan Standar ke Cloud</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. MODAL INSPEKSI RINCIAN INTERVAL UNIT (VIEW-ONLY) */}
      {/* ========================================================================= */}
      {inspectedRow && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-stone-900 border border-stone-800 rounded-2xl sm:rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden max-h-[90dvh] flex flex-col my-auto">
            <div className="shrink-0 flex items-center justify-between p-4 border-b border-stone-800 bg-stone-950">
              <div>
                <div className="text-[10px] font-mono uppercase text-amber-400 font-bold">
                  Rincian Riwayat Interval Konsumsi (View-Only)
                </div>
                <h3 className="text-sm font-black text-stone-100 font-mono">
                  {inspectedRow.noUnit} • {inspectedRow.jenisUnit}{' '}
                  {inspectedRow.modelUnit !== '-' ? `(${inspectedRow.modelUnit})` : ''} — {inspectedRow.namaAlat}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedRow(null)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono">
                <div className="p-2.5 rounded-xl bg-stone-950 border border-stone-800">
                  <div className="text-[10px] text-stone-400">Total Qty Periode</div>
                  <div className="text-sm font-black text-stone-100 tabular-nums">
                    {inspectedRow.totalQtyPeriod.toLocaleString('id-ID')} {unitSatuan}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-stone-950 border border-stone-800">
                  <div className="text-[10px] text-stone-400">Aktual Terakhir</div>
                  <div className="text-sm font-black text-amber-400 tabular-nums">
                    {inspectedRow.actualConsumption !== null
                      ? `${inspectedRow.actualConsumption.toFixed(2)} L/HM`
                      : '-'}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-stone-950 border border-stone-800">
                  <div className="text-[10px] text-stone-400">
                    Standar ({inspectedRow.standardSource === 'MODEL' ? 'Model Unit' : inspectedRow.standardSource === 'JENIS' ? 'Default Jenis' : 'Model / Jenis'})
                  </div>
                  <div className="text-sm font-black text-blue-300 tabular-nums">
                    {inspectedRow.standardLimit !== null
                      ? `${inspectedRow.standardLimit.toFixed(2)} L/HM`
                      : 'Belum Diatur'}
                  </div>
                  {(inspectedRow.standardSModeRange || inspectedRow.standardHModeRange) && (
                    <div className="text-[10px] text-stone-400 mt-0.5 tabular-nums">
                      {inspectedRow.standardSModeRange ? `S: ${inspectedRow.standardSModeRange}` : ''}
                      {inspectedRow.standardSModeRange && inspectedRow.standardHModeRange ? ' • ' : ''}
                      {inspectedRow.standardHModeRange ? `H: ${inspectedRow.standardHModeRange}` : ''}
                    </div>
                  )}
                </div>
                <div className="p-2.5 rounded-xl bg-stone-950 border border-stone-800 flex flex-col justify-center">
                  <div className="text-[10px] text-stone-400 mb-1">Status Terakhir</div>
                  <div>{renderStatusBadge(inspectedRow)}</div>
                </div>
              </div>

              {inspectedIntervals.length === 0 ? (
                <div className="p-6 text-center rounded-xl bg-stone-950 border border-stone-800 text-stone-400 font-mono">
                  Belum ada pasangan interval HM (minimal 2 catatan HM &gt; 0) untuk periode ini.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-stone-800">
                  <table className="w-full text-left border-collapse font-mono text-[11px]">
                    <thead className="bg-stone-950 text-stone-400 uppercase text-[10px]">
                      <tr>
                        <th className="px-3 py-2 border-b border-stone-800">Tgl / Jam</th>
                        <th className="px-3 py-2 border-b border-stone-800">Sumber</th>
                        <th className="px-3 py-2 border-b border-stone-800 text-right">HM Seblm</th>
                        <th className="px-3 py-2 border-b border-stone-800 text-right">HM Baru</th>
                        <th className="px-3 py-2 border-b border-stone-800 text-right">ΔHM</th>
                        <th className="px-3 py-2 border-b border-stone-800 text-right">Qty</th>
                        <th className="px-3 py-2 border-b border-stone-800 text-right">Ltr/HM</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-800/70">
                      {inspectedIntervals.map((iv, i) => (
                        <tr key={i} className="hover:bg-stone-800/40">
                          <td className="px-3 py-2 text-stone-200 whitespace-nowrap">
                            {iv.tanggal} {iv.jam}
                          </td>
                          <td className="px-3 py-2 text-stone-400 whitespace-nowrap">
                            {iv.sourceLabel}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-stone-400">
                            {iv.prevHm.toLocaleString('id-ID')}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-stone-100 font-bold">
                            {iv.currHm.toLocaleString('id-ID')}
                          </td>
                          <td
                            className={`px-3 py-2 text-right tabular-nums font-bold ${
                              iv.isHmAnomaly ? 'text-amber-400' : 'text-emerald-400'
                            }`}
                          >
                            {iv.deltaHm.toLocaleString('id-ID')}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-stone-200">
                            {iv.qty.toLocaleString('id-ID')}
                          </td>
                          <td
                            className={`px-3 py-2 text-right tabular-nums font-black ${
                              iv.isHmAnomaly
                                ? 'text-amber-400'
                                : iv.isOverStandard
                                ? 'text-rose-400'
                                : 'text-emerald-400'
                            }`}
                          >
                            {iv.isHmAnomaly
                              ? 'Anomali HM'
                              : iv.ratio !== null
                              ? iv.ratio.toFixed(2)
                              : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="shrink-0 flex justify-end px-4 sm:px-5 py-3 border-t border-stone-800 bg-stone-950">
              <button
                type="button"
                onClick={() => setInspectedRow(null)}
                className="px-4 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-mono font-bold"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 8. MODAL PRINT PREVIEW PDF */}
      {/* ========================================================================= */}
      <PdfPreviewModal
        isOpen={showPdfPreview}
        onClose={() => {
          setShowPdfPreview(false);
          if (previewPdfUrl) URL.revokeObjectURL(previewPdfUrl);
          setPreviewPdfUrl(null);
        }}
        pdfBlobUrl={previewPdfUrl}
        filename={previewFilename}
        title={`Pratinjau Report Konsumsi ${category} (${periodeLabel})`}
        onDownload={previewDownloadFn || undefined}
      />
    </div>
  );
};
