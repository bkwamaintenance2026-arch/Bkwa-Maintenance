import React, { useState, useMemo, useEffect } from 'react';
import { 
  AssetUnit, 
  ASSET_STATUS_OPTIONS,
  BreakdownRecord, 
  BreakdownPartJasaItem, 
  BreakdownComponentOption, 
  BREAKDOWN_COMPONENT_OPTIONS,
  UserAccount,
  SparePartTransaction,
  ManpowerData
} from '../../types';
import { TimeInput24Hour } from '../common/TimeInput24Hour';
import { 
  Search, 
  Filter, 
  RotateCcw, 
  Calendar, 
  Wrench, 
  Package, 
  Layers, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  User, 
  Eye, 
  FileSpreadsheet, 
  Printer, 
  X, 
  ExternalLink,
  ChevronRight,
  TrendingUp,
  Cpu,
  Truck,
  Hash,
  ArrowRight,
  Trash2,
  FileText,
  Users,
  Save,
  Check,
  MapPin,
  Pencil,
  AlertCircle,
  ArrowUpDown
} from 'lucide-react';
import { 
  getAllSparePartTransactions, 
  isDeveloper, 
  getAllManpower, 
  canUserEditModule,
  canUserDeleteModule,
  canUserExportModule,
  canUserPrintPreviewModule,
  updateBreakdownHistoryEntry,
  deleteBreakdownHistoryEntry
} from '../../utils/storage';
import { 
  resolveReportSignatories, 
  getSavedReportSignatories, 
  saveReportSignatories 
} from '../../utils/reportSignatories';
import { PartRequirementModal } from './PartRequirementModal';
import { 
  exportDetailHistoryToPDF, 
  generateDetailHistoryPDF,
  generateUnitHistorySummaryPDF,
  exportUnitHistorySummaryToPDF
} from '../../utils/pdfGenerator';
import { PdfPreviewModal } from '../common/PdfPreviewModal';
import {
  getLatestBreakdownUpdate,
  calculateWorkingDowntime,
} from '../../utils/breakdownHistoryHelpers';

interface DetailBreakdownHistorySubViewProps {
  units: AssetUnit[];
  breakdowns: BreakdownRecord[];
  currentUser: UserAccount;
  manpowerList?: ManpowerData[];
  onNavigateToUpdate?: (record: BreakdownRecord) => void;
  onDeleteBreakdown?: (id: string) => { success: boolean; message: string };
}

export const DetailBreakdownHistorySubView: React.FC<DetailBreakdownHistorySubViewProps> = ({
  units,
  breakdowns,
  currentUser,
  manpowerList = [],
  onNavigateToUpdate,
  onDeleteBreakdown,
}) => {
  const isDev = isDeveloper(currentUser);
  const canEdit = isDev || canUserEditModule(currentUser, 3);
  const canDelete = isDev || canUserDeleteModule(currentUser, 3);
  const canExport = isDev || canUserExportModule(currentUser, 3);
  const canPrintPreview = isDev || canUserPrintPreviewModule(currentUser, 3);

  // State tampilan: 'CARDS' (Kartu No MO dengan rincian harian) vs 'TABLE' (Tabel ringkas)
  const [viewMode, setViewMode] = useState<'CARDS' | 'TABLE'>('CARDS');

  // Modal Konfirmasi Hapus Breakdown
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<BreakdownRecord | null>(null);

  // Transaksi Spare Part dari Modul 6 (Inventory Management)
  const [sparePartTrxList, setSparePartTrxList] = useState<SparePartTransaction[]>([]);

  // Modal Kebutuhan Spare Part (Popup & Export PDF ke Malang)
  const [selectedBreakdownForPartReq, setSelectedBreakdownForPartReq] = useState<BreakdownRecord | null>(null);
  const [showPartReqModal, setShowPartReqModal] = useState<boolean>(false);

  // Inline Editing Riwayat Update Pekerjaan Harian
  const [editingRowKey, setEditingRowKey] = useState<string | null>(null);
  const [inlineEditForm, setInlineEditForm] = useState<{
    tanggal: string;
    startJob: string;
    finishJob: string;
    detailPekerjaan: string;
    progress: string;
    statusUnit: 'READY' | 'BREAKDOWN' | 'LIMIT OPERASI' | 'PLANNING';
    pic1: string;
    pic2: string;
    pic3: string;
    remark: string;
  }>({
    tanggal: '',
    startJob: '',
    finishJob: '',
    detailPekerjaan: '',
    progress: 'On Progress',
    statusUnit: 'BREAKDOWN',
    pic1: '',
    pic2: '',
    pic3: '',
    remark: '',
  });
  const [inlineSaveLoading, setInlineSaveLoading] = useState<boolean>(false);
  const [actionFeedback, setActionFeedback] = useState<string>('');

  useEffect(() => {
    try {
      const trx = getAllSparePartTransactions();
      setSparePartTrxList(trx);
    } catch (e) {
      console.error('Failed to load spare part transactions', e);
    }
  }, []);

  // Filter States (Default seluruhnya kosong -> daftar wajib kosong sampai minimal satu filter dipilih)
  const [selectedJenis, setSelectedJenis] = useState<string>('');
  const [selectedUnit, setSelectedUnit] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'READY' | 'BREAKDOWN' | 'LIMIT OPERASI' | 'PLANNING'>('ALL');
  const [assetStatusFilter, setAssetStatusFilter] = useState<string>('ALL');
  const [componentFilter, setComponentFilter] = useState<string>('');
  const [searchKeyword, setSearchKeyword] = useState<string>('');

  // Quick Sort & Filter khusus pada header "Daftar Riwayat Breakdown & Spare Part Terpasang"
  const [listSortBy, setListSortBy] = useState<
    | 'DATE_DESC'
    | 'DATE_ASC'
    | 'MO_DESC'
    | 'MO_ASC'
    | 'UNIT_ASC'
    | 'UNIT_DESC'
    | 'STATUS_ASC'
    | 'COMPONENT_ASC'
    | 'PARTS_DESC'
    | 'PARTS_ASC'
  >('DATE_DESC');
  const [listQuickSearch, setListQuickSearch] = useState<string>('');
  const [listQuickStatus, setListQuickStatus] = useState<'ALL' | 'READY' | 'BREAKDOWN' | 'LIMIT OPERASI' | 'PLANNING'>('ALL');
  const [listQuickPartFilter, setListQuickPartFilter] = useState<'ALL' | 'WITH_PARTS' | 'WITHOUT_PARTS'>('ALL');

  const hasQuickListFilter = Boolean(
    listQuickSearch.trim() || listQuickStatus !== 'ALL' || listQuickPartFilter !== 'ALL'
  );

  const handleResetQuickListFilters = () => {
    setListQuickSearch('');
    setListQuickStatus('ALL');
    setListQuickPartFilter('ALL');
    setListSortBy('DATE_DESC');
  };

  // Modal State
  const [activeModalRecord, setActiveModalRecord] = useState<BreakdownRecord | null>(null);
  const [activeModalTab, setActiveModalTab] = useState<'PARTS' | 'PROBLEM' | 'TIMELINE' | 'WAREHOUSE'>('PARTS');

  // Reset Filters
  const handleResetFilters = () => {
    setSelectedJenis('');
    setSelectedUnit('');
    setStartDate('');
    setEndDate('');
    setStatusFilter('ALL');
    setAssetStatusFilter('ALL');
    setComponentFilter('');
    setSearchKeyword('');
    setListQuickSearch('');
    setListQuickStatus('ALL');
    setListQuickPartFilter('ALL');
    setListSortBy('DATE_DESC');
  };

  // Quick Date Setters
  const setQuickDate = (period: 'THIS_MONTH' | 'LAST_3_MONTHS' | 'THIS_YEAR' | 'ALL') => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const todayStr = `${yyyy}-${mm}-${dd}`;

    if (period === 'ALL') {
      setStartDate('');
      setEndDate('');
    } else if (period === 'THIS_MONTH') {
      setStartDate(`${yyyy}-${mm}-01`);
      setEndDate(todayStr);
    } else if (period === 'LAST_3_MONTHS') {
      const past = new Date();
      past.setMonth(past.getMonth() - 3);
      const pastYyyy = past.getFullYear();
      const pastMm = String(past.getMonth() + 1).padStart(2, '0');
      setStartDate(`${pastYyyy}-${pastMm}-01`);
      setEndDate(todayStr);
    } else if (period === 'THIS_YEAR') {
      setStartDate(`${yyyy}-01-01`);
      setEndDate(todayStr);
    }
  };

  // Helper untuk mengekstrak seluruh part & jasa yang pernah diganti pada suatu BreakdownRecord
  const extractAllPartsFromRecord = (b: BreakdownRecord): BreakdownPartJasaItem[] => {
    const list: BreakdownPartJasaItem[] = [];
    const seen = new Set<string>();

    const addItems = (items?: BreakdownPartJasaItem[]) => {
      if (!items || !Array.isArray(items)) return;
      items.forEach((item) => {
        const key = `${item.jenis}-${(item.partNumber || '').trim().toLowerCase()}-${(item.namaPart || '').trim().toLowerCase()}`;
        if (!seen.has(key)) {
          seen.add(key);
          list.push(item);
        }
      });
    };

    // 1. Dari record level teratas
    addItems(b.partsJasa);

    // 2. Dari riwayat update harian jika ada
    if (b.riwayatUpdate && Array.isArray(b.riwayatUpdate)) {
      b.riwayatUpdate.forEach((entry) => {
        addItems(entry.partsJasa);
      });
    }

    return list;
  };

  // Helper untuk mencari transaksi gudang Modul 6 yang mereferensikan record breakdown ini
  const findWarehouseTransactionsForRecord = (b: BreakdownRecord) => {
    const mo = (b.noMaintenanceOrder || b.noNotifikasi || '').trim().toLowerCase();
    const unitNo = (b.noUnit || '').trim().toLowerCase();

    return sparePartTrxList.filter((trx) => {
      const trxMo = (trx.noMaintenanceOrder || '').trim().toLowerCase();
      const trxUnit = (trx.noUnit || '').trim().toLowerCase();
      return (mo && trxMo === mo) || (unitNo && trxUnit === unitNo && trxMo === mo);
    });
  };

  // Normalisasi status aset dari Modul 1 (Registrasi Aset)
  const normalizeAssetStatus = (raw?: string): string => {
    const clean = (raw || '').trim();
    if (!clean) return '';
    const lower = clean.toLowerCase();
    if (lower === 'operasi etika 05') return 'Operasi Etika 05';
    if (lower === 'operasi etika 09') return 'Operasi Etika 09';
    if (lower === 'breakdown') return 'Breakdown';
    if (lower === 'stanby' || lower === 'standby') return 'Stanby';
    return clean;
  };

  // Peta Jenis Unit & Status Aset (Modul 1) agar pencocokan History Breakdown akurat
  const unitJenisByCnMap = useMemo(() => {
    const map = new Map<string, string>();
    units.forEach((u) => {
      const jenisVal = (u.jenis || '').trim();
      if (!jenisVal) return;
      if (u.cnNew) map.set(u.cnNew.toLowerCase().trim(), jenisVal);
      if (u.namaAlat) map.set(u.namaAlat.toLowerCase().trim(), jenisVal);
    });
    return map;
  }, [units]);

  const unitAssetStatusByCnMap = useMemo(() => {
    const map = new Map<string, string>();
    units.forEach((u) => {
      const rawStatus = u.statusOperasional || (u as any).status || '';
      const normalized = normalizeAssetStatus(rawStatus);
      if (!normalized) return;
      if (u.cnNew) map.set(u.cnNew.toLowerCase().trim(), normalized);
      if (u.namaAlat) map.set(u.namaAlat.toLowerCase().trim(), normalized);
    });
    return map;
  }, [units]);

  // Opsi Status Aset dari Modul 1 (plus status lain yang mungkin ada pada data unit)
  const assetStatusOptions = useMemo(() => {
    const set = new Set<string>(ASSET_STATUS_OPTIONS);
    units.forEach((u) => {
      const normalized = normalizeAssetStatus(u.statusOperasional || (u as any).status || '');
      if (normalized) set.add(normalized);
    });
    return Array.from(set);
  }, [units]);

  // Daftar opsi Jenis Unit unik
  const jenisOptions = useMemo(() => {
    const set = new Set<string>();
    units.forEach((u) => {
      if (u.jenis && u.jenis.trim()) set.add(u.jenis.trim());
    });
    breakdowns.forEach((b) => {
      if (b.jenis && b.jenis.trim()) set.add(b.jenis.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [units, breakdowns]);

  // Opsi No Unit mengikuti Jenis Unit & Status Aset (Modul 1) yang dipilih
  const filteredUnitOptions = useMemo(() => {
    return units.filter((u) => {
      if (selectedJenis) {
        const targetJenis = selectedJenis.toLowerCase().trim();
        if ((u.jenis || '').toLowerCase().trim() !== targetJenis) return false;
      }
      if (assetStatusFilter !== 'ALL') {
        const unitStatus = normalizeAssetStatus(u.statusOperasional || (u as any).status || '');
        if (unitStatus !== assetStatusFilter) return false;
      }
      return true;
    });
  }, [units, selectedJenis, assetStatusFilter]);

  const handleJenisChange = (newJenis: string) => {
    setSelectedJenis(newJenis);
    if (newJenis && selectedUnit) {
      const targetJenis = newJenis.toLowerCase().trim();
      const stillValid = units.some((u) => {
        const matchUnit =
          (u.cnNew || '').toLowerCase().trim() === selectedUnit.toLowerCase().trim() ||
          (u.namaAlat || '').toLowerCase().trim() === selectedUnit.toLowerCase().trim();
        return matchUnit && (u.jenis || '').toLowerCase().trim() === targetJenis;
      });
      if (!stillValid) {
        setSelectedUnit('');
      }
    }
  };

  const handleAssetStatusChange = (newStatus: string) => {
    setAssetStatusFilter(newStatus);
    if (newStatus !== 'ALL' && selectedUnit) {
      const stillValid = units.some((u) => {
        const matchUnit =
          (u.cnNew || '').toLowerCase().trim() === selectedUnit.toLowerCase().trim() ||
          (u.namaAlat || '').toLowerCase().trim() === selectedUnit.toLowerCase().trim();
        const unitStatus = normalizeAssetStatus(u.statusOperasional || (u as any).status || '');
        return matchUnit && unitStatus === newStatus;
      });
      if (!stillValid) {
        setSelectedUnit('');
      }
    }
  };

  // Mode Filter-First: Wajib memilih minimal satu filter sebelum memuat daftar riwayat
  const hasActiveFilter = useMemo(() => {
    return Boolean(
      selectedJenis ||
        selectedUnit ||
        startDate ||
        endDate ||
        componentFilter ||
        searchKeyword.trim() ||
        statusFilter !== 'ALL' ||
        assetStatusFilter !== 'ALL'
    );
  }, [selectedJenis, selectedUnit, startDate, endDate, componentFilter, searchKeyword, statusFilter, assetStatusFilter]);

  // Filtered Breakdowns (Kosong secara default sampai minimal satu filter dipilih)
  const filteredBreakdowns = useMemo(() => {
    if (!hasActiveFilter) {
      return [];
    }

    return breakdowns.filter((b) => {
      // 1. Filter Jenis Unit
      if (selectedJenis) {
        const recordJenis =
          (b.jenis || '').trim() ||
          unitJenisByCnMap.get((b.noUnit || '').toLowerCase().trim()) ||
          unitJenisByCnMap.get((b.namaAlat || '').toLowerCase().trim()) ||
          '';
        if (recordJenis.toLowerCase().trim() !== selectedJenis.toLowerCase().trim()) {
          return false;
        }
      }

      // 2. Filter Unit
      if (selectedUnit) {
        const matchUnit =
          b.noUnit.toLowerCase().trim() === selectedUnit.toLowerCase().trim() ||
          (b.namaAlat && b.namaAlat.toLowerCase().trim() === selectedUnit.toLowerCase().trim());
        if (!matchUnit) return false;
      }

      // 3. Filter Status Unit (Breakdown/Ready/Limit/Planning)
      if (statusFilter !== 'ALL') {
        const currentStatus = (b.statusUnit || 'BREAKDOWN').toUpperCase().trim();
        if (currentStatus !== statusFilter) return false;
      }

      // 3b. Filter Status Aset dari Modul 1 (Registrasi Aset)
      if (assetStatusFilter !== 'ALL') {
        const unitAssetStatus =
          unitAssetStatusByCnMap.get((b.noUnit || '').toLowerCase().trim()) ||
          unitAssetStatusByCnMap.get((b.namaAlat || '').toLowerCase().trim()) ||
          '';
        if (unitAssetStatus !== assetStatusFilter) return false;
      }

      // 4. Filter Komponen
      if (componentFilter) {
        if ((b.component || '').toLowerCase() !== componentFilter.toLowerCase()) return false;
      }

      // 5. Filter Rentang Tanggal
      const bDate = b.tanggal || b.startJob || '';
      if ((startDate || endDate) && !bDate) return false;
      if (startDate && bDate < startDate) return false;
      if (endDate && bDate > endDate) return false;

      // 6. Filter Search Keyword
      if (searchKeyword.trim()) {
        const kw = searchKeyword.toLowerCase().trim();
        const mo = (b.noMaintenanceOrder || b.noNotifikasi || '').toLowerCase();
        const unit = (b.noUnit || '').toLowerCase();
        const alat = (b.namaAlat || b.noLama || '').toLowerCase();
        const jenis = (b.jenis || '').toLowerCase();
        const problem = (b.detailProblem || '').toLowerCase();
        const kerusakan = (b.detailKerusakan || '').toLowerCase();
        const comp = (b.component || '').toLowerCase();
        const pic = `${b.pelapor || ''} ${b.pic1 || ''} ${b.pic2 || ''} ${b.pic3 || ''}`.toLowerCase();

        // Cek juga di nama part / part number
        const parts = extractAllPartsFromRecord(b);
        const matchParts = parts.some(
          (p) =>
            (p.namaPart || '').toLowerCase().includes(kw) ||
            (p.partNumber || '').toLowerCase().includes(kw)
        );

        const matchDirect =
          mo.includes(kw) ||
          unit.includes(kw) ||
          alat.includes(kw) ||
          jenis.includes(kw) ||
          problem.includes(kw) ||
          kerusakan.includes(kw) ||
          comp.includes(kw) ||
          pic.includes(kw);

        if (!matchDirect && !matchParts) return false;
      }

      return true;
    });
  }, [
    hasActiveFilter,
    breakdowns,
    selectedJenis,
    unitJenisByCnMap,
    unitAssetStatusByCnMap,
    selectedUnit,
    statusFilter,
    assetStatusFilter,
    componentFilter,
    startDate,
    endDate,
    searchKeyword,
  ]);

  // Hasil akhir daftar riwayat setelah Quick Filter & Sort By pada Header Daftar
  const displayedBreakdowns = useMemo(() => {
    let list = filteredBreakdowns;

    if (listQuickStatus !== 'ALL') {
      list = list.filter((b) => (b.statusUnit || 'BREAKDOWN').toUpperCase().trim() === listQuickStatus);
    }

    if (listQuickPartFilter !== 'ALL') {
      list = list.filter((b) => {
        const partsCount = extractAllPartsFromRecord(b).length;
        return listQuickPartFilter === 'WITH_PARTS' ? partsCount > 0 : partsCount === 0;
      });
    }

    if (listQuickSearch.trim()) {
      const q = listQuickSearch.toLowerCase().trim();
      list = list.filter((b) => {
        const mo = (b.noMaintenanceOrder || b.noNotifikasi || '').toLowerCase();
        const unit = (b.noUnit || '').toLowerCase();
        const alat = (b.namaAlat || b.noLama || '').toLowerCase();
        const jenis = (b.jenis || '').toLowerCase();
        const comp = (b.component || '').toLowerCase();
        const problem = (b.detailProblem || '').toLowerCase();
        const kerusakan = (b.detailKerusakan || '').toLowerCase();
        const pic = `${b.pelapor || ''} ${b.pic1 || ''} ${b.pic2 || ''} ${b.pic3 || ''}`.toLowerCase();
        const directMatch =
          mo.includes(q) ||
          unit.includes(q) ||
          alat.includes(q) ||
          jenis.includes(q) ||
          comp.includes(q) ||
          problem.includes(q) ||
          kerusakan.includes(q) ||
          pic.includes(q);
        if (directMatch) return true;
        const parts = extractAllPartsFromRecord(b);
        return parts.some(
          (p) =>
            (p.namaPart || '').toLowerCase().includes(q) ||
            (p.partNumber || '').toLowerCase().includes(q)
        );
      });
    }

    const sorted = [...list].sort((a, b) => {
      const getDateKey = (r: BreakdownRecord) => `${r.tanggal || r.startJob || ''} ${r.jamStart || r.jamBreakdown || ''}`.trim();
      const getMoKey = (r: BreakdownRecord) => (r.noMaintenanceOrder || r.noNotifikasi || '').toString().trim();
      const getUnitKey = (r: BreakdownRecord) => `${r.noUnit || ''} ${r.namaAlat || ''}`.trim();
      const getStatusKey = (r: BreakdownRecord) => (r.statusUnit || 'BREAKDOWN').toUpperCase().trim();
      const getCompKey = (r: BreakdownRecord) => (r.component || '').toLowerCase().trim();

      switch (listSortBy) {
        case 'DATE_ASC':
          return getDateKey(a).localeCompare(getDateKey(b), 'id');
        case 'DATE_DESC':
          return getDateKey(b).localeCompare(getDateKey(a), 'id');
        case 'MO_ASC':
          return getMoKey(a).localeCompare(getMoKey(b), 'id', { numeric: true });
        case 'MO_DESC':
          return getMoKey(b).localeCompare(getMoKey(a), 'id', { numeric: true });
        case 'UNIT_ASC':
          return getUnitKey(a).localeCompare(getUnitKey(b), 'id', { numeric: true });
        case 'UNIT_DESC':
          return getUnitKey(b).localeCompare(getUnitKey(a), 'id', { numeric: true });
        case 'STATUS_ASC':
          return getStatusKey(a).localeCompare(getStatusKey(b), 'id');
        case 'COMPONENT_ASC':
          return getCompKey(a).localeCompare(getCompKey(b), 'id');
        case 'PARTS_DESC':
          return extractAllPartsFromRecord(b).length - extractAllPartsFromRecord(a).length;
        case 'PARTS_ASC':
          return extractAllPartsFromRecord(a).length - extractAllPartsFromRecord(b).length;
        default:
          return 0;
      }
    });

    return sorted;
  }, [filteredBreakdowns, listQuickSearch, listQuickStatus, listQuickPartFilter, listSortBy]);

  // Statistik Agregasi untuk Data yang Terfilter
  const stats = useMemo(() => {
    const totalRecords = filteredBreakdowns.length;
    const readyCount = filteredBreakdowns.filter(
      (b) => (b.statusUnit || '').toUpperCase().trim() === 'READY'
    ).length;
    const activeCount = filteredBreakdowns.filter((b) => {
      const st = (b.statusUnit || 'BREAKDOWN').toUpperCase().trim();
      return st !== 'READY' && st !== 'PLANNING';
    }).length;

    // Total part terpasang
    let totalPartsReplaced = 0;
    const partFrequencyMap: Record<string, { nama: string; pn: string; count: number; satuan: string }> = {};

    filteredBreakdowns.forEach((b) => {
      const parts = extractAllPartsFromRecord(b);
      parts.forEach((p) => {
        const qtyNum = Number(p.qty) || 1;
        totalPartsReplaced += qtyNum;
        const key = (p.namaPart || p.partNumber || 'Part').trim().toUpperCase();
        if (!partFrequencyMap[key]) {
          partFrequencyMap[key] = {
            nama: p.namaPart || '-',
            pn: p.partNumber || '-',
            count: 0,
            satuan: p.satuan || 'Pcs',
          };
        }
        partFrequencyMap[key].count += qtyNum;
      });
    });

    const topParts = Object.values(partFrequencyMap)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      totalRecords,
      readyCount,
      activeCount,
      totalPartsReplaced,
      topParts,
    };
  }, [filteredBreakdowns]);

  // Ekspor ke CSV
  const handleExportCSV = () => {
    if (displayedBreakdowns.length === 0) return;

    const headers = [
      'No. Maintenance Order',
      'No. Unit (CN New)',
      'Nama Alat',
      'Jenis Alat',
      'Status Aset (Modul 1)',
      'Tanggal Breakdown',
      'Start Job',
      'Komponen',
      'Problem Awal',
      'Detail Pekerjaan Terkini',
      'Status Unit',
      'Progress',
      'PIC Teknisi',
      'Part & Jasa Diganti',
    ];

    const rows = displayedBreakdowns.map((b) => {
      const parts = extractAllPartsFromRecord(b);
      const partsStr = parts.length > 0
        ? parts.map((p) => `[${p.jenis}] ${p.namaPart} (PN: ${p.partNumber || '-'}) ${p.qty} ${p.satuan}`).join('; ')
        : 'Tidak ada part/jasa tercatat';

      const pics = [b.pic1, b.pic2, b.pic3].filter(Boolean).join(', ') || b.pelapor || '-';
      const unitAssetStatus =
        unitAssetStatusByCnMap.get((b.noUnit || '').toLowerCase().trim()) ||
        unitAssetStatusByCnMap.get((b.namaAlat || '').toLowerCase().trim()) ||
        '-';

      return [
        `"${b.noMaintenanceOrder || b.noNotifikasi || '-'}"`,
        `"${b.noUnit || '-'}"`,
        `"${b.namaAlat || b.noLama || '-'}"`,
        `"${b.jenis || '-'}"`,
        `"${unitAssetStatus}"`,
        `"${b.tanggal || '-'}"`,
        `"${b.startJob || '-'}"`,
        `"${b.component || '-'}"`,
        `"${(b.detailProblem || '').replace(/"/g, '""')}"`,
        `"${(b.detailKerusakan || '').replace(/"/g, '""')}"`,
        `"${b.statusUnit || 'BREAKDOWN'}"`,
        `"${b.progress || 'On Progress'}"`,
        `"${pics}"`,
        `"${partsStr.replace(/"/g, '""')}"`,
      ];
    });

    const csvContent = '\uFEFF' + [
      `"PT BATU KALI WELANG AMPUH - LAPORAN DETAIL RIWAYAT BREAKDOWN"`,
      `"Unit: ${selectedUnit || 'Semua Unit'} | Status Aset: ${assetStatusFilter === 'ALL' ? 'Semua' : assetStatusFilter} | Tanggal Cetak: ${new Date().toLocaleDateString('id-ID')} | Total Kasus: ${displayedBreakdowns.length}"`,
      '',
      headers.join(','), 
      ...rows.map((e) => e.join(','))
    ].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Riwayat_Detail_Breakdown_PT_BATU_KALI_WELANG_AMPUH_${selectedUnit || 'Semua_Unit'}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Cetak Riwayat Modal
  const handlePrintModal = () => {
    window.print();
  };

  // Penandatangan Dokumen Resmi (3 Pihak Seragam)
  const manpowerData = useMemo(() => {
    if (manpowerList && manpowerList.length > 0) return manpowerList;
    try {
      return getAllManpower();
    } catch {
      return [];
    }
  }, [manpowerList]);

  const resolvedSig = useMemo(() => {
    return resolveReportSignatories(manpowerData, currentUser);
  }, [manpowerData, currentUser]);

  const administrasiCandidates = useMemo(() => {
    return manpowerData.filter((m) => {
      const j = (m.jabatan || '').toUpperCase().trim();
      return j === 'ADMINISTRASI' || j.includes('ADMIN');
    });
  }, [manpowerData]);

  const kabagCandidates = useMemo(() => {
    return manpowerData.filter((m) => {
      const j = (m.jabatan || '').toUpperCase().trim();
      const n = (m.nama || '').toLowerCase().trim();
      return (
        n.includes('dodik') ||
        n.includes('mariyadi') ||
        j === 'KABAG WORKSHOP' ||
        j.includes('KABAG') ||
        j.includes('KEPALA BAGIAN') ||
        j.includes('HEAD WORKSHOP') ||
        j.includes('KEPALA BENGKEL')
      );
    });
  }, [manpowerData]);

  const savedConfig = useMemo(() => getSavedReportSignatories(), []);

  const [signatories, setSignatories] = useState({
    pembuatName: savedConfig?.pembuatName || resolvedSig.pembuatName,
    pembuatJabatan: savedConfig?.pembuatJabatan || resolvedSig.pembuatJabatan || 'Administrasi',
    diperiksaName: savedConfig?.diperiksaName || resolvedSig.diperiksaName,
    diperiksaJabatan: savedConfig?.diperiksaJabatan || resolvedSig.diperiksaJabatan || 'Administrasi',
    disetujuiName: savedConfig?.disetujuiName || resolvedSig.disetujuiName || 'Dodik Mariyadi',
    disetujuiJabatan: savedConfig?.disetujuiJabatan || resolvedSig.disetujuiJabatan || 'Kabag Workshop',
    diketahuiName: savedConfig?.disetujuiName || resolvedSig.disetujuiName || 'Dodik Mariyadi',
    diketahuiJabatan: savedConfig?.disetujuiJabatan || resolvedSig.disetujuiJabatan || 'Kabag Workshop',
  });

  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string>('');

  const handleSaveSignatories = () => {
    saveReportSignatories({
      pembuatName: signatories.pembuatName,
      pembuatJabatan: signatories.pembuatJabatan,
      diperiksaName: signatories.diperiksaName,
      diperiksaJabatan: signatories.diperiksaJabatan,
      disetujuiName: signatories.disetujuiName || signatories.diketahuiName,
      disetujuiJabatan: signatories.disetujuiJabatan || signatories.diketahuiJabatan,
    });
    setSaveSuccessMsg('Pengesahan Disimpan!');
    setTimeout(() => {
      setSaveSuccessMsg('');
    }, 3500);
  };

  // Sinkronisasi HANYA jika belum ada input (jangan timpa pilihan user)
  useEffect(() => {
    setSignatories((prev) => {
      if (prev.pembuatName && prev.diperiksaName) {
        return prev;
      }
      const saved = getSavedReportSignatories();
      return {
        pembuatName: prev.pembuatName || saved?.pembuatName || resolvedSig.pembuatName,
        pembuatJabatan: prev.pembuatJabatan || saved?.pembuatJabatan || resolvedSig.pembuatJabatan || 'Administrasi',
        diperiksaName: prev.diperiksaName || saved?.diperiksaName || resolvedSig.diperiksaName,
        diperiksaJabatan: prev.diperiksaJabatan || saved?.diperiksaJabatan || resolvedSig.diperiksaJabatan || 'Administrasi',
        disetujuiName: prev.disetujuiName || saved?.disetujuiName || resolvedSig.disetujuiName || 'Dodik Mariyadi',
        disetujuiJabatan: prev.disetujuiJabatan || saved?.disetujuiJabatan || resolvedSig.disetujuiJabatan || 'Kabag Workshop',
        diketahuiName: prev.disetujuiName || saved?.disetujuiName || resolvedSig.disetujuiName || 'Dodik Mariyadi',
        diketahuiJabatan: prev.disetujuiJabatan || saved?.disetujuiJabatan || resolvedSig.disetujuiJabatan || 'Kabag Workshop',
      };
    });
  }, [resolvedSig]);

  // Helper normalisasi nomor unit agar pencocokan selalu eksak (cegah unit lain ikut tercetak)
  const normalizeUnitCode = (value?: string | null): string =>
    String(value || '')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, ' ');

  // Ringkasan filter & urutan aktif untuk ditampilkan di header PDF
  const buildActiveFilterSummary = (): string => {
    const parts: string[] = [];
    if (startDate && endDate) {
      parts.push(`Tgl ${startDate} s/d ${endDate}`);
    } else if (startDate) {
      parts.push(`Mulai Tgl ${startDate}`);
    } else if (endDate) {
      parts.push(`Sampai Tgl ${endDate}`);
    }
    if (selectedJenis) parts.push(`Jenis: ${selectedJenis}`);
    if (selectedUnit) parts.push(`Unit: ${selectedUnit}`);
    if (assetStatusFilter !== 'ALL') parts.push(`Status Aset M1: ${assetStatusFilter}`);
    if (statusFilter !== 'ALL') parts.push(`Status BD: ${statusFilter}`);
    if (componentFilter) parts.push(`Komponen: ${componentFilter}`);
    if (searchKeyword.trim()) parts.push(`Cari: "${searchKeyword.trim()}"`);
    if (listQuickSearch.trim()) parts.push(`Cari Cepat: "${listQuickSearch.trim()}"`);
    if (listQuickStatus !== 'ALL') parts.push(`Status Cepat: ${listQuickStatus}`);
    if (listQuickPartFilter === 'WITH_PARTS') parts.push('Hanya Dengan Part');
    if (listQuickPartFilter === 'WITHOUT_PARTS') parts.push('Tanpa Part');

    const sortLabelMap: Record<typeof listSortBy, string> = {
      DATE_DESC: 'Terbaru',
      DATE_ASC: 'Terlama',
      MO_DESC: 'No MO Z-A',
      MO_ASC: 'No MO A-Z',
      UNIT_ASC: 'Unit A-Z',
      UNIT_DESC: 'Unit Z-A',
      STATUS_ASC: 'Status A-Z',
      COMPONENT_ASC: 'Komponen A-Z',
      PARTS_DESC: 'Part Terbanyak',
      PARTS_ASC: 'Part Tersedikit',
    };
    parts.push(`Urutan: ${sortLabelMap[listSortBy] || 'Terbaru'}`);
    return parts.join(' • ');
  };

  // State untuk Pratinjau Dokumen PDF Resmi
  const [showPdfPreview, setShowPdfPreview] = useState<boolean>(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [previewFilename, setPreviewFilename] = useState<string>('');
  const [previewTitle, setPreviewTitle] = useState<string>('');
  const [previewSubtitle, setPreviewSubtitle] = useState<string>('');
  const [previewDownloadFn, setPreviewDownloadFn] = useState<(() => void) | null>(null);

  // Helper membuka modal pratinjau sekaligus membersihkan blob URL sebelumnya
  const openPdfPreview = (
    result: { blobUrl: string; filename: string; download: () => void },
    title: string,
    subtitle: string
  ) => {
    setPreviewPdfUrl((prev) => {
      if (prev && prev !== result.blobUrl) {
        try { URL.revokeObjectURL(prev); } catch { /* ignore */ }
      }
      return result.blobUrl;
    });
    setPreviewFilename(result.filename);
    setPreviewTitle(title);
    setPreviewSubtitle(subtitle);
    setPreviewDownloadFn(() => result.download);
    setShowPdfPreview(true);
  };

  const closePdfPreview = () => {
    setShowPdfPreview(false);
    setPreviewPdfUrl((prev) => {
      if (prev) {
        try { URL.revokeObjectURL(prev); } catch { /* ignore */ }
      }
      return null;
    });
    setPreviewDownloadFn(null);
  };

  // Handler Pratinjau PDF Sebelum Download / Print (mengikuti mode tampilan & hasil sort/filter aktif)
  const handlePreviewPDF = () => {
    if (!canPrintPreview || displayedBreakdowns.length === 0) return;
    const modeLabel = viewMode === 'TABLE' ? 'Tabel Ringkas' : 'Kartu No MO';
    const filterSummary = buildActiveFilterSummary();
    try {
      const result = generateDetailHistoryPDF(
        displayedBreakdowns,
        selectedUnit,
        currentUser,
        signatories,
        viewMode,
        filterSummary
      );
      const uniqueUnits = Array.from(
        new Set(displayedBreakdowns.map((b) => normalizeUnitCode(b.noUnit)).filter(Boolean))
      );
      const scopeUnit = selectedUnit
        ? `Unit ${selectedUnit.toUpperCase()}`
        : uniqueUnits.length === 1
          ? `Unit ${uniqueUnits[0]}`
          : 'Semua Unit Terfilter';
      openPdfPreview(
        result,
        `PRATINJAU PDF — ${modeLabel.toUpperCase()} (${scopeUnit})`,
        `PT BATU KALI WELANG AMPUH • ${scopeUnit} • ${displayedBreakdowns.length} MO • Mode: ${modeLabel}`
      );
    } catch (e) {
      console.error('Error generating Detail Breakdown PDF preview', e);
      if (canExport) handleExportPDF();
    }
  };

  // Handler Pratinjau PDF Khusus 1 No MO Saja (selalu format detail Kartu No MO)
  const handlePreviewSingleMO = (b: BreakdownRecord) => {
    if (!canPrintPreview) return;
    const moNum = b.noMaintenanceOrder || b.noNotifikasi || '-';
    try {
      const result = generateDetailHistoryPDF(
        [b],
        b.noUnit,
        currentUser,
        signatories,
        'CARDS',
        `Cetak Khusus 1 No. MO: ${moNum}`
      );
      openPdfPreview(
        result,
        `PRATINJAU PDF — MO ${moNum} (UNIT ${b.noUnit || '-'})`,
        `PT BATU KALI WELANG AMPUH • Unit ${b.noUnit || '-'} • Format: Detail Kartu No MO`
      );
    } catch (e) {
      console.error('Error generating single MO PDF preview', e);
    }
  };

  // Handler Pratinjau Dokumen Riwayat Unit (HANYA data sesuai Filter & Sort aktif + ikuti mode View)
  const handlePreviewUnitHistory = (targetUnitNo: string) => {
    if (!canPrintPreview) return;
    const normalizedTarget = normalizeUnitCode(targetUnitNo);
    if (!normalizedTarget) {
      alert('Silakan pilih nomor unit terlebih dahulu.');
      return;
    }

    const exactUnitRows = displayedBreakdowns.filter(
      (b) => normalizeUnitCode(b.noUnit) === normalizedTarget
    );

    if (exactUnitRows.length === 0) {
      alert(`Tidak ada riwayat unit ${targetUnitNo} yang sesuai dengan filter aktif saat ini.`);
      return;
    }

    const modeLabel = viewMode === 'TABLE' ? 'Tabel Ringkas' : 'Kartu No MO';
    const filterSummary = buildActiveFilterSummary();

    try {
      const result = generateUnitHistorySummaryPDF(
        exactUnitRows,
        targetUnitNo,
        currentUser,
        signatories,
        viewMode,
        filterSummary
      );
      openPdfPreview(
        result,
        `PRATINJAU PDF — UNIT ${targetUnitNo.toUpperCase()} (${modeLabel.toUpperCase()})`,
        `PT BATU KALI WELANG AMPUH • Unit ${targetUnitNo.toUpperCase()} • ${exactUnitRows.length} MO (Sesuai Filter Aktif) • Mode: ${modeLabel}`
      );
    } catch (e) {
      console.error('Error generating Unit History PDF preview', e);
      if (canExport) {
        exportUnitHistorySummaryToPDF(
          exactUnitRows,
          targetUnitNo,
          currentUser,
          signatories,
          viewMode,
          filterSummary
        );
      }
    }
  };

  // Handler Inline Edit Riwayat Harian
  const handleStartInlineEdit = (b: BreakdownRecord, u: any, uIdx: number) => {
    if (!canEdit) return;
    setEditingRowKey(`${b.id}_${uIdx}`);
    setInlineEditForm({
      tanggal: u.tanggal || b.tanggal || new Date().toISOString().split('T')[0],
      startJob: u.startJob || '',
      finishJob: u.finishJob || '',
      detailPekerjaan: u.detailPekerjaan || u.detailKerusakan || '',
      progress: u.progress || 'On Progress',
      statusUnit: (u.statusUnit || 'BREAKDOWN') as 'READY' | 'BREAKDOWN' | 'LIMIT OPERASI' | 'PLANNING',
      pic1: u.pic1 || '',
      pic2: u.pic2 || '',
      pic3: u.pic3 || '',
      remark: u.remark || '',
    });
  };

  const handleCancelInlineEdit = () => {
    setEditingRowKey(null);
  };

  const handleSaveInlineEdit = async (b: BreakdownRecord, uIdx: number) => {
    setInlineSaveLoading(true);
    try {
      const res = await updateBreakdownHistoryEntry(b.id, uIdx, {
        tanggal: inlineEditForm.tanggal,
        startJob: inlineEditForm.startJob,
        finishJob: inlineEditForm.finishJob,
        detailPekerjaan: inlineEditForm.detailPekerjaan,
        progress: inlineEditForm.progress,
        statusUnit: inlineEditForm.statusUnit,
        pic1: inlineEditForm.pic1,
        pic2: inlineEditForm.pic2,
        pic3: inlineEditForm.pic3,
        remark: inlineEditForm.remark,
      });
      if (res.success) {
        setEditingRowKey(null);
        setActionFeedback('Riwayat perbaikan berhasil diperbarui!');
        setTimeout(() => setActionFeedback(''), 3500);
        window.dispatchEvent(new Event('storage'));
        window.dispatchEvent(new CustomEvent('bkwa_breakdown_updated', { detail: { id: b.id } }));
      } else {
        alert(`Gagal menyimpan perubahan: ${res.message}`);
      }
    } catch (err: any) {
      console.error('Error saving inline update:', err);
      alert('Terjadi kesalahan saat menyimpan perubahan riwayat.');
    } finally {
      setInlineSaveLoading(false);
    }
  };

  const handleDeleteHistoryRow = async (b: BreakdownRecord, uIdx: number) => {
    if (!confirm(`Hapus baris riwayat perbaikan nomor ${uIdx + 1} untuk MO ${b.noMaintenanceOrder || b.noNotifikasi}?`)) {
      return;
    }
    const res = await deleteBreakdownHistoryEntry(b.id, uIdx);
    if (res.success) {
      setActionFeedback('Baris riwayat berhasil dihapus.');
      setTimeout(() => setActionFeedback(''), 3500);
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('bkwa_breakdown_updated', { detail: { id: b.id } }));
    } else {
      alert(res.message);
    }
  };

  // Ekspor ke PDF (mengikuti mode tampilan aktif & hasil filter/sort aktif)
  const handleExportPDF = () => {
    if (displayedBreakdowns.length === 0) return;
    try {
      exportDetailHistoryToPDF(
        displayedBreakdowns,
        selectedUnit,
        currentUser,
        signatories,
        viewMode,
        buildActiveFilterSummary()
      );
    } catch (e) {
      console.error('Error generating Detail Breakdown PDF with jsPDF', e);
      alert('Gagal membuat file PDF. Silakan coba kembali.');
    }
  };

  return (
    <div className="space-y-6">
      {/* HEADER SUB MODUL 4 */}
      <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-5 sm:p-6 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0 shadow-lg shadow-amber-500/10">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 uppercase">
                  Sub Modul 4
                </span>
                <h2 className="text-base sm:text-lg font-black text-stone-100 font-mono tracking-wide uppercase">
                  Riwayat &amp; Detail Breakdown Unit
                </h2>
              </div>
              <p className="text-xs text-stone-400 mt-1">
                Pencarian historis kerusakan unit terdahulu, filter tanggal &amp; unit, referensi Maintenance Order (MO), serta rincian spare part yang pernah diganti.
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          {(canPrintPreview || canExport) && (
            <div className="flex items-center gap-2 self-start md:self-center flex-wrap">
              {/* Tombol Pratinjau PDF Sebelum Download */}
              {canPrintPreview && (
                <button
                  id="btn-preview-pdf-detail-breakdown"
                  type="button"
                  onClick={handlePreviewPDF}
                  disabled={displayedBreakdowns.length === 0}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-mono font-bold transition shadow disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer active:scale-95"
                  title={`Pratinjau PDF mengikuti mode tampilan aktif: ${viewMode === 'TABLE' ? 'Tabel Ringkas' : 'Kartu No MO'}`}
                >
                  <Eye className="w-4 h-4 text-amber-400" />
                  <span>Pratinjau PDF ({viewMode === 'TABLE' ? 'Tabel Ringkas' : 'Kartu No MO'})</span>
                </button>
              )}

              {canExport && (
                <>
                  <button
                    type="button"
                    onClick={handleExportPDF}
                    disabled={displayedBreakdowns.length === 0}
                    className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-mono font-bold transition shadow-lg shadow-rose-600/20 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer active:scale-95"
                    title={`Download Laporan PDF mengikuti mode tampilan aktif: ${viewMode === 'TABLE' ? 'Tabel Ringkas' : 'Kartu No MO'}`}
                  >
                    <FileText className="w-4 h-4 text-white" />
                    <span>Export PDF ({viewMode === 'TABLE' ? 'Tabel Ringkas' : 'Kartu No MO'})</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCSV}
                    disabled={displayedBreakdowns.length === 0}
                    className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 text-xs font-mono font-bold transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    title="Download Data ke Format CSV Excel"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                    <span>Export CSV</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* PEJABAT PENANDATANGAN LAPORAN (3 PIHAK SERAGAM) */}
      <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-800/80 pb-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-mono font-bold text-stone-200 uppercase tracking-wider">
              Pejabat Penandatangan Laporan (Sesuai Otoritas Modul 2 Manpower)
            </span>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            {saveSuccessMsg && (
              <span className="text-[11px] font-mono text-emerald-400 flex items-center gap-1 font-bold animate-fadeIn">
                <Check className="w-3.5 h-3.5" />
                {saveSuccessMsg}
              </span>
            )}
            <button
              id="btn-simpan-penandatangan-detail-breakdown"
              type="button"
              onClick={handleSaveSignatories}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-mono font-black text-xs shadow-md shadow-amber-500/20 active:scale-95 transition cursor-pointer"
              title="Simpan pilihan pejabat penandatangan agar selalu otomatis dipakai di semua preview dan cetak"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Pengesahan</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
          {/* 1. Di Buat Oleh (Dropdown Modul 2 Jabatan Administrasi) */}
          <div className="bg-stone-950/70 p-3.5 rounded-xl border border-stone-800 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-mono font-bold text-amber-400 uppercase">
                1. Di Buat Oleh
              </label>
              <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                {signatories.pembuatJabatan || 'Administrasi'}
              </span>
            </div>
            {administrasiCandidates.length > 0 || manpowerData.length > 0 ? (
              <select
                value={signatories.pembuatName}
                onChange={(e) => {
                  const val = e.target.value;
                  const found = manpowerData.find((m) => m.nama === val);
                  setSignatories((prev) => ({
                    ...prev,
                    pembuatName: val,
                    pembuatJabatan: found?.jabatan || 'Administrasi',
                  }));
                }}
                className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-2 text-xs text-stone-100 font-mono focus:border-amber-500 focus:outline-none"
              >
                {administrasiCandidates.length > 0 && (
                  <optgroup label="Personil Administrasi Terdaftar (Modul 2)">
                    {administrasiCandidates.map((m) => (
                      <option key={m.id} value={m.nama}>
                        {m.nama} ({m.jabatan || 'Administrasi'})
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Semua Personil Modul 2 Manpower">
                  {manpowerData.map((m) => (
                    <option key={m.id} value={m.nama}>
                      {m.nama} — {m.jabatan || 'Manpower'}
                    </option>
                  ))}
                </optgroup>
              </select>
            ) : (
              <input
                type="text"
                value={signatories.pembuatName}
                onChange={(e) => setSignatories((prev) => ({ ...prev, pembuatName: e.target.value }))}
                placeholder="Nama Admin Pembuat..."
                className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-2 text-xs text-stone-100 font-mono focus:border-amber-500 focus:outline-none"
              />
            )}
            <p className="text-[10px] text-stone-500 font-mono">
              Dropdown Modul 2 jabatan Administrasi
            </p>
          </div>

          {/* 2. Diperiksa Oleh (Dropdown Modul 2 Jabatan Administrasi) */}
          <div className="bg-stone-950/70 p-3.5 rounded-xl border border-stone-800 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-mono font-bold text-sky-400 uppercase">
                2. Diperiksa Oleh
              </label>
              <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30">
                {signatories.diperiksaJabatan || 'Administrasi'}
              </span>
            </div>
            {administrasiCandidates.length > 0 || manpowerData.length > 0 ? (
              <select
                value={signatories.diperiksaName}
                onChange={(e) => {
                  const val = e.target.value;
                  const found = manpowerData.find((m) => m.nama === val);
                  setSignatories((prev) => ({
                    ...prev,
                    diperiksaName: val,
                    diperiksaJabatan: found?.jabatan || 'Administrasi',
                  }));
                }}
                className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-2 text-xs text-stone-100 font-mono focus:border-sky-500 focus:outline-none"
              >
                {administrasiCandidates.length > 0 && (
                  <optgroup label="Personil Administrasi Terdaftar (Modul 2)">
                    {administrasiCandidates.map((m) => (
                      <option key={m.id} value={m.nama}>
                        {m.nama} ({m.jabatan || 'Administrasi'})
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Semua Personil Modul 2 Manpower">
                  {manpowerData.map((m) => (
                    <option key={m.id} value={m.nama}>
                      {m.nama} — {m.jabatan || 'Manpower'}
                    </option>
                  ))}
                </optgroup>
              </select>
            ) : (
              <input
                type="text"
                value={signatories.diperiksaName}
                onChange={(e) => setSignatories((prev) => ({ ...prev, diperiksaName: e.target.value }))}
                placeholder="Nama Admin Pemeriksa..."
                className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-2 text-xs text-stone-100 font-mono focus:border-sky-500 focus:outline-none"
              />
            )}
            <p className="text-[10px] text-stone-500 font-mono">
              Dropdown Modul 2 jabatan Administrasi
            </p>
          </div>

          {/* 3. Disetujui Oleh (Kabag Workshop) */}
          <div className="bg-stone-950/70 p-3.5 rounded-xl border border-stone-800 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-mono font-bold text-emerald-400 uppercase">
                3. Disetujui Oleh
              </label>
              <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                {signatories.disetujuiJabatan || signatories.diketahuiJabatan || 'Kabag Workshop'}
              </span>
            </div>
            {kabagCandidates.length > 0 || manpowerData.length > 0 ? (
              <select
                value={signatories.disetujuiName || signatories.diketahuiName}
                onChange={(e) => {
                  const val = e.target.value;
                  const found = manpowerData.find((m) => m.nama === val);
                  setSignatories((prev) => ({
                    ...prev,
                    disetujuiName: val,
                    disetujuiJabatan: found?.jabatan || 'Kabag Workshop',
                    diketahuiName: val,
                    diketahuiJabatan: found?.jabatan || 'Kabag Workshop',
                  }));
                }}
                className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-2 text-xs text-stone-100 font-mono focus:border-emerald-500 focus:outline-none"
              >
                {kabagCandidates.length > 0 && (
                  <optgroup label="Personil Kabag Workshop Terdaftar">
                    {kabagCandidates.map((m) => (
                      <option key={m.id} value={m.nama}>
                        {m.nama} ({m.jabatan || 'Kabag Workshop'})
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Semua Personil Modul 2 Manpower">
                  {manpowerData.map((m) => (
                    <option key={m.id} value={m.nama}>
                      {m.nama} — {m.jabatan || 'Manpower'}
                    </option>
                  ))}
                </optgroup>
              </select>
            ) : (
              <input
                type="text"
                value={signatories.disetujuiName || signatories.diketahuiName}
                onChange={(e) => setSignatories((prev) => ({ ...prev, disetujuiName: e.target.value, diketahuiName: e.target.value }))}
                placeholder="Dodik Mariyadi (Kabag Workshop)..."
                className="w-full bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-2 text-xs text-stone-100 font-mono focus:border-emerald-500 focus:outline-none"
              />
            )}
            <p className="text-[10px] text-stone-500 font-mono">
              Kabag Workshop (Dodik Mariyadi)
            </p>
          </div>
        </div>
      </div>

      {/* FILTER CONTROLS BAR */}
      <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-stone-800 pb-3">
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-stone-300 uppercase tracking-wider">
            <Filter className="w-4 h-4 text-amber-400" />
            <span>Filter &amp; Parameter Riwayat Breakdown</span>
          </div>
          <button
            type="button"
            onClick={handleResetFilters}
            className="flex items-center gap-1.5 text-xs font-mono text-stone-400 hover:text-amber-400 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Filter</span>
          </button>
        </div>

        {/* Filter Inputs Grid: Rentang Tanggal, Jenis Unit, No Unit, Status */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {/* 1. Filter Rentang Tanggal Mulai */}
          <div>
            <label className="block text-[11px] font-mono text-stone-400 mb-1">
              Dari Tanggal:
            </label>
            <div className="relative">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full bg-stone-950 border border-stone-700 rounded-xl px-3 py-2 text-xs text-stone-200 font-mono focus:ring-1 focus:ring-amber-500 focus:outline-none"
              />
            </div>
          </div>

          {/* 2. Filter Rentang Tanggal Selesai */}
          <div>
            <label className="block text-[11px] font-mono text-stone-400 mb-1">
              Sampai Tanggal:
            </label>
            <div className="relative">
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full bg-stone-950 border border-stone-700 rounded-xl px-3 py-2 text-xs text-stone-200 font-mono focus:ring-1 focus:ring-amber-500 focus:outline-none"
              />
            </div>
          </div>

          {/* 3. Filter Jenis Unit */}
          <div>
            <label className="block text-[11px] font-mono text-stone-400 mb-1">
              Jenis Unit:
            </label>
            <select
              value={selectedJenis}
              onChange={(e) => handleJenisChange(e.target.value)}
              className="w-full bg-stone-950 border border-stone-700 rounded-xl px-3 py-2 text-xs text-amber-300 font-mono font-bold focus:ring-1 focus:ring-amber-500 focus:outline-none"
            >
              <option value="">-- Semua Jenis ({jenisOptions.length}) --</option>
              {jenisOptions.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
          </div>

          {/* 4. Filter No Unit */}
          <div>
            <label className="block text-[11px] font-mono text-stone-400 mb-1">
              No Unit (CN / Alat):
            </label>
            <select
              value={selectedUnit}
              onChange={(e) => setSelectedUnit(e.target.value)}
              className="w-full bg-stone-950 border border-stone-700 rounded-xl px-3 py-2 text-xs text-amber-400 font-mono font-bold focus:ring-1 focus:ring-amber-500 focus:outline-none"
            >
              <option value="">-- Semua No Unit ({filteredUnitOptions.length}) --</option>
              {filteredUnitOptions.map((u, uIdx) => (
                <option key={`${u.id}_${uIdx}`} value={u.cnNew || u.namaAlat}>
                  {u.cnNew} {u.namaAlat ? `- ${u.namaAlat}` : ''} ({u.jenis || '-'})
                </option>
              ))}
            </select>
          </div>

          {/* 5. Filter Status Unit */}
          <div>
            <label className="block text-[11px] font-mono text-stone-400 mb-1">
              Status Unit:
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="w-full bg-stone-950 border border-stone-700 rounded-xl px-3 py-2 text-xs text-stone-300 font-mono focus:ring-1 focus:ring-amber-500 focus:outline-none"
            >
              <option value="ALL">Semua Status (READY, BD &amp; Planning)</option>
              <option value="READY">READY (Sudah Selesai Diperbaiki)</option>
              <option value="BREAKDOWN">BREAKDOWN (Sedang Perbaikan)</option>
              <option value="LIMIT OPERASI">LIMIT OPERASI (Operasi Terbatas)</option>
              <option value="PLANNING">PLANNING (Planning Backlog)</option>
            </select>
          </div>
        </div>

        {/* Baris Kedua Filter: Status Aset (Modul 1), Komponen, Keyword Search, & Quick Period Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 pt-1">
          {/* Status Aset (Modul 1: Registrasi Aset) */}
          <div className="lg:col-span-3">
            <label className="block text-[11px] font-mono text-amber-400 font-semibold mb-1">
              Status Aset (Modul 1):
            </label>
            <select
              id="filter-history-asset-status"
              value={assetStatusFilter}
              onChange={(e) => handleAssetStatusChange(e.target.value)}
              className="w-full bg-stone-950 border border-stone-700 rounded-xl px-3 py-2 text-xs text-amber-300 font-mono font-bold focus:ring-1 focus:ring-amber-500 focus:outline-none"
            >
              <option value="ALL">-- Semua Status Aset --</option>
              {assetStatusOptions.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          {/* Komponen Rusak */}
          <div className="lg:col-span-3">
            <label className="block text-[11px] font-mono text-stone-400 mb-1">
              Komponen Rusak:
            </label>
            <select
              value={componentFilter}
              onChange={(e) => setComponentFilter(e.target.value)}
              className="w-full bg-stone-950 border border-stone-700 rounded-xl px-3 py-2 text-xs text-stone-300 font-mono focus:ring-1 focus:ring-amber-500 focus:outline-none"
            >
              <option value="">Semua Komponen</option>
              {BREAKDOWN_COMPONENT_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Search Keyword */}
          <div className="lg:col-span-3">
            <label className="block text-[11px] font-mono text-stone-400 mb-1">
              Cari (No MO / Part / Problem / PIC):
            </label>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-stone-500" />
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="260001, Filter Oli, Joko..."
                className="w-full bg-stone-950 border border-stone-700 rounded-xl pl-9 pr-3 py-2 text-xs text-stone-200 placeholder-stone-600 focus:ring-1 focus:ring-amber-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Quick Date Range Buttons */}
          <div className="lg:col-span-3 flex flex-col justify-end">
            <label className="block text-[11px] font-mono text-stone-400 mb-1">
              Pilihan Cepat Waktu:
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setQuickDate('THIS_MONTH')}
                className="px-2.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-[11px] font-mono transition"
              >
                Bulan Ini
              </button>
              <button
                type="button"
                onClick={() => setQuickDate('LAST_3_MONTHS')}
                className="px-2.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-[11px] font-mono transition"
              >
                3 Bulan
              </button>
              <button
                type="button"
                onClick={() => setQuickDate('THIS_YEAR')}
                className="px-2.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-[11px] font-mono transition"
              >
                Tahun Ini
              </button>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-2.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-amber-400 text-[11px] font-mono transition font-bold"
                >
                  Kosongkan
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* STATS KARTU RINGKASAN DATA TERFILTER (Hanya dirender setelah filter aktif agar ringan) */}
      {hasActiveFilter && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-4 shadow-lg">
            <div className="flex items-center justify-between text-stone-400 mb-1 text-xs font-mono">
              <span>TOTAL KEJADIAN</span>
              <Wrench className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-2xl font-black font-mono tabular-nums text-stone-100">
              {stats.totalRecords}
            </div>
            <p className="text-[10px] text-stone-500 font-mono mt-0.5">
              Kerusakan Tercatat
            </p>
          </div>

          <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-4 shadow-lg">
            <div className="flex items-center justify-between text-stone-400 mb-1 text-xs font-mono">
              <span>SELESAI (READY)</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-black font-mono tabular-nums text-emerald-400">
              {stats.readyCount}
            </div>
            <p className="text-[10px] text-stone-500 font-mono mt-0.5">
              Unit Siap Operasi
            </p>
          </div>

          <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-4 shadow-lg">
            <div className="flex items-center justify-between text-stone-400 mb-1 text-xs font-mono">
              <span>SEDANG PROSES</span>
              <AlertTriangle className="w-4 h-4 text-rose-400" />
            </div>
            <div className="text-2xl font-black font-mono tabular-nums text-rose-400">
              {stats.activeCount}
            </div>
            <p className="text-[10px] text-stone-500 font-mono mt-0.5">
              Masih Breakdown
            </p>
          </div>

          <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-4 shadow-lg">
            <div className="flex items-center justify-between text-stone-400 mb-1 text-xs font-mono">
              <span>PART PERNAH DIGANTI</span>
              <Package className="w-4 h-4 text-blue-400" />
            </div>
            <div className="text-2xl font-black font-mono tabular-nums text-blue-400">
              {stats.totalPartsReplaced}
            </div>
            <p className="text-[10px] text-stone-500 font-mono mt-0.5">
              Total Item Part Terpasang
            </p>
          </div>
        </div>
      )}

      {/* JIKA MEMILIH UNIT SPESIFIK: TAMPILKAN KARTU HISTORIS UNIT TERPILIH */}
      {selectedUnit && (
        <div className="bg-stone-900/90 border border-amber-500/30 rounded-2xl p-5 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 rounded-full blur-2xl pointer-events-none" />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 font-black font-mono text-base">
                <Truck className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    KARTU RIWAYAT UNIT
                  </span>
                  <h3 className="text-base font-black text-stone-100 font-mono">
                    {selectedUnit}
                  </h3>
                </div>
                <p className="text-xs text-stone-400 mt-0.5">
                  Ditemukan {filteredBreakdowns.length} riwayat pekerjaan perbaikan untuk unit ini.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              {/* Top Spare Part untuk Unit Terpilih */}
              {stats.topParts.length > 0 && (
                <div className="bg-stone-950/70 p-3 rounded-xl border border-stone-800">
                  <span className="text-[10px] font-mono text-stone-400 block mb-1">
                    TOP PART PALING SERING DIGANTI:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {stats.topParts.slice(0, 3).map((p, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded text-[11px] font-mono bg-stone-900 text-stone-200 border border-stone-800"
                      >
                        <strong className="text-amber-400">{p.nama}</strong>: {p.count} {p.satuan}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Tombol Print Riwayat Unit (ikuti Filter, Sort & Mode View aktif) */}
              {canPrintPreview && (
                <button
                  type="button"
                  onClick={() => handlePreviewUnitHistory(selectedUnit)}
                  disabled={displayedBreakdowns.length === 0}
                  className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-mono font-bold text-xs shadow-lg shadow-blue-600/20 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition cursor-pointer shrink-0"
                  title={`Print Riwayat Unit ${selectedUnit} sesuai Filter & mode ${viewMode === 'TABLE' ? 'Tabel Ringkas' : 'Kartu No MO'}`}
                >
                  <Printer className="w-4 h-4 text-white" />
                  <span>Print Riwayat Unit ({selectedUnit})</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DAFTAR RIWAYAT BREAKDOWN & PART YANG PERNAH DIGANTI */}
      <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-800">
          <div>
            <h3 className="text-sm font-bold text-stone-100 font-mono uppercase tracking-wider flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-amber-400" />
              <span>Daftar Riwayat Breakdown &amp; Spare Part Terpasang</span>
            </h3>
            <p className="text-xs text-stone-400 mt-0.5">
              {hasActiveFilter
                ? hasQuickListFilter
                  ? `Menampilkan ${displayedBreakdowns.length} dari ${filteredBreakdowns.length} order perbaikan (hasil filter cepat & sort).`
                  : `Menampilkan ${displayedBreakdowns.length} order perbaikan sesuai kriteria filter yang dipilih.`
                : 'Daftar disembunyikan sementara agar ringan — pilih Rentang Tanggal, Jenis Unit, atau No Unit untuk menampilkan data.'}
            </p>
          </div>

          {/* Switcher Tampilan + Tombol Print Cepat Sesuai Tampilan Aktif */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <div className="flex items-center gap-1 p-1 bg-stone-950 rounded-xl border border-stone-800 text-xs font-mono">
              <button
                type="button"
                onClick={() => setViewMode('CARDS')}
                className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'CARDS'
                    ? 'bg-amber-500 text-stone-950 shadow'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Kartu No MO (Rincian Harian)</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('TABLE')}
                className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'TABLE'
                    ? 'bg-amber-500 text-stone-950 shadow'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Tabel Ringkas</span>
              </button>
            </div>

            {canPrintPreview && (
              <button
                id="btn-print-header-daftar-riwayat"
                type="button"
                onClick={handlePreviewPDF}
                disabled={displayedBreakdowns.length === 0}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 text-xs font-mono font-bold transition shadow disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer active:scale-95"
                title={`Print / Pratinjau PDF hasil filter aktif dalam mode ${viewMode === 'TABLE' ? 'Tabel Ringkas' : 'Kartu No MO'}`}
              >
                <Printer className="w-3.5 h-3.5 text-amber-400" />
                <span>Print ({viewMode === 'TABLE' ? 'Tabel Ringkas' : 'Kartu No MO'})</span>
              </button>
            )}
          </div>
        </div>

        {/* Toolbar Sort By & Filter Cepat di Header Daftar Riwayat */}
        {hasActiveFilter && filteredBreakdowns.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 p-3 rounded-xl bg-stone-950/70 border border-stone-800/90">
            {/* Cari Cepat di dalam hasil */}
            <div className="lg:col-span-4 relative">
              <Search className="w-3.5 h-3.5 text-stone-500 absolute left-3 top-2.5 pointer-events-none" />
              <input
                id="input-history-quick-search"
                type="text"
                value={listQuickSearch}
                onChange={(e) => setListQuickSearch(e.target.value)}
                placeholder="Cari cepat MO / Unit / Part / PN / PIC..."
                className="w-full bg-stone-900 border border-stone-700/80 rounded-xl pl-8 pr-8 py-1.5 text-xs text-stone-100 placeholder-stone-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
              {listQuickSearch && (
                <button
                  type="button"
                  onClick={() => setListQuickSearch('')}
                  className="absolute right-2.5 top-2 text-stone-500 hover:text-stone-200"
                  title="Hapus pencarian cepat"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Filter Cepat Status Breakdown */}
            <div className="lg:col-span-2">
              <select
                id="select-history-quick-status"
                value={listQuickStatus}
                onChange={(e) => setListQuickStatus(e.target.value as any)}
                className="w-full bg-stone-900 border border-stone-700/80 rounded-xl px-2.5 py-1.5 text-xs text-stone-200 font-mono focus:outline-none focus:ring-1 focus:ring-amber-500"
                title="Filter cepat berdasarkan status pekerjaan unit"
              >
                <option value="ALL">Semua Status</option>
                <option value="READY">READY</option>
                <option value="BREAKDOWN">BREAKDOWN</option>
                <option value="LIMIT OPERASI">LIMIT OPERASI</option>
                <option value="PLANNING">PLANNING</option>
              </select>
            </div>

            {/* Filter Cepat Ketersediaan Spare Part */}
            <div className="lg:col-span-2">
              <select
                id="select-history-quick-part"
                value={listQuickPartFilter}
                onChange={(e) => setListQuickPartFilter(e.target.value as any)}
                className="w-full bg-stone-900 border border-stone-700/80 rounded-xl px-2.5 py-1.5 text-xs text-stone-200 font-mono focus:outline-none focus:ring-1 focus:ring-amber-500"
                title="Filter cepat order yang memiliki spare part terpasang"
              >
                <option value="ALL">Semua MO</option>
                <option value="WITH_PARTS">Ada Part Terpasang</option>
                <option value="WITHOUT_PARTS">Tanpa Part</option>
              </select>
            </div>

            {/* Sort By Dropdown */}
            <div className="lg:col-span-3 relative">
              <ArrowUpDown className="w-3.5 h-3.5 text-amber-400 absolute left-2.5 top-2.5 pointer-events-none" />
              <select
                id="select-history-sort-by"
                value={listSortBy}
                onChange={(e) => setListSortBy(e.target.value as any)}
                className="w-full bg-stone-900 border border-amber-500/40 rounded-xl pl-8 pr-2.5 py-1.5 text-xs text-amber-300 font-mono font-bold focus:outline-none focus:ring-1 focus:ring-amber-500"
                title="Urutkan daftar riwayat breakdown"
              >
                <option value="DATE_DESC">Sort: Tanggal Terbaru</option>
                <option value="DATE_ASC">Sort: Tanggal Terlama</option>
                <option value="MO_DESC">Sort: No. MO (Terbaru)</option>
                <option value="MO_ASC">Sort: No. MO (A–Z)</option>
                <option value="UNIT_ASC">Sort: No. Unit (A–Z)</option>
                <option value="UNIT_DESC">Sort: No. Unit (Z–A)</option>
                <option value="STATUS_ASC">Sort: Status Unit (A–Z)</option>
                <option value="COMPONENT_ASC">Sort: Komponen (A–Z)</option>
                <option value="PARTS_DESC">Sort: Part Terbanyak</option>
                <option value="PARTS_ASC">Sort: Part Tersedikit</option>
              </select>
            </div>

            {/* Reset Cepat */}
            <div className="lg:col-span-1 flex items-center justify-end">
              <button
                type="button"
                onClick={handleResetQuickListFilters}
                disabled={!hasQuickListFilter && listSortBy === 'DATE_DESC'}
                className="w-full lg:w-auto px-2.5 py-1.5 rounded-xl bg-stone-800 hover:bg-stone-700 disabled:opacity-40 text-stone-200 border border-stone-700 text-xs font-mono font-bold transition flex items-center justify-center gap-1"
                title="Reset filter cepat & urutan daftar"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                <span className="lg:hidden">Reset</span>
              </button>
            </div>
          </div>
        )}

        {!hasActiveFilter ? (
          <div className="text-center py-12 px-4 border border-dashed border-stone-800 rounded-xl bg-stone-950/50 space-y-4">
            <Filter className="w-10 h-10 text-amber-400 mx-auto" />
            <div className="space-y-1.5">
              <p className="text-sm text-stone-100 font-mono font-bold">
                Pilih Filter Terlebih Dahulu untuk Menampilkan Riwayat Breakdown
              </p>
              <p className="text-xs text-stone-400 max-w-lg mx-auto leading-relaxed">
                Agar halaman terbuka cepat dan ringan, daftar riwayat tidak ditampilkan seluruhnya secara otomatis. Silakan pilih{' '}
                <strong className="text-stone-200">Rentang Tanggal</strong>,{' '}
                <strong className="text-amber-300">Jenis Unit</strong>,{' '}
                <strong className="text-amber-400">No Unit</strong>, atau masukkan kata kunci pencarian di panel filter atas.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setQuickDate('THIS_MONTH')}
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-mono font-bold transition shadow whitespace-nowrap"
              >
                Tampilkan Bulan Ini
              </button>
              <button
                type="button"
                onClick={() => setQuickDate('LAST_3_MONTHS')}
                className="px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 text-xs font-mono font-bold transition whitespace-nowrap"
              >
                Tampilkan 3 Bulan Terakhir
              </button>
              <button
                type="button"
                onClick={() => setQuickDate('THIS_YEAR')}
                className="px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 text-xs font-mono font-bold transition whitespace-nowrap"
              >
                Tampilkan Tahun Ini
              </button>
            </div>
          </div>
        ) : filteredBreakdowns.length === 0 ? (
          <div className="text-center py-12 border border-dashed border-stone-800 rounded-xl bg-stone-950/40 space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
            <div>
              <p className="text-sm text-stone-200 font-mono font-bold">
                Tidak Ada Data Riwayat Kerusakan yang Cocok
              </p>
              <p className="text-xs text-stone-400 mt-1 max-w-md mx-auto">
                Tidak ditemukan data breakdown dengan kriteria filter saat ini. Silakan ubah rentang tanggal, jenis, atau no unit.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-amber-400 border border-stone-700 text-xs font-mono font-bold transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filter</span>
            </button>
          </div>
        ) : displayedBreakdowns.length === 0 ? (
          <div className="text-center py-10 border border-dashed border-stone-800 rounded-xl bg-stone-950/40 space-y-3">
            <Search className="w-9 h-9 text-amber-400 mx-auto" />
            <div>
              <p className="text-sm text-stone-200 font-mono font-bold">
                Tidak Ada Riwayat yang Cocok dengan Filter Cepat
              </p>
              <p className="text-xs text-stone-400 mt-1 max-w-md mx-auto">
                Ditemukan {filteredBreakdowns.length} data dari filter utama, namun belum ada yang cocok dengan kata kunci atau filter cepat di header daftar.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetQuickListFilters}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-amber-400 border border-stone-700 text-xs font-mono font-bold transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filter Cepat</span>
            </button>
          </div>
        ) : viewMode === 'CARDS' ? (
          /* TAMPILAN KARTU NO MO DENGAN TABEL RINCIAN UPDATE HARIAN */
          <div className="space-y-6">
            {displayedBreakdowns.map((b) => {
              const parts = extractAllPartsFromRecord(b);
              const moNumber = b.noMaintenanceOrder || b.noNotifikasi || '-';

              const updates = (b.riwayatUpdate && b.riwayatUpdate.length > 0)
                ? b.riwayatUpdate
                : [{
                    id: 'init',
                    tanggal: b.tanggal || '-',
                    startJob: b.jamStart || b.startJob || '-',
                    finishJob: b.jamFinish || b.finishJob || '-',
                    detailPekerjaan: b.detailKerusakan || b.detailProblem || 'Laporan breakdown awal',
                    progress: b.progress || 'On Progress',
                    statusUnit: b.statusUnit || 'BREAKDOWN',
                    pic1: b.pic1,
                    pic2: b.pic2,
                    pic3: b.pic3,
                    remark: b.remark || '-'
                  }];

              // Helper untuk mendapatkan update paling mutakhir secara kronologis (terbaru dulu)
              const latestUpdate = getLatestBreakdownUpdate(b) || updates[0] || null;
              const displayDate = latestUpdate?.tanggal || latestUpdate?.startJob || b.tanggal || '-';
              const displayJam = (latestUpdate?.jamStart || latestUpdate?.startJob || latestUpdate?.jamFinish || latestUpdate?.finishJob)
                ? `${latestUpdate?.jamStart || latestUpdate?.startJob || '-'} s/d ${latestUpdate?.jamFinish || latestUpdate?.finishJob || 'Proses'}`
                : (b.jamBreakdown ? `Pkl ${b.jamBreakdown}` : '-');
              const displayTindakan = latestUpdate?.detailPekerjaan || latestUpdate?.detailKerusakan || b.detailKerusakan || b.detailProblem || '-';
              
              // PIC Teknisi strictly dari update breakdown terakhir (tidak mengambil PIC Pelapor input)
              const rawPics = latestUpdate
                ? [latestUpdate?.pic1, latestUpdate?.pic2, latestUpdate?.pic3].filter((p) => Boolean(p && p.trim())).join(', ')
                : '';
              const displayPics = rawPics || '-';
              
              const displayRemark = latestUpdate?.remark || b.remark || '-';
              const displayStatus = (latestUpdate?.statusUnit || b.statusUnit || 'BREAKDOWN').toUpperCase().trim();
              const displayProgress = latestUpdate?.progress || b.progress || 'On Progress';
              const isReady = displayStatus === 'READY';
              const isLimit = displayStatus === 'LIMIT OPERASI';
              const isPlanning = displayStatus === 'PLANNING';

              return (
                <div
                  key={b.id}
                  className="bg-stone-950/80 border border-stone-800 rounded-2xl p-4 sm:p-5 shadow-lg space-y-4 hover:border-stone-700 transition"
                >
                  {/* Header Kartu MO */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-stone-800">
                    <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBreakdownForPartReq(b);
                            setShowPartReqModal(true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-mono font-black flex items-center gap-1.5 transition cursor-pointer"
                          title="Klik untuk melihat kebutuhan part & kirim ke Malang"
                        >
                          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                          <span>REFF NO. MO: {moNumber}</span>
                          <ExternalLink className="w-3 h-3 text-amber-400" />
                        </button>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-stone-900 text-stone-400 border border-stone-800">
                          Notif: {b.noNotifikasi}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 text-stone-200">
                        <Truck className="w-4 h-4 text-amber-400" />
                        <span className="text-sm font-black font-mono text-stone-100">{b.noUnit}</span>
                        <span className="text-xs text-stone-400">({b.namaAlat || b.noLama || '-'} • {b.jenis || '-'})</span>
                      </div>
                    </div>

                    {/* Status & Action Buttons */}
                    <div className="flex items-center gap-2 flex-wrap">
                      {/* Tanggal & Jam Kerja Terkini (Sinkron Hasil Update Harian) */}
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-stone-900 text-stone-200 border border-stone-800 flex items-center gap-1" title="Tanggal dan Jam Pengerjaan Terkini (Sinkron Update)">
                        <Calendar className="w-3 h-3 text-amber-400" />
                        <span className="text-amber-300 font-bold">{displayDate}</span>
                        <span className="text-stone-400">({displayJam})</span>
                      </span>

                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-rose-950/80 text-rose-300 border border-rose-800/50">
                        {b.component || 'Other'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                          (b.breakdownType || 'UNSCHEDULE') === 'SCHEDULE'
                            ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                            : (b.breakdownType || 'UNSCHEDULE') === 'ACCIDENT'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            : (b.breakdownType || 'UNSCHEDULE') === 'BACKLOG'
                            ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        }`}
                        title="Breakdown Type: SC = Schedule, Uns = Unschedule, Acc = Accident, BL = Backlog"
                      >
                        {(() => {
                          const t = (b.breakdownType || 'UNSCHEDULE').toUpperCase().trim();
                          const shortCode = t === 'SCHEDULE' ? 'SC' : t === 'ACCIDENT' ? 'Acc' : t === 'BACKLOG' ? 'BL' : 'Uns';
                          const fullLabel = t === 'SCHEDULE' ? 'Schedule' : t === 'ACCIDENT' ? 'Accident' : t === 'BACKLOG' ? 'Backlog' : 'Unschedule';
                          return `${shortCode} (${fullLabel})`;
                        })()}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded text-[10px] font-mono font-bold inline-flex items-center gap-1 ${
                          isReady
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                            : isPlanning
                            ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                            : isLimit
                            ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                            : 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                        }`}
                      >
                        {isReady ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                        {displayStatus} ({displayProgress})
                      </span>

                      {/* Tombol Aksi per Kartu */}
                      <div className="flex items-center gap-1.5 ml-auto flex-wrap">
                        {/* 1. Print MO Spesifik */}
                        {canPrintPreview && (
                          <button
                            type="button"
                            onClick={() => handlePreviewSingleMO(b)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 text-[11px] font-mono font-semibold transition cursor-pointer shadow-sm active:scale-95"
                            title="Pratinjau / Print PDF Khusus Dokumen MO Ini"
                          >
                            <Printer className="w-3 h-3 text-amber-400" />
                            <span>Print MO</span>
                          </button>
                        )}

                        {/* 2. Print Unit (Hanya unit ini sesuai Filter & Mode View aktif) */}
                        {canPrintPreview && (
                          <button
                            type="button"
                            onClick={() => handlePreviewUnitHistory(b.noUnit)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-500/20 hover:bg-blue-500 hover:text-stone-950 text-blue-300 border border-blue-500/40 text-[11px] font-mono font-semibold transition cursor-pointer shadow-sm active:scale-95"
                            title={`Pratinjau / Print Riwayat Unit ${b.noUnit} sesuai Filter & mode ${viewMode === 'TABLE' ? 'Tabel Ringkas' : 'Kartu No MO'}`}
                          >
                            <Truck className="w-3 h-3 text-blue-400" />
                            <span>Print Unit</span>
                          </button>
                        )}

                        {/* 3. Permintaan Part ke Malang */}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBreakdownForPartReq(b);
                            setShowPartReqModal(true);
                          }}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800/40 text-[11px] font-mono font-semibold transition cursor-pointer"
                          title="Permintaan Part ke Malang"
                        >
                          <Package className="w-3 h-3 text-rose-400" />
                          <span>Part Malang</span>
                        </button>

                        {/* 4. Update Pekerjaan di Sub Modul 2 */}
                        {canEdit && onNavigateToUpdate && !isReady && (
                          <button
                            type="button"
                            onClick={() => onNavigateToUpdate(b)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500 hover:text-stone-950 text-amber-300 border border-amber-500/30 text-[11px] font-mono font-bold transition cursor-pointer"
                            title="Lanjutkan update di Sub Modul 2"
                          >
                            <Wrench className="w-3 h-3" />
                            <span>Update</span>
                          </button>
                        )}

                        {/* 5. Detail Modal */}
                        <button
                          type="button"
                          onClick={() => setActiveModalRecord(b)}
                          className="p-1 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700 transition cursor-pointer"
                          title="Buka Modal Komprehensif"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        {/* 6. Hapus Record */}
                        {canDelete && onDeleteBreakdown && (
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmTarget(b)}
                            className="p-1 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 text-rose-400 border border-rose-800/40 transition cursor-pointer"
                            title="Hapus Laporan Breakdown"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Problem Awal Info & PIC Mekanik Terkini (Sinkron dengan Hasil Update Harian) */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 p-3.5 rounded-xl bg-stone-900/70 border border-stone-800/80 text-xs font-mono">
                    <div>
                      <span className="text-stone-500 block text-[10px] uppercase font-bold tracking-wider">
                        PIC Mekanik Terkini (Update):
                      </span>
                      <span className="text-amber-300 font-semibold text-xs block mt-0.5">
                        {displayPics}
                      </span>
                      <div className="text-stone-400 text-[11px] flex items-center gap-1 mt-1.5">
                        <MapPin className="w-3 h-3 text-amber-500/70 shrink-0" />
                        <span>{b.lokasi || '-'}</span>
                      </div>
                      <div className="text-[10px] text-stone-500 mt-1">
                        Pelapor Awal: <span className="text-stone-400">{b.pelapor || '-'}</span>
                      </div>
                    </div>
                    <div className="md:col-span-2 space-y-1">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-stone-500 text-[10px] uppercase font-bold tracking-wider">
                          Tindakan / Detail Perbaikan Terkini:
                        </span>
                        {displayRemark !== '-' && (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20">
                            Remark: {displayRemark}
                          </span>
                        )}
                      </div>
                      <p className="text-stone-100 font-sans text-xs leading-relaxed">
                        {displayTindakan}
                      </p>
                      <div className="text-[10px] text-stone-500 pt-1.5 flex items-center gap-1.5 border-t border-stone-800/60">
                        <span className="text-stone-400 font-mono">Problem Awal (Saat Lapor):</span>
                        <span className="text-stone-300 italic font-sans">{b.detailProblem || '-'}</span>
                      </div>
                    </div>
                  </div>

                  {/* TABEL 1: RINCIAN UPDATE PEKERJAAN HARIAN (DENGAN FITUR INLINE EDITING) */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-amber-400" />
                        <span className="text-xs font-mono font-bold text-stone-200 uppercase tracking-wider">
                          Riwayat Update Pekerjaan Harian ({updates.length} Catatan)
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-stone-500">
                        Klik tombol pensil untuk edit langsung (inline) tanggal, jam, atau perbaikan
                      </span>
                    </div>
                    <div className="overflow-x-auto rounded-xl border border-stone-800">
                      <table className="w-full text-left text-[11px] font-mono text-stone-300">
                        <thead className="bg-stone-950 text-[10px] uppercase text-stone-400 border-b border-stone-800">
                          <tr>
                            <th className="p-2 w-8 text-center">No</th>
                            <th className="p-2 w-24">Tanggal</th>
                            <th className="p-2 w-20">Jam Mulai</th>
                            <th className="p-2 w-20">Jam Selesai</th>
                            <th className="p-2 min-w-[200px]">Tindakan / Detail Pekerjaan</th>
                            <th className="p-2 w-24">Progress</th>
                            <th className="p-2 w-28">Status Unit</th>
                            <th className="p-2 w-36">PIC Mekanik</th>
                            <th className="p-2 w-28">Remark</th>
                            <th className="p-2 w-24 text-center">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-800/60">
                          {updates.map((u: any, uIdx: number) => {
                            const isEditing = editingRowKey === `${b.id}_${uIdx}`;
                            const jamMulai =
                              u.jamStart ||
                              (u.startJob && u.startJob.includes(':') ? u.startJob : (u.startJob && u.startJob.length === 5 ? u.startJob : (u.jamPekerjaan?.includes('s/d') ? u.jamPekerjaan.split('s/d')[0].trim() : ''))) ||
                              (uIdx === 0 ? b.jamBreakdown || b.jamStart : '') ||
                              '-';
                            const jamSelesai = u.jamFinish || u.finishJob || (u.jamPekerjaan?.includes('s/d') ? u.jamPekerjaan.split('s/d')[1].trim() : '-');
                            // Kolom PIC mekanik murni mengambil dari mekanik update (jangan ambil PIC Pelapor)
                            const pics = [u.pic1, u.pic2, u.pic3].filter(Boolean).join(', ') || '-';

                            if (isEditing) {
                              return (
                                <tr key={u.id || uIdx} className="bg-amber-500/10 border-2 border-amber-500/60">
                                  <td className="p-2 text-center text-amber-400 font-bold">{uIdx + 1}</td>
                                  <td className="p-2">
                                    <input
                                      type="date"
                                      value={inlineEditForm.tanggal}
                                      onChange={(e) => setInlineEditForm(prev => ({ ...prev, tanggal: e.target.value }))}
                                      className="w-full bg-stone-900 border border-amber-500/60 rounded px-1.5 py-1 text-stone-100 font-mono text-[11px] focus:outline-none focus:border-amber-400"
                                      title="Ubah Tanggal Update"
                                    />
                                  </td>
                                  <td className="p-2">
                                    <TimeInput24Hour
                                      compact
                                      value={inlineEditForm.startJob}
                                      onChange={(val) => setInlineEditForm(prev => ({ ...prev, startJob: val }))}
                                    />
                                  </td>
                                  <td className="p-2">
                                    <TimeInput24Hour
                                      compact
                                      value={inlineEditForm.finishJob}
                                      onChange={(val) => setInlineEditForm(prev => ({ ...prev, finishJob: val }))}
                                    />
                                  </td>
                                  <td className="p-2">
                                    <textarea
                                      rows={2}
                                      value={inlineEditForm.detailPekerjaan}
                                      onChange={(e) => setInlineEditForm(prev => ({ ...prev, detailPekerjaan: e.target.value }))}
                                      placeholder="Tindakan / Detail Perbaikan..."
                                      className="w-full bg-stone-900 border border-amber-500/60 rounded px-2 py-1 text-stone-100 font-sans text-xs focus:outline-none focus:border-amber-400 resize-y"
                                    />
                                  </td>
                                  <td className="p-2">
                                    <select
                                      value={inlineEditForm.progress}
                                      onChange={(e) => setInlineEditForm(prev => ({ ...prev, progress: e.target.value }))}
                                      className="w-full bg-stone-900 border border-stone-700 rounded px-1 py-1 text-amber-300 font-mono text-[10.5px] font-bold focus:border-amber-400"
                                    >
                                      <option value="25%">25%</option>
                                      <option value="50%">50%</option>
                                      <option value="75%">75%</option>
                                      <option value="100%">100%</option>
                                      <option value="On Progress">On Progress</option>
                                      <option value="Pending Part">Pending Part</option>
                                      <option value="Finish">Finish</option>
                                    </select>
                                  </td>
                                  <td className="p-2">
                                    <select
                                      value={inlineEditForm.statusUnit}
                                      onChange={(e) => setInlineEditForm(prev => ({ ...prev, statusUnit: e.target.value as any }))}
                                      className="w-full bg-stone-900 border border-stone-700 rounded px-1 py-1 text-stone-100 font-mono text-[10.5px] font-bold focus:border-amber-400"
                                    >
                                      <option value="BREAKDOWN">BREAKDOWN</option>
                                      <option value="LIMIT OPERASI">LIMIT OPERASI</option>
                                      <option value="PLANNING">PLANNING</option>
                                      <option value="READY">READY</option>
                                    </select>
                                  </td>
                                  <td className="p-2">
                                    <div className="space-y-1">
                                      <input
                                        type="text"
                                        list="pic-datalist"
                                        value={inlineEditForm.pic1}
                                        onChange={(e) => setInlineEditForm(prev => ({ ...prev, pic1: e.target.value }))}
                                        placeholder="PIC Mekanik 1"
                                        className="w-full bg-stone-900 border border-stone-700 rounded px-1.5 py-0.5 text-stone-200 text-[10px] focus:border-amber-400"
                                      />
                                      <input
                                        type="text"
                                        list="pic-datalist"
                                        value={inlineEditForm.pic2}
                                        onChange={(e) => setInlineEditForm(prev => ({ ...prev, pic2: e.target.value }))}
                                        placeholder="PIC Mekanik 2 (Opsional)"
                                        className="w-full bg-stone-900 border border-stone-700 rounded px-1.5 py-0.5 text-stone-200 text-[10px] focus:border-amber-400"
                                      />
                                    </div>
                                  </td>
                                  <td className="p-2">
                                    <input
                                      type="text"
                                      value={inlineEditForm.remark}
                                      onChange={(e) => setInlineEditForm(prev => ({ ...prev, remark: e.target.value }))}
                                      placeholder="Remark..."
                                      className="w-full bg-stone-900 border border-stone-700 rounded px-1.5 py-1 text-stone-300 font-sans text-[10.5px] focus:border-amber-400"
                                    />
                                  </td>
                                  <td className="p-2 text-center whitespace-nowrap">
                                    <div className="flex items-center justify-center gap-1">
                                      <button
                                        type="button"
                                        disabled={inlineSaveLoading}
                                        onClick={() => handleSaveInlineEdit(b, uIdx)}
                                        className="px-2 py-1 rounded bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-[10px] font-mono flex items-center gap-1 shadow cursor-pointer disabled:opacity-50 active:scale-95 transition"
                                        title="Simpan Perubahan Baris Ini"
                                      >
                                        <Check className="w-3 h-3" />
                                        <span>Simpan</span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={inlineSaveLoading}
                                        onClick={handleCancelInlineEdit}
                                        className="p-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-400 hover:text-stone-200 text-[10px] transition cursor-pointer"
                                        title="Batal Edit"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            }

                            return (
                              <tr key={u.id || uIdx} className="hover:bg-stone-900/40 transition">
                                <td className="p-2 text-center text-stone-500">{uIdx + 1}</td>
                                <td className="p-2 text-stone-200 whitespace-nowrap">
                                  {u.tanggal || (u.startJob && u.startJob.includes('-') ? u.startJob : b.tanggal) || '-'}
                                </td>
                                <td className="p-2 text-stone-300 whitespace-nowrap font-mono">{jamMulai}</td>
                                <td className="p-2 text-stone-300 whitespace-nowrap font-mono">{jamSelesai}</td>
                                <td className="p-2 font-sans text-stone-100">
                                  {u.detailPekerjaan || u.detailKerusakan || b.detailProblem || '-'}
                                </td>
                                <td className="p-2 text-amber-400 font-semibold whitespace-nowrap">{u.progress || '-'}</td>
                                <td className="p-2 whitespace-nowrap">
                                  <span
                                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                      (u.statusUnit || '').toUpperCase().trim() === 'READY'
                                        ? 'bg-emerald-500/20 text-emerald-400'
                                        : (u.statusUnit || '').toUpperCase().trim() === 'PLANNING'
                                        ? 'bg-sky-500/20 text-sky-300'
                                        : (u.statusUnit || '').toUpperCase().trim() === 'LIMIT OPERASI'
                                        ? 'bg-amber-500/20 text-amber-400'
                                        : 'bg-rose-500/20 text-rose-400'
                                    }`}
                                  >
                                    {u.statusUnit || '-'}
                                  </span>
                                </td>
                                <td className="p-2 text-amber-300 font-medium whitespace-nowrap font-sans">{pics}</td>
                                <td className="p-2 text-stone-400 text-[10px]">{u.remark || '-'}</td>
                                <td className="p-2 text-center whitespace-nowrap">
                                  <div className="flex items-center justify-center gap-1">
                                    {canEdit && (
                                      <button
                                        type="button"
                                        onClick={() => handleStartInlineEdit(b, u, uIdx)}
                                        className="p-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500 hover:text-stone-950 text-amber-300 border border-amber-500/30 transition cursor-pointer"
                                        title="Edit Baris Riwayat Ini (Inline Edit)"
                                      >
                                        <Pencil className="w-3 h-3" />
                                      </button>
                                    )}
                                    {canDelete && updates.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteHistoryRow(b, uIdx)}
                                        className="p-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 text-rose-400 border border-rose-800/40 transition cursor-pointer"
                                        title="Hapus Baris Riwayat Ini"
                                      >
                                        <Trash2 className="w-3 h-3" />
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
                  </div>

                  {/* TABEL 2: KEBUTUHAN & PENGGUNAAN PART / JASA */}
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <Package className="w-3.5 h-3.5 text-blue-400" />
                      <span className="text-xs font-mono font-bold text-stone-200 uppercase tracking-wider">
                        Kebutuhan &amp; Penggunaan Part / Jasa ({parts.length} Item)
                      </span>
                    </div>
                    {parts.length === 0 ? (
                      <div className="p-2.5 rounded-xl bg-stone-900/40 border border-stone-800 text-[11px] font-mono text-stone-500 italic">
                        Tidak ada part atau jasa khusus tercatat untuk perbaikan nomor MO ini (Inspeksi teknisi / Penyetelan mekanis).
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-stone-800">
                        <table className="w-full text-left text-[11px] font-mono text-stone-300">
                          <thead className="bg-stone-950 text-[10px] uppercase text-stone-400 border-b border-stone-800">
                            <tr>
                              <th className="p-2 w-8 text-center">No</th>
                              <th className="p-2 w-20">Jenis</th>
                              <th className="p-2">Nama Part / Jasa</th>
                              <th className="p-2 w-36">Part Number</th>
                              <th className="p-2 w-20 text-right">Qty</th>
                              <th className="p-2 w-20">Satuan</th>
                              <th className="p-2 w-48">Remark</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-800/60">
                            {parts.map((p, pIdx) => (
                              <tr key={pIdx} className="hover:bg-stone-900/40">
                                <td className="p-2 text-center text-stone-500">{pIdx + 1}</td>
                                <td className="p-2 font-bold text-amber-400">{p.jenis}</td>
                                <td className="p-2 font-semibold text-stone-100">{p.namaPart}</td>
                                <td className="p-2 text-stone-400 font-mono">{p.partNumber || '-'}</td>
                                <td className="p-2 text-right font-bold text-amber-300">{p.qty}</td>
                                <td className="p-2 text-stone-400">{p.satuan}</td>
                                <td className="p-2 text-stone-400 text-[10px]">{p.remark || '-'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* TAMPILAN TABEL RINGKAS */
          <div className="overflow-x-auto rounded-xl border border-stone-800">
            <table className="w-full text-left text-xs text-stone-300">
              <thead className="bg-stone-950 text-[10px] font-mono uppercase text-stone-400 border-b border-stone-800">
                <tr>
                  <th className="px-2 py-2.5 whitespace-nowrap">No. MO</th>
                  <th className="px-2 py-2.5 whitespace-nowrap">Unit</th>
                  <th className="px-2 py-2.5 whitespace-nowrap">Start &amp; End</th>
                  <th className="px-2 py-2.5 whitespace-nowrap text-right">Downtime (Jam)</th>
                  <th className="px-2.5 py-2.5 min-w-[260px] w-[24%]">Komponen &amp; Problem</th>
                  <th className="px-2.5 py-2.5 min-w-[270px] w-[25%]">Action Pekerjaan Terakhir</th>
                  <th className="px-2 py-2.5 min-w-[165px] whitespace-nowrap">Part Replacement</th>
                  <th className="px-2 py-2.5 whitespace-nowrap">PIC</th>
                  <th className="px-2 py-2.5 text-center whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-800/60 font-mono text-[11px]">
                {displayedBreakdowns.map((b) => {
                  const parts = extractAllPartsFromRecord(b);
                  const moNumber = b.noMaintenanceOrder || b.noNotifikasi || '-';

                  // Ambil update PALING BARU secara kronologis (aman untuk newest-first maupun oldest-first)
                  const latestUp = getLatestBreakdownUpdate(b);

                  // Hitung Total Downtime (Jam) berdasarkan jam kerja 07.00–12.00 & 13.00–16.00 (8 jam/hari)
                  // Sabtu/Minggu libur kecuali ada catatan update di tanggal tersebut; belum Ready dihitung berjalan
                  const downtimeInfo = calculateWorkingDowntime(b);

                  // Tanggal awal laporan & jam (bila tersedia)
                  const initialReportDate = downtimeInfo.startInfo.date || b.tanggal || '-';
                  const initialReportTime = downtimeInfo.startInfo.timeLabel;

                  // Tanggal & jam selesai unit status READY
                  const readyDate = downtimeInfo.isRunning || downtimeInfo.isPlanning ? '' : downtimeInfo.endInfo.date;
                  const readyTime = downtimeInfo.isRunning || downtimeInfo.isPlanning ? '' : downtimeInfo.endInfo.timeLabel;

                  // Problem awal berdasarkan laporan awal
                  const initialProblemText = b.detailProblem || b.detailKerusakan || '-';

                  // Action pekerjaan terakhir berdasarkan update terbaru secara kronologis
                  const lastActionText =
                    latestUp?.detailPekerjaan ||
                    latestUp?.detailKerusakan ||
                    b.detailKerusakan ||
                    '';
                  const lastActionDate = latestUp?.tanggal || latestUp?.startJob || '';
                  const lastActionTime = latestUp?.jamFinish || latestUp?.jamStart || '';

                  return (
                    <tr
                      key={b.id}
                      className="hover:bg-stone-800/40 transition group cursor-pointer align-top"
                      onClick={() => setActiveModalRecord(b)}
                    >
                      {/* 1. No. MO */}
                      <td className="px-2 py-2.5 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBreakdownForPartReq(b);
                            setShowPartReqModal(true);
                          }}
                          className="flex items-center gap-1 text-left group/mo cursor-pointer"
                          title="Klik untuk melihat daftar part yang dibutuhkan unit & export PDF ke Malang"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 group-hover/mo:scale-125 transition shrink-0" />
                          <span className="font-black text-amber-400 underline decoration-amber-500/50 group-hover/mo:decoration-amber-300 group-hover/mo:text-amber-300 flex items-center gap-0.5 text-[10.5px]">
                            {moNumber}
                            <ExternalLink className="w-2.5 h-2.5 text-amber-400/80" />
                          </span>
                        </button>
                        <span className="text-[9px] text-stone-500 block pl-2.5">
                          {b.noNotifikasi}
                        </span>
                      </td>

                      {/* 2. Unit */}
                      <td className="px-2 py-2.5 whitespace-nowrap">
                        <div className="font-bold text-stone-100 text-[11px]">{b.noUnit}</div>
                        <div className="text-[9.5px] text-stone-400 truncate max-w-[110px]" title={b.namaAlat || b.noLama || '-'}>
                          {b.namaAlat || b.noLama || '-'}
                        </div>
                        <div className="text-[8.5px] text-stone-500 font-sans truncate max-w-[110px]">{b.jenis || '-'}</div>
                      </td>

                      {/* 3. Start & End */}
                      <td className="px-2 py-2.5 whitespace-nowrap">
                        <div className="text-[9.5px] text-stone-400">
                          S:{' '}
                          <span className="text-stone-100 font-semibold">{initialReportDate}</span>
                          {initialReportTime && (
                            <span className="text-stone-500 ml-1">{initialReportTime}</span>
                          )}
                        </div>
                        <div className="text-[9.5px] text-stone-400 mt-0.5">
                          E:{' '}
                          {readyDate ? (
                            <>
                              <span className="text-emerald-400 font-semibold">{readyDate}</span>
                              {readyTime && (
                                <span className="text-emerald-500/70 ml-1">{readyTime}</span>
                              )}
                            </>
                          ) : downtimeInfo.isPlanning ? (
                            <span className="text-sky-400/80 italic font-sans">Planning</span>
                          ) : (
                            <span className="text-amber-400/80 italic font-sans">Belum Ready</span>
                          )}
                        </div>
                      </td>

                      {/* 4. Downtime (Jam) */}
                      <td
                        className="px-2 py-2.5 whitespace-nowrap text-right"
                        title={downtimeInfo.tooltip}
                      >
                        <div
                          className={`text-[11px] font-black tabular-nums ${
                            downtimeInfo.isPlanning
                              ? 'text-sky-400'
                              : downtimeInfo.isRunning
                              ? 'text-amber-400'
                              : 'text-emerald-400'
                          }`}
                        >
                          {downtimeInfo.formatted}
                        </div>
                        {downtimeInfo.isRunning && (
                          <div className="text-[8.5px] text-amber-400/75 font-sans mt-0.5">
                            Berjalan
                          </div>
                        )}
                        {downtimeInfo.includedWeekendDates.length > 0 && (
                          <div className="text-[8.5px] text-stone-400 font-sans mt-0.5">
                            +{downtimeInfo.includedWeekendDates.length} hr Sab/Min
                          </div>
                        )}
                      </td>

                      {/* 5. Komponen & Problem (Berdasarkan Laporan Awal) — Ruang Lebih Lebar */}
                      <td className="px-2.5 py-2.5 min-w-[260px] w-[24%]">
                        <div className="flex items-center gap-1 flex-wrap mb-1">
                          <span className="inline-block px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-rose-950/80 text-rose-300 border border-rose-800/50">
                            {b.component || 'Other'}
                          </span>
                          {(() => {
                            const t = (b.breakdownType || 'UNSCHEDULE').toUpperCase().trim();
                            const shortCode = t === 'SCHEDULE' ? 'SC' : t === 'ACCIDENT' ? 'Acc' : t === 'BACKLOG' ? 'BL' : 'Uns';
                            const fullLabel = t === 'SCHEDULE' ? 'Schedule' : t === 'ACCIDENT' ? 'Accident' : t === 'BACKLOG' ? 'Backlog' : 'Unschedule';
                            const badgeStyle =
                              t === 'SCHEDULE'
                                ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                : t === 'ACCIDENT'
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                : t === 'BACKLOG'
                                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                                : 'bg-amber-500/20 text-amber-300 border border-amber-500/30';
                            return (
                              <span
                                className={`px-1 py-0.5 rounded text-[9.5px] font-bold font-mono inline-block ${badgeStyle}`}
                                title={`Breakdown Type: ${fullLabel} (${shortCode})`}
                              >
                                {shortCode}
                              </span>
                            );
                          })()}
                        </div>
                        <div className="text-stone-200 font-sans whitespace-normal break-words leading-relaxed text-[11px] line-clamp-4" title={initialProblemText}>
                          {initialProblemText}
                        </div>
                      </td>

                      {/* 6. Action Pekerjaan Terakhir — Ruang Lebih Lebar */}
                      <td className="px-2.5 py-2.5 min-w-[270px] w-[25%]">
                        {lastActionText ? (
                          <>
                            <div className="text-stone-100 font-sans whitespace-normal break-words leading-relaxed text-[11px] line-clamp-4" title={lastActionText}>
                              {lastActionText}
                            </div>
                            {lastActionDate && (
                              <div className="text-[9px] text-stone-500 mt-1">
                                Update: {lastActionDate}
                                {lastActionTime ? ` • ${lastActionTime}` : ''}
                              </div>
                            )}
                          </>
                        ) : (
                          <span className="text-stone-500 italic text-[10px] font-sans">
                            Belum ada update tindakan
                          </span>
                        )}
                      </td>

                      {/* 7. Part Replacement */}
                      <td className="px-2 py-2.5 min-w-[165px]">
                        {parts.length === 0 ? (
                          <span className="text-stone-500 italic text-[9.5px] font-sans">
                            Tidak ada part
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {parts.slice(0, 3).map((p, idx) => (
                              <span
                                key={idx}
                                className="px-1.5 py-0.5 rounded text-[9.5px] bg-stone-950 text-stone-300 border border-stone-800 flex items-center gap-1"
                                title={`PN: ${p.partNumber || '-'} (${p.qty} ${p.satuan})`}
                              >
                                <Package className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                                <span className="font-semibold text-stone-200 truncate max-w-[100px]">
                                  {p.namaPart}
                                </span>
                                <span className="text-amber-400 font-bold">
                                  x{p.qty}
                                </span>
                              </span>
                            ))}
                            {parts.length > 3 && (
                              <span className="px-1.5 py-0.5 rounded text-[9.5px] bg-stone-800 text-stone-400 font-bold">
                                +{parts.length - 3} lainnya
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* 8. PIC */}
                      <td className="px-2 py-2.5 font-sans max-w-[130px]">
                        {(() => {
                          const pics = [latestUp?.pic1 || b.pic1, latestUp?.pic2 || b.pic2, latestUp?.pic3 || b.pic3].filter(Boolean).join(', ') || '-';
                          return (
                            <>
                              <div className="text-amber-300 font-medium text-[10.5px] break-words leading-snug">
                                {pics}
                              </div>
                              <div className="text-[9px] text-stone-500 truncate" title={b.pelapor || '-'}>
                                Pel: {b.pelapor || '-'}
                              </div>
                            </>
                          );
                        })()}
                      </td>

                      {/* 9. Tombol Detail & Kebutuhan Part */}
                      <td className="px-2 py-2.5 whitespace-nowrap text-center" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-1.5">
                          {/* Print Dokumen MO */}
                          {canPrintPreview && (
                            <button
                              type="button"
                              onClick={() => handlePreviewSingleMO(b)}
                              className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700 transition cursor-pointer"
                              title="Pratinjau / Print PDF untuk MO Ini"
                            >
                              <Printer className="w-3.5 h-3.5 text-amber-400" />
                            </button>
                          )}

                          {/* Print Dokumen Riwayat Unit sesuai Filter & Mode View aktif */}
                          {canPrintPreview && (
                            <button
                              type="button"
                              onClick={() => handlePreviewUnitHistory(b.noUnit)}
                              className="px-2 py-1.5 rounded-lg bg-blue-950/60 hover:bg-blue-900 text-blue-300 border border-blue-800/40 text-[10.5px] font-bold font-mono transition flex items-center gap-1 cursor-pointer"
                              title={`Pratinjau / Print Riwayat Unit ${b.noUnit} sesuai Filter & mode ${viewMode === 'TABLE' ? 'Tabel Ringkas' : 'Kartu No MO'}`}
                            >
                              <Truck className="w-3.5 h-3.5 text-blue-400" />
                              <span>Unit</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBreakdownForPartReq(b);
                              setShowPartReqModal(true);
                            }}
                            className="px-2 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 border border-rose-800/40 text-[10.5px] font-bold font-mono transition flex items-center gap-1 cursor-pointer"
                            title="Lihat Kebutuhan Part & Export PDF ke Malang"
                          >
                            <Package className="w-3.5 h-3.5 text-rose-400" />
                            <span>Part</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setActiveModalRecord(b)}
                            className="px-2 py-1.5 rounded-lg bg-stone-800 hover:bg-amber-500 hover:text-stone-950 text-stone-300 font-mono text-[10.5px] font-bold border border-stone-700 transition flex items-center gap-1 cursor-pointer"
                            title="Buka Detail Lengkap Kasus"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Detail</span>
                          </button>

                          {canDelete && onDeleteBreakdown && (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmTarget(b)}
                              className="p-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 text-rose-400 border border-rose-800/40 transition cursor-pointer"
                              title="Hapus Laporan Breakdown"
                            >
                              <Trash2 className="w-3 h-3" />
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

      {/* MODAL KOMPREHENSIF: DETAIL BREAKDOWN & RIWAYAT PART */}
      {activeModalRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-stone-950/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-stone-900 border border-stone-800 rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 sm:p-6 border-b border-stone-800 flex items-start justify-between gap-4 bg-stone-950/60">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                  <Hash className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-lg text-xs font-mono font-black bg-amber-500/20 text-amber-300 border border-amber-500/40">
                      MO: {activeModalRecord.noMaintenanceOrder || activeModalRecord.noNotifikasi}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-lg text-xs font-mono font-bold ${
                        (activeModalRecord.statusUnit || '').toUpperCase().trim() === 'READY'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                          : (activeModalRecord.statusUnit || '').toUpperCase().trim() === 'PLANNING'
                          ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                          : 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                      }`}
                    >
                      {activeModalRecord.statusUnit || 'BREAKDOWN'}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-black text-stone-100 font-mono mt-1">
                    {activeModalRecord.noUnit} {activeModalRecord.namaAlat ? `- ${activeModalRecord.namaAlat}` : ''} ({activeModalRecord.jenis || '-'})
                  </h3>
                  <p className="text-xs text-stone-400">
                    Tanggal {activeModalRecord.statusUnit === 'PLANNING' ? 'Temuan' : 'Breakdown'}: {activeModalRecord.tanggal || '-'} | HM: {activeModalRecord.hm || '-'} | Lokasi: {activeModalRecord.lokasi || '-'}
                    {activeModalRecord.plannedExecutionDate ? ` | Rencana Eksekusi: ${activeModalRecord.plannedExecutionDate}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {canExport && (
                  <button
                    type="button"
                    onClick={handlePrintModal}
                    className="p-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-300 transition"
                    title="Cetak Laporan MO Ini"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveModalRecord(null)}
                  className="p-2 rounded-xl bg-stone-800 hover:bg-rose-900/60 hover:text-rose-300 text-stone-400 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Sub Navigation Tabs */}
            <div className="flex items-center gap-2 px-6 pt-3 border-b border-stone-800 bg-stone-900 font-mono text-xs overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveModalTab('PARTS')}
                className={`flex items-center gap-2 pb-3 px-2 border-b-2 font-bold transition whitespace-nowrap ${
                  activeModalTab === 'PARTS'
                    ? 'border-amber-400 text-amber-400'
                    : 'border-transparent text-stone-400 hover:text-stone-200'
                }`}
              >
                <Package className="w-4 h-4" />
                <span>Rincian Spare Part &amp; Jasa Diganti ({extractAllPartsFromRecord(activeModalRecord).length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveModalTab('PROBLEM')}
                className={`flex items-center gap-2 pb-3 px-2 border-b-2 font-bold transition whitespace-nowrap ${
                  activeModalTab === 'PROBLEM'
                    ? 'border-amber-400 text-amber-400'
                    : 'border-transparent text-stone-400 hover:text-stone-200'
                }`}
              >
                <Wrench className="w-4 h-4" />
                <span>Detail Problem &amp; Kerusakan</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveModalTab('TIMELINE')}
                className={`flex items-center gap-2 pb-3 px-2 border-b-2 font-bold transition whitespace-nowrap ${
                  activeModalTab === 'TIMELINE'
                    ? 'border-amber-400 text-amber-400'
                    : 'border-transparent text-stone-400 hover:text-stone-200'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>Timeline Progress Harian</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveModalTab('WAREHOUSE')}
                className={`flex items-center gap-2 pb-3 px-2 border-b-2 font-bold transition whitespace-nowrap ${
                  activeModalTab === 'WAREHOUSE'
                    ? 'border-amber-400 text-amber-400'
                    : 'border-transparent text-stone-400 hover:text-stone-200'
                }`}
              >
                <Layers className="w-4 h-4" />
                <span>Transaksi Gudang Part (Modul 6)</span>
              </button>
            </div>

            {/* Modal Body Scrollable */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1">
              {/* TAB 1: RINCIAN SPARE PART & JASA */}
              {activeModalTab === 'PARTS' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold font-mono text-stone-200 uppercase tracking-wide">
                        Daftar Spare Part &amp; Pekerjaan Jasa Terpasang
                      </h4>
                      <p className="text-xs text-stone-400">
                        Histori suku cadang yang digunakan untuk memperbaiki unit dengan No MO {activeModalRecord.noMaintenanceOrder || activeModalRecord.noNotifikasi}
                      </p>
                    </div>
                  </div>

                  {extractAllPartsFromRecord(activeModalRecord).length === 0 ? (
                    <div className="py-10 text-center rounded-2xl bg-stone-950/40 border border-dashed border-stone-800">
                      <Package className="w-8 h-8 text-stone-600 mx-auto mb-2" />
                      <p className="text-xs text-stone-300 font-mono font-bold">
                        Belum Ada Spare Part yang Dicatat pada MO Ini.
                      </p>
                      <p className="text-[11px] text-stone-500 mt-1">
                        Perbaikan mungkin hanya berupa pekerjaan jasa, penyetelan, atau pengelasan tanpa pergantian suku cadang.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-stone-800">
                      <table className="w-full text-left text-xs text-stone-300">
                        <thead className="bg-stone-950 text-[10px] font-mono uppercase text-stone-400 border-b border-stone-800">
                          <tr>
                            <th className="px-3 py-3 w-10 text-center">No</th>
                            <th className="px-3 py-3 w-20">Jenis</th>
                            <th className="px-3 py-3">Nama Spare Part / Jasa</th>
                            <th className="px-3 py-3">Part Number</th>
                            <th className="px-3 py-3 text-right">Qty</th>
                            <th className="px-3 py-3">Satuan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-800/60 font-mono">
                          {extractAllPartsFromRecord(activeModalRecord).map((item, idx) => (
                            <tr key={idx} className="hover:bg-stone-800/30">
                              <td className="px-3 py-3 text-center text-stone-500">{idx + 1}</td>
                              <td className="px-3 py-3">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    item.jenis === 'Part'
                                      ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                      : 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                                  }`}
                                >
                                  {item.jenis}
                                </span>
                              </td>
                              <td className="px-3 py-3 font-bold text-stone-100 font-sans text-xs">
                                {item.namaPart}
                              </td>
                              <td className="px-3 py-3 text-amber-400 font-mono">
                                {item.partNumber || '-'}
                              </td>
                              <td className="px-3 py-3 text-right font-bold text-stone-100">
                                {item.qty}
                              </td>
                              <td className="px-3 py-3 text-stone-400">
                                {item.satuan}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: DETAIL PROBLEM & KERUSAKAN */}
              {activeModalTab === 'PROBLEM' && (
                <div className="space-y-4 font-mono text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="bg-stone-950/60 border border-stone-800 p-4 rounded-xl space-y-2">
                      <span className="text-[10px] text-stone-500 block uppercase">KOMPONEN UTAMA RUSAK</span>
                      <div className="text-base font-bold text-rose-400">
                        {activeModalRecord.component || 'Other'}
                      </div>
                    </div>

                    <div className="bg-stone-950/60 border border-stone-800 p-4 rounded-xl space-y-2">
                      <span className="text-[10px] text-stone-500 block uppercase">PELAPOR &amp; JABATAN</span>
                      <div className="text-sm font-bold text-stone-200">
                        {activeModalRecord.pelapor || '-'}
                      </div>
                      <div className="text-[11px] text-stone-400">
                        {activeModalRecord.jabatan || '-'}
                      </div>
                    </div>
                  </div>

                  <div className="bg-stone-950/60 border border-stone-800 p-4 rounded-xl space-y-2">
                    <span className="text-[10px] text-stone-500 block uppercase">PROBLEM AWAL SAAT LAPORAN DIBUAT</span>
                    <p className="text-stone-300 font-sans leading-relaxed text-sm whitespace-pre-wrap">
                      {activeModalRecord.detailProblem || '-'}
                    </p>
                  </div>

                  <div className="bg-stone-950/60 border border-stone-800 p-4 rounded-xl space-y-2">
                    <span className="text-[10px] text-stone-500 block uppercase">DETAIL KERUSAKAN &amp; TINDAKAN PERBAIKAN</span>
                    <p className="text-stone-300 font-sans leading-relaxed text-sm whitespace-pre-wrap">
                      {activeModalRecord.detailKerusakan || 'Belum ada catatan detail tindakan perbaikan lanjutan.'}
                    </p>
                  </div>

                  {activeModalRecord.remark && (
                    <div className="bg-stone-950/60 border border-stone-800 p-4 rounded-xl space-y-2">
                      <span className="text-[10px] text-stone-500 block uppercase">CATATAN KHUSUS / REMARK</span>
                      <p className="text-amber-300 font-sans leading-relaxed text-sm">
                        {activeModalRecord.remark}
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                    <div className="p-3 bg-stone-950 rounded-xl border border-stone-800">
                      <span className="text-[10px] text-stone-500 block">MEKANIK PIC 1:</span>
                      <span className="text-stone-200 font-bold">{activeModalRecord.pic1 || '-'}</span>
                    </div>
                    <div className="p-3 bg-stone-950 rounded-xl border border-stone-800">
                      <span className="text-[10px] text-stone-500 block">MEKANIK PIC 2:</span>
                      <span className="text-stone-200 font-bold">{activeModalRecord.pic2 || '-'}</span>
                    </div>
                    <div className="p-3 bg-stone-950 rounded-xl border border-stone-800">
                      <span className="text-[10px] text-stone-500 block">MEKANIK PIC 3:</span>
                      <span className="text-stone-200 font-bold">{activeModalRecord.pic3 || '-'}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: TIMELINE PROGRESS HARIAN */}
              {activeModalTab === 'TIMELINE' && (
                <div className="space-y-4">
                  <div>
                    <h4 className="text-sm font-bold font-mono text-stone-200 uppercase tracking-wide">
                      Kronologi &amp; Riwayat Update Pekerjaan
                    </h4>
                    <p className="text-xs text-stone-400">
                      Catatan perkembangan perbaikan hari demi hari sampai unit berstatus READY
                    </p>
                  </div>

                  {(!activeModalRecord.riwayatUpdate || activeModalRecord.riwayatUpdate.length === 0) ? (
                    <div className="p-4 rounded-xl bg-stone-950/60 border border-stone-800 text-xs font-mono space-y-2">
                      <div className="flex items-center gap-2 text-amber-400 font-bold">
                        <Clock className="w-4 h-4" />
                        <span>Update Terkini (Sub Modul 2)</span>
                      </div>
                      <p className="text-stone-300 font-sans">
                        Start Job: {activeModalRecord.startJob || activeModalRecord.tanggal || '-'}
                        {(activeModalRecord.jamStart || activeModalRecord.jamFinish) && (
                          <span className="text-amber-300 font-mono ml-2">
                            ({activeModalRecord.jamStart || '--:--'} - {activeModalRecord.jamFinish || '--:--'})
                          </span>
                        )}{' '}
                        | Progress: {activeModalRecord.progress || 'On Progress'} | Status: {activeModalRecord.statusUnit || 'BREAKDOWN'}
                      </p>
                      <p className="text-stone-400 font-sans text-xs">
                        {activeModalRecord.detailKerusakan || 'Pekerjaan perbaikan langsung diselesaikan dalam satu siklus pengerjaan.'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3 relative before:absolute before:inset-0 before:left-3.5 before:w-0.5 before:bg-stone-800">
                      {activeModalRecord.riwayatUpdate.map((entry, idx) => (
                        <div key={idx} className="relative flex items-start gap-3.5 pl-2">
                          <div className="w-3.5 h-3.5 rounded-full bg-amber-500 border-2 border-stone-900 shrink-0 mt-1 z-10" />
                          <div className="flex-1 bg-stone-950 border border-stone-800 rounded-xl p-3.5 space-y-1.5 font-mono text-xs">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-amber-400">
                                  {entry.startJob || '-'}
                                </span>
                                {(entry.jamStart || entry.jamFinish) && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono font-semibold">
                                    ⏱️ {entry.jamStart || '--:--'} - {entry.jamFinish || '--:--'}
                                  </span>
                                )}
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  entry.statusUnit === 'READY'
                                    ? 'bg-emerald-500/20 text-emerald-400'
                                    : entry.statusUnit === 'PLANNING'
                                    ? 'bg-sky-500/20 text-sky-300'
                                    : 'bg-rose-500/20 text-rose-400'
                                }`}
                              >
                                {entry.statusUnit} ({entry.progress})
                              </span>
                            </div>
                            <p className="text-stone-300 font-sans text-xs">
                              {entry.detailKerusakan || '-'}
                            </p>
                            {entry.partsJasa && entry.partsJasa.length > 0 && (
                              <div className="pt-1 text-[11px] text-stone-400">
                                <span className="text-stone-500">Part/Jasa: </span>
                                {entry.partsJasa.map((p) => `${p.namaPart} (${p.qty} ${p.satuan})`).join(', ')}
                              </div>
                            )}
                            <div className="pt-1 text-[10px] text-stone-500 flex items-center justify-between">
                              <span>Oleh: {entry.updatedBy || '-'}</span>
                              <span>PIC: {[entry.pic1, entry.pic2, entry.pic3].filter(Boolean).join(', ') || '-'}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: TRANSAKSI GUDANG PART (MODUL 6) */}
              {activeModalTab === 'WAREHOUSE' && (
                <div className="space-y-4">
                  <div>
                    <h4 className="text-sm font-bold font-mono text-stone-200 uppercase tracking-wide">
                      Pengeluaran Suku Cadang dari Gudang (Modul 6)
                    </h4>
                    <p className="text-xs text-stone-400">
                      Transaksi pengambilan barang logistik yang terhubung dengan No MO {activeModalRecord.noMaintenanceOrder || activeModalRecord.noNotifikasi}
                    </p>
                  </div>

                  {findWarehouseTransactionsForRecord(activeModalRecord).length === 0 ? (
                    <div className="py-10 text-center rounded-2xl bg-stone-950/40 border border-dashed border-stone-800">
                      <Layers className="w-8 h-8 text-stone-600 mx-auto mb-2" />
                      <p className="text-xs text-stone-300 font-mono font-bold">
                        Belum Ada Transaksi Gudang Suku Cadang Terkait
                      </p>
                      <p className="text-[11px] text-stone-500 mt-1 max-w-md mx-auto">
                        Pengeluaran spare part fisik di gudang dapat dicatat melalui Modul 6 (Transaksi Spare Part) dengan mereferensikan Maintenance Order ini.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {findWarehouseTransactionsForRecord(activeModalRecord).map((trx) => (
                        <div key={trx.id} className="bg-stone-950 border border-stone-800 rounded-xl p-4 space-y-2">
                          <div className="flex items-center justify-between text-xs font-mono">
                            <span className="font-bold text-amber-400">{trx.noTransaksi}</span>
                            <span className="text-stone-400">{trx.tanggal} {trx.jam}</span>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs font-mono">
                              <thead>
                                <tr className="text-stone-500 text-[10px] border-b border-stone-800">
                                  <th className="py-1">Part Number</th>
                                  <th className="py-1">Nama Barang</th>
                                  <th className="py-1 text-right">Qty Diminta</th>
                                  <th className="py-1 text-right">Qty Keluar</th>
                                  <th className="py-1">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-stone-800/40 text-[11px]">
                                {trx.items.map((it, idx) => (
                                  <tr key={idx}>
                                    <td className="py-1.5 text-stone-400">{it.partNumber || '-'}</td>
                                    <td className="py-1.5 text-stone-200 font-bold">{it.namaBarang}</td>
                                    <td className="py-1.5 text-right">{it.qtyDiminta} {it.satuan}</td>
                                    <td className="py-1.5 text-right text-emerald-400 font-bold">
                                      {it.qtyDikeluarkan} {it.satuan}
                                    </td>
                                    <td className="py-1.5">
                                      <span className="text-[10px] text-stone-400">{it.statusKetersediaan}</span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 sm:p-5 border-t border-stone-800 bg-stone-950/80 flex items-center justify-between gap-3">
              <div>
                {canDelete && onDeleteBreakdown && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = activeModalRecord;
                      setActiveModalRecord(null);
                      setDeleteConfirmTarget(target);
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-950/60 hover:bg-rose-900/80 text-rose-300 border border-rose-800/40 text-xs font-bold transition cursor-pointer"
                    title="Hapus Laporan Breakdown"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Laporan</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                {canExport && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBreakdownForPartReq(activeModalRecord);
                      setShowPartReqModal(true);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-mono font-bold text-xs shadow-lg shadow-rose-600/20 transition active:scale-95"
                    title="Export PDF Kebutuhan Spare Part untuk Dikirim ke Malang"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Export PDF Part (Malang)</span>
                  </button>
                )}

                {canEdit && onNavigateToUpdate && (activeModalRecord.statusUnit || '').toUpperCase().trim() !== 'READY' && (
                  <button
                    type="button"
                    onClick={() => {
                      const rec = activeModalRecord;
                      setActiveModalRecord(null);
                      onNavigateToUpdate(rec);
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-stone-950 font-mono font-bold text-xs uppercase hover:bg-amber-400 transition"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Lanjutkan Update</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveModalRecord(null)}
                  className="px-4 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-300 font-mono text-xs transition"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Breakdown */}
      {deleteConfirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-stone-900 border border-stone-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
            <div className="flex items-center gap-3 pb-4 border-b border-stone-800">
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-stone-100">Konfirmasi Hapus Laporan</h3>
                <p className="text-xs text-stone-400">Tindakan ini permanen dan akan menghapus data dari Firestore.</p>
              </div>
            </div>

            <div className="mt-4 p-3.5 rounded-xl bg-stone-950/60 border border-stone-800 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-stone-400">No Notifikasi:</span>
                <span className="font-mono font-bold text-amber-400">{deleteConfirmTarget.noNotifikasi}</span>
              </div>
              {deleteConfirmTarget.noMaintenanceOrder && (
                <div className="flex justify-between">
                  <span className="text-stone-400">No MO:</span>
                  <span className="font-mono font-bold text-stone-200">{deleteConfirmTarget.noMaintenanceOrder}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-stone-400">Unit:</span>
                <span className="font-bold text-stone-200">{deleteConfirmTarget.noUnit} ({deleteConfirmTarget.jenis || '-'})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-400">Komponen:</span>
                <span className="text-stone-300">{deleteConfirmTarget.component || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-400">Tanggal:</span>
                <span className="text-stone-300">{deleteConfirmTarget.tanggal}</span>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmTarget(null)}
                className="px-4 py-2 rounded-xl bg-stone-800 text-stone-300 hover:bg-stone-700 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onDeleteBreakdown && deleteConfirmTarget) {
                    const res = onDeleteBreakdown(deleteConfirmTarget.id);
                    if (res && !res.success) {
                      alert(res.message);
                    }
                  }
                  setDeleteConfirmTarget(null);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-lg shadow-rose-900/30 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Ya, Hapus Laporan</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Kebutuhan Spare Part (Popup & Export PDF ke Malang) */}
      <PartRequirementModal
        breakdown={selectedBreakdownForPartReq}
        isOpen={showPartReqModal}
        onClose={() => {
          setShowPartReqModal(false);
          setSelectedBreakdownForPartReq(null);
        }}
        currentUser={currentUser}
        manpowerList={manpowerData}
      />

      {/* Modal Pratinjau PDF Riwayat Detail Breakdown */}
      <PdfPreviewModal
        isOpen={showPdfPreview}
        onClose={closePdfPreview}
        title={previewTitle || `PRATINJAU PDF — ${viewMode === 'TABLE' ? 'TABEL RINGKAS RIWAYAT BREAKDOWN' : 'KARTU NO MO & DETAIL BREAKDOWN'}`}
        subtitle={previewSubtitle || `PT BATU KALI WELANG AMPUH • Unit ${selectedUnit || 'Semua Unit'} • Mode: ${viewMode === 'TABLE' ? 'Tabel Ringkas' : 'Kartu No MO'}`}
        pdfBlobUrl={previewPdfUrl}
        filename={previewFilename}
        onDownload={canExport ? (previewDownloadFn || handleExportPDF) : undefined}
      />

      {/* Datalist Opsi PIC Mekanik dari Modul 2 Manpower */}
      <datalist id="pic-datalist">
        {manpowerData.map((m, idx) => (
          <option key={idx} value={m.nama}>
            {m.nama} ({m.jabatan || 'Teknisi'})
          </option>
        ))}
      </datalist>

      {/* Toast Notifikasi Aksi Berhasil */}
      {actionFeedback && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-2xl bg-emerald-500 text-stone-950 font-mono font-black text-xs shadow-2xl shadow-emerald-500/40 animate-bounce">
          <CheckCircle2 className="w-4 h-4 text-stone-950" />
          <span>{actionFeedback}</span>
        </div>
      )}
    </div>
  );
};
