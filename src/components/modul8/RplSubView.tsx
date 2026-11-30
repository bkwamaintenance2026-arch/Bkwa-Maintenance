import React, { useState, useMemo, useEffect } from 'react';
import {
  AssetUnit,
  MasterPartInterchangeItem,
  MasterPartItem,
  PurchaseRequest,
  RplPackage,
  RplPackageItem,
  RplSelectedOrderOption,
  RPL_INTERVAL_OPTIONS,
  UserAccount,
} from '../../types';
import {
  getAllRplPackages,
  addOrUpdateRplPackage,
  deleteRplPackage,
  createPurchaseRequest,
  getAllManpower,
  getNormalizedMasterPartKey,
  isDeveloper,
  canUserInsertModule,
  canUserEditModule,
  canUserDeleteModule,
  canUserExportModule,
  canUserPrintPreviewModule,
} from '../../utils/storage';
import {
  generateRplPackagePDF,
  generatePurchaseRequestPDF,
} from '../../utils/pdfGenerator';
import { resolveReportSignatories } from '../../utils/reportSignatories';
import { PdfPreviewModal } from '../common/PdfPreviewModal';
import { PermintaanBarangModal } from '../modul6/PermintaanBarangModal';
import { UnitRefDetailModal, UnitRefEntry } from './UnitRefDetailModal';
import {
  Package,
  Plus,
  Search,
  Printer,
  FileSpreadsheet,
  Edit3,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  X,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  Layers,
  Lock,
  ArrowRightLeft,
  FileText,
  Truck,
  Save,
} from 'lucide-react';

interface RplSubViewProps {
  units: AssetUnit[];
  masterParts: MasterPartItem[];
  currentUser: UserAccount;
}

export const RplSubView: React.FC<RplSubViewProps> = ({
  units,
  masterParts,
  currentUser,
}) => {
  const isDev = isDeveloper(currentUser);
  const canInsert = canUserInsertModule(currentUser, 8) || isDev;
  const canEdit = canUserEditModule(currentUser, 8) || isDev;
  const canDelete = canUserDeleteModule(currentUser, 8) || isDev;
  const canExport = canUserExportModule(currentUser, 8) || isDev;
  const canPrintPreview = canUserPrintPreviewModule(currentUser, 8) || isDev;
  const canCreateSpb =
    canInsert || canUserInsertModule(currentUser, 6) || isDev;

  const [packages, setPackages] = useState<RplPackage[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const loadPackages = () => {
    setIsLoading(true);
    setPackages(getAllRplPackages());
    setIsLoading(false);
  };

  useEffect(() => {
    loadPackages();
    const handleSync = () => loadPackages();
    window.addEventListener('bkwa-rpl-packages-changed', handleSync);
    window.addEventListener('bkwa-firestore-synced', handleSync);
    return () => {
      window.removeEventListener('bkwa-rpl-packages-changed', handleSync);
      window.removeEventListener('bkwa-firestore-synced', handleSync);
    };
  }, []);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    createdPr?: PurchaseRequest;
  } | null>(null);

  // Quick package caller state & Tab RPL Jenis -> Model Unit filter
  const [callerQuery, setCallerQuery] = useState('');
  const [selectedPackageId, setSelectedPackageId] = useState<string>('');
  const [selectedSpbUnitCn, setSelectedSpbUnitCn] = useState<string>('');
  const [highlightUnitPicker, setHighlightUnitPicker] = useState(false);
  const [tabJenisFilter, setTabJenisFilter] = useState<string>('ALL');
  const [tabModelFilter, setTabModelFilter] = useState<string>('ALL');
  const [expandedInterchangePartIds, setExpandedInterchangePartIds] = useState<
    Record<string, boolean>
  >({});
  const [expandedBuilderInterchangeKeys, setExpandedBuilderInterchangeKeys] = useState<
    Record<string, boolean>
  >({});
  const [callerOrderOverrides, setCallerOrderOverrides] = useState<
    Record<string, RplSelectedOrderOption>
  >({});

  // Clickable Reff Unit detail modal state
  const [unitRefModal, setUnitRefModal] = useState<{
    isOpen: boolean;
    title: string;
    subtitle: string;
    entries: UnitRefEntry[];
  }>({
    isOpen: false,
    title: '',
    subtitle: '',
    entries: [],
  });

  // List search/filter
  const [listSearch, setListSearch] = useState('');
  const [listIntervalFilter, setListIntervalFilter] = useState('ALL');

  // Form create/edit state (1. PN Paket RPL, 2. Nama Paket Service, 3. Interval Service, 4. JENIS, 5. MODEL UNIT, 6. Catatan Paket)
  const [showBuilder, setShowBuilder] = useState(false);
  const [editingPkgId, setEditingPkgId] = useState<string | null>(null);
  const [packagePn, setPackagePn] = useState('');
  const [packageName, setPackageName] = useState('');
  const [serviceInterval, setServiceInterval] = useState<string>('250 HM');
  const [targetJenisUnit, setTargetJenisUnit] = useState<string>('Semua Unit');
  const [targetModelUnit, setTargetModelUnit] = useState<string>('');
  const [packageNotes, setPackageNotes] = useState<string>('');
  const [draftItems, setDraftItems] = useState<RplPackageItem[]>([]);
  const [builderSpbUnitCn, setBuilderSpbUnitCn] = useState<string>('');

  // Secondary filter on filtered Master Part catalog list inside Form RPL
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerKategoriFilter, setPickerKategoriFilter] = useState('ALL');
  const [includeNonUnitInPicker, setIncludeNonUnitInPicker] = useState(false);

  // Delete confirmation modal state
  const [deletingPkg, setDeletingPkg] = useState<{
    id: string;
    pn: string;
    name: string;
  } | null>(null);

  // Create SPB Modal state
  const [spbModalState, setSpbModalState] = useState<{
    isOpen: boolean;
    key: number;
    noMaintenanceOrder: string;
    noUnit: string;
    namaAlat: string;
    defaultAlasan: string;
    items: Array<{
      partNumber: string;
      namaBarang: string;
      qtyDiminta: number;
      satuan: string;
      keterangan?: string;
    }>;
  }>({
    isOpen: false,
    key: 0,
    noMaintenanceOrder: '',
    noUnit: '',
    namaAlat: '',
    defaultAlasan: '',
    items: [],
  });

  // PDF Preview state
  const [pdfPreview, setPdfPreview] = useState<{
    isOpen: boolean;
    blobUrl: string | null;
    filename: string;
    title: string;
    downloadFn?: () => void;
  }>({
    isOpen: false,
    blobUrl: null,
    filename: '',
    title: '',
  });

  const masterPartsMap = useMemo(() => {
    const map = new Map<string, MasterPartItem>();
    masterParts.forEach((p) => map.set(p.id, p));
    return map;
  }, [masterParts]);

  const masterPartsByPnMap = useMemo(() => {
    const map = new Map<string, MasterPartItem>();
    masterParts.forEach((p) => {
      const k = getNormalizedMasterPartKey(p);
      if (!map.has(k)) map.set(k, p);
    });
    return map;
  }, [masterParts]);

  const mergedInterchangeByPnKeyMap = useMemo(() => {
    const map = new Map<string, NonNullable<MasterPartItem['interchangeParts']>>();
    masterParts.forEach((p) => {
      const k = getNormalizedMasterPartKey(p);
      if (!k || !p.interchangeParts || p.interchangeParts.length === 0) return;
      const cur = map.get(k) || [];
      const seen = new Set(
        cur.map((s) => `${(s.pn || '').trim().toUpperCase()}::${(s.namaPart || '').trim().toLowerCase()}`)
      );
      p.interchangeParts.forEach((s) => {
        const sig = `${(s.pn || '').trim().toUpperCase()}::${(s.namaPart || '').trim().toLowerCase()}`;
        if (!seen.has(sig)) {
          seen.add(sig);
          cur.push(s);
        }
      });
      map.set(k, cur);
    });
    return map;
  }, [masterParts]);

  const resolveLiveMasterPart = (item: Pick<RplPackageItem, 'masterPartId' | 'pn' | 'namaPart'>): MasterPartItem | undefined => {
    return (
      masterPartsMap.get(item.masterPartId) ||
      masterPartsByPnMap.get(getNormalizedMasterPartKey(item))
    );
  };

  const normalizeText = (v?: string) => (v || '').trim().toLowerCase();

  const buildParentOrderOption = (
    partOrItem: Pick<MasterPartItem | RplPackageItem, 'pn' | 'namaPart' | 'merk' | 'satuan'>
  ): RplSelectedOrderOption => ({
    source: 'PARENT',
    pn: partOrItem.pn || '-',
    namaPart: partOrItem.namaPart,
    merk: partOrItem.merk || 'Universal',
    satuan: partOrItem.satuan || 'Pcs',
  });

  const buildInterchangeOrderOption = (
    sub: MasterPartInterchangeItem,
    fallbackSatuan?: string
  ): RplSelectedOrderOption => ({
    source: 'INTERCHANGE',
    interchangeId: sub.id,
    pn: sub.pn || '-',
    namaPart: sub.namaPart,
    merk: sub.merk || '-',
    satuan: sub.satuan || fallbackSatuan || 'Pcs',
    remark: sub.remark || '',
  });

  const isSubSelectedOption = (
    opt: RplSelectedOrderOption | undefined,
    sub: MasterPartInterchangeItem
  ): boolean => {
    if (!opt || opt.source !== 'INTERCHANGE') return false;
    if (opt.interchangeId && sub.id && opt.interchangeId === sub.id) return true;
    return (
      normalizeText(opt.pn) === normalizeText(sub.pn) &&
      normalizeText(opt.namaPart) === normalizeText(sub.namaPart)
    );
  };

  const getEffectiveOrderOption = (
    item: RplPackageItem,
    live: MasterPartItem | undefined,
    subParts: MasterPartInterchangeItem[],
    override?: RplSelectedOrderOption
  ): RplSelectedOrderOption => {
    const candidate = override || item.selectedOrderOption;
    if (candidate?.source === 'INTERCHANGE') {
      const matched = subParts.find((s) => isSubSelectedOption(candidate, s));
      if (matched) {
        return buildInterchangeOrderOption(matched, live?.satuan || item.satuan);
      }
      return {
        ...candidate,
        satuan: candidate.satuan || live?.satuan || item.satuan || 'Pcs',
      };
    }
    return buildParentOrderOption(live || item);
  };

  const getPackageWithEffectiveOptions = (
    pkg: RplPackage,
    useCallerOverrides: boolean
  ): RplPackage => {
    if (!useCallerOverrides || Object.keys(callerOrderOverrides).length === 0) {
      return pkg;
    }
    return {
      ...pkg,
      items: pkg.items.map((item) => {
        const ov = callerOrderOverrides[item.id];
        if (!ov) return item;
        return { ...item, selectedOrderOption: ov };
      }),
    };
  };

  // Lookup cepat unit berdasarkan No Unit (cnNew) dari Modul 1
  const unitByCnMap = useMemo(() => {
    const map = new Map<string, AssetUnit>();
    units.forEach((u) => {
      const cn = (u.cnNew || '').trim().toLowerCase();
      if (cn) map.set(cn, u);
    });
    return map;
  }, [units]);

  // Pengelompokan JENIS berdasarkan Modul 1
  const jenisCountsModul1 = useMemo(() => {
    const map = new Map<string, number>();
    units.forEach((u) => {
      const j = (u.jenis || '').trim();
      if (j) map.set(j, (map.get(j) || 0) + 1);
    });
    return map;
  }, [units]);

  const availableJenisOptions = useMemo(() => {
    const set = new Set<string>(Array.from(jenisCountsModul1.keys()));
    masterParts.forEach((p) => {
      if (p.jenisUnit && p.jenisUnit.trim() && p.jenisUnit.trim() !== 'Non Unit') {
        set.add(p.jenisUnit.trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [jenisCountsModul1, masterParts]);

  // Helper: daftar unit Modul 1 untuk kombinasi (jenis, modelUnit)
  const getUnitsByJenisAndModel = (jenisVal: string, modelVal: string): AssetUnit[] => {
    if (jenisVal === 'Non Unit') return [];
    const filterAllJenis = !jenisVal || jenisVal === 'ALL' || jenisVal === 'Semua Unit';
    const filterAllModel = !modelVal || modelVal === 'ALL';

    const list = units.filter((u) => {
      if (!filterAllJenis && (u.jenis || '').trim().toLowerCase() !== jenisVal.trim().toLowerCase()) {
        return false;
      }
      if (!filterAllModel) {
        const uModel = (u.modelUnit || '').trim() || 'Tanpa Model';
        if (uModel.toLowerCase() !== modelVal.trim().toLowerCase()) {
          return false;
        }
      }
      return true;
    });

    return [...list].sort((a, b) => (a.cnNew || '').localeCompare(b.cnNew || ''));
  };

  // Helper: daftar opsi Model Unit yang tersedia berdasarkan Jenis terpilih (Modul 1 + fallback Master Part)
  const buildModelOptionsForJenis = (jenisVal: string) => {
    if (jenisVal === 'Non Unit') return [];
    const filterAllJenis = !jenisVal || jenisVal === 'ALL' || jenisVal === 'Semua Unit';
    const map = new Map<string, { model: string; count: number; unitNumbers: string[] }>();

    units.forEach((u) => {
      if (!filterAllJenis && (u.jenis || '').trim().toLowerCase() !== jenisVal.trim().toLowerCase()) {
        return;
      }
      const model = (u.modelUnit || '').trim() || 'Tanpa Model';
      const entry = map.get(model) || { model, count: 0, unitNumbers: [] };
      entry.count += 1;
      if (u.cnNew && !entry.unitNumbers.includes(u.cnNew)) {
        entry.unitNumbers.push(u.cnNew);
      }
      map.set(model, entry);
    });

    // Sertakan juga modelUnit dari Master Part jika belum ada di unit Modul 1
    masterParts.forEach((p) => {
      const pJenis = (p.jenisUnit || '').trim();
      if (pJenis === 'Non Unit') return;
      if (!filterAllJenis && pJenis.toLowerCase() !== jenisVal.trim().toLowerCase()) return;
      const pModel = (p.modelUnit || '').trim();
      if (pModel && !map.has(pModel)) {
        map.set(pModel, { model: pModel, count: 0, unitNumbers: [] });
      }
    });

    return Array.from(map.values())
      .map((item) => ({
        ...item,
        unitNumbers: [...item.unitNumbers].sort((a, b) => a.localeCompare(b)),
      }))
      .sort((a, b) => a.model.localeCompare(b.model));
  };

  // --- DERIVASI FILTER TAB RPL UTAMA (JENIS -> MODEL UNIT -> KETERANGAN NO UNIT) ---
  const tabModelOptions = useMemo(
    () => buildModelOptionsForJenis(tabJenisFilter),
    [units, masterParts, tabJenisFilter]
  );

  const tabMatchingUnits = useMemo(
    () => getUnitsByJenisAndModel(tabJenisFilter, tabModelFilter),
    [units, tabJenisFilter, tabModelFilter]
  );

  // --- DERIVASI FILTER FORM + PAKET RPL BARU (JENIS -> MODEL UNIT -> KETERANGAN NO UNIT) ---
  const builderModelOptions = useMemo(
    () => buildModelOptionsForJenis(targetJenisUnit),
    [units, masterParts, targetJenisUnit]
  );

  const builderMatchingUnits = useMemo(
    () => getUnitsByJenisAndModel(targetJenisUnit, targetModelUnit),
    [units, targetJenisUnit, targetModelUnit]
  );

  // Helper resolve Model Unit & daftar No Unit untuk sebuah RplPackage (support data baru & legacy)
  const resolvePackageTargetInfo = (pkg: RplPackage) => {
    const jenis = pkg.jenisUnit || 'Semua Unit';
    if (jenis === 'Non Unit') {
      return {
        jenis: 'Non Unit',
        modelUnit: '',
        matchingUnits: [] as AssetUnit[],
        noUnitSummary: 'NON-UNIT',
      };
    }

    let resolvedModel = (pkg.modelUnit || '').trim();
    if (!resolvedModel && pkg.noUnit && pkg.noUnit !== 'NON-UNIT') {
      const firstCn = pkg.noUnit.split(',')[0]?.trim().toLowerCase();
      if (firstCn) {
        const matched = unitByCnMap.get(firstCn);
        if (matched?.modelUnit) resolvedModel = matched.modelUnit.trim();
      }
    }

    const matchingUnits = resolvedModel
      ? getUnitsByJenisAndModel(jenis, resolvedModel)
      : jenis !== 'Semua Unit'
      ? getUnitsByJenisAndModel(jenis, '')
      : [];

    const cnList = matchingUnits.map((u) => u.cnNew).filter(Boolean);
    const noUnitSummary =
      cnList.length > 0 ? cnList.join(', ') : (pkg.noUnit || '').trim();

    return {
      jenis,
      modelUnit: resolvedModel,
      matchingUnits,
      noUnitSummary,
    };
  };

  const doesPackageMatchTabFilter = (pkg: RplPackage): boolean => {
    const info = resolvePackageTargetInfo(pkg);
    if (tabJenisFilter !== 'ALL') {
      if (tabJenisFilter === 'Non Unit') {
        if (info.jenis !== 'Non Unit') return false;
      } else if (info.jenis.toLowerCase() !== tabJenisFilter.toLowerCase()) {
        return false;
      }
    }
    if (tabModelFilter !== 'ALL' && tabJenisFilter !== 'Non Unit') {
      if (!info.modelUnit) return false;
      if (info.modelUnit.toLowerCase() !== tabModelFilter.toLowerCase()) {
        return false;
      }
    }
    return true;
  };

  const matchingCallerPackages = useMemo(() => {
    const byTarget = packages.filter((p) => doesPackageMatchTabFilter(p));
    const q = callerQuery.trim().toLowerCase();
    if (!q) return byTarget;
    return byTarget.filter((p) => {
      const info = resolvePackageTargetInfo(p);
      return (
        p.packagePn.toLowerCase().includes(q) ||
        p.packageName.toLowerCase().includes(q) ||
        p.serviceInterval.toLowerCase().includes(q) ||
        info.jenis.toLowerCase().includes(q) ||
        info.modelUnit.toLowerCase().includes(q) ||
        info.noUnitSummary.toLowerCase().includes(q)
      );
    });
  }, [packages, callerQuery, tabJenisFilter, tabModelFilter, units]);

  const activePackage = useMemo(() => {
    if (selectedPackageId) {
      return packages.find((p) => p.id === selectedPackageId) || null;
    }
    if (callerQuery.trim()) {
      const exact = packages.find(
        (p) => p.packagePn.trim().toLowerCase() === callerQuery.trim().toLowerCase()
      );
      if (exact) return exact;
    }
    return null;
  }, [packages, selectedPackageId, callerQuery]);

  const filteredPackageList = useMemo(() => {
    return packages.filter((p) => {
      if (!doesPackageMatchTabFilter(p)) return false;
      if (listIntervalFilter !== 'ALL' && p.serviceInterval !== listIntervalFilter) {
        return false;
      }
      if (listSearch.trim()) {
        const q = listSearch.toLowerCase();
        const info = resolvePackageTargetInfo(p);
        const hay = `${p.packagePn} ${p.packageName} ${p.serviceInterval} ${info.jenis} ${info.modelUnit} ${info.noUnitSummary} ${p.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [packages, listIntervalFilter, listSearch, tabJenisFilter, tabModelFilter, units]);

  // Helper buka Modal Detail Reff Unit
  const openUnitRefModal = (
    title: string,
    subtitle: string,
    matchingUnits: AssetUnit[],
    isNonUnitFallback = false
  ) => {
    const entries: UnitRefEntry[] =
      isNonUnitFallback && matchingUnits.length === 0
        ? [
            {
              key: 'NON-UNIT',
              noUnit: 'NON-UNIT',
              jenisUnit: 'Non Unit',
              brandMerk: 'Universal',
              modelUnit: 'Umum / Workshop',
              isNonUnit: true,
            },
          ]
        : matchingUnits.map((u) => ({
            key: u.id,
            noUnit: u.cnNew || '-',
            jenisUnit: u.jenis || '-',
            brandMerk: u.brandMerk || '-',
            modelUnit: u.modelUnit || '-',
            isNonUnit: false,
          }));
    setUnitRefModal({
      isOpen: true,
      title,
      subtitle,
      entries,
    });
  };

  // Sinkronkan default 1 No Unit & reset penyesuaian pilihan saat paket RPL aktif berubah
  useEffect(() => {
    setHighlightUnitPicker(false);
    setCallerOrderOverrides({});
    if (!activePackage) {
      setSelectedSpbUnitCn('');
      return;
    }
    const info = resolvePackageTargetInfo(activePackage);
    if (info.jenis === 'Non Unit') {
      setSelectedSpbUnitCn('NON-UNIT');
    } else if (info.matchingUnits.length === 1) {
      setSelectedSpbUnitCn(info.matchingUnits[0].cnNew);
    } else {
      setSelectedSpbUnitCn('');
    }
  }, [activePackage?.id]);

  // Sinkronkan pilihan 1 No Unit di builder jika cakupan unitnya tunggal / Non Unit
  useEffect(() => {
    if (targetJenisUnit === 'Non Unit') {
      setBuilderSpbUnitCn('NON-UNIT');
    } else if (builderMatchingUnits.length === 1) {
      setBuilderSpbUnitCn(builderMatchingUnits[0].cnNew);
    } else {
      setBuilderSpbUnitCn((prev) =>
        prev && builderMatchingUnits.some((u) => u.cnNew === prev) ? prev : ''
      );
    }
  }, [targetJenisUnit, targetModelUnit, builderMatchingUnits]);

  // List Katalog Master Part Terdaftar yang sudah terfilter & digabung per PN unik (1 PN = 1 baris centang)
  const groupedPickerParts = useMemo(() => {
    const matchingCnSet = new Set(
      builderMatchingUnits.map((u) => (u.cnNew || '').trim().toLowerCase()).filter(Boolean)
    );
    const hasSpecificModel = Boolean(targetModelUnit.trim() && targetModelUnit !== 'ALL');

    // Kelompokkan seluruh masterParts berdasarkan PN terlebih dahulu agar Reff Unit lengkap
    const allUnitsByPnKey = new Map<string, UnitRefEntry[]>();
    masterParts.forEach((p) => {
      const pnKey = getNormalizedMasterPartKey(p);
      const arr = allUnitsByPnKey.get(pnKey) || [];
      const unitMeta = unitByCnMap.get((p.noUnit || '').trim().toLowerCase());
      const isNonUnit =
        (p.jenisUnit || '').trim().toLowerCase() === 'non unit' ||
        (p.noUnit || '').trim().toUpperCase() === 'NON-UNIT';
      if (!arr.some((e) => e.noUnit.toUpperCase() === (p.noUnit || '').trim().toUpperCase())) {
        arr.push({
          key: p.id,
          noUnit: p.noUnit || '-',
          jenisUnit: p.jenisUnit || unitMeta?.jenis || '-',
          brandMerk: p.brandMerk || unitMeta?.brandMerk || '-',
          modelUnit: p.modelUnit && p.modelUnit !== '-' ? p.modelUnit : unitMeta?.modelUnit || '-',
          isNonUnit,
        });
      }
      allUnitsByPnKey.set(pnKey, arr);
    });

    const filteredRecords = masterParts.filter((p) => {
      const partJenis = (p.jenisUnit || '').trim().toLowerCase();
      const partNoUnit = (p.noUnit || '').trim().toLowerCase();
      const unitMeta = unitByCnMap.get(partNoUnit);
      const partModel = ((p.modelUnit || unitMeta?.modelUnit || '').trim() || 'Tanpa Model').toLowerCase();
      const isPartNonUnit = partJenis === 'non unit' || partNoUnit === 'non-unit';

      // Filter berdasar 4. JENIS & 5. MODEL UNIT
      if (targetJenisUnit === 'Non Unit') {
        if (!isPartNonUnit) return false;
      } else if (targetJenisUnit !== 'Semua Unit') {
        const matchesJenis = partJenis === targetJenisUnit.toLowerCase();
        if (!(matchesJenis || (includeNonUnitInPicker && isPartNonUnit))) {
          return false;
        }
        if (hasSpecificModel && !(includeNonUnitInPicker && isPartNonUnit)) {
          const matchesModel = partModel === targetModelUnit.trim().toLowerCase();
          const matchesUnitCn = matchingCnSet.has(partNoUnit);
          if (!matchesModel && !matchesUnitCn) {
            return false;
          }
        }
      } else if (hasSpecificModel) {
        const matchesModel = partModel === targetModelUnit.trim().toLowerCase();
        const matchesUnitCn = matchingCnSet.has(partNoUnit);
        if (!matchesModel && !matchesUnitCn && !(includeNonUnitInPicker && isPartNonUnit)) {
          return false;
        }
      }

      if (pickerKategoriFilter !== 'ALL' && p.kategori !== pickerKategoriFilter) {
        return false;
      }
      if (pickerSearch.trim()) {
        const q = pickerSearch.toLowerCase();
        const subText = (p.interchangeParts || [])
          .map((s) => `${s.pn} ${s.namaPart} ${s.merk}`)
          .join(' ');
        const hay = `${p.pn} ${p.namaPart} ${p.merk} ${p.noUnit} ${p.jenisUnit} ${p.modelUnit || ''} ${unitMeta?.modelUnit || ''} ${subText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const groupedMap = new Map<
      string,
      {
        pnKey: string;
        primary: MasterPartItem;
        unitRefs: UnitRefEntry[];
        unitCount: number;
        isAllNonUnit: boolean;
        unitSummaryLabel: string;
        mergedInterchangeParts: NonNullable<MasterPartItem['interchangeParts']>;
        isInterchange: boolean;
      }
    >();

    filteredRecords.forEach((p) => {
      const pnKey = getNormalizedMasterPartKey(p);
      if (groupedMap.has(pnKey)) return;
      const unitRefs = (allUnitsByPnKey.get(pnKey) || []).sort((a, b) =>
        a.noUnit.localeCompare(b.noUnit)
      );
      const isAllNonUnit = unitRefs.length > 0 && unitRefs.every((u) => u.isNonUnit);
      const unitCount = unitRefs.length;
      const unitSummaryLabel = isAllNonUnit
        ? 'NON-UNIT'
        : unitCount === 1
        ? unitRefs[0].noUnit
        : `${unitCount} Unit`;
      const mergedInterchangeParts = mergedInterchangeByPnKeyMap.get(pnKey) || p.interchangeParts || [];
      const isInterchange =
        p.partRelationType === 'Interchange' || mergedInterchangeParts.length > 0;
      groupedMap.set(pnKey, {
        pnKey,
        primary: p,
        unitRefs,
        unitCount,
        isAllNonUnit,
        unitSummaryLabel,
        mergedInterchangeParts,
        isInterchange,
      });
    });

    return Array.from(groupedMap.values());
  }, [
    masterParts,
    targetJenisUnit,
    targetModelUnit,
    builderMatchingUnits,
    unitByCnMap,
    includeNonUnitInPicker,
    pickerSearch,
    pickerKategoriFilter,
    mergedInterchangeByPnKeyMap,
  ]);

  const draftItemsByPnMap = useMemo(() => {
    const map = new Map<string, RplPackageItem>();
    draftItems.forEach((item) => {
      const live = resolveLiveMasterPart(item);
      const pnKey = getNormalizedMasterPartKey(live || item);
      map.set(pnKey, item);
      map.set(item.masterPartId, item);
    });
    return map;
  }, [draftItems, masterPartsMap, masterPartsByPnMap]);

  const resetBuilderForm = () => {
    setEditingPkgId(null);
    setPackagePn('');
    setPackageName('');
    setServiceInterval('250 HM');
    setTargetJenisUnit('Semua Unit');
    setTargetModelUnit('');
    setPackageNotes('');
    setDraftItems([]);
    setBuilderSpbUnitCn('');
    setPickerSearch('');
    setPickerKategoriFilter('ALL');
    setIncludeNonUnitInPicker(false);
    setExpandedBuilderInterchangeKeys({});
  };

  const handleOpenNewBuilder = () => {
    if (!canInsert) return;
    resetBuilderForm();
    if (tabJenisFilter !== 'ALL') {
      setTargetJenisUnit(tabJenisFilter);
      if (tabJenisFilter !== 'Non Unit' && tabModelFilter !== 'ALL') {
        setTargetModelUnit(tabModelFilter);
      }
    } else if (tabModelFilter !== 'ALL') {
      setTargetModelUnit(tabModelFilter);
    }
    setShowBuilder(true);
  };

  const handleOpenEditPackage = (pkg: RplPackage) => {
    if (!canEdit) return;
    const info = resolvePackageTargetInfo(pkg);
    setEditingPkgId(pkg.id);
    setPackagePn(pkg.packagePn);
    setPackageName(pkg.packageName);
    setServiceInterval(pkg.serviceInterval || '250 HM');
    setTargetJenisUnit(info.jenis || 'Semua Unit');
    setTargetModelUnit(info.jenis === 'Non Unit' ? '' : info.modelUnit);
    setPackageNotes(pkg.notes || '');
    // Pastikan item draft unik per PN
    const seenPn = new Set<string>();
    const dedupItems: RplPackageItem[] = [];
    pkg.items.forEach((item) => {
      const live = resolveLiveMasterPart(item);
      const pnKey = getNormalizedMasterPartKey(live || item);
      if (seenPn.has(pnKey)) return;
      seenPn.add(pnKey);
      dedupItems.push({ ...item });
    });
    setDraftItems(dedupItems);
    setShowBuilder(true);
  };

  const handleToggleMasterPartCheckbox = (part: MasterPartItem) => {
    const pnKey = getNormalizedMasterPartKey(part);
    setDraftItems((prev) => {
      const exists = prev.some((i) => {
        const live = resolveLiveMasterPart(i);
        return i.masterPartId === part.id || getNormalizedMasterPartKey(live || i) === pnKey;
      });
      if (exists) {
        return prev.filter((i) => {
          const live = resolveLiveMasterPart(i);
          return i.masterPartId !== part.id && getNormalizedMasterPartKey(live || i) !== pnKey;
        });
      }
      return [
        ...prev,
        {
          id: `RPLI-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
          masterPartId: part.id,
          pn: part.pn || '-',
          namaPart: part.namaPart,
          merk: part.merk || 'Universal',
          kategori: part.kategori,
          jenisPart: part.jenisPart,
          fungsi: part.fungsi,
          satuan: part.satuan || 'Pcs',
          qtyNeeded: 1,
          notes: '',
          selectedOrderOption: buildParentOrderOption(part),
        },
      ];
    });
  };

  // Pilihan eksklusif (hanya boleh pilih 1: Induk atau salah satu Alternatif Interchange) di Form Builder
  const handleSelectBuilderOrderOption = (
    part: MasterPartItem,
    option: RplSelectedOrderOption
  ) => {
    const pnKey = getNormalizedMasterPartKey(part);
    setDraftItems((prev) => {
      const idx = prev.findIndex((i) => {
        const live = resolveLiveMasterPart(i);
        return i.masterPartId === part.id || getNormalizedMasterPartKey(live || i) === pnKey;
      });
      if (idx !== -1) {
        return prev.map((item, i) =>
          i === idx ? { ...item, selectedOrderOption: option } : item
        );
      }
      return [
        ...prev,
        {
          id: `RPLI-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
          masterPartId: part.id,
          pn: part.pn || '-',
          namaPart: part.namaPart,
          merk: part.merk || 'Universal',
          kategori: part.kategori,
          jenisPart: part.jenisPart,
          fungsi: part.fungsi,
          satuan: part.satuan || 'Pcs',
          qtyNeeded: 1,
          notes: '',
          selectedOrderOption: option,
        },
      ];
    });
  };

  const handleToggleAllFilteredCheckboxes = () => {
    if (groupedPickerParts.length === 0) return;
    const allFilteredChecked = groupedPickerParts.every((g) =>
      draftItemsByPnMap.has(g.pnKey)
    );
    if (allFilteredChecked) {
      const filteredPnSet = new Set(groupedPickerParts.map((g) => g.pnKey));
      setDraftItems((prev) =>
        prev.filter((item) => {
          const live = resolveLiveMasterPart(item);
          return !filteredPnSet.has(getNormalizedMasterPartKey(live || item));
        })
      );
    } else {
      setDraftItems((prev) => {
        const existingPnSet = new Set(
          prev.map((i) => {
            const live = resolveLiveMasterPart(i);
            return getNormalizedMasterPartKey(live || i);
          })
        );
        const additions: RplPackageItem[] = groupedPickerParts
          .filter((g) => !existingPnSet.has(g.pnKey))
          .map((g, idx) => ({
            id: `RPLI-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
            masterPartId: g.primary.id,
            pn: g.primary.pn || '-',
            namaPart: g.primary.namaPart,
            merk: g.primary.merk || 'Universal',
            kategori: g.primary.kategori,
            jenisPart: g.primary.jenisPart,
            fungsi: g.primary.fungsi,
            satuan: g.primary.satuan || 'Pcs',
            qtyNeeded: 1,
            notes: '',
            selectedOrderOption: buildParentOrderOption(g.primary),
          }));
        return [...prev, ...additions];
      });
    }
  };

  const handleUpdateDraftItemByPnKey = (
    pnKey: string,
    field: 'qtyNeeded' | 'notes',
    value: number | string
  ) => {
    setDraftItems((prev) =>
      prev.map((item) => {
        const live = resolveLiveMasterPart(item);
        return getNormalizedMasterPartKey(live || item) === pnKey
          ? { ...item, [field]: value }
          : item;
      })
    );
  };

  const buildDerivedNoUnitSummary = () => {
    if (targetJenisUnit === 'Non Unit') return 'NON-UNIT';
    if (!targetModelUnit.trim()) return '';
    return builderMatchingUnits.map((u) => u.cnNew).filter(Boolean).join(', ');
  };

  const buildDraftPreviewPackage = (): RplPackage => {
    const now = new Date().toISOString();
    return {
      id: editingPkgId || 'DRAFT-RPL',
      packagePn: packagePn.trim().toUpperCase() || 'DRAFT-RPL',
      packageName: packageName.trim() || `Paket Service Periodic ${serviceInterval}`,
      serviceInterval,
      jenisUnit: targetJenisUnit || 'Semua Unit',
      modelUnit: targetJenisUnit === 'Non Unit' ? 'NON-UNIT' : targetModelUnit.trim(),
      noUnit: buildDerivedNoUnitSummary(),
      notes: packageNotes.trim(),
      items: draftItems,
      createdBy: currentUser.fullName || currentUser.username,
      createdAt: now,
      updatedAt: now,
    };
  };

  const handleSavePackage = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (editingPkgId && !canEdit) {
      setFeedback({ type: 'error', message: 'Akses ditolak: Anda tidak memiliki izin Edit Paket RPL.' });
      return;
    }
    if (!editingPkgId && !canInsert) {
      setFeedback({ type: 'error', message: 'Akses ditolak: Anda tidak memiliki izin Buat Paket RPL.' });
      return;
    }

    if (draftItems.length === 0) {
      setFeedback({
        type: 'error',
        message: 'Centang minimal 1 part dari Katalog Master Part terlebih dahulu sebelum menyimpan RPL!',
      });
      return;
    }

    const res = addOrUpdateRplPackage(
      {
        packagePn: packagePn.trim().toUpperCase(),
        packageName: packageName.trim(),
        serviceInterval,
        jenisUnit: targetJenisUnit || 'Semua Unit',
        modelUnit: targetJenisUnit === 'Non Unit' ? 'NON-UNIT' : targetModelUnit.trim(),
        noUnit: buildDerivedNoUnitSummary(),
        notes: packageNotes.trim(),
        items: draftItems,
        createdBy: currentUser.fullName || currentUser.username,
      },
      editingPkgId || undefined
    );

    if (res.success && res.record) {
      setFeedback({ type: 'success', message: res.message });
      loadPackages();
      setSelectedPackageId(res.record.id);
      setCallerQuery(res.record.packagePn);
      setShowBuilder(false);
      resetBuilderForm();
    } else {
      setFeedback({ type: 'error', message: res.message });
    }
  };

  const handleConfirmDeletePackage = () => {
    if (!canDelete || !deletingPkg) return;
    const res = deleteRplPackage(deletingPkg.id);
    if (res.success) {
      setFeedback({ type: 'success', message: res.message });
      if (selectedPackageId === deletingPkg.id) {
        setSelectedPackageId('');
        setCallerQuery('');
      }
      loadPackages();
    } else {
      setFeedback({ type: 'error', message: res.message });
    }
    setDeletingPkg(null);
  };

  const handlePrintRplPackage = (pkg: RplPackage) => {
    if (!canPrintPreview) {
      setFeedback({
        type: 'error',
        message: 'Akses ditolak: Anda tidak memiliki izin Print Preview pada Modul 8.',
      });
      return;
    }
    if (!pkg.items || pkg.items.length === 0) {
      setFeedback({
        type: 'error',
        message: 'Paket RPL tidak memiliki daftar part untuk dicetak.',
      });
      return;
    }

    const manpower = getAllManpower();
    const signatories = resolveReportSignatories(manpower, currentUser);
    const pdfRes = generateRplPackagePDF({
      pkg,
      masterParts,
      currentUser,
      signatories,
    });

    setPdfPreview({
      isOpen: true,
      blobUrl: pdfRes.blobUrl,
      filename: pdfRes.filename,
      title: `Print Preview RPL — ${pkg.packagePn}`,
      downloadFn: pdfRes.download,
    });
  };

  const handlePrintSpbDocument = (pr: PurchaseRequest) => {
    if (!canPrintPreview) {
      setFeedback({
        type: 'error',
        message: 'Akses ditolak: Anda tidak memiliki izin Print Preview pada Modul 8.',
      });
      return;
    }
    const manpower = getAllManpower();
    const signatories = resolveReportSignatories(manpower, currentUser);
    const pdfRes = generatePurchaseRequestPDF({
      pr,
      currentUser,
      signatories,
    });
    setSpbModalState((prev) => ({ ...prev, isOpen: false }));
    setPdfPreview({
      isOpen: true,
      blobUrl: pdfRes.blobUrl,
      filename: pdfRes.filename,
      title: `Print Preview SPB — ${pr.noPermintaan}`,
      downloadFn: pdfRes.download,
    });
  };

  const handleOpenCreateSpbFromPackage = (
    pkg: RplPackage,
    explicitTargetUnitCn?: string,
    fromTableRow = false
  ) => {
    if (!canCreateSpb) {
      setFeedback({
        type: 'error',
        message: 'Akses ditolak: Anda tidak memiliki izin membuat SPB (Modul 6 / Modul 8).',
      });
      return;
    }
    if (!pkg.items || pkg.items.length === 0) {
      setFeedback({
        type: 'error',
        message: 'Centang atau pilih minimal 1 part di paket RPL sebelum membuat SPB.',
      });
      return;
    }

    const info = resolvePackageTargetInfo(pkg);
    const chosenCn = (explicitTargetUnitCn ?? '').trim();

    // Jika dipanggil dari tabel daftar paket pada paket multi-unit, arahkan ke panel RPL untuk memilih 1 unit
    if (!chosenCn && fromTableRow && info.jenis !== 'Non Unit' && info.matchingUnits.length !== 1) {
      handleCallPackage(pkg);
      setHighlightUnitPicker(true);
      setFeedback({
        type: 'error',
        message: `Paket "${pkg.packagePn}" berlaku untuk beberapa unit. Silakan pilih 1 No Unit tujuan pada panel di atas sebelum Create SPB.`,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // Jika belum ada unit dipilih di panel, paksa pilih 1 unit (kecuali paket Non Unit atau hanya 1 unit)
    let resolvedNoUnit = chosenCn;
    if (!resolvedNoUnit) {
      if (info.jenis === 'Non Unit') {
        resolvedNoUnit = 'NON-UNIT';
      } else if (info.matchingUnits.length === 1) {
        resolvedNoUnit = info.matchingUnits[0].cnNew;
      } else {
        setHighlightUnitPicker(true);
        setFeedback({
          type: 'error',
          message: 'Pilih 1 No Unit tujuan terlebih dahulu sebelum klik Create SPB!',
        });
        return;
      }
    }

    setHighlightUnitPicker(false);
    const matchedUnit =
      resolvedNoUnit.toUpperCase() === 'NON-UNIT'
        ? undefined
        : unitByCnMap.get(resolvedNoUnit.toLowerCase());

    const resolvedNamaAlat =
      resolvedNoUnit.toUpperCase() === 'NON-UNIT'
        ? 'Non Unit / Kebutuhan Umum Workshop'
        : matchedUnit
        ? `${matchedUnit.namaAlat}${matchedUnit.modelUnit ? ` (${matchedUnit.modelUnit})` : ''}`
        : info.modelUnit
        ? `${info.jenis} — Model ${info.modelUnit}`
        : `${info.jenis || 'Service Periodic'} — ${pkg.serviceInterval}`;

    setSpbModalState({
      isOpen: true,
      key: Date.now(),
      noMaintenanceOrder: `${pkg.packagePn} (${pkg.serviceInterval})`,
      noUnit: resolvedNoUnit,
      namaAlat: resolvedNamaAlat,
      defaultAlasan: `Pengadaan suku cadang Service Periodic ${pkg.serviceInterval} — Unit ${resolvedNoUnit} — Paket RPL ${pkg.packagePn} (${pkg.packageName}).`,
      items: pkg.items.map((item) => {
        const live = resolveLiveMasterPart(item);
        const pnKey = getNormalizedMasterPartKey(live || item);
        const subs = mergedInterchangeByPnKeyMap.get(pnKey) || live?.interchangeParts || [];
        const effectiveOpt = getEffectiveOrderOption(item, live, subs);
        const parentPn = live?.pn || item.pn || '-';
        const parentNama = live?.namaPart || item.namaPart;
        const baseNote = item.notes || `Paket ${pkg.packagePn} (${pkg.serviceInterval})`;

        let interchangeNote = '';
        if (effectiveOpt.source === 'INTERCHANGE') {
          const otherSubs = subs.filter((s) => !isSubSelectedOption(effectiveOpt, s));
          const fallbackList = [
            `${parentPn} (Induk)`,
            ...otherSubs.map((s) => `${s.pn || '-'}${s.merk ? ` (${s.merk})` : ''}`),
          ];
          interchangeNote = ` | Pilihan Order SPB: Alternatif Interchange dari Induk ${parentPn} (${parentNama}). Opsi lain: ${fallbackList.join(', ')}`;
        } else if (subs.length > 0) {
          interchangeNote = ` | Pilihan Order SPB: Part Induk (Alternatif Interchange tersedia: ${subs
            .map((s) => `${s.pn || '-'}${s.merk ? ` (${s.merk})` : ''}`)
            .join(', ')})`;
        }

        return {
          partNumber: effectiveOpt.pn || parentPn,
          namaBarang: effectiveOpt.namaPart || parentNama,
          qtyDiminta: Math.max(1, Number(item.qtyNeeded) || 1),
          satuan: effectiveOpt.satuan || live?.satuan || item.satuan || 'Pcs',
          keterangan: `${baseNote}${interchangeNote}`,
        };
      }),
    });
  };

  const handleSaveCallerOptionsToPackage = () => {
    if (!canEdit || !activePackage) return;
    if (Object.keys(callerOrderOverrides).length === 0) return;
    const updatedPkg = getPackageWithEffectiveOptions(activePackage, true);
    const res = addOrUpdateRplPackage(
      {
        packagePn: updatedPkg.packagePn,
        packageName: updatedPkg.packageName,
        serviceInterval: updatedPkg.serviceInterval,
        jenisUnit: updatedPkg.jenisUnit,
        modelUnit: updatedPkg.modelUnit,
        noUnit: updatedPkg.noUnit,
        notes: updatedPkg.notes,
        items: updatedPkg.items,
        createdBy: updatedPkg.createdBy,
      },
      updatedPkg.id
    );
    if (res.success) {
      setCallerOrderOverrides({});
      loadPackages();
      setFeedback({
        type: 'success',
        message: `Pilihan part / interchange untuk paket [${updatedPkg.packagePn}] berhasil disimpan.`,
      });
    } else {
      setFeedback({ type: 'error', message: res.message });
    }
  };

  const handleSubmitSpb = (
    data: Omit<PurchaseRequest, 'id' | 'noPermintaan' | 'createdAt' | 'status'>
  ) => {
    if (!canCreateSpb) {
      return {
        success: false,
        message: 'Akses ditolak: Anda tidak memiliki izin membuat SPB.',
      };
    }
    const res = createPurchaseRequest(data);
    if (res.success && res.request) {
      setFeedback({
        type: 'success',
        message: `${res.message} Tersimpan juga ke Modul 6 (Inventory Management).`,
        createdPr: res.request,
      });
    }
    return res;
  };

  const handleClosePdfPreview = () => {
    if (pdfPreview.blobUrl) {
      URL.revokeObjectURL(pdfPreview.blobUrl);
    }
    setPdfPreview({ isOpen: false, blobUrl: null, filename: '', title: '' });
  };

  const handleExportRplCsv = (pkg: RplPackage) => {
    if (!canExport) {
      setFeedback({
        type: 'error',
        message: 'Akses ditolak: Anda tidak memiliki izin Ekspor CSV pada Modul 8.',
      });
      return;
    }

    const headers = [
      'No',
      'PN Paket',
      'Nama Paket',
      'Interval Service',
      'Target Unit',
      'Part Number (PN)',
      'Nama Part',
      'Merk',
      'Kategori',
      'Jenis Part',
      'Tipe Part',
      'Qty Paket',
      'Stok Master',
      'Min Stock',
      'Satuan',
      'Catatan Item',
    ];

    const info = resolvePackageTargetInfo(pkg);
    const targetLabel = `${info.jenis}${info.modelUnit ? ` · ${info.modelUnit}` : ''}${
      info.jenis === 'Non Unit'
        ? ' (NON-UNIT)'
        : info.matchingUnits.length > 0
        ? ` (${info.matchingUnits.length} Unit)`
        : ''
    }`;

    const rows = pkg.items.map((item, idx) => {
      const live = resolveLiveMasterPart(item);
      const tipe = live?.partRelationType || 'In Line';
      const qtyStok = live ? live.qty : 0;
      const minStock = live ? Number(live.minStock ?? 0) : 0;

      return [
        idx + 1,
        `"${pkg.packagePn}"`,
        `"${pkg.packageName.replace(/"/g, '""')}"`,
        `"${pkg.serviceInterval}"`,
        `"${targetLabel.replace(/"/g, '""')}"`,
        `"${(live?.pn || item.pn || '-').replace(/"/g, '""')}"`,
        `"${(live?.namaPart || item.namaPart).replace(/"/g, '""')}"`,
        `"${(live?.merk || item.merk || '-').replace(/"/g, '""')}"`,
        `"${live?.kategori || item.kategori}"`,
        `"${live?.jenisPart || item.jenisPart}"`,
        `"${tipe}"`,
        item.qtyNeeded,
        qtyStok,
        minStock,
        `"${live?.satuan || item.satuan || 'Pcs'}"`,
        `"${(item.notes || '').replace(/"/g, '""')}"`,
      ];
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `RPL_${pkg.packagePn.replace(/[^a-zA-Z0-9_-]/g, '_')}_${new Date().toISOString().split('T')[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCallPackage = (pkg: RplPackage) => {
    setSelectedPackageId(pkg.id);
    setCallerQuery(pkg.packagePn);
    setExpandedInterchangePartIds({});
    setCallerOrderOverrides({});
  };

  const allFilteredChecked =
    groupedPickerParts.length > 0 &&
    groupedPickerParts.every((g) => draftItemsByPnMap.has(g.pnKey));

  const totalDraftQty = draftItems.reduce((a, b) => a + (Number(b.qtyNeeded) || 0), 0);

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`p-3.5 rounded-lg flex flex-wrap items-center justify-between gap-3 text-sm ${
            feedback.type === 'success'
              ? 'bg-emerald-950/60 border border-emerald-800 text-emerald-300'
              : 'bg-red-950/60 border border-red-800 text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>

          <div className="flex items-center gap-2">
            {feedback.createdPr && canPrintPreview && (
              <button
                type="button"
                onClick={() => handlePrintSpbDocument(feedback.createdPr!)}
                className="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold bg-amber-500 text-stone-950 hover:bg-amber-400 rounded-md transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print SPB ({feedback.createdPr.noPermintaan})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-stone-400 hover:text-stone-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* SECTION 1: PEMANGGIL CEPAT PN PAKET RPL (SERVICE PERIODIC) */}
      <div className="bg-stone-900 border border-stone-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-stone-800 bg-stone-900/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-stone-100 font-semibold text-sm">
            <Package className="w-4 h-4 text-amber-500" />
            <span>Panggil PN Paket RPL (Service Periodic)</span>
            <span className="text-xs text-stone-400 font-normal">
              · Filter Jenis &amp; Model Unit (Modul 1) atau ketik langsung PN Paket
            </span>
          </div>

          <div className="flex items-center gap-2">
            {canInsert ? (
              <button
                type="button"
                onClick={handleOpenNewBuilder}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-stone-950 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Paket RPL Baru</span>
              </button>
            ) : (
              <span className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono text-stone-500 bg-stone-950 border border-stone-800 rounded-lg whitespace-nowrap">
                <Lock className="w-3.5 h-3.5" />
                <span>View Only</span>
              </span>
            )}
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* Filter Jenis -> Model Unit di Tab RPL + Keterangan Hasil Filter No Unit */}
          <div className="bg-stone-950/60 border border-stone-800/80 rounded-xl p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5">
                <label className="block text-xs font-semibold text-stone-300 mb-1">
                  Filter Jenis Alat (Modul 1)
                </label>
                <select
                  value={tabJenisFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTabJenisFilter(val);
                    setTabModelFilter('ALL');
                  }}
                  className="w-full bg-stone-900 border border-stone-700 text-stone-100 text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500"
                >
                  <option value="ALL">Semua Jenis Unit ({units.length} unit)</option>
                  <option value="Non Unit">Non Unit (Umum / Workshop)</option>
                  {availableJenisOptions.map((j) => (
                    <option key={j} value={j}>
                      {j} ({jenisCountsModul1.get(j) || 0} unit)
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-5">
                <label className="block text-xs font-semibold text-stone-300 mb-1">
                  Pilih Model Unit (Berdasarkan Jenis)
                </label>
                <select
                  value={tabModelFilter}
                  onChange={(e) => setTabModelFilter(e.target.value)}
                  disabled={tabJenisFilter === 'Non Unit'}
                  className={`w-full bg-stone-900 border text-sm rounded-lg px-3 py-2 focus:outline-none ${
                    tabJenisFilter === 'Non Unit'
                      ? 'border-stone-800 text-stone-500 cursor-not-allowed'
                      : 'border-stone-700 text-stone-100 focus:border-amber-500'
                  }`}
                >
                  {tabJenisFilter === 'Non Unit' ? (
                    <option value="ALL">NON-UNIT (Umum / Workshop)</option>
                  ) : (
                    <>
                      <option value="ALL">
                        Semua Model Unit ({tabModelOptions.length} model · {tabMatchingUnits.length} unit)
                      </option>
                      {tabModelOptions.map((m) => (
                        <option key={m.model} value={m.model}>
                          {m.model} ({m.count} unit)
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </div>

              <div className="md:col-span-2 flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    setTabJenisFilter('ALL');
                    setTabModelFilter('ALL');
                  }}
                  className="w-full px-3 py-2 text-xs font-medium text-stone-300 bg-stone-800 hover:bg-stone-700 border border-stone-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  Reset Filter
                </button>
              </div>
            </div>

            {/* Ringkasan Filter No Unit (Klik untuk melihat daftar unit lengkap) */}
            <div className="pt-2.5 border-t border-stone-800/80 text-xs flex flex-wrap items-center justify-between gap-2">
              {tabJenisFilter === 'Non Unit' ? (
                <div className="text-stone-300">
                  <span className="font-semibold text-sky-300">Hasil Filter Target:</span>{' '}
                  Kategori <span className="font-mono text-stone-100">Non Unit (NON-UNIT)</span> — Berlaku untuk kebutuhan umum / workshop.
                </div>
              ) : (
                <>
                  <div className="text-stone-300">
                    <strong className="text-amber-400">Cakupan Unit (Modul 1):</strong>{' '}
                    {tabModelFilter !== 'ALL' ? (
                      <>
                        Model <strong className="text-stone-100 font-mono">{tabModelFilter}</strong>
                        {tabJenisFilter !== 'ALL' ? ` (${tabJenisFilter})` : ''}
                      </>
                    ) : tabJenisFilter !== 'ALL' ? (
                      <>
                        Jenis <strong className="text-stone-100">{tabJenisFilter}</strong>
                      </>
                    ) : (
                      <span>Semua Jenis &amp; Model Unit terdaftar</span>
                    )}
                  </div>

                  {tabMatchingUnits.length > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        openUnitRefModal(
                          `Daftar No Unit — ${
                            tabModelFilter !== 'ALL'
                              ? tabModelFilter
                              : tabJenisFilter !== 'ALL'
                              ? tabJenisFilter
                              : 'Semua Unit'
                          }`,
                          `${tabMatchingUnits.length} unit terdaftar di Modul 1 sesuai filter aktif`,
                          tabMatchingUnits
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-stone-900 border border-stone-700 hover:border-amber-500/60 text-[11px] font-mono text-emerald-300 transition-colors"
                    >
                      <Truck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>
                        {tabMatchingUnits.length === 1
                          ? tabMatchingUnits[0].cnNew
                          : `${tabMatchingUnits.length} No Unit`}
                      </span>
                      <span className="text-stone-400 text-[10px]">(Lihat Detail)</span>
                    </button>
                  ) : (
                    <span className="text-stone-500 text-[11px]">
                      0 No Unit terdaftar untuk filter ini
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Quick Call Bar */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5 relative">
              <label className="block text-xs font-semibold text-stone-300 mb-1">
                Cari / Panggil PN Paket
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-stone-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={callerQuery}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCallerQuery(val);
                    const exact = packages.find(
                      (p) => p.packagePn.trim().toLowerCase() === val.trim().toLowerCase()
                    );
                    if (exact) setSelectedPackageId(exact.id);
                    else if (!val.trim()) setSelectedPackageId('');
                  }}
                  placeholder="Ketik PN Paket (contoh: RPL-EX200-250HM)..."
                  className="w-full bg-stone-950 border border-stone-700 text-amber-300 font-mono text-sm rounded-lg pl-9 pr-3 py-2 focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="md:col-span-5">
              <label className="block text-xs font-semibold text-stone-300 mb-1">
                Atau Pilih Langsung dari Daftar Paket ({matchingCallerPackages.length})
              </label>
              <select
                value={selectedPackageId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedPackageId(id);
                  const found = packages.find((p) => p.id === id);
                  if (found) setCallerQuery(found.packagePn);
                  setExpandedInterchangePartIds({});
                }}
                className="w-full bg-stone-950 border border-stone-700 text-stone-100 text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500 font-mono"
              >
                <option value="">-- Pilih PN Paket Service Periodic --</option>
                {matchingCallerPackages.map((pkg) => {
                  const info = resolvePackageTargetInfo(pkg);
                  return (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.packagePn} — {pkg.packageName} ({pkg.serviceInterval}
                      {info.modelUnit ? ` · ${info.modelUnit}` : ''}) [{pkg.items.length} PN]
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="md:col-span-2 flex items-end">
              <button
                type="button"
                onClick={() => {
                  setCallerQuery('');
                  setSelectedPackageId('');
                  setExpandedInterchangePartIds({});
                  setCallerOrderOverrides({});
                }}
                className="w-full px-3 py-2 text-xs font-medium text-stone-300 bg-stone-800 hover:bg-stone-700 border border-stone-700 rounded-lg transition-colors whitespace-nowrap"
              >
                Reset Pilihan
              </button>
            </div>
          </div>

          {/* Active Called Package Detail */}
          {activePackage ? (() => {
            const activeInfo = resolvePackageTargetInfo(activePackage);
            return (
            <div className="border border-stone-800 rounded-xl bg-stone-950/70 overflow-hidden">
              <div className="p-4 border-b border-stone-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-base text-amber-400">
                      {activePackage.packagePn}
                    </span>
                    <span className="text-stone-500">·</span>
                    <span className="font-semibold text-sm text-stone-100">
                      {activePackage.packageName}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-stone-400">
                    <span>Interval: <strong className="text-stone-200 font-mono">{activePackage.serviceInterval}</strong></span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Jenis: <strong className="text-stone-200">{activeInfo.jenis}</strong>
                    </span>
                    {activeInfo.modelUnit && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          Model Unit: <strong className="text-amber-300 font-mono">{activeInfo.modelUnit}</strong>
                        </span>
                      </>
                    )}
                    <span>
                      Reff Unit:{' '}
                      <button
                        type="button"
                        onClick={() =>
                          openUnitRefModal(
                            `Cakupan Unit — ${activePackage.packagePn}`,
                            `${activeInfo.jenis}${activeInfo.modelUnit ? ` · Model ${activeInfo.modelUnit}` : ''}`,
                            activeInfo.matchingUnits,
                            activeInfo.jenis === 'Non Unit'
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-stone-700 bg-stone-900 hover:border-amber-500/60 text-emerald-300 font-mono text-[11px] transition-colors"
                      >
                        <Truck className="w-3 h-3 text-amber-400" />
                        <span>
                          {activeInfo.jenis === 'Non Unit'
                            ? 'NON-UNIT'
                            : activeInfo.matchingUnits.length === 1
                            ? activeInfo.matchingUnits[0].cnNew
                            : activeInfo.matchingUnits.length > 1
                            ? `${activeInfo.matchingUnits.length} Unit`
                            : activeInfo.noUnitSummary || 'Semua Unit'}
                        </span>
                      </button>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Total Item: <strong className="text-amber-400 font-mono tabular-nums">{activePackage.items.length} Part</strong>
                    </span>
                    {activePackage.notes && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Catatan: {activePackage.notes}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {canEdit && Object.keys(callerOrderOverrides).length > 0 && (
                    <button
                      type="button"
                      onClick={handleSaveCallerOptionsToPackage}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-300 bg-emerald-950/50 hover:bg-emerald-900/50 border border-emerald-700/70 rounded-lg transition-colors whitespace-nowrap"
                      title="Simpan pilihan Induk / Interchange yang baru disesuaikan ke Paket RPL"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Simpan Pilihan ke Paket</span>
                    </button>
                  )}

                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => handleOpenEditPackage(activePackage)}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-200 bg-stone-800 hover:bg-stone-700 border border-stone-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                      <span>Edit Paket</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      handlePrintRplPackage(getPackageWithEffectiveOptions(activePackage, true))
                    }
                    disabled={!canPrintPreview}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      canPrintPreview
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                        : 'bg-stone-800 text-stone-600 border-stone-800 cursor-not-allowed'
                    }`}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Preview</span>
                  </button>

                  {canCreateSpb && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {activeInfo.jenis === 'Non Unit' ? (
                        <span className="px-2.5 py-1.5 text-xs font-mono text-sky-300 bg-stone-900 border border-stone-700 rounded-lg whitespace-nowrap">
                          Unit: NON-UNIT
                        </span>
                      ) : (
                        <select
                          value={selectedSpbUnitCn}
                          onChange={(e) => {
                            setSelectedSpbUnitCn(e.target.value);
                            setHighlightUnitPicker(false);
                          }}
                          aria-label="Pilih 1 No Unit Tujuan SPB"
                          className={`bg-stone-900 border text-xs font-mono rounded-lg px-2.5 py-1.5 focus:outline-none transition-all ${
                            highlightUnitPicker
                              ? 'border-amber-400 ring-2 ring-amber-400/70 text-amber-300 bg-amber-950/30'
                              : selectedSpbUnitCn
                              ? 'border-emerald-700 text-emerald-300 focus:border-amber-500'
                              : 'border-stone-700 text-stone-200 focus:border-amber-500'
                          }`}
                        >
                          <option value="">-- Pilih 1 No Unit (SPB) --</option>
                          <option value="NON-UNIT">NON-UNIT (Umum / Workshop)</option>
                          {activeInfo.matchingUnits.length > 0 && (
                            <optgroup label={`Unit Sesuai Paket (${activeInfo.matchingUnits.length})`}>
                              {activeInfo.matchingUnits.map((u) => (
                                <option key={u.id} value={u.cnNew}>
                                  {u.cnNew} — {u.modelUnit || u.namaAlat}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {units.some(
                            (u) => !activeInfo.matchingUnits.some((mu) => mu.id === u.id)
                          ) && (
                            <optgroup label="Unit Lainnya (Modul 1)">
                              {[...units]
                                .filter((u) => !activeInfo.matchingUnits.some((mu) => mu.id === u.id))
                                .sort((a, b) => (a.cnNew || '').localeCompare(b.cnNew || ''))
                                .map((u) => (
                                  <option key={u.id} value={u.cnNew}>
                                    {u.cnNew} — {u.modelUnit || u.namaAlat}
                                  </option>
                                ))}
                            </optgroup>
                          )}
                        </select>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          handleOpenCreateSpbFromPackage(
                            getPackageWithEffectiveOptions(activePackage, true),
                            selectedSpbUnitCn,
                            false
                          )
                        }
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border bg-rose-500/20 text-rose-300 border-rose-500/40 hover:bg-rose-500/30 transition-colors whitespace-nowrap"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Create SPB</span>
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => handleExportRplCsv(activePackage)}
                    disabled={!canExport}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      canExport
                        ? 'bg-emerald-950/40 text-emerald-300 border-emerald-800/80 hover:bg-emerald-900/40'
                        : 'bg-stone-800 text-stone-600 border-stone-800 cursor-not-allowed'
                    }`}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Ekspor CSV</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[980px]">
                  <thead>
                    <tr className="bg-stone-900 text-stone-300 border-b border-stone-800 font-mono">
                      <th className="py-2.5 px-3 w-10 text-center">No</th>
                      <th className="py-2.5 px-3 w-36">Part Number (PN)</th>
                      <th className="py-2.5 px-3 min-w-[200px]">Nama Part</th>
                      <th className="py-2.5 px-3 w-28">Merk</th>
                      <th className="py-2.5 px-3 w-28">Kategori</th>
                      <th className="py-2.5 px-3 w-28">Jenis Part</th>
                      <th className="py-2.5 px-3 w-32">Tipe</th>
                      <th className="py-2.5 px-3 w-24 text-center">Qty Paket</th>
                      <th className="py-2.5 px-3 w-24 text-center">Stok Master</th>
                      <th className="py-2.5 px-3 w-20 text-center">Min Stock</th>
                      <th className="py-2.5 px-3 w-40">Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-800/70">
                    {activePackage.items.map((item, idx) => {
                      const live = resolveLiveMasterPart(item);
                      const pnKey = getNormalizedMasterPartKey(live || item);
                      const subParts =
                        mergedInterchangeByPnKeyMap.get(pnKey) || live?.interchangeParts || [];
                      const tipe =
                        live?.partRelationType === 'Interchange' || subParts.length > 0
                          ? 'Interchange'
                          : 'In Line';
                      const isInterchange = tipe === 'Interchange' || subParts.length > 0;
                      const isExpanded = Boolean(expandedInterchangePartIds[item.id]);
                      const liveQty = live ? Number(live.qty || 0) : 0;
                      const minStock = live ? Number(live.minStock ?? 0) : 0;
                      const isShortage = live ? liveQty < item.qtyNeeded : true;
                      const effectiveOpt = getEffectiveOrderOption(
                        item,
                        live,
                        subParts,
                        callerOrderOverrides[item.id]
                      );
                      const isParentChosen = effectiveOpt.source === 'PARENT';
                      const hasCallerOverride = Boolean(callerOrderOverrides[item.id]);

                      return (
                        <React.Fragment key={item.id}>
                          <tr className="hover:bg-stone-900/50 transition-colors">
                            <td className="py-2.5 px-3 text-center font-mono tabular-nums text-stone-400">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-semibold text-amber-300">
                              {live?.pn || item.pn || '-'}
                            </td>
                            <td className="py-2.5 px-3 text-stone-100 font-medium">
                              <span>{live?.namaPart || item.namaPart}</span>
                              {isInterchange && (
                                <span
                                  className={`block text-[10px] font-mono mt-0.5 ${
                                    isParentChosen ? 'text-sky-300' : 'text-emerald-300'
                                  }`}
                                >
                                  Order SPB:{' '}
                                  {isParentChosen
                                    ? `Induk (${effectiveOpt.pn})`
                                    : `ALT ${effectiveOpt.pn} (${effectiveOpt.merk || '-'})`}
                                  {hasCallerOverride ? ' · Disesuaikan' : ''}
                                </span>
                              )}
                              {!live && (
                                <span className="block text-[10px] text-amber-400">
                                  Data master part tidak ditemukan (snapshot)
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-stone-300">
                              {live?.merk || item.merk || '-'}
                            </td>
                            <td className="py-2.5 px-3 text-stone-300">
                              {live?.kategori || item.kategori}
                            </td>
                            <td className="py-2.5 px-3 text-stone-300">
                              {live?.jenisPart || item.jenisPart}
                            </td>
                            <td className="py-2.5 px-3">
                              {isInterchange ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedInterchangePartIds((prev) => ({
                                      ...prev,
                                      [item.id]: !prev[item.id],
                                    }))
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-sky-950/60 text-sky-300 border border-sky-800/80 hover:bg-sky-900/60 transition-colors whitespace-nowrap"
                                  title="Klik untuk memilih Induk atau salah satu Alternatif Interchange untuk order SPB"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3 h-3" />
                                  ) : (
                                    <ChevronRight className="w-3 h-3" />
                                  )}
                                  <span>Interchange ({subParts.length})</span>
                                </button>
                              ) : (
                                <span className="text-stone-400 text-[11px]">In Line</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono tabular-nums font-bold text-amber-400">
                              {item.qtyNeeded}{' '}
                              <span className="text-[10px] font-normal text-stone-400">
                                {live?.satuan || item.satuan || 'Pcs'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono tabular-nums">
                              <span
                                className={`font-bold ${
                                  isShortage ? 'text-red-400' : 'text-emerald-400'
                                }`}
                              >
                                {live ? liveQty : '-'}
                              </span>
                              {live && isShortage && (
                                <span className="block text-[9px] text-red-400">Kurang</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono tabular-nums text-stone-300">
                              {live ? minStock : '-'}
                            </td>
                            <td className="py-2.5 px-3 text-stone-400">
                              {item.notes || '-'}
                            </td>
                          </tr>

                          {/* Interchange selection sub-rows if expanded */}
                          {isInterchange && isExpanded && (
                            <tr className="bg-stone-950/90">
                              <td colSpan={11} className="p-3 pl-10 border-b border-stone-800">
                                <div className="border border-sky-900/50 rounded-lg overflow-hidden bg-stone-900/60">
                                  <div className="px-3 py-1.5 bg-sky-950/30 border-b border-sky-900/40 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-sky-300">
                                    <div className="flex items-center gap-2">
                                      <ArrowRightLeft className="w-3.5 h-3.5" />
                                      <span>
                                        Pilih 1 Opsi Order SPB untuk {live?.namaPart || item.namaPart} ({subParts.length} alternatif)
                                      </span>
                                    </div>
                                    <span className="text-[10px] font-normal text-sky-200/80">
                                      Centang salah satu (Part Induk atau 1 Alternatif) — langsung dipakai saat Create SPB
                                    </span>
                                  </div>
                                  {subParts.length === 0 ? (
                                    <div className="p-3 text-[11px] text-stone-400">
                                      Belum ada part pengganti yang terdaftar pada item ini. Part Induk otomatis dipilih.
                                    </div>
                                  ) : (
                                    <table className="w-full text-left text-[11px] border-collapse">
                                      <thead>
                                        <tr className="bg-stone-900/90 text-stone-400 border-b border-stone-800 font-mono">
                                          <th className="py-1.5 px-2.5 w-14 text-center">Pilih</th>
                                          <th className="py-1.5 px-2.5 w-16 text-center">Sumber</th>
                                          <th className="py-1.5 px-2.5">Part Number (PN)</th>
                                          <th className="py-1.5 px-2.5">Nama Part</th>
                                          <th className="py-1.5 px-2.5">Merk</th>
                                          <th className="py-1.5 px-2.5">Kategori / Jenis</th>
                                          <th className="py-1.5 px-2.5 text-center">Stok</th>
                                          <th className="py-1.5 px-2.5 text-center">Min Stock</th>
                                          <th className="py-1.5 px-2.5">Remark</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-stone-800/60">
                                        {/* Baris Pilihan Part Induk */}
                                        <tr
                                          onClick={() =>
                                            setCallerOrderOverrides((prev) => ({
                                              ...prev,
                                              [item.id]: buildParentOrderOption(live || item),
                                            }))
                                          }
                                          className={`cursor-pointer transition-colors ${
                                            isParentChosen
                                              ? 'bg-emerald-950/35'
                                              : 'hover:bg-stone-800/30'
                                          }`}
                                        >
                                          <td className="py-1.5 px-2.5 text-center">
                                            <input
                                              type="checkbox"
                                              checked={isParentChosen}
                                              onChange={() =>
                                                setCallerOrderOverrides((prev) => ({
                                                  ...prev,
                                                  [item.id]: buildParentOrderOption(live || item),
                                                }))
                                              }
                                              onClick={(e) => e.stopPropagation()}
                                              aria-label={`Pilih Part Induk ${live?.pn || item.pn}`}
                                              className="w-4 h-4 accent-emerald-500 cursor-pointer"
                                            />
                                          </td>
                                          <td className="py-1.5 px-2.5 text-center font-mono text-amber-300 font-semibold">
                                            Induk
                                          </td>
                                          <td className="py-1.5 px-2.5 font-mono font-bold text-amber-300">
                                            {live?.pn || item.pn || '-'}
                                          </td>
                                          <td className="py-1.5 px-2.5 text-stone-100 font-medium">
                                            {live?.namaPart || item.namaPart}
                                            {isParentChosen && (
                                              <span className="ml-2 text-[10px] font-mono text-emerald-300 font-semibold">
                                                [Dipilih SPB]
                                              </span>
                                            )}
                                          </td>
                                          <td className="py-1.5 px-2.5 text-stone-300">
                                            {live?.merk || item.merk || '-'}
                                          </td>
                                          <td className="py-1.5 px-2.5 text-stone-300">
                                            {live?.kategori || item.kategori} · {live?.jenisPart || item.jenisPart}
                                          </td>
                                          <td className="py-1.5 px-2.5 text-center font-mono text-stone-200 tabular-nums">
                                            {live ? `${liveQty} ${live.satuan || 'Pcs'}` : '-'}
                                          </td>
                                          <td className="py-1.5 px-2.5 text-center font-mono text-amber-300 tabular-nums">
                                            {live ? minStock : '-'}
                                          </td>
                                          <td className="py-1.5 px-2.5 text-stone-400">
                                            {item.notes || 'Part utama katalog'}
                                          </td>
                                        </tr>

                                        {/* Baris Pilihan Alternatif Interchange */}
                                        {subParts.map((sub, sIdx) => {
                                          const isSubChosen = isSubSelectedOption(effectiveOpt, sub);
                                          return (
                                            <tr
                                              key={sub.id}
                                              onClick={() =>
                                                setCallerOrderOverrides((prev) => ({
                                                  ...prev,
                                                  [item.id]: buildInterchangeOrderOption(
                                                    sub,
                                                    live?.satuan || item.satuan
                                                  ),
                                                }))
                                              }
                                              className={`cursor-pointer transition-colors ${
                                                isSubChosen
                                                  ? 'bg-emerald-950/35'
                                                  : 'hover:bg-stone-800/30'
                                              }`}
                                            >
                                              <td className="py-1.5 px-2.5 text-center">
                                                <input
                                                  type="checkbox"
                                                  checked={isSubChosen}
                                                  onChange={() =>
                                                    setCallerOrderOverrides((prev) => ({
                                                      ...prev,
                                                      [item.id]: buildInterchangeOrderOption(
                                                        sub,
                                                        live?.satuan || item.satuan
                                                      ),
                                                    }))
                                                  }
                                                  onClick={(e) => e.stopPropagation()}
                                                  aria-label={`Pilih Alternatif ${sub.pn || sub.namaPart}`}
                                                  className="w-4 h-4 accent-emerald-500 cursor-pointer"
                                                />
                                              </td>
                                              <td className="py-1.5 px-2.5 text-center font-mono text-sky-300">
                                                Alt #{sub.noUrut || sIdx + 1}
                                              </td>
                                              <td className="py-1.5 px-2.5 font-mono font-bold text-sky-300">
                                                {sub.pn || '-'}
                                              </td>
                                              <td className="py-1.5 px-2.5 text-stone-100 font-medium">
                                                {sub.namaPart}
                                                {isSubChosen && (
                                                  <span className="ml-2 text-[10px] font-mono text-emerald-300 font-semibold">
                                                    [Dipilih SPB]
                                                  </span>
                                                )}
                                              </td>
                                              <td className="py-1.5 px-2.5 text-stone-300">
                                                {sub.merk || '-'}
                                              </td>
                                              <td className="py-1.5 px-2.5 text-stone-300">
                                                {sub.kategori} · {sub.jenisPart}
                                              </td>
                                              <td className="py-1.5 px-2.5 text-center font-mono text-stone-200 tabular-nums">
                                                {sub.qty} {sub.satuan || 'Pcs'}
                                              </td>
                                              <td className="py-1.5 px-2.5 text-center font-mono text-amber-300 tabular-nums">
                                                {Number(sub.minStock ?? 0)}
                                              </td>
                                              <td className="py-1.5 px-2.5 text-stone-400">
                                                {sub.remark || '-'}
                                              </td>
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                    </table>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            );
          })() : (
            <div className="border border-dashed border-stone-800 rounded-xl p-8 text-center text-stone-400 text-xs">
              <Package className="w-8 h-8 mx-auto mb-2 opacity-40 text-amber-400" />
              <p className="text-sm font-medium text-stone-300">
                Belum ada PN Paket RPL yang dipanggil
              </p>
              <p className="mt-1 text-stone-500">
                Ketik atau pilih PN Paket di atas, atau klik tombol Panggil pada daftar paket di bawah untuk melihat rincian Part Number service periodic.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* SECTION 2: FORM BUAT / EDIT PAKET RPL BARU (1-6 + KATALOG TERFILTER DENGAN KOTAK CENTANG SISI KIRI) */}
      {showBuilder && (canInsert || canEdit) && (
        <form
          onSubmit={handleSavePackage}
          className="bg-stone-900 border border-stone-800 rounded-xl overflow-hidden"
        >
          <div className="p-4 border-b border-stone-800 bg-stone-900/80 flex items-center justify-between">
            <div className="flex items-center gap-2 text-stone-100 font-semibold text-sm">
              <Layers className="w-4 h-4 text-amber-500" />
              <span>
                {editingPkgId
                  ? `Edit Paket RPL — ${packagePn}`
                  : 'Buat Paket RPL (Recommended Part List) Baru'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowBuilder(false);
                resetBuilderForm();
              }}
              className="text-stone-400 hover:text-stone-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-5">
            {/* 6 Field Metadata Paket RPL Sesuai Urutan Spesifikasi */}
            <div className="bg-stone-950/60 border border-stone-800/80 rounded-xl p-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* 1. PN Paket RPL */}
                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1">
                    1. PN Paket RPL <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={packagePn}
                    onChange={(e) => setPackagePn(e.target.value.toUpperCase())}
                    placeholder="Misal: RPL-EX200-250HM"
                    className="w-full bg-stone-900 border border-stone-700 text-amber-400 font-mono text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                {/* 2. Nama Paket Service */}
                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1">
                    2. Nama Paket Service <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={packageName}
                    onChange={(e) => setPackageName(e.target.value)}
                    placeholder="Misal: Paket Service Periodic 250 HM PC200-8"
                    className="w-full bg-stone-900 border border-stone-700 text-stone-100 text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                {/* 3. Interval Service */}
                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1">
                    3. Interval Service <span className="text-red-400">*</span>
                  </label>
                  <select
                    value={serviceInterval}
                    onChange={(e) => setServiceInterval(e.target.value)}
                    className="w-full bg-stone-900 border border-stone-700 text-stone-100 text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500"
                  >
                    {RPL_INTERVAL_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 4. JENIS (Dikelompokkan dari Modul 1) */}
                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1">
                    4. JENIS (Modul 1)
                  </label>
                  <select
                    value={targetJenisUnit}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTargetJenisUnit(val);
                      setTargetModelUnit('');
                    }}
                    className="w-full bg-stone-900 border border-stone-700 text-stone-100 text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500"
                  >
                    <option value="Semua Unit">Semua Jenis Unit ({units.length} unit)</option>
                    <option value="Non Unit">Non Unit (Umum / Workshop)</option>
                    {availableJenisOptions.map((j) => (
                      <option key={j} value={j}>
                        {j} ({jenisCountsModul1.get(j) || 0} unit)
                      </option>
                    ))}
                  </select>
                </div>

                {/* 5. MODEL UNIT (Dikelompokkan dari Modul 1 berdasar JENIS) */}
                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1">
                    5. MODEL UNIT (Modul 1)
                  </label>
                  <select
                    value={targetModelUnit}
                    onChange={(e) => setTargetModelUnit(e.target.value)}
                    disabled={targetJenisUnit === 'Non Unit'}
                    className={`w-full bg-stone-900 border text-sm rounded-lg px-3 py-2 focus:outline-none font-mono ${
                      targetJenisUnit === 'Non Unit'
                        ? 'border-stone-800 text-sky-300 cursor-not-allowed'
                        : 'border-stone-700 text-stone-100 focus:border-amber-500'
                    }`}
                  >
                    {targetJenisUnit === 'Non Unit' ? (
                      <option value="">NON-UNIT (Umum / Workshop)</option>
                    ) : (
                      <>
                        <option value="">
                          Semua Model Unit ({builderModelOptions.length} model · {builderMatchingUnits.length} unit)
                        </option>
                        {builderModelOptions.map((m) => (
                          <option key={m.model} value={m.model}>
                            {m.model} ({m.count} unit)
                          </option>
                        ))}
                      </>
                    )}
                  </select>
                </div>

                {/* 6. Catatan Paket (Opsional) */}
                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1">
                    6. Catatan Paket (Opsional)
                  </label>
                  <input
                    type="text"
                    value={packageNotes}
                    onChange={(e) => setPackageNotes(e.target.value)}
                    placeholder="Keterangan tambahan mengenai paket service ini..."
                    className="w-full bg-stone-900 border border-stone-700 text-stone-200 text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {/* Ringkasan Reff Unit Berdasarkan Model Unit (Klik untuk Detail) */}
              <div className="mt-4 pt-3 border-t border-stone-800/80 text-xs flex flex-wrap items-center justify-between gap-2">
                {targetJenisUnit === 'Non Unit' ? (
                  <div className="text-stone-300">
                    <strong className="text-sky-300">Target Paket:</strong>{' '}
                    Kategori <span className="font-mono text-stone-100">Non Unit (NON-UNIT)</span> — Berlaku untuk kebutuhan umum / workshop.
                  </div>
                ) : (
                  <>
                    <div className="text-stone-300">
                      <strong className="text-amber-400">Reff Cakupan Unit (Modul 1):</strong>{' '}
                      {targetModelUnit ? (
                        <>
                          Model <strong className="font-mono text-stone-100">{targetModelUnit}</strong>
                          {targetJenisUnit !== 'Semua Unit' ? ` (${targetJenisUnit})` : ''}
                        </>
                      ) : targetJenisUnit !== 'Semua Unit' ? (
                        <>
                          Jenis <strong className="text-stone-100">{targetJenisUnit}</strong>
                        </>
                      ) : (
                        <span>Semua unit terdaftar</span>
                      )}
                    </div>

                    {builderMatchingUnits.length > 0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          openUnitRefModal(
                            `Reff Unit Paket — ${targetModelUnit || targetJenisUnit}`,
                            `${builderMatchingUnits.length} unit terdaftar sesuai filter paket RPL`,
                            builderMatchingUnits
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-stone-900 border border-stone-700 hover:border-amber-500/60 text-[11px] font-mono text-emerald-300 transition-colors"
                      >
                        <Truck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>
                          {builderMatchingUnits.length === 1
                            ? builderMatchingUnits[0].cnNew
                            : `${builderMatchingUnits.length} No Unit`}
                        </span>
                        <span className="text-stone-400 text-[10px]">(Lihat Detail)</span>
                      </button>
                    ) : (
                      <span className="text-[11px] text-stone-500">
                        0 No Unit terdaftar untuk kombinasi ini
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* List Katalog Master Terdaftar Sesuai Filtrasi dengan Kotak Centang di Sisi Kiri */}
            <div className="border border-stone-800 rounded-xl bg-stone-950/70 overflow-hidden">
              <div className="p-4 border-b border-stone-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-stone-100 uppercase tracking-wider">
                      Daftar Katalog Master Part Terdaftar
                    </span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-stone-800 text-stone-300">
                      {groupedPickerParts.length} PN Unik
                    </span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold">
                      {draftItems.length} Part Dicentang · Total Qty: {totalDraftQty}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-400 mt-1">
                    Menampilkan 1 baris per PN unik sesuai filter <strong className="text-stone-200">{targetJenisUnit}</strong>
                    {targetModelUnit ? ` · Model ${targetModelUnit}` : ''}. Centang kotak di sisi kiri untuk memasukkan part ke paket RPL.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-stone-500 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      value={pickerSearch}
                      onChange={(e) => setPickerSearch(e.target.value)}
                      placeholder="Cari PN / Nama Part..."
                      className="bg-stone-900 border border-stone-700 text-stone-200 text-xs rounded-lg pl-8 pr-2.5 py-1.5 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <select
                    value={pickerKategoriFilter}
                    onChange={(e) => setPickerKategoriFilter(e.target.value)}
                    className="bg-stone-900 border border-stone-700 text-stone-200 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-amber-500"
                  >
                    <option value="ALL">Semua Kategori</option>
                    <option value="Fast Moving">Fast Moving</option>
                    <option value="Slow Moving">Slow Moving</option>
                    <option value="Death Stock">Death Stock</option>
                  </select>

                  {targetJenisUnit !== 'Semua Unit' && targetJenisUnit !== 'Non Unit' && (
                    <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-xs text-stone-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeNonUnitInPicker}
                        onChange={(e) => setIncludeNonUnitInPicker(e.target.checked)}
                        className="w-3.5 h-3.5 accent-amber-500 cursor-pointer"
                      />
                      <span>Sertakan Non Unit</span>
                    </label>
                  )}
                </div>
              </div>

              <div className="max-h-96 overflow-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[980px]">
                  <thead className="sticky top-0 z-10 bg-stone-900 text-stone-300 border-b border-stone-800 font-mono">
                    <tr>
                      <th className="py-2.5 px-3 w-12 text-center">
                        <input
                          type="checkbox"
                          checked={allFilteredChecked}
                          onChange={handleToggleAllFilteredCheckboxes}
                          disabled={groupedPickerParts.length === 0}
                          title="Centang / Batal Centang Semua PN Tampil"
                          className="w-4 h-4 accent-amber-500 cursor-pointer"
                        />
                      </th>
                      <th className="py-2.5 px-2 w-10 text-center">No</th>
                      <th className="py-2.5 px-3 w-36">Reff Unit</th>
                      <th className="py-2.5 px-3 w-36">Part Number (PN)</th>
                      <th className="py-2.5 px-3 min-w-[180px]">Nama Part</th>
                      <th className="py-2.5 px-3 w-28">Merk</th>
                      <th className="py-2.5 px-3 w-32">Kategori &amp; Jenis</th>
                      <th className="py-2.5 px-3 w-28">Tipe</th>
                      <th className="py-2.5 px-3 w-24 text-center">Stok Master</th>
                      <th className="py-2.5 px-3 w-24 text-center">Qty Paket</th>
                      <th className="py-2.5 px-3 w-44">Catatan Item</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-800/60">
                    {groupedPickerParts.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-10 text-center text-stone-500 text-xs">
                          Tidak ada part terdaftar di Katalog Master Part untuk filter{' '}
                          <strong className="text-stone-300">{targetJenisUnit}</strong>
                          {targetModelUnit ? ` · Model ${targetModelUnit}` : ''}. Daftarkan part terlebih dahulu di Tab Katalog Master Part.
                        </td>
                      </tr>
                    ) : (
                      groupedPickerParts.map((group, idx) => {
                        const part = group.primary;
                        const selectedItem = draftItemsByPnMap.get(group.pnKey);
                        const isChecked = Boolean(selectedItem);
                        const subParts = group.mergedInterchangeParts;
                        const isInterchange = group.isInterchange;
                        const isBuilderExpanded = Boolean(expandedBuilderInterchangeKeys[group.pnKey]);
                        const primaryModel =
                          part.modelUnit && part.modelUnit !== '-'
                            ? part.modelUnit
                            : group.unitRefs[0]?.modelUnit || '';
                        const selectedDraftOpt = selectedItem?.selectedOrderOption;
                        const isDraftParentChosen =
                          isChecked &&
                          (!selectedDraftOpt || selectedDraftOpt.source === 'PARENT');

                        return (
                          <React.Fragment key={group.pnKey}>
                            <tr
                              className={`transition-colors ${
                                isChecked ? 'bg-amber-500/10' : 'hover:bg-stone-900/50'
                              }`}
                            >
                              {/* Kotak Centang di Sisi Kiri */}
                              <td className="py-2.5 px-3 text-center">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => handleToggleMasterPartCheckbox(part)}
                                  className="w-4 h-4 accent-amber-500 cursor-pointer"
                                />
                              </td>
                              <td className="py-2.5 px-2 text-center font-mono text-stone-400 tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="py-2.5 px-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setUnitRefModal({
                                      isOpen: true,
                                      title: `Reff Unit — ${part.pn || part.namaPart}`,
                                      subtitle: `${part.namaPart}${part.merk ? ` (${part.merk})` : ''} · ${group.unitCount} Referensi`,
                                      entries: group.unitRefs,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-stone-700 bg-stone-900 hover:border-amber-500/60 hover:bg-stone-800/80 text-[11px] font-mono transition-colors"
                                  title="Klik untuk melihat detail No Unit, Brand & Model Unit"
                                >
                                  <Truck className="w-3 h-3 text-amber-400 shrink-0" />
                                  <span
                                    className={
                                      group.isAllNonUnit
                                        ? 'text-sky-300 font-semibold'
                                        : 'text-amber-300 font-bold'
                                    }
                                  >
                                    {group.unitSummaryLabel}
                                  </span>
                                </button>
                                {primaryModel && !group.isAllNonUnit && (
                                  <span className="block text-[10px] text-stone-400 mt-0.5 truncate max-w-[128px]">
                                    {primaryModel}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-mono font-semibold text-amber-300">
                                {part.pn || '-'}
                              </td>
                              <td
                                onClick={() => handleToggleMasterPartCheckbox(part)}
                                className="py-2.5 px-3 font-medium text-stone-100 cursor-pointer"
                              >
                                <span>{part.namaPart}</span>
                                {isChecked && isInterchange && (
                                  <span
                                    className={`block text-[10px] font-mono mt-0.5 ${
                                      isDraftParentChosen ? 'text-sky-300' : 'text-emerald-300'
                                    }`}
                                  >
                                    Order SPB:{' '}
                                    {isDraftParentChosen
                                      ? `Induk (${part.pn || '-'})`
                                      : `ALT ${selectedDraftOpt?.pn || '-'} (${selectedDraftOpt?.merk || '-'})`}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-stone-300">{part.merk || '-'}</td>
                              <td className="py-2.5 px-3">
                                <span className="block text-stone-200">{part.kategori}</span>
                                <span className="text-[10px] text-stone-400 block">{part.jenisPart}</span>
                              </td>
                              <td className="py-2.5 px-3">
                                {isInterchange ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedBuilderInterchangeKeys((prev) => ({
                                        ...prev,
                                        [group.pnKey]: !prev[group.pnKey],
                                      }))
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-sky-950/60 text-sky-300 border border-sky-800/80 hover:bg-sky-900/60 transition-colors whitespace-nowrap"
                                    title="Klik untuk memilih Part Induk atau salah satu Alternatif Interchange untuk order SPB"
                                  >
                                    {isBuilderExpanded ? (
                                      <ChevronDown className="w-3 h-3" />
                                    ) : (
                                      <ChevronRight className="w-3 h-3" />
                                    )}
                                    <span>Interchange ({subParts.length})</span>
                                  </button>
                                ) : (
                                  <span className="text-[11px] font-medium text-stone-400">
                                    In Line
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono tabular-nums text-stone-200">
                                {part.qty}{' '}
                                <span className="text-[10px] text-stone-400">{part.satuan || 'Pcs'}</span>
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                {isChecked && selectedItem ? (
                                  <input
                                    type="number"
                                    min={1}
                                    value={selectedItem.qtyNeeded}
                                    onChange={(e) =>
                                      handleUpdateDraftItemByPnKey(
                                        group.pnKey,
                                        'qtyNeeded',
                                        Math.max(1, Number(e.target.value) || 1)
                                      )
                                    }
                                    className="w-16 bg-stone-900 border border-amber-500/60 text-amber-300 text-center rounded px-1.5 py-1 font-mono text-xs font-bold focus:outline-none focus:border-amber-400"
                                  />
                                ) : (
                                  <span className="text-stone-600 font-mono">-</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                {isChecked && selectedItem ? (
                                  <input
                                    type="text"
                                    value={selectedItem.notes || ''}
                                    onChange={(e) =>
                                      handleUpdateDraftItemByPnKey(group.pnKey, 'notes', e.target.value)
                                    }
                                    placeholder="Catatan item..."
                                    className="w-full bg-stone-900 border border-stone-700 text-stone-200 text-xs rounded px-2 py-1 focus:outline-none focus:border-amber-500"
                                  />
                                ) : (
                                  <span className="text-stone-600">-</span>
                                )}
                              </td>
                            </tr>

                            {isInterchange && isBuilderExpanded && (
                              <tr className="bg-stone-950/90">
                                <td colSpan={11} className="p-3 pl-12 border-b border-stone-800">
                                  <div className="border border-sky-900/50 rounded-lg overflow-hidden bg-stone-900/60">
                                    <div className="px-3 py-1.5 bg-sky-950/30 border-b border-sky-900/40 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-sky-300">
                                      <div className="flex items-center gap-2">
                                        <ArrowRightLeft className="w-3.5 h-3.5" />
                                        <span>
                                          Pilih 1 Opsi Order SPB untuk {part.namaPart} ({part.pn || '-'}) — {subParts.length} alternatif
                                        </span>
                                      </div>
                                      <span className="text-[10px] font-normal text-sky-200/80">
                                        Centang salah satu (Part Induk atau 1 Alternatif) untuk diorder saat Create SPB &amp; tersimpan di paket
                                      </span>
                                    </div>
                                    {subParts.length === 0 ? (
                                      <div className="p-3 text-[11px] text-stone-400">
                                        Belum ada part alternatif terdaftar pada item ini.
                                      </div>
                                    ) : (
                                      <table className="w-full text-left text-[11px] border-collapse">
                                        <thead>
                                          <tr className="bg-stone-900/90 text-stone-400 border-b border-stone-800 font-mono">
                                            <th className="py-1.5 px-2.5 w-14 text-center">Pilih</th>
                                            <th className="py-1.5 px-2.5 w-16 text-center">Sumber</th>
                                            <th className="py-1.5 px-2.5">Part Number (PN)</th>
                                            <th className="py-1.5 px-2.5">Nama Part</th>
                                            <th className="py-1.5 px-2.5">Merk</th>
                                            <th className="py-1.5 px-2.5">Kategori / Jenis</th>
                                            <th className="py-1.5 px-2.5 text-center">Stok</th>
                                            <th className="py-1.5 px-2.5">Remark</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-stone-800/60">
                                          {/* Baris Pilihan Part Induk */}
                                          <tr
                                            onClick={() =>
                                              handleSelectBuilderOrderOption(
                                                part,
                                                buildParentOrderOption(part)
                                              )
                                            }
                                            className={`cursor-pointer transition-colors ${
                                              isDraftParentChosen
                                                ? 'bg-emerald-950/35'
                                                : 'hover:bg-stone-800/30'
                                            }`}
                                          >
                                            <td className="py-1.5 px-2.5 text-center">
                                              <input
                                                type="checkbox"
                                                checked={isDraftParentChosen}
                                                onChange={() =>
                                                  handleSelectBuilderOrderOption(
                                                    part,
                                                    buildParentOrderOption(part)
                                                  )
                                                }
                                                onClick={(e) => e.stopPropagation()}
                                                aria-label={`Pilih Part Induk ${part.pn || part.namaPart}`}
                                                className="w-4 h-4 accent-emerald-500 cursor-pointer"
                                              />
                                            </td>
                                            <td className="py-1.5 px-2.5 text-center font-mono text-amber-300 font-semibold">
                                              Induk
                                            </td>
                                            <td className="py-1.5 px-2.5 font-mono font-bold text-amber-300">
                                              {part.pn || '-'}
                                            </td>
                                            <td className="py-1.5 px-2.5 text-stone-100 font-medium">
                                              {part.namaPart}
                                              {isDraftParentChosen && (
                                                <span className="ml-2 text-[10px] font-mono text-emerald-300 font-semibold">
                                                  [Dipilih Order]
                                                </span>
                                              )}
                                            </td>
                                            <td className="py-1.5 px-2.5 text-stone-300">{part.merk || '-'}</td>
                                            <td className="py-1.5 px-2.5 text-stone-300">
                                              {part.kategori} · {part.jenisPart}
                                            </td>
                                            <td className="py-1.5 px-2.5 text-center font-mono text-stone-200 tabular-nums">
                                              {part.qty} {part.satuan || 'Pcs'}
                                            </td>
                                            <td className="py-1.5 px-2.5 text-stone-400">
                                              {part.remark || 'Part utama katalog'}
                                            </td>
                                          </tr>

                                          {/* Baris Pilihan Alternatif Interchange */}
                                          {subParts.map((sub, sIdx) => {
                                            const isDraftSubChosen =
                                              isChecked && isSubSelectedOption(selectedDraftOpt, sub);
                                            return (
                                              <tr
                                                key={sub.id}
                                                onClick={() =>
                                                  handleSelectBuilderOrderOption(
                                                    part,
                                                    buildInterchangeOrderOption(sub, part.satuan)
                                                  )
                                                }
                                                className={`cursor-pointer transition-colors ${
                                                  isDraftSubChosen
                                                    ? 'bg-emerald-950/35'
                                                    : 'hover:bg-stone-800/30'
                                                }`}
                                              >
                                                <td className="py-1.5 px-2.5 text-center">
                                                  <input
                                                    type="checkbox"
                                                    checked={isDraftSubChosen}
                                                    onChange={() =>
                                                      handleSelectBuilderOrderOption(
                                                        part,
                                                        buildInterchangeOrderOption(sub, part.satuan)
                                                      )
                                                    }
                                                    onClick={(e) => e.stopPropagation()}
                                                    aria-label={`Pilih Alternatif ${sub.pn || sub.namaPart}`}
                                                    className="w-4 h-4 accent-emerald-500 cursor-pointer"
                                                  />
                                                </td>
                                                <td className="py-1.5 px-2.5 text-center font-mono text-sky-300">
                                                  Alt #{sub.noUrut || sIdx + 1}
                                                </td>
                                                <td className="py-1.5 px-2.5 font-mono font-bold text-sky-300">
                                                  {sub.pn || '-'}
                                                </td>
                                                <td className="py-1.5 px-2.5 text-stone-100 font-medium">
                                                  {sub.namaPart}
                                                  {isDraftSubChosen && (
                                                    <span className="ml-2 text-[10px] font-mono text-emerald-300 font-semibold">
                                                      [Dipilih Order]
                                                    </span>
                                                  )}
                                                </td>
                                                <td className="py-1.5 px-2.5 text-stone-300">{sub.merk || '-'}</td>
                                                <td className="py-1.5 px-2.5 text-stone-300">
                                                  {sub.kategori} · {sub.jenisPart}
                                                </td>
                                                <td className="py-1.5 px-2.5 text-center font-mono text-stone-200 tabular-nums">
                                                  {sub.qty} {sub.satuan || 'Pcs'}
                                                </td>
                                                <td className="py-1.5 px-2.5 text-stone-400">{sub.remark || '-'}</td>
                                              </tr>
                                            );
                                          })}
                                        </tbody>
                                      </table>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Footer: Setelah Centang -> Simpan RPL, Print Preview, Create SPB */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-stone-800">
              <div className="text-xs text-stone-400">
                {draftItems.length === 0 ? (
                  <span className="text-amber-400">
                    Centang minimal 1 part di sisi kiri tabel katalog untuk mengaktifkan Simpan RPL, Print, dan Create SPB.
                  </span>
                ) : (
                  <span>
                    <strong className="text-emerald-400 font-mono">{draftItems.length} Part</strong> dipilih{' '}
                    (Total Qty: <strong className="text-amber-400 font-mono">{totalDraftQty}</strong>) — siap disimpan, dicetak, atau dibuatkan SPB.
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setShowBuilder(false);
                    resetBuilderForm();
                  }}
                  className="px-4 py-2 text-xs text-stone-400 hover:text-stone-200"
                >
                  Batal
                </button>

                <button
                  type="button"
                  onClick={() => handlePrintRplPackage(buildDraftPreviewPackage())}
                  disabled={draftItems.length === 0 || !canPrintPreview}
                  className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                    draftItems.length > 0 && canPrintPreview
                      ? 'bg-stone-800 text-amber-300 border-amber-500/40 hover:bg-stone-700'
                      : 'bg-stone-900 text-stone-600 border-stone-800 cursor-not-allowed'
                  }`}
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Preview</span>
                </button>

                {draftItems.length > 0 &&
                  canCreateSpb &&
                  targetJenisUnit !== 'Non Unit' &&
                  builderMatchingUnits.length !== 1 && (
                    <select
                      value={builderSpbUnitCn}
                      onChange={(e) => setBuilderSpbUnitCn(e.target.value)}
                      aria-label="Pilih 1 No Unit untuk Create SPB"
                      className="bg-stone-900 border border-stone-700 text-stone-200 font-mono text-xs rounded-lg px-2.5 py-2 focus:outline-none focus:border-amber-500"
                    >
                      <option value="">-- Pilih 1 No Unit (SPB) --</option>
                      <option value="NON-UNIT">NON-UNIT (Umum)</option>
                      {builderMatchingUnits.map((u) => (
                        <option key={u.id} value={u.cnNew}>
                          {u.cnNew} — {u.modelUnit || u.namaAlat}
                        </option>
                      ))}
                    </select>
                  )}

                <button
                  type="button"
                  onClick={() =>
                    handleOpenCreateSpbFromPackage(
                      buildDraftPreviewPackage(),
                      builderSpbUnitCn,
                      false
                    )
                  }
                  disabled={draftItems.length === 0 || !canCreateSpb}
                  className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                    draftItems.length > 0 && canCreateSpb
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 hover:bg-rose-500/30'
                      : 'bg-stone-900 text-stone-600 border-stone-800 cursor-not-allowed'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Create SPB</span>
                </button>

                <button
                  type="submit"
                  disabled={draftItems.length === 0}
                  className={`flex items-center gap-2 px-5 py-2 text-xs font-bold rounded-lg transition-colors ${
                    draftItems.length > 0
                      ? 'bg-amber-500 hover:bg-amber-400 text-stone-950'
                      : 'bg-stone-800 text-stone-500 cursor-not-allowed'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{editingPkgId ? 'Simpan Perubahan RPL' : 'Simpan Paket RPL'}</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* SECTION 3: DAFTAR PAKET RPL TERDAFTAR */}
      <div className="bg-stone-900 border border-stone-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-stone-800 bg-stone-900/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-stone-200 font-semibold text-sm">
            <Package className="w-4 h-4 text-amber-500" />
            <span>Daftar Paket RPL Service Periodic Terdaftar</span>
            <span className="text-xs font-mono text-amber-400">
              · {filteredPackageList.length} Paket
            </span>
          </div>

          <button
            type="button"
            onClick={loadPackages}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-300 bg-stone-800 hover:bg-stone-700 border border-stone-700 rounded-lg transition-colors self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-amber-400' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="p-4 bg-stone-950/60 border-b border-stone-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 relative">
            <Search className="w-4 h-4 text-stone-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
              placeholder="Cari PN Paket, nama paket, atau target unit..."
              className="w-full bg-stone-900 border border-stone-800 text-stone-200 text-xs rounded-lg pl-9 pr-3 py-2 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <select
              value={listIntervalFilter}
              onChange={(e) => setListIntervalFilter(e.target.value)}
              className="w-full bg-stone-900 border border-stone-800 text-stone-200 text-xs rounded-lg px-2.5 py-2 focus:outline-none focus:border-amber-500"
            >
              <option value="ALL">Semua Interval Service</option>
              {RPL_INTERVAL_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[920px]">
            <thead>
              <tr className="bg-stone-900/90 text-stone-300 border-b border-stone-800 font-mono">
                <th className="py-3 px-3 w-12 text-center">No</th>
                <th className="py-3 px-3 w-44">PN Paket</th>
                <th className="py-3 px-3 min-w-[200px]">Nama Paket</th>
                <th className="py-3 px-3 w-28 text-center">Interval</th>
                <th className="py-3 px-3 w-52">Target Jenis / Model &amp; No Unit</th>
                <th className="py-3 px-3 w-24 text-center">Jumlah PN</th>
                <th className="py-3 px-3 w-24 text-center">Total Qty</th>
                <th className="py-3 px-3 w-56 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-800/60">
              {filteredPackageList.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-stone-500">
                    Belum ada Paket RPL Service Periodic yang sesuai filter saat ini.
                  </td>
                </tr>
              ) : (
                filteredPackageList.map((pkg, idx) => {
                  const totalQty = pkg.items.reduce((a, b) => a + (Number(b.qtyNeeded) || 0), 0);
                  const isActive = activePackage?.id === pkg.id;
                  const info = resolvePackageTargetInfo(pkg);
                  return (
                    <tr
                      key={pkg.id}
                      className={`hover:bg-stone-900/50 transition-colors ${
                        isActive ? 'bg-amber-500/5' : ''
                      }`}
                    >
                      <td className="py-3 px-3 text-center font-mono text-stone-400 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-amber-400">
                        {pkg.packagePn}
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-semibold text-stone-100 block">
                          {pkg.packageName}
                        </span>
                        {pkg.notes && (
                          <span className="text-[10px] text-stone-400 block truncate max-w-[260px]">
                            {pkg.notes}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center font-mono text-stone-200">
                        {pkg.serviceInterval}
                      </td>
                      <td className="py-3 px-3 text-stone-300">
                        <span className="font-medium text-stone-200 block">
                          {info.jenis}
                          {info.modelUnit ? (
                            <span className="text-amber-300 font-mono"> · {info.modelUnit}</span>
                          ) : null}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            openUnitRefModal(
                              `Reff Unit — ${pkg.packagePn}`,
                              `${pkg.packageName} · ${info.jenis}${info.modelUnit ? ` (${info.modelUnit})` : ''}`,
                              info.matchingUnits,
                              info.jenis === 'Non Unit'
                            )
                          }
                          className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded border border-stone-700 bg-stone-900 hover:border-amber-500/60 text-[10px] font-mono text-emerald-300 transition-colors"
                        >
                          <Truck className="w-3 h-3 text-amber-400 shrink-0" />
                          <span>
                            {info.jenis === 'Non Unit'
                              ? 'NON-UNIT'
                              : info.matchingUnits.length === 1
                              ? info.matchingUnits[0].cnNew
                              : info.matchingUnits.length > 1
                              ? `${info.matchingUnits.length} Unit`
                              : info.noUnitSummary || 'Semua Unit'}
                          </span>
                        </button>
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums text-stone-200 font-semibold">
                        {pkg.items.length}
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums text-amber-300 font-semibold">
                        {totalQty}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCallPackage(pkg)}
                            className="px-2.5 py-1 text-[11px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 rounded transition-colors whitespace-nowrap"
                          >
                            Panggil
                          </button>
                          {canCreateSpb && (
                            <button
                              type="button"
                              onClick={() => handleOpenCreateSpbFromPackage(pkg, undefined, true)}
                              className="px-2 py-1 text-[11px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30 rounded transition-colors whitespace-nowrap"
                              title="Pilih 1 No Unit dan Buat SPB dari Paket RPL ini"
                            >
                              SPB
                            </button>
                          )}
                          {canPrintPreview && (
                            <button
                              type="button"
                              onClick={() => handlePrintRplPackage(pkg)}
                              className="p-1.5 text-stone-400 hover:text-amber-400 hover:bg-stone-800 rounded transition-colors"
                              title="Print Preview PDF"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canExport && (
                            <button
                              type="button"
                              onClick={() => handleExportRplCsv(pkg)}
                              className="p-1.5 text-stone-400 hover:text-emerald-400 hover:bg-stone-800 rounded transition-colors"
                              title="Ekspor CSV"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => handleOpenEditPackage(pkg)}
                              className="p-1.5 text-stone-400 hover:text-amber-400 hover:bg-stone-800 rounded transition-colors"
                              title="Edit Paket RPL"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() =>
                                setDeletingPkg({
                                  id: pkg.id,
                                  pn: pkg.packagePn,
                                  name: pkg.packageName,
                                })
                              }
                              className="p-1.5 text-stone-400 hover:text-red-400 hover:bg-stone-800 rounded transition-colors"
                              title="Hapus Paket RPL"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Konfirmasi Hapus Paket RPL */}
      {deletingPkg && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-stone-900 border border-stone-800 rounded-xl max-w-sm w-full p-5 shadow-2xl space-y-4 text-center">
            <AlertTriangle className="w-10 h-10 text-red-500 mx-auto" />
            <div>
              <h4 className="text-sm font-bold text-stone-100">Hapus Paket RPL?</h4>
              <p className="text-xs text-stone-400 mt-1">
                Yakin ingin menghapus paket{' '}
                <strong className="font-mono text-amber-400">{deletingPkg.pn}</strong> (
                {deletingPkg.name})?
              </p>
            </div>
            <div className="flex justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingPkg(null)}
                className="px-4 py-2 text-xs text-stone-300 bg-stone-800 hover:bg-stone-700 rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeletePackage}
                className="px-4 py-2 text-xs font-bold bg-red-600 hover:bg-red-500 text-white rounded-lg shadow"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Create SPB (Surat Permintaan Barang) dari Paket RPL */}
      {spbModalState.isOpen && (
        <PermintaanBarangModal
          key={spbModalState.key}
          isOpen={spbModalState.isOpen}
          onClose={() => setSpbModalState((prev) => ({ ...prev, isOpen: false }))}
          noMaintenanceOrder={spbModalState.noMaintenanceOrder}
          noUnit={spbModalState.noUnit}
          namaAlat={spbModalState.namaAlat}
          defaultAlasan={spbModalState.defaultAlasan}
          refLabel="Reff Paket RPL / Service"
          initialItems={spbModalState.items}
          currentUser={currentUser}
          onSubmitPR={handleSubmitSpb}
          onPrintPR={canPrintPreview ? handlePrintSpbDocument : undefined}
        />
      )}

      {/* Modal Print Preview PDF Resmi */}
      <PdfPreviewModal
        isOpen={pdfPreview.isOpen}
        onClose={handleClosePdfPreview}
        title={pdfPreview.title || 'Print Preview Paket RPL'}
        subtitle="PT BATU KALI WELANG AMPUH • RPL & Opsi Interchange Logistik"
        pdfBlobUrl={pdfPreview.blobUrl}
        filename={pdfPreview.filename}
        onDownload={pdfPreview.downloadFn}
      />

      {/* Modal Detail Reff Unit */}
      <UnitRefDetailModal
        isOpen={unitRefModal.isOpen}
        onClose={() => setUnitRefModal((prev) => ({ ...prev, isOpen: false }))}
        title={unitRefModal.title}
        subtitle={unitRefModal.subtitle}
        entries={unitRefModal.entries}
        showStockColumns={false}
      />
    </div>
  );
};
