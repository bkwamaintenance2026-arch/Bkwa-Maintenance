import React, { useState, useMemo, useEffect } from 'react';
import {
  FuelStockInputRecord,
  FuelTransferRecord,
  FuelDistributionRecord,
  OutFieldFuelRecord,
  OilDistributionRecord,
  InventoryPeriodBalance,
  UserAccount,
  ManpowerData,
} from '../../types';
import { exportFuelOilTransactionsToPDF, generateFuelOilTransactionsPDF } from '../../utils/pdfGenerator';
import { resolveFogSignatories } from '../../utils/reportSignatories';
import { getAllManpower, isDeveloper, canUserExportModule, canUserPrintPreviewModule } from '../../utils/storage';
import { PdfPreviewModal } from '../common/PdfPreviewModal';
import {
  X,
  FileDown,
  Printer,
  Calendar,
  Fuel,
  Droplet,
  Truck,
  Building2,
  CheckCircle2,
  ArrowRightLeft,
  Search,
  Filter,
  Layers,
  ChevronRight,
  UserCheck,
  ShieldCheck,
  ExternalLink,
  RotateCcw,
  FileCheck,
  Edit3,
  Eye,
  Save,
  Check,
  FileImage,
  Loader2,
} from 'lucide-react';
import { exportGeneratedPdfToJpg } from '../../utils/pdfToJpg';

interface ExportFuelOilReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  fuelStockInputs: FuelStockInputRecord[];
  fuelTransfers: FuelTransferRecord[];
  fuelDistributions: FuelDistributionRecord[];
  outFieldFuelRecords: OutFieldFuelRecord[];
  oilDistributions: OilDistributionRecord[];
  periodBalance?: InventoryPeriodBalance;
  currentUser: UserAccount;
  defaultCategory?: 'ALL' | 'TANGKI_UTAMA' | 'FUEL_TRUCK' | 'SPBU_LUAR' | 'OLI_PER_TIPE';
  manpowerList?: ManpowerData[];
  initialGroupBy?: 'NONE' | 'UNIT' | 'DATE';
  initialUnitFilter?: string;
  initialStartDate?: string;
  initialEndDate?: string;
}

const STORAGE_KEY_FOG = 'bkwa_fog_sig_pembuat';
const STORAGE_KEY_FOG_JABATAN = 'bkwa_fog_sig_pembuat_jabatan';
const STORAGE_KEY_INVENTORY = 'bkwa_fog_sig_diperiksa';
const STORAGE_KEY_INVENTORY_JABATAN = 'bkwa_fog_sig_diperiksa_jabatan';
const STORAGE_KEY_KABAG = 'bkwa_fog_sig_kabag';
const STORAGE_KEY_KABAG_JABATAN = 'bkwa_fog_sig_kabag_jabatan';

export const ExportFuelOilReportModal: React.FC<ExportFuelOilReportModalProps> = ({
  isOpen,
  onClose,
  fuelStockInputs,
  fuelTransfers,
  fuelDistributions,
  outFieldFuelRecords,
  oilDistributions,
  periodBalance,
  currentUser,
  defaultCategory = 'ALL',
  manpowerList: propManpowerList,
  initialGroupBy = 'NONE',
  initialUnitFilter = 'ALL',
  initialStartDate,
  initialEndDate,
}) => {
  const isDev = isDeveloper(currentUser);
  const canExport = isDev || canUserExportModule(currentUser, 4);
  const canPrintPreview = isDev || canUserPrintPreviewModule(currentUser, 4);

  // Category tab
  const [reportCategory, setReportCategory] = useState<
    'ALL' | 'TANGKI_UTAMA' | 'FUEL_TRUCK' | 'SPBU_LUAR' | 'OLI_PER_TIPE'
  >(defaultCategory);

  // Sort By & Pengelompokan Subtotal
  const [groupBy, setGroupBy] = useState<'NONE' | 'UNIT' | 'DATE'>(initialGroupBy);
  const [unitFilter, setUnitFilter] = useState<string>(initialUnitFilter);

  // Sync state if initial props change when opening
  useEffect(() => {
    if (isOpen) {
      setReportCategory(defaultCategory);
      if (initialGroupBy) setGroupBy(initialGroupBy);
      if (initialUnitFilter) setUnitFilter(initialUnitFilter);
      if (initialStartDate) setStartDate(initialStartDate);
      if (initialEndDate) setEndDate(initialEndDate);
    }
  }, [isOpen, defaultCategory, initialGroupBy, initialUnitFilter, initialStartDate, initialEndDate]);

  // Date filters
  const todayStr = new Date().toISOString().split('T')[0];
  const [startDate, setStartDate] = useState<string>(initialStartDate || '');
  const [endDate, setEndDate] = useState<string>(initialEndDate || '');
  const [activeDatePreset, setActiveDatePreset] = useState<string>(
    initialStartDate || initialEndDate ? 'custom' : 'all'
  );

  // Daftar personil Manpower Modul 2
  const effectiveManpowerList = useMemo(() => {
    if (propManpowerList && propManpowerList.length > 0) return propManpowerList;
    try {
      return getAllManpower();
    } catch {
      return [];
    }
  }, [propManpowerList]);

  // Resolusi otomatis penandatangan awal dari Manpower Modul 2:
  // 1. Petugas FOG = Yang membuat Laporan
  // 2. Petugas Inventory = Diperiksa oleh
  // 3. Kabag Workshop = Mengetahui & Menyetujui
  const resolvedFog = useMemo(() => {
    return resolveFogSignatories(effectiveManpowerList, currentUser);
  }, [effectiveManpowerList, currentUser]);

  // 1. Petugas FOG (Yang Membuat Laporan)
  const [petugasFog, setPetugasFog] = useState<string>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_FOG);
    return saved || resolvedFog.petugasFogName || 'Petugas FOG Lapangan';
  });
  const [petugasFogJabatan, setPetugasFogJabatan] = useState<string>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_FOG_JABATAN);
    return saved || resolvedFog.petugasFogJabatan || 'Petugas FOG';
  });

  // 2. Petugas Inventory (Diperiksa Oleh)
  const [petugasInventory, setPetugasInventory] = useState<string>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_INVENTORY);
    return saved || resolvedFog.petugasInventoryName || 'Petugas Inventory';
  });
  const [petugasInventoryJabatan, setPetugasInventoryJabatan] = useState<string>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_INVENTORY_JABATAN);
    return saved || resolvedFog.petugasInventoryJabatan || 'Petugas Inventory';
  });

  // 3. Kabag Workshop (Mengetahui & Menyetujui)
  const [kabagWorkshop, setKabagWorkshop] = useState<string>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_KABAG);
    return saved || resolvedFog.kabagWorkshopName || 'Kabag Workshop';
  });
  const [kabagWorkshopJabatan, setKabagWorkshopJabatan] = useState<string>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_KABAG_JABATAN);
    return saved || resolvedFog.kabagWorkshopJabatan || 'Kabag Workshop';
  });

  // Toggle mode ketik manual
  const [customFogInput, setCustomFogInput] = useState(false);
  const [customInventoryInput, setCustomInventoryInput] = useState(false);
  const [customKabagInput, setCustomKabagInput] = useState(false);

  // Sinkronisasi default jika belum ada di localStorage
  useEffect(() => {
    if (!localStorage.getItem(STORAGE_KEY_FOG) && resolvedFog.petugasFogName) {
      setPetugasFog(resolvedFog.petugasFogName);
      setPetugasFogJabatan(resolvedFog.petugasFogJabatan);
    }
    if (!localStorage.getItem(STORAGE_KEY_INVENTORY) && resolvedFog.petugasInventoryName) {
      setPetugasInventory(resolvedFog.petugasInventoryName);
      setPetugasInventoryJabatan(resolvedFog.petugasInventoryJabatan);
    }
    if (!localStorage.getItem(STORAGE_KEY_KABAG) && resolvedFog.kabagWorkshopName) {
      setKabagWorkshop(resolvedFog.kabagWorkshopName);
      setKabagWorkshopJabatan(resolvedFog.kabagWorkshopJabatan);
    }
  }, [resolvedFog]);

  // Save signatory edits to localStorage
  useEffect(() => {
    if (petugasFog) localStorage.setItem(STORAGE_KEY_FOG, petugasFog);
    if (petugasFogJabatan) localStorage.setItem(STORAGE_KEY_FOG_JABATAN, petugasFogJabatan);
  }, [petugasFog, petugasFogJabatan]);

  useEffect(() => {
    if (petugasInventory) localStorage.setItem(STORAGE_KEY_INVENTORY, petugasInventory);
    if (petugasInventoryJabatan) localStorage.setItem(STORAGE_KEY_INVENTORY_JABATAN, petugasInventoryJabatan);
  }, [petugasInventory, petugasInventoryJabatan]);

  useEffect(() => {
    if (kabagWorkshop) localStorage.setItem(STORAGE_KEY_KABAG, kabagWorkshop);
    if (kabagWorkshopJabatan) localStorage.setItem(STORAGE_KEY_KABAG_JABATAN, kabagWorkshopJabatan);
  }, [kabagWorkshop, kabagWorkshopJabatan]);

  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string>('');

  const handleSaveSignatories = () => {
    if (petugasFog) localStorage.setItem(STORAGE_KEY_FOG, petugasFog);
    if (petugasFogJabatan) localStorage.setItem(STORAGE_KEY_FOG_JABATAN, petugasFogJabatan);
    if (petugasInventory) localStorage.setItem(STORAGE_KEY_INVENTORY, petugasInventory);
    if (petugasInventoryJabatan) localStorage.setItem(STORAGE_KEY_INVENTORY_JABATAN, petugasInventoryJabatan);
    if (kabagWorkshop) localStorage.setItem(STORAGE_KEY_KABAG, kabagWorkshop);
    if (kabagWorkshopJabatan) localStorage.setItem(STORAGE_KEY_KABAG_JABATAN, kabagWorkshopJabatan);

    setSaveSuccessMsg('Pengesahan Disimpan!');
    setTimeout(() => {
      setSaveSuccessMsg('');
    }, 3500);
  };

  // Search filter inside preview table
  const [previewSearch, setPreviewSearch] = useState<string>('');
  const [previewTab, setPreviewTab] = useState<'tangki' | 'ft' | 'spbu' | 'oli'>('tangki');

  // Quick Date Preset Handlers
  const handleSetPreset = (preset: 'today' | '7days' | '30days' | 'this_month' | 'last_month' | 'all') => {
    setActiveDatePreset(preset);
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth(); // 0-indexed

    if (preset === 'today') {
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (preset === '7days') {
      const past7 = new Date();
      past7.setDate(past7.getDate() - 6);
      setStartDate(past7.toISOString().split('T')[0]);
      setEndDate(todayStr);
    } else if (preset === '30days') {
      const past30 = new Date();
      past30.setDate(past30.getDate() - 29);
      setStartDate(past30.toISOString().split('T')[0]);
      setEndDate(todayStr);
    } else if (preset === 'this_month') {
      const firstDay = new Date(curYear, curMonth, 1);
      const lastDay = new Date(curYear, curMonth + 1, 0);
      setStartDate(firstDay.toISOString().split('T')[0]);
      setEndDate(lastDay.toISOString().split('T')[0]);
    } else if (preset === 'last_month') {
      const firstDayLastMonth = new Date(curYear, curMonth - 1, 1);
      const lastDayLastMonth = new Date(curYear, curMonth, 0);
      setStartDate(firstDayLastMonth.toISOString().split('T')[0]);
      setEndDate(lastDayLastMonth.toISOString().split('T')[0]);
    } else {
      // all
      setStartDate('');
      setEndDate('');
    }
  };

  const handleResetFilter = () => {
    setStartDate('');
    setEndDate('');
    setActiveDatePreset('all');
    setPreviewSearch('');
  };

  // Helper date checker
  const matchDate = (tgl?: string) => {
    if (!tgl) return true;
    const cleanTgl = tgl.trim().split('T')[0];
    if (startDate && cleanTgl < startDate) return false;
    if (endDate && cleanTgl > endDate) return false;
    return true;
  };

  // Daftar unit unik untuk filter unit
  const availableUnits = useMemo(() => {
    const set = new Set<string>();
    fuelDistributions.forEach((d) => {
      if (d.cnAlat) set.add(d.cnAlat.trim().toUpperCase());
    });
    outFieldFuelRecords.forEach((r) => {
      if (r.cnNew) set.add(r.cnNew.trim().toUpperCase());
    });
    oilDistributions.forEach((o) => {
      if (o.noUnit) set.add(o.noUnit.trim().toUpperCase());
    });
    return Array.from(set).sort();
  }, [fuelDistributions, outFieldFuelRecords, oilDistributions]);

  // Helper unit checker
  const matchUnit = (unitCode?: string) => {
    if (!unitFilter || unitFilter === 'ALL') return true;
    return (unitCode || '').trim().toUpperCase() === unitFilter.trim().toUpperCase();
  };

  // Filtered Datasets
  const filteredStockInputs = useMemo(() => {
    return fuelStockInputs.filter((r) => matchDate(r.tanggal));
  }, [fuelStockInputs, startDate, endDate]);

  const filteredTransfers = useMemo(() => {
    return fuelTransfers.filter((r) => matchDate(r.tanggal));
  }, [fuelTransfers, startDate, endDate]);

  const filteredDistributions = useMemo(() => {
    return fuelDistributions.filter((r) => matchDate(r.tanggal) && matchUnit(r.cnAlat));
  }, [fuelDistributions, startDate, endDate, unitFilter]);

  const filteredOutField = useMemo(() => {
    return outFieldFuelRecords.filter((r) => matchDate(r.tanggal) && matchUnit(r.cnNew));
  }, [outFieldFuelRecords, startDate, endDate, unitFilter]);

  const filteredOilDist = useMemo(() => {
    return oilDistributions.filter((r) => matchDate(r.tanggal) && matchUnit(r.noUnit));
  }, [oilDistributions, startDate, endDate, unitFilter]);

  // Aggregate Metrics
  const metrics = useMemo(() => {
    const totalMasukTangki = filteredStockInputs.reduce(
      (acc, r) => acc + (Number(r.actualQtyFlowmeter) || Number(r.qtySupplier) || 0),
      0
    );
    const totalTransferFT = filteredTransfers.reduce((acc, r) => acc + (Number(r.qty) || 0), 0);
    const totalDistribusiFT = filteredDistributions.reduce((acc, r) => acc + (Number(r.qty) || 0), 0);
    const totalOutFieldLiter = filteredOutField.reduce((acc, r) => acc + (Number(r.jmlLtr) || 0), 0);
    const totalOutFieldNominal = filteredOutField.reduce(
      (acc, r) => acc + (Number(r.totalNominal) || Number(r.nominalFuelSetelahPembulatan) || 0),
      0
    );
    const totalKonsumsiSolarQuarry = totalDistribusiFT + totalOutFieldLiter;

    // Rekapitulasi per tipe oli
    const oliPerTipeMap = new Map<string, { totalLiter: number; count: number }>();
    filteredOilDist.forEach((r) => {
      const tipe = (r.jenisOli || 'LAINNYA').trim();
      const cur = oliPerTipeMap.get(tipe) || { totalLiter: 0, count: 0 };
      cur.totalLiter += Number(r.qty) || 0;
      cur.count += 1;
      oliPerTipeMap.set(tipe, cur);
    });
    const totalSemuaOliLiter = Array.from(oliPerTipeMap.values()).reduce((acc, v) => acc + v.totalLiter, 0);

    return {
      totalMasukTangki,
      totalTransferFT,
      totalDistribusiFT,
      totalOutFieldLiter,
      totalOutFieldNominal,
      totalKonsumsiSolarQuarry,
      totalSemuaOliLiter,
      oliPerTipeList: Array.from(oliPerTipeMap.entries()),
    };
  }, [filteredStockInputs, filteredTransfers, filteredDistributions, filteredOutField, filteredOilDist]);

  // Grouped datasets for live preview table matching the PDF output
  const ftGroupedPreview = useMemo(() => {
    if (groupBy === 'NONE') return null;
    const map = new Map<string, { key: string; label: string; items: FuelDistributionRecord[]; subtotalLtr: number }>();
    filteredDistributions.forEach((item) => {
      const groupKey = groupBy === 'UNIT' ? (item.cnAlat || 'LAINNYA').trim() : (item.tanggal || '-');
      const label = groupBy === 'UNIT'
        ? `${item.cnAlat || 'LAINNYA'}${item.namaAlat ? ` • ${item.namaAlat}` : ''}`
        : `Tanggal: ${item.tanggal}`;
      const cur = map.get(groupKey) || { key: groupKey, label, items: [], subtotalLtr: 0 };
      cur.items.push(item);
      cur.subtotalLtr += Number(item.qty) || 0;
      map.set(groupKey, cur);
    });
    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [filteredDistributions, groupBy]);

  const spbuGroupedPreview = useMemo(() => {
    if (groupBy === 'NONE') return null;
    const map = new Map<string, { key: string; label: string; items: OutFieldFuelRecord[]; subtotalLtr: number; subtotalRp: number }>();
    filteredOutField.forEach((item) => {
      const groupKey = groupBy === 'UNIT' ? (item.cnNew || 'LAINNYA').trim() : (item.tanggal || '-');
      const label = groupBy === 'UNIT'
        ? `${item.cnNew || 'LAINNYA'}${item.namaAlat ? ` • ${item.namaAlat}` : ''}`
        : `Tanggal: ${item.tanggal}`;
      const cur = map.get(groupKey) || { key: groupKey, label, items: [], subtotalLtr: 0, subtotalRp: 0 };
      cur.items.push(item);
      cur.subtotalLtr += Number(item.jmlLtr) || 0;
      cur.subtotalRp += Number(item.totalNominal) || Number(item.nominalFuelSetelahPembulatan) || 0;
      map.set(groupKey, cur);
    });
    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [filteredOutField, groupBy]);

  const oliGroupedPreview = useMemo(() => {
    if (groupBy === 'NONE') return null;
    const map = new Map<string, { key: string; label: string; items: OilDistributionRecord[]; subtotalLtr: number }>();
    filteredOilDist.forEach((item) => {
      const groupKey = groupBy === 'UNIT' ? (item.noUnit || 'LAINNYA').trim() : (item.tanggal || '-');
      const label = groupBy === 'UNIT' ? `Unit: ${item.noUnit || 'LAINNYA'}` : `Tanggal: ${item.tanggal}`;
      const cur = map.get(groupKey) || { key: groupKey, label, items: [], subtotalLtr: 0 };
      cur.items.push(item);
      cur.subtotalLtr += Number(item.qty) || 0;
      map.set(groupKey, cur);
    });
    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [filteredOilDist, groupBy]);

  // State untuk Pratinjau Dokumen PDF
  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [previewFilename, setPreviewFilename] = useState<string>('');

  // Handle Pratinjau PDF Sebelum Download
  const handlePreviewPDF = () => {
    const result = generateFuelOilTransactionsPDF({
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      reportCategory,
      groupBy,
      unitFilter: unitFilter !== 'ALL' ? unitFilter : undefined,
      petugasFog,
      petugasFogJabatan,
      petugasInventory,
      petugasInventoryJabatan,
      kabagWorkshop,
      kabagWorkshopJabatan,
      currentUser,
      fuelStockInputs,
      fuelTransfers,
      fuelDistributions,
      outFieldFuelRecords,
      oilDistributions,
      periodBalance,
    });
    setPreviewPdfUrl(result.blobUrl);
    setPreviewFilename(result.filename);
    setShowPdfPreview(true);
  };

  // Handle Export PDF Langsung
  const handleExportPDF = () => {
    exportFuelOilTransactionsToPDF({
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      reportCategory,
      groupBy,
      unitFilter: unitFilter !== 'ALL' ? unitFilter : undefined,
      petugasFog,
      petugasFogJabatan,
      petugasInventory,
      petugasInventoryJabatan,
      kabagWorkshop,
      kabagWorkshopJabatan,
      currentUser,
      fuelStockInputs,
      fuelTransfers,
      fuelDistributions,
      outFieldFuelRecords,
      oilDistributions,
      periodBalance,
    });
  };

  const [isExportingJpg, setIsExportingJpg] = useState(false);

  const handleExportJPG = async () => {
    if (isExportingJpg) return;
    setIsExportingJpg(true);
    try {
      const result = generateFuelOilTransactionsPDF({
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        reportCategory,
        groupBy,
        unitFilter: unitFilter !== 'ALL' ? unitFilter : undefined,
        petugasFog,
        petugasFogJabatan,
        petugasInventory,
        petugasInventoryJabatan,
        kabagWorkshop,
        kabagWorkshopJabatan,
        currentUser,
        fuelStockInputs,
        fuelTransfers,
        fuelDistributions,
        outFieldFuelRecords,
        oilDistributions,
        periodBalance,
      });
      await exportGeneratedPdfToJpg(result);
    } finally {
      setIsExportingJpg(false);
    }
  };

  // Handle Native Browser Print Preview
  const handlePrint = () => {
    window.print();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4 overflow-y-auto overscroll-contain animate-fadeIn">
      <div className="bg-stone-900 border border-stone-800 rounded-2xl sm:rounded-3xl w-full max-w-5xl max-h-[90dvh] sm:max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden my-auto">
        {/* Header Modal */}
        <div className="shrink-0 flex items-center justify-between p-4 sm:p-6 border-b border-stone-800/80 bg-gradient-to-r from-stone-900 via-stone-900 to-stone-950">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 shadow-inner">
              <FileDown className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-stone-100 font-mono tracking-tight flex items-center gap-2">
                <span>EXPORT LAPORAN PDF BAHAN BAKAR & PELUMAS</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 font-bold border border-amber-500/30">
                  Resmi PT BKWA
                </span>
              </h2>
              <p className="text-xs text-stone-400 mt-0.5">
                Pelaporan Pemakaian Solar (Tangki Utama &amp; Fuel Truck), Pembelian SPBU Luar &amp; Penggunaan Oli per Tipe.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-stone-200 hover:bg-stone-800 rounded-xl transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-6 space-y-6">
          {/* ========================================================================= */}
          {/* 1. FILTER TANGGAL (DATE PICKER & PRESETS) */}
          {/* ========================================================================= */}
          <div className="bg-stone-950/70 border border-stone-800/90 rounded-2xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-800/60 pb-2.5">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-bold text-stone-200 font-mono uppercase tracking-wider">
                  Filter Berdasarkan Tanggal
                </span>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => handleSetPreset('all')}
                  className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition ${
                    activeDatePreset === 'all'
                      ? 'bg-amber-500 text-stone-950'
                      : 'bg-stone-800 text-stone-400 hover:text-stone-200'
                  }`}
                >
                  Semua Data
                </button>
                <button
                  type="button"
                  onClick={() => handleSetPreset('today')}
                  className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition ${
                    activeDatePreset === 'today'
                      ? 'bg-amber-500 text-stone-950'
                      : 'bg-stone-800 text-stone-400 hover:text-stone-200'
                  }`}
                >
                  Hari Ini
                </button>
                <button
                  type="button"
                  onClick={() => handleSetPreset('7days')}
                  className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition ${
                    activeDatePreset === '7days'
                      ? 'bg-amber-500 text-stone-950'
                      : 'bg-stone-800 text-stone-400 hover:text-stone-200'
                  }`}
                >
                  7 Hari
                </button>
                <button
                  type="button"
                  onClick={() => handleSetPreset('this_month')}
                  className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition ${
                    activeDatePreset === 'this_month'
                      ? 'bg-amber-500 text-stone-950'
                      : 'bg-stone-800 text-stone-400 hover:text-stone-200'
                  }`}
                >
                  Bulan Ini
                </button>
                <button
                  type="button"
                  onClick={() => handleSetPreset('last_month')}
                  className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition ${
                    activeDatePreset === 'last_month'
                      ? 'bg-amber-500 text-stone-950'
                      : 'bg-stone-800 text-stone-400 hover:text-stone-200'
                  }`}
                >
                  Bulan Lalu
                </button>
                {(startDate || endDate) && (
                  <button
                    type="button"
                    onClick={handleResetFilter}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg font-mono text-[10px] text-rose-400 hover:bg-rose-500/10 transition"
                    title="Reset Filter Tanggal"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-mono text-stone-400 mb-1">
                  Tanggal Mulai (Dari):
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setActiveDatePreset('custom');
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-stone-900 border border-stone-800 text-stone-200 text-xs font-mono focus:border-amber-500 outline-none transition"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-stone-400 mb-1">
                  Tanggal Selesai (Sampai):
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setActiveDatePreset('custom');
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-stone-900 border border-stone-800 text-stone-200 text-xs font-mono focus:border-amber-500 outline-none transition"
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-stone-400 pt-1">
              <span>
                Status Rentang:{' '}
                <strong className="text-amber-400">
                  {startDate && endDate
                    ? startDate === endDate
                      ? `Tunggal (${startDate})`
                      : `${startDate} s/d ${endDate}`
                    : startDate
                    ? `Sejak ${startDate}`
                    : endDate
                    ? `Hingga ${endDate}`
                    : 'Semua Riwayat Tanggal'}
                </strong>
              </span>
              <span className="text-stone-500">
                Filter otomatis diterapkan ke 4 kategori transaksi
              </span>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* 2. PILIH KATEGORI LAPORAN YANG DI-EXPORT */}
          {/* ========================================================================= */}
          <div>
            <label className="block text-xs font-bold text-stone-300 font-mono mb-2 uppercase tracking-wide">
              Pilih Ruang Lingkup Dokumen Laporan:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
              <button
                type="button"
                onClick={() => setReportCategory('ALL')}
                className={`flex flex-col p-3 rounded-2xl border text-left transition ${
                  reportCategory === 'ALL'
                    ? 'bg-amber-500/10 border-amber-500 text-amber-400 shadow-md'
                    : 'bg-stone-950/60 border-stone-800 hover:border-stone-700 text-stone-300'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold font-mono">Semua Kategori</span>
                  <Layers className="w-3.5 h-3.5" />
                </div>
                <span className="text-[10px] text-stone-400 line-clamp-1">
                  Lengkap: Tangki, FT, SPBU &amp; Oli
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setReportCategory('TANGKI_UTAMA');
                  setPreviewTab('tangki');
                }}
                className={`flex flex-col p-3 rounded-2xl border text-left transition ${
                  reportCategory === 'TANGKI_UTAMA'
                    ? 'bg-amber-500/10 border-amber-500 text-amber-400 shadow-md'
                    : 'bg-stone-950/60 border-stone-800 hover:border-stone-700 text-stone-300'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold font-mono">1. Tangki Utama</span>
                  <Fuel className="w-3.5 h-3.5 text-amber-400" />
                </div>
                <span className="text-[10px] text-stone-400 line-clamp-1">
                  Solar Masuk &amp; Transfer FT
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setReportCategory('FUEL_TRUCK');
                  setPreviewTab('ft');
                }}
                className={`flex flex-col p-3 rounded-2xl border text-left transition ${
                  reportCategory === 'FUEL_TRUCK'
                    ? 'bg-blue-500/10 border-blue-500 text-blue-400 shadow-md'
                    : 'bg-stone-950/60 border-stone-800 hover:border-stone-700 text-stone-300'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold font-mono">2. Fuel Truck</span>
                  <Truck className="w-3.5 h-3.5 text-blue-400" />
                </div>
                <span className="text-[10px] text-stone-400 line-clamp-1">
                  Distribusi Solar ke Unit
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setReportCategory('SPBU_LUAR');
                  setPreviewTab('spbu');
                }}
                className={`flex flex-col p-3 rounded-2xl border text-left transition ${
                  reportCategory === 'SPBU_LUAR'
                    ? 'bg-rose-500/10 border-rose-500 text-rose-400 shadow-md'
                    : 'bg-stone-950/60 border-stone-800 hover:border-stone-700 text-stone-300'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold font-mono">3. Solar Luar</span>
                  <Building2 className="w-3.5 h-3.5 text-rose-400" />
                </div>
                <span className="text-[10px] text-stone-400 line-clamp-1">
                  SPBU Luar &amp; Ritase DT
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setReportCategory('OLI_PER_TIPE');
                  setPreviewTab('oli');
                }}
                className={`flex flex-col p-3 rounded-2xl border text-left transition ${
                  reportCategory === 'OLI_PER_TIPE'
                    ? 'bg-emerald-500/10 border-emerald-500 text-emerald-400 shadow-md'
                    : 'bg-stone-950/60 border-stone-800 hover:border-stone-700 text-stone-300'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold font-mono">4. Oli per Tipe</span>
                  <Droplet className="w-3.5 h-3.5 text-emerald-400" />
                </div>
                <span className="text-[10px] text-stone-400 line-clamp-1">
                  Rekapitulasi Varian Oli
                </span>
              </button>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* 2B. PENGATURAN SORT BY & SUB TOTAL (PER UNIT / PER HARI) & FILTER UNIT */}
          {/* ========================================================================= */}
          <div className="bg-stone-950/80 border border-stone-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-800/60 pb-2">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-bold text-stone-200 font-mono uppercase tracking-wider">
                  Pengaturan Sort By &amp; Sub Total Laporan
                </span>
              </div>
              <span className="text-[11px] font-mono text-stone-400">
                Pilihan ini otomatis diterapkan pada Pratinjau &amp; File PDF
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Opsi Grouping & Subtotal */}
              <div>
                <label className="block text-[11px] font-mono text-stone-400 mb-1.5 font-bold uppercase">
                  Metode Pengelompokan &amp; Sub Total:
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setGroupBy('NONE')}
                    className={`py-2 px-2.5 rounded-xl text-xs font-mono font-bold border transition text-center ${
                      groupBy === 'NONE'
                        ? 'bg-amber-500 text-stone-950 border-amber-500 shadow-sm'
                        : 'bg-stone-900 border-stone-800 text-stone-300 hover:text-stone-100 hover:border-stone-700'
                    }`}
                  >
                    Standar
                  </button>
                  <button
                    type="button"
                    onClick={() => setGroupBy('UNIT')}
                    className={`py-2 px-2.5 rounded-xl text-xs font-mono font-bold border transition text-center ${
                      groupBy === 'UNIT'
                        ? 'bg-amber-500 text-stone-950 border-amber-500 shadow-sm'
                        : 'bg-stone-900 border-stone-800 text-stone-300 hover:text-stone-100 hover:border-stone-700'
                    }`}
                  >
                    Per Unit (+Subtotal)
                  </button>
                  <button
                    type="button"
                    onClick={() => setGroupBy('DATE')}
                    className={`py-2 px-2.5 rounded-xl text-xs font-mono font-bold border transition text-center ${
                      groupBy === 'DATE'
                        ? 'bg-amber-500 text-stone-950 border-amber-500 shadow-sm'
                        : 'bg-stone-900 border-stone-800 text-stone-300 hover:text-stone-100 hover:border-stone-700'
                    }`}
                  >
                    Per Hari (+Subtotal)
                  </button>
                </div>
                <p className="text-[10px] text-stone-400 mt-1.5 font-mono">
                  {groupBy === 'UNIT' && '✓ Menghasilkan baris Subtotal per unit alat beserta jumlah liter & nominal.'}
                  {groupBy === 'DATE' && '✓ Menghasilkan baris Subtotal per tanggal transaksi harian.'}
                  {groupBy === 'NONE' && '• Urutan kronologis standar tanpa pemisahan blok subtotal.'}
                </p>
              </div>

              {/* Filter Unit Spesifik */}
              <div>
                <label className="block text-[11px] font-mono text-stone-400 mb-1.5 font-bold uppercase">
                  Filter Khusus Unit Alat (Opsional):
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={unitFilter}
                    onChange={(e) => setUnitFilter(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-stone-900 border border-stone-800 text-stone-100 text-xs font-mono focus:border-amber-500 outline-none transition"
                  >
                    <option value="ALL">Semua Unit Alat ({availableUnits.length} Unit Terdaftar)</option>
                    {availableUnits.map((u) => (
                      <option key={u} value={u}>
                        Unit: {u}
                      </option>
                    ))}
                  </select>
                  {unitFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setUnitFilter('ALL')}
                      className="px-2.5 py-2 rounded-xl bg-stone-800 text-stone-400 hover:text-stone-200 text-xs font-mono shrink-0"
                      title="Reset filter unit"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <p className="text-[10px] text-stone-400 mt-1.5 font-mono">
                  {unitFilter !== 'ALL' ? (
                    <span className="text-amber-400 font-bold">
                      Hanya menampilkan transaksi untuk unit <strong>{unitFilter}</strong>.
                    </span>
                  ) : (
                    'Menampilkan transaksi seluruh unit armada tambang & quarry.'
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* 3. LIVE SUMMARY KPI CARDS SESUAI FILTER TANGGAL */}
          {/* ========================================================================= */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Card 1: Solar Masuk Tangki */}
            <div className="bg-stone-950/90 border border-stone-800/90 rounded-2xl p-3.5 flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-mono text-amber-400 font-bold uppercase tracking-wider">
                  SOLAR MASUK TANGKI
                </span>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="text-lg sm:text-xl font-mono font-black text-stone-100">
                    {metrics.totalMasukTangki.toLocaleString('id-ID')}
                  </span>
                  <span className="text-xs font-mono text-stone-400">Ltr</span>
                </div>
              </div>
              <div className="mt-2 pt-1.5 border-t border-stone-800 text-[10px] font-mono text-stone-400 flex justify-between">
                <span>{filteredStockInputs.length} Penerimaan</span>
                <span className="text-blue-400">Tf FT: {metrics.totalTransferFT.toLocaleString('id-ID')} L</span>
              </div>
            </div>

            {/* Card 2: Solar FT ke Unit */}
            <div className="bg-stone-950/90 border border-stone-800/90 rounded-2xl p-3.5 flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-mono text-blue-400 font-bold uppercase tracking-wider">
                  SOLAR FT KE ALAT BERAT
                </span>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="text-lg sm:text-xl font-mono font-black text-stone-100">
                    {metrics.totalDistribusiFT.toLocaleString('id-ID')}
                  </span>
                  <span className="text-xs font-mono text-stone-400">Ltr</span>
                </div>
              </div>
              <div className="mt-2 pt-1.5 border-t border-stone-800 text-[10px] font-mono text-stone-400 flex justify-between">
                <span>{filteredDistributions.length} Bon Unit</span>
                <span className="text-stone-300">Quarry Fleet</span>
              </div>
            </div>

            {/* Card 3: Solar SPBU Luar */}
            <div className="bg-stone-950/90 border border-stone-800/90 rounded-2xl p-3.5 flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-mono text-rose-400 font-bold uppercase tracking-wider">
                  PEMBELIAN SPBU LUAR
                </span>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="text-lg sm:text-xl font-mono font-black text-stone-100">
                    {metrics.totalOutFieldLiter.toLocaleString('id-ID')}
                  </span>
                  <span className="text-xs font-mono text-stone-400">Ltr</span>
                </div>
              </div>
              <div className="mt-2 pt-1.5 border-t border-stone-800 text-[10px] font-mono text-stone-400 flex justify-between">
                <span className="text-rose-300 font-bold">
                  Rp {metrics.totalOutFieldNominal.toLocaleString('id-ID')}
                </span>
                <span>{filteredOutField.length} Transaksi</span>
              </div>
            </div>

            {/* Card 4: Penggunaan Oli */}
            <div className="bg-stone-950/90 border border-stone-800/90 rounded-2xl p-3.5 flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-mono text-emerald-400 font-bold uppercase tracking-wider">
                  PENGGUNAAN OLI PER TIPE
                </span>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="text-lg sm:text-xl font-mono font-black text-stone-100">
                    {metrics.totalSemuaOliLiter.toLocaleString('id-ID')}
                  </span>
                  <span className="text-xs font-mono text-stone-400">Ltr</span>
                </div>
              </div>
              <div className="mt-2 pt-1.5 border-t border-stone-800 text-[10px] font-mono text-stone-400 flex justify-between">
                <span>{metrics.oliPerTipeList.length} Varian Oli</span>
                <span>{filteredOilDist.length} Bon Servis</span>
              </div>
            </div>
          </div>

          {/* Banner Total Konsumsi Solar Quarry */}
          <div className="bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-stone-900 border border-amber-500/30 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-500 text-stone-950">
                <Fuel className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xs font-mono font-bold text-amber-300 uppercase">
                  TOTAL KONSUMSI SOLAR KESELURUHAN (FUEL TRUCK + SPBU LUAR):
                </span>
                <p className="text-[11px] text-stone-400">
                  Total pengeluaran bahan bakar solar operasional pada rentang tanggal terpilih
                </p>
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-mono font-black text-amber-400">
                {metrics.totalKonsumsiSolarQuarry.toLocaleString('id-ID')}
              </span>
              <span className="text-xs font-mono text-stone-300 font-bold">LITER</span>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* 4. LEMBAR PENGESAHAN LAPORAN FOG (3 PIHAK DARI MODUL 2 MANPOWER) */}
          {/* 1. Petugas FOG = Yang membuat Laporan */}
          {/* 2. Petugas Inventory = Diperiksa oleh */}
          {/* 3. Kabag Workshop = Mengetahui & Menyetujui */}
          {/* ========================================================================= */}
          <div className="bg-stone-950/70 border border-stone-800/90 rounded-2xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-800/60 pb-2.5">
              <div className="flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-bold text-stone-200 font-mono uppercase tracking-wider">
                  Lembar Pengesahan Laporan FOG (3 Pihak Penandatangan)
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
                  id="btn-simpan-penandatangan-fog"
                  type="button"
                  onClick={handleSaveSignatories}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-stone-950 font-mono font-black text-xs shadow-md shadow-emerald-500/20 active:scale-95 transition cursor-pointer"
                  title="Simpan pilihan pejabat penandatangan"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Simpan Pengesahan</span>
                </button>
              </div>
            </div>
            <p className="text-[11px] text-stone-400">
              Format lembar pengesahan resmi laporan FOG (Bahan Bakar &amp; Pelumas) diseragamkan 3 pihak: <strong>1. Di Buat Oleh</strong> (Dropdown Modul 2 Jabatan Administrasi), <strong>2. Diperiksa Oleh</strong> (Dropdown Modul 2 Jabatan Administrasi), dan <strong>3. Disetujui Oleh</strong> (Kabag Workshop - Dodik Mariyadi):
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-1">
              {/* PIHAK 1: DI BUAT OLEH (DROPDOWN MODUL 2 JABATAN ADMINISTRASI) */}
              <div className="bg-stone-900/90 p-3.5 rounded-xl border border-stone-800 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-mono font-bold text-amber-400 uppercase">
                    1. Di Buat Oleh
                  </label>
                  <button
                    type="button"
                    onClick={() => setCustomFogInput(!customFogInput)}
                    className="text-[10px] font-mono text-stone-400 hover:text-stone-200 flex items-center gap-1 transition"
                    title="Toggle ketik manual"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>{customFogInput ? 'Pilih Dropdown' : 'Ketik Manual'}</span>
                  </button>
                </div>
                <p className="text-[10px] text-stone-400 leading-tight">
                  Dropdown modul 2 jabatan administrasi
                </p>

                {!customFogInput ? (
                  <select
                    id="select-petugas-fog-signatory"
                    value={petugasFog}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__CUSTOM__') {
                        setCustomFogInput(true);
                      } else {
                        const found = effectiveManpowerList.find((m) => m.nama === val);
                        setPetugasFog(val);
                        if (found?.jabatan) setPetugasFogJabatan(found.jabatan);
                      }
                    }}
                    className="w-full px-2.5 py-2 rounded-xl bg-stone-950 border border-stone-800 text-stone-100 text-xs font-mono focus:border-amber-500 outline-none transition"
                  >
                    {resolvedFog.administrasiList.length > 0 && (
                      <optgroup label="Personil Administrasi Terdaftar (Modul 2)">
                        {resolvedFog.administrasiList.map((m) => (
                          <option key={m.id} value={m.nama}>
                            {m.nama} — {m.jabatan || 'Administrasi'}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Semua Personil Modul 2 Manpower">
                      {effectiveManpowerList.map((m) => (
                        <option key={m.id} value={m.nama}>
                          {m.nama} ({m.jabatan || 'Manpower'})
                        </option>
                      ))}
                    </optgroup>
                    <option value="__CUSTOM__">+ Ketik Nama Manual...</option>
                  </select>
                ) : (
                  <input
                    id="input-petugas-fog-signatory-manual"
                    type="text"
                    value={petugasFog}
                    onChange={(e) => setPetugasFog(e.target.value)}
                    placeholder="Ketik nama Pembuat Laporan..."
                    className="w-full px-2.5 py-2 rounded-xl bg-stone-950 border border-stone-800 text-stone-100 text-xs font-mono focus:border-amber-500 outline-none transition"
                  />
                )}

                <div className="flex items-center justify-between text-[10px] font-mono text-stone-400 pt-0.5">
                  <span>Jabatan:</span>
                  <span className="text-stone-300 font-semibold">{petugasFogJabatan || 'Administrasi'}</span>
                </div>
              </div>

              {/* PIHAK 2: DIPERIKSA OLEH (DROPDOWN MODUL 2 JABATAN ADMINISTRASI) */}
              <div className="bg-stone-900/90 p-3.5 rounded-xl border border-stone-800 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-mono font-bold text-sky-400 uppercase">
                    2. Diperiksa Oleh
                  </label>
                  <button
                    type="button"
                    onClick={() => setCustomInventoryInput(!customInventoryInput)}
                    className="text-[10px] font-mono text-stone-400 hover:text-stone-200 flex items-center gap-1 transition"
                    title="Toggle ketik manual"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>{customInventoryInput ? 'Pilih Dropdown' : 'Ketik Manual'}</span>
                  </button>
                </div>
                <p className="text-[10px] text-stone-400 leading-tight">
                  Dropdown modul 2 jabatan administrasi
                </p>

                {!customInventoryInput ? (
                  <select
                    id="select-petugas-inventory-signatory"
                    value={petugasInventory}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__CUSTOM__') {
                        setCustomInventoryInput(true);
                      } else {
                        const found = effectiveManpowerList.find((m) => m.nama === val);
                        setPetugasInventory(val);
                        if (found?.jabatan) setPetugasInventoryJabatan(found.jabatan);
                      }
                    }}
                    className="w-full px-2.5 py-2 rounded-xl bg-stone-950 border border-stone-800 text-stone-100 text-xs font-mono focus:border-sky-500 outline-none transition"
                  >
                    {resolvedFog.administrasiList.length > 0 && (
                      <optgroup label="Personil Administrasi Terdaftar (Modul 2)">
                        {resolvedFog.administrasiList.map((m) => (
                          <option key={m.id} value={m.nama}>
                            {m.nama} — {m.jabatan || 'Administrasi'}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Semua Personil Modul 2 Manpower">
                      {effectiveManpowerList.map((m) => (
                        <option key={m.id} value={m.nama}>
                          {m.nama} ({m.jabatan || 'Manpower'})
                        </option>
                      ))}
                    </optgroup>
                    <option value="__CUSTOM__">+ Ketik Nama Manual...</option>
                  </select>
                ) : (
                  <input
                    id="input-petugas-inventory-signatory-manual"
                    type="text"
                    value={petugasInventory}
                    onChange={(e) => setPetugasInventory(e.target.value)}
                    placeholder="Ketik nama Pemeriksa Laporan..."
                    className="w-full px-2.5 py-2 rounded-xl bg-stone-950 border border-stone-800 text-stone-100 text-xs font-mono focus:border-sky-500 outline-none transition"
                  />
                )}

                <div className="flex items-center justify-between text-[10px] font-mono text-stone-400 pt-0.5">
                  <span>Jabatan:</span>
                  <span className="text-stone-300 font-semibold">{petugasInventoryJabatan || 'Administrasi'}</span>
                </div>
              </div>

              {/* PIHAK 3: DISETUJUI OLEH (KABAG WORKSHOP) */}
              <div className="bg-stone-900/90 p-3.5 rounded-xl border border-stone-800 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-mono font-bold text-emerald-400 uppercase">
                    3. Disetujui Oleh
                  </label>
                  <button
                    type="button"
                    onClick={() => setCustomKabagInput(!customKabagInput)}
                    className="text-[10px] font-mono text-stone-400 hover:text-stone-200 flex items-center gap-1 transition"
                    title="Toggle ketik manual"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>{customKabagInput ? 'Pilih Dropdown' : 'Ketik Manual'}</span>
                  </button>
                </div>
                <p className="text-[10px] text-stone-400 leading-tight">
                  Kabag Workshop (Dodik Mariyadi)
                </p>

                {!customKabagInput ? (
                  <select
                    id="select-kabag-workshop-signatory"
                    value={kabagWorkshop}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__CUSTOM__') {
                        setCustomKabagInput(true);
                      } else {
                        const found = effectiveManpowerList.find((m) => m.nama === val);
                        setKabagWorkshop(val);
                        if (found?.jabatan) setKabagWorkshopJabatan(found.jabatan);
                      }
                    }}
                    className="w-full px-2.5 py-2 rounded-xl bg-stone-950 border border-stone-800 text-stone-100 text-xs font-mono focus:border-emerald-500 outline-none transition"
                  >
                    {resolvedFog.kabagList.length > 0 && (
                      <optgroup label="Personil Kabag Workshop Terdaftar">
                        {resolvedFog.kabagList.map((m) => (
                          <option key={m.id} value={m.nama}>
                            {m.nama} — {m.jabatan || 'Kabag Workshop'}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Semua Personil Modul 2 Manpower">
                      {effectiveManpowerList.map((m) => (
                        <option key={m.id} value={m.nama}>
                          {m.nama} ({m.jabatan || 'Manpower'})
                        </option>
                      ))}
                    </optgroup>
                    <option value="__CUSTOM__">+ Ketik Nama Manual...</option>
                  </select>
                ) : (
                  <input
                    id="input-kabag-workshop-signatory-manual"
                    type="text"
                    value={kabagWorkshop}
                    onChange={(e) => setKabagWorkshop(e.target.value)}
                    placeholder="Dodik Mariyadi (Kabag Workshop)..."
                    className="w-full px-2.5 py-2 rounded-xl bg-stone-950 border border-stone-800 text-stone-100 text-xs font-mono focus:border-emerald-500 outline-none transition"
                  />
                )}

                <div className="flex items-center justify-between text-[10px] font-mono text-stone-400 pt-0.5">
                  <span>Jabatan:</span>
                  <span className="text-stone-300 font-semibold">{kabagWorkshopJabatan || 'Kabag Workshop'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* 5. PRATINJAU DATA TABEL SEBELUM DI-EXPORT (LIVE PREVIEW) */}
          {/* ========================================================================= */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-stone-300 font-mono uppercase tracking-wide">
                  Pratinjau Data Dokumen:
                </span>
                <span className="text-[11px] text-stone-500 font-mono">
                  (Klik tab untuk melihat rincian baris)
                </span>
              </div>

              {/* Tabs Pratinjau */}
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                <button
                  type="button"
                  onClick={() => setPreviewTab('tangki')}
                  className={`px-3 py-1.5 rounded-xl font-mono text-xs font-bold transition ${
                    previewTab === 'tangki'
                      ? 'bg-amber-500 text-stone-950'
                      : 'bg-stone-800 text-stone-300 hover:text-white'
                  }`}
                >
                  Tangki Utama ({filteredStockInputs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('ft')}
                  className={`px-3 py-1.5 rounded-xl font-mono text-xs font-bold transition ${
                    previewTab === 'ft'
                      ? 'bg-blue-500 text-stone-950'
                      : 'bg-stone-800 text-stone-300 hover:text-white'
                  }`}
                >
                  Fuel Truck ({filteredDistributions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('spbu')}
                  className={`px-3 py-1.5 rounded-xl font-mono text-xs font-bold transition ${
                    previewTab === 'spbu'
                      ? 'bg-rose-500 text-stone-950'
                      : 'bg-stone-800 text-stone-300 hover:text-white'
                  }`}
                >
                  SPBU Luar ({filteredOutField.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('oli')}
                  className={`px-3 py-1.5 rounded-xl font-mono text-xs font-bold transition ${
                    previewTab === 'oli'
                      ? 'bg-emerald-500 text-stone-950'
                      : 'bg-stone-800 text-stone-300 hover:text-white'
                  }`}
                >
                  Oli per Tipe ({filteredOilDist.length})
                </button>
              </div>
            </div>

            {/* Kontainer Tabel Pratinjau */}
            <div className="bg-stone-950 border border-stone-800 rounded-2xl overflow-hidden max-h-60 overflow-y-auto">
              {previewTab === 'tangki' && (
                <table className="w-full text-left text-[11px] font-mono border-collapse">
                  <thead className="bg-stone-900 text-stone-300 sticky top-0 border-b border-stone-800">
                    <tr>
                      <th className="py-2 px-3">Tanggal &amp; Jam</th>
                      <th className="py-2 px-3">No DO / Reff</th>
                      <th className="py-2 px-3">Supplier</th>
                      <th className="py-2 px-3">Driver / Plat</th>
                      <th className="py-2 px-3 text-right">Qty Flowmeter</th>
                      <th className="py-2 px-3">Sounding Tangki</th>
                      <th className="py-2 px-3">PIC FOG</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-900 text-stone-300">
                    {filteredStockInputs.map((r, idx) => (
                      <tr key={r.id || idx} className="hover:bg-stone-900/40">
                        <td className="py-2 px-3 text-stone-400">
                          {r.tanggal} {r.jam && `(${r.jam})`}
                        </td>
                        <td className="py-2 px-3 font-bold text-amber-400">{r.snReffNo || '-'}</td>
                        <td className="py-2 px-3">{r.distributor || '-'}</td>
                        <td className="py-2 px-3">
                          {r.platNomor} {r.driverName ? `• ${r.driverName}` : ''}
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-amber-400">
                          {(Number(r.actualQtyFlowmeter) || Number(r.qtySupplier) || 0).toLocaleString('id-ID')} L
                        </td>
                        <td className="py-2 px-3">{r.hasilUkurStickSebelum || r.hasilUkurTangkiUtama || '-'}</td>
                        <td className="py-2 px-3">{r.picFogName || '-'}</td>
                      </tr>
                    ))}
                    {filteredStockInputs.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-4 text-center text-stone-500 italic">
                          Tidak ada data penerimaan solar tangki utama pada rentang tanggal ini.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}

              {previewTab === 'ft' && (
                <table className="w-full text-left text-[11px] font-mono border-collapse">
                  <thead className="bg-stone-900 text-stone-300 sticky top-0 border-b border-stone-800">
                    <tr>
                      <th className="py-2 px-3">Tanggal</th>
                      <th className="py-2 px-3">No Bon</th>
                      <th className="py-2 px-3">CN Unit</th>
                      <th className="py-2 px-3">Nama Alat</th>
                      <th className="py-2 px-3">Operator</th>
                      <th className="py-2 px-3 text-right">HM Unit</th>
                      <th className="py-2 px-3 text-right">Qty Solar (L)</th>
                      <th className="py-2 px-3">Driver FT</th>
                      <th className="py-2 px-3">PIC FOG</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-900 text-stone-300">
                    {ftGroupedPreview ? (
                      ftGroupedPreview.map((grp) => (
                        <React.Fragment key={grp.key}>
                          <tr className="bg-blue-950/40 border-y border-blue-500/30">
                            <td colSpan={9} className="py-1.5 px-3 font-bold text-blue-300 text-[11px]">
                              ▸ {groupBy === 'UNIT' ? `UNIT: ${grp.label}` : grp.label} ({grp.items.length} Bon)
                            </td>
                          </tr>
                          {grp.items.map((r, idx) => (
                            <tr key={r.id || idx} className="hover:bg-stone-900/40">
                              <td className="py-2 px-3 text-stone-400">{r.tanggal}</td>
                              <td className="py-2 px-3 font-bold text-blue-400">{r.noBon || '-'}</td>
                              <td className="py-2 px-3 font-bold text-stone-100">{r.cnAlat}</td>
                              <td className="py-2 px-3">{r.namaAlat}</td>
                              <td className="py-2 px-3">{r.operatorName || '-'}</td>
                              <td className="py-2 px-3 text-right">
                                {(Number(r.hm) || Number(r.hmPengisian) || 0).toLocaleString('id-ID')}
                              </td>
                              <td className="py-2 px-3 text-right font-bold text-blue-400">
                                {(Number(r.qty) || 0).toLocaleString('id-ID')} L
                              </td>
                              <td className="py-2 px-3 text-amber-300/90">{r.driverFtName || '-'}</td>
                              <td className="py-2 px-3 text-emerald-300/90">{r.picFogName || '-'}</td>
                            </tr>
                          ))}
                          <tr className="bg-amber-500/10 border-b border-amber-500/30 font-bold text-amber-300">
                            <td colSpan={6} className="py-1.5 px-3 text-right uppercase text-[10px] tracking-wider">
                              SUBTOTAL {groupBy === 'UNIT' ? `UNIT [${grp.key}]` : `TANGGAL [${grp.key}]`} ({grp.items.length} Bon):
                            </td>
                            <td className="py-1.5 px-3 text-right font-mono text-amber-400 text-xs">
                              {grp.subtotalLtr.toLocaleString('id-ID')} L
                            </td>
                            <td colSpan={2}></td>
                          </tr>
                        </React.Fragment>
                      ))
                    ) : (
                      filteredDistributions.map((r, idx) => (
                        <tr key={r.id || idx} className="hover:bg-stone-900/40">
                          <td className="py-2 px-3 text-stone-400">{r.tanggal}</td>
                          <td className="py-2 px-3 font-bold text-blue-400">{r.noBon || '-'}</td>
                          <td className="py-2 px-3 font-bold text-stone-100">{r.cnAlat}</td>
                          <td className="py-2 px-3">{r.namaAlat}</td>
                          <td className="py-2 px-3">{r.operatorName || '-'}</td>
                          <td className="py-2 px-3 text-right">
                            {(Number(r.hm) || Number(r.hmPengisian) || 0).toLocaleString('id-ID')}
                          </td>
                          <td className="py-2 px-3 text-right font-bold text-blue-400">
                            {(Number(r.qty) || 0).toLocaleString('id-ID')} L
                          </td>
                          <td className="py-2 px-3 text-amber-300/90">{r.driverFtName || '-'}</td>
                          <td className="py-2 px-3 text-emerald-300/90">{r.picFogName || '-'}</td>
                        </tr>
                      ))
                    )}
                    {filteredDistributions.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-4 text-center text-stone-500 italic">
                          Tidak ada data distribusi fuel truck ke unit pada rentang tanggal ini.
                        </td>
                      </tr>
                    ) : (
                      <tr className="bg-stone-900 font-bold text-stone-100 border-t-2 border-stone-700">
                        <td colSpan={6} className="py-2 px-3 text-right font-mono text-xs uppercase tracking-wider text-amber-400">
                          GRAND TOTAL FUEL TRUCK ({filteredDistributions.length} Bon):
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-amber-400 text-xs">
                          {metrics.totalDistribusiFT.toLocaleString('id-ID')} L
                        </td>
                        <td colSpan={2}></td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}

              {previewTab === 'spbu' && (
                <table className="w-full text-left text-[11px] font-mono border-collapse">
                  <thead className="bg-stone-900 text-stone-300 sticky top-0 border-b border-stone-800">
                    <tr>
                      <th className="py-2 px-3">Tanggal</th>
                      <th className="py-2 px-3">No Transaksi</th>
                      <th className="py-2 px-3">Kode SPBU</th>
                      <th className="py-2 px-3">CN Unit</th>
                      <th className="py-2 px-3 text-right">Qty (Ltr)</th>
                      <th className="py-2 px-3 text-right">Total Biaya (Rp)</th>
                      <th className="py-2 px-3">Job / Ritase</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-900 text-stone-300">
                    {spbuGroupedPreview ? (
                      spbuGroupedPreview.map((grp) => (
                        <React.Fragment key={grp.key}>
                          <tr className="bg-rose-950/40 border-y border-rose-500/30">
                            <td colSpan={7} className="py-1.5 px-3 font-bold text-rose-300 text-[11px]">
                              ▸ {groupBy === 'UNIT' ? `UNIT: ${grp.label}` : grp.label} ({grp.items.length} Bon)
                            </td>
                          </tr>
                          {grp.items.map((r, idx) => (
                            <tr key={r.id || idx} className="hover:bg-stone-900/40">
                              <td className="py-2 px-3 text-stone-400">{r.tanggal}</td>
                              <td className="py-2 px-3 font-bold text-rose-400">{r.noTransaksi || '-'}</td>
                              <td className="py-2 px-3">{r.kodeSpbu || '-'}</td>
                              <td className="py-2 px-3 font-bold text-stone-100">{r.cnNew || '-'}</td>
                              <td className="py-2 px-3 text-right font-bold">
                                {(Number(r.jmlLtr) || 0).toLocaleString('id-ID')} L
                              </td>
                              <td className="py-2 px-3 text-right font-bold text-rose-400">
                                Rp {(Number(r.totalNominal) || 0).toLocaleString('id-ID')}
                              </td>
                              <td className="py-2 px-3">{r.job || '-'}</td>
                            </tr>
                          ))}
                          <tr className="bg-amber-500/10 border-b border-amber-500/30 font-bold text-amber-300">
                            <td colSpan={4} className="py-1.5 px-3 text-right uppercase text-[10px] tracking-wider">
                              SUBTOTAL {groupBy === 'UNIT' ? `UNIT [${grp.key}]` : `TANGGAL [${grp.key}]`} ({grp.items.length} Bon):
                            </td>
                            <td className="py-1.5 px-3 text-right font-mono text-amber-400 text-xs">
                              {grp.subtotalLtr.toLocaleString('id-ID')} L
                            </td>
                            <td className="py-1.5 px-3 text-right font-mono text-amber-400 text-xs">
                              Rp {grp.subtotalRp.toLocaleString('id-ID')}
                            </td>
                            <td></td>
                          </tr>
                        </React.Fragment>
                      ))
                    ) : (
                      filteredOutField.map((r, idx) => (
                        <tr key={r.id || idx} className="hover:bg-stone-900/40">
                          <td className="py-2 px-3 text-stone-400">{r.tanggal}</td>
                          <td className="py-2 px-3 font-bold text-rose-400">{r.noTransaksi || '-'}</td>
                          <td className="py-2 px-3">{r.kodeSpbu || '-'}</td>
                          <td className="py-2 px-3 font-bold text-stone-100">{r.cnNew || '-'}</td>
                          <td className="py-2 px-3 text-right font-bold">
                            {(Number(r.jmlLtr) || 0).toLocaleString('id-ID')} L
                          </td>
                          <td className="py-2 px-3 text-right font-bold text-rose-400">
                            Rp {(Number(r.totalNominal) || 0).toLocaleString('id-ID')}
                          </td>
                          <td className="py-2 px-3">{r.job || '-'}</td>
                        </tr>
                      ))
                    )}
                    {filteredOutField.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-4 text-center text-stone-500 italic">
                          Tidak ada data pembelian solar SPBU luar pada rentang tanggal ini.
                        </td>
                      </tr>
                    ) : (
                      <tr className="bg-stone-900 font-bold text-stone-100 border-t-2 border-stone-700">
                        <td colSpan={4} className="py-2 px-3 text-right font-mono text-xs uppercase tracking-wider text-amber-400">
                          GRAND TOTAL SPBU LUAR ({filteredOutField.length} Bon):
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-amber-400 text-xs">
                          {metrics.totalOutFieldLiter.toLocaleString('id-ID')} L
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-amber-400 text-xs">
                          Rp {metrics.totalOutFieldNominal.toLocaleString('id-ID')}
                        </td>
                        <td></td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}

              {previewTab === 'oli' && (
                <div className="p-3 space-y-4">
                  {/* Rekapitulasi Varian */}
                  <div>
                    <h4 className="text-[11px] font-bold text-emerald-400 mb-2 uppercase">
                      Rekapitulasi Penggunaan per Varian Oli:
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {metrics.oliPerTipeList.map(([tipe, val]) => (
                        <div
                          key={tipe}
                          className="bg-stone-900 p-2.5 rounded-xl border border-stone-800 flex justify-between items-center"
                        >
                          <div>
                            <span className="text-xs font-bold text-stone-200 block truncate" title={tipe}>
                              {tipe}
                            </span>
                            <span className="text-[10px] text-stone-400">{val.count} Bon Pengisian</span>
                          </div>
                          <span className="text-xs font-bold text-emerald-400 font-mono">
                            {val.totalLiter.toLocaleString('id-ID')} Ltr
                          </span>
                        </div>
                      ))}
                      {metrics.oliPerTipeList.length === 0 && (
                        <div className="text-stone-500 italic text-xs col-span-3">
                          Belum ada varian oli yang digunakan pada tanggal ini.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Rincian Bon */}
                  <div>
                    <h4 className="text-[11px] font-bold text-stone-300 mb-1.5 uppercase">
                      Daftar Bon Pengeluaran Oli ({filteredOilDist.length} Transaksi):
                    </h4>
                    <table className="w-full text-left text-[11px] font-mono border-collapse">
                      <thead className="bg-stone-900 text-stone-400">
                        <tr>
                          <th className="py-1.5 px-2">Tanggal</th>
                          <th className="py-1.5 px-2">No Bon</th>
                          <th className="py-1.5 px-2">CN Unit</th>
                          <th className="py-1.5 px-2">Tipe Oli</th>
                          <th className="py-1.5 px-2 text-right">Qty (L)</th>
                          <th className="py-1.5 px-2">Kerusakan / Kompartemen</th>
                          <th className="py-1.5 px-2">Mekanik</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-900 text-stone-300">
                        {filteredOilDist.slice(0, 15).map((r, idx) => (
                          <tr key={r.id || idx}>
                            <td className="py-1.5 px-2 text-stone-400">{r.tanggal || '-'}</td>
                            <td className="py-1.5 px-2 font-bold text-emerald-400">{r.noBon || '-'}</td>
                            <td className="py-1.5 px-2 font-bold">{r.noUnit || '-'}</td>
                            <td className="py-1.5 px-2">{r.jenisOli}</td>
                            <td className="py-1.5 px-2 text-right font-bold text-emerald-400">
                              {(Number(r.qty) || 0).toLocaleString('id-ID')} L
                            </td>
                            <td className="py-1.5 px-2 text-stone-400 truncate max-w-[120px]">
                              {r.rincianKerusakan || '-'}
                            </td>
                            <td className="py-1.5 px-2">{r.picMekanik || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="shrink-0 p-3.5 sm:p-5 border-t border-stone-800 bg-stone-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-[11px] font-mono text-stone-400 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>
              Siap Cetak PDF: <strong className="text-stone-200">{filteredStockInputs.length + filteredTransfers.length + filteredDistributions.length + filteredOutField.length + filteredOilDist.length}</strong> total baris transaksi
            </span>
          </div>

          <div className="flex items-center gap-2.5 justify-end flex-wrap">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-300 font-semibold text-xs font-mono transition"
            >
              Batal
            </button>

            {canPrintPreview && (
              <>
                <button
                  id="btn-print-laporan-fog"
                  type="button"
                  onClick={handlePrint}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 font-semibold text-xs font-mono transition shadow-sm"
                  title="Buka dialog cetak browser (Ctrl+P)"
                >
                  <Printer className="w-4 h-4 text-stone-400" />
                  <span>Print Dokumen</span>
                </button>

                <button
                  id="btn-preview-pdf-fuel-oil-transactions"
                  type="button"
                  onClick={handlePreviewPDF}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold text-xs font-mono transition shadow-sm active:scale-95"
                  title="Buka Pratinjau (Preview) PDF untuk cek & cetak"
                >
                  <Eye className="w-4 h-4 text-amber-400" />
                  <span>Pratinjau PDF (Preview)</span>
                </button>
              </>
            )}

            {canExport && (
              <>
                <button
                  id="btn-export-jpg-fuel-oil-transactions"
                  type="button"
                  onClick={handleExportJPG}
                  disabled={isExportingJpg}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs font-mono transition shadow-lg shadow-indigo-600/20 active:scale-95 whitespace-nowrap disabled:opacity-60"
                >
                  {isExportingJpg ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <FileImage className="w-4 h-4 shrink-0" />
                  )}
                  <span>{isExportingJpg ? 'Menyimpan...' : 'Simpan JPG (.jpg)'}</span>
                </button>
                <button
                  id="btn-export-pdf-fuel-oil-transactions"
                  type="button"
                  onClick={handleExportPDF}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black text-xs font-mono transition shadow-lg shadow-amber-500/20 active:scale-95 whitespace-nowrap"
                >
                  <FileDown className="w-4 h-4 shrink-0" />
                  <span>Download PDF Resmi (.pdf)</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* MODAL PRATINJAU PDF RESMI SEBELUM DOWNLOAD */}
      <PdfPreviewModal
        isOpen={showPdfPreview}
        onClose={() => setShowPdfPreview(false)}
        title="PRATINJAU PDF - LAPORAN BAHAN BAKAR & PELUMAS (FOG)"
        subtitle="PT BATU KALI WELANG AMPUH • Site Quarry Purwosari"
        pdfBlobUrl={previewPdfUrl}
        filename={previewFilename}
        onDownload={canExport ? handleExportPDF : undefined}
        signatoriesSummary={{
          pembuat: `${petugasFog} (${petugasFogJabatan})`,
          diperiksa: `${petugasInventory} (${petugasInventoryJabatan})`,
          diketahui: `${kabagWorkshop} (${kabagWorkshopJabatan})`,
        }}
      />
    </div>
  );
};
