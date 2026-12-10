import React, { useState, useEffect, useMemo } from 'react';
import { 
  FuelDistributionRecord, 
  HeavyEquipment, 
  AssetUnit,
  ManpowerData, 
  UserAccount 
} from '../../types';
import { 
  Flame, 
  Plus, 
  Search, 
  Gauge, 
  Calendar, 
  Clock, 
  User, 
  Truck, 
  Edit3, 
  Trash2, 
  AlertCircle, 
  X, 
  FileSpreadsheet,
  CheckCircle2,
  Tractor,
  Activity,
  Layers,
  MapPin,
  Sparkles,
  RotateCcw,
  Download,
  FileDown,
  Lock,
  Eye,
  FileText
} from 'lucide-react';
import { TimeInput24Hour } from '../common/TimeInput24Hour';
import { PdfPreviewModal } from '../common/PdfPreviewModal';
import { FogValidationBar, useFogSignatories } from './FogValidationBar';
import {
  FogDateSortToolbar,
  matchesDateRange,
  formatPeriodeLabel,
  getTimestampMs,
} from './FogDateRangeBar';
import { generateFogTableReportPDF } from '../../utils/pdfGenerator';
import {
  isDeveloper,
  canUserInsertModule,
  canUserEditModule,
  canUserDeleteModule,
  canUserExportModule,
  canUserPrintPreviewModule,
} from '../../utils/storage';

interface FuelDistributionSubViewProps {
  fuelDistributions: FuelDistributionRecord[];
  equipmentList: (HeavyEquipment | AssetUnit)[];
  manpowerList: ManpowerData[];
  currentUser: UserAccount;
  onOpenExportPDF?: (settings?: {
    groupBy?: 'NONE' | 'UNIT' | 'DATE';
    unitFilter?: string;
    startDate?: string;
    endDate?: string;
  }) => void;
  onSave: (
    data: Omit<FuelDistributionRecord, 'id' | 'createdAt' | 'updatedAt'>,
    idToEdit?: string
  ) => { success: boolean; message: string; record?: FuelDistributionRecord };
  onDelete: (id: string) => { success: boolean; message: string };
}

export const FuelDistributionSubView: React.FC<FuelDistributionSubViewProps> = ({
  fuelDistributions,
  equipmentList,
  manpowerList,
  currentUser,
  onOpenExportPDF,
  onSave,
  onDelete,
}) => {
  const isDev = isDeveloper(currentUser);
  const canInsert = isDev || canUserInsertModule(currentUser, 4);
  const canEdit = isDev || canUserEditModule(currentUser, 4);
  const canDelete = isDev || canUserDeleteModule(currentUser, 4);
  const canExport = isDev || canUserExportModule(currentUser, 4);
  const canPrintPreview = isDev || canUserPrintPreviewModule(currentUser, 4);

  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'DATE_DESC' | 'DATE_ASC' | 'UNIT' | 'DATE' | 'QTY_DESC'>('DATE_DESC');
  const [filterUnit, setFilterUnit] = useState<string>('ALL');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const canSubmitForm = editingId ? canEdit : canInsert;
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Validasi 3 Pihak & Direct Print Preview (seperti Modul 3)
  const { signatories, resolved: resolvedSig, updateSignatories, saveSignatories } = useFogSignatories(manpowerList, currentUser);
  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [previewFilename, setPreviewFilename] = useState('');
  const [previewDownloadFn, setPreviewDownloadFn] = useState<(() => void) | null>(null);

  // State Form Sesuai Permintaan Spesifikasi:
  // 1. No Bon dibuat Manual
  // 2. Tanggal dibuat pemilihan tanggal seperti di Gform
  // 3. Jam Pengisian dibuat saja 24 jam jangan AM/PM
  // 4. Jenis (berdasarkan "JENIS" di modul 1)
  // 5. CN_NEW (Pilihan dikelompokkan berdasarkan pilihan pada JENIS)
  // 6. Nama Operator (DropDown semua Jabatan)
  // Sisa nya: HM, Flowmeter Start, Flowmeter Stop, Qty (Stop - Start), dsb.
  const [noBon, setNoBon] = useState('');
  const [tanggal, setTanggal] = useState('');
  const [jam, setJam] = useState('08:00');
  const [selectedJenis, setSelectedJenis] = useState('');
  const [cnAlat, setCnAlat] = useState('');
  const [namaAlat, setNamaAlat] = useState('');
  const [operatorName, setOperatorName] = useState('');
  const [operatorJabatan, setOperatorJabatan] = useState('');
  const [hmPengisian, setHmPengisian] = useState<number | ''>('');
  const [flowmeterStart, setFlowmeterStart] = useState<number | ''>('');
  const [flowmeterStop, setFlowmeterStop] = useState<number | ''>('');
  const [qty, setQty] = useState<number | ''>('');
  const [driverFtName, setDriverFtName] = useState('');
  const [picFogName, setPicFogName] = useState('');
  const [lokasi, setLokasi] = useState('Tambang -Front Pit');
  const [remark, setRemark] = useState('');

  // Helper mendapatkan CN unit dari AssetUnit (cnNew) atau fallback codeNumber
  const getUnitCn = (u: any): string => {
    return u?.cnNew || u?.codeNumber || '';
  };

  // Helper mendapatkan Nama Alat
  const getUnitName = (u: any): string => {
    if (u?.namaAlat) return u.namaAlat;
    const brand = u?.brandMerk || u?.brand || '';
    const model = u?.modelUnit || u?.model || '';
    const full = `${brand} ${model}`.trim();
    return full || getUnitCn(u) || 'Alat Berat';
  };

  // 1. Daftar Jenis Alat berdasarkan "JENIS" di Modul 1
  const availableJenisList = useMemo(() => {
    const set = new Set<string>();
    equipmentList.forEach((u: any) => {
      const j = (u.jenis || u.category || '').trim();
      if (j) set.add(j);
    });
    if (set.size === 0) {
      return ['Excavator', 'Dump Truck', 'Wheel Loader', 'Bulldozer', 'Stone Crusher', 'Support Truck'];
    }
    return Array.from(set).sort();
  }, [equipmentList]);

  // 2. Daftar Unit yang terfilter berdasarkan Jenis yang dipilih
  const availableUnitsForSelectedJenis = useMemo(() => {
    if (!selectedJenis) return equipmentList;
    return equipmentList.filter((u: any) => {
      const j = (u.jenis || u.category || '').trim();
      return j.toLowerCase() === selectedJenis.trim().toLowerCase();
    });
  }, [equipmentList, selectedJenis]);

  // 3. DropDown Nama Operator dari SEMUA Jabatan di Modul 2
  // Diurutkan berdasarkan Jabatan baru sesuai Abjad Nama agar mudah mencarinya
  const allOperatorsList = useMemo(() => {
    if (!manpowerList || manpowerList.length === 0) {
      return [
        { id: 'mp-demo-1', nama: 'Budi Santoso', jabatan: 'OPERATOR EXCA' },
        { id: 'mp-demo-2', nama: 'Agus Setiawan', jabatan: 'SOPIR LOKASI' },
        { id: 'mp-demo-3', nama: 'Joko Prabowo', jabatan: 'MEKANIK' },
        { id: 'mp-demo-4', nama: 'Rudi Hartono', jabatan: 'HELPER MEKANIK' },
      ];
    }
    return [...manpowerList].sort((a, b) => {
      const cmpJabatan = (a.jabatan || '').localeCompare(b.jabatan || '', 'id');
      if (cmpJabatan !== 0) return cmpJabatan;
      return (a.nama || '').localeCompare(b.nama || '', 'id');
    });
  }, [manpowerList]);

  // Daftar manpower terurut Jabatan & Nama untuk PIC dan Driver FT
  const sortedManpowerByJabatan = allOperatorsList;

  // Helper memformat tanggal ala Google Form (e.g. "Senin, 28 September 2026")
  const formatGformDate = (dStr: string) => {
    if (!dStr) return '';
    try {
      const d = new Date(dStr + 'T00:00:00');
      if (isNaN(d.getTime())) return dStr;
      return d.toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return dStr;
    }
  };

  // Handler saat memilih Jenis
  const handleSelectJenis = (j: string) => {
    setSelectedJenis(j);
    if (j) {
      const matchUnits = equipmentList.filter(
        (u: any) => (u.jenis || u.category || '').trim().toLowerCase() === j.trim().toLowerCase()
      );
      if (matchUnits.length > 0) {
        const isCurrentMatched = matchUnits.some((m) => getUnitCn(m) === cnAlat);
        if (!isCurrentMatched) {
          const first = matchUnits[0];
          setCnAlat(getUnitCn(first));
          setNamaAlat(getUnitName(first));
          if ((first as any).currentHours) {
            setHmPengisian((first as any).currentHours);
          }
        }
      }
    }
  };

  // Handler saat memilih CN Alat
  const handleCnAlatChange = (selectedCn: string) => {
    setCnAlat(selectedCn);
    const foundEq = equipmentList.find((e: any) => getUnitCn(e) === selectedCn);
    if (foundEq) {
      setNamaAlat(getUnitName(foundEq));
      if (foundEq.jenis) {
        setSelectedJenis(foundEq.jenis);
      }
      if ((foundEq as any).currentHours && (!hmPengisian || hmPengisian === 0)) {
        setHmPengisian((foundEq as any).currentHours);
      }
    }
  };

  // Handler saat memilih Operator (semua jabatan atau input manual non-manpower)
  const isManualOperator = useMemo(() => {
    const trimmed = operatorName.trim();
    if (!trimmed) return false;
    return !allOperatorsList.some((m) => m.nama === trimmed);
  }, [operatorName, allOperatorsList]);

  const handleSelectOperator = (value: string) => {
    if (value === '__MANUAL__') {
      if (allOperatorsList.some((m) => m.nama === operatorName)) {
        setOperatorName('');
      }
      setOperatorJabatan('Non-List Manpower / Departemen Lain');
      return;
    }
    setOperatorName(value);
    const found = allOperatorsList.find((m) => m.nama === value);
    if (found) {
      setOperatorJabatan(found.jabatan || '');
    } else if (!value) {
      setOperatorJabatan('');
    }
  };

  const handleManualOperatorChange = (val: string) => {
    setOperatorName(val);
    const found = allOperatorsList.find((m) => m.nama.toLowerCase() === val.trim().toLowerCase());
    if (found) {
      setOperatorJabatan(found.jabatan || '');
    } else if (val.trim()) {
      setOperatorJabatan('Non-List Manpower / Departemen Lain');
    } else {
      setOperatorJabatan('');
    }
  };

  const handleOpenAdd = () => {
    if (!canInsert) return;
    setEditingId(null);
    // 1. No Bon dibuat Manual: dikosongkan agar pengguna mengetik no bon manual
    setNoBon('');

    // 2. Tanggal & Jam Pengisian 24 jam (default hari ini & jam sekarang 24 jam)
    const now = new Date();
    setTanggal(now.toISOString().split('T')[0]);
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    setJam(`${hh}:${mm}`);

    // 3. Jenis & CN_NEW
    if (availableJenisList.length > 0) {
      const initialJenis = availableJenisList[0];
      setSelectedJenis(initialJenis);
      const matchUnits = equipmentList.filter(
        (u: any) => (u.jenis || u.category || '').trim().toLowerCase() === initialJenis.trim().toLowerCase()
      );
      if (matchUnits.length > 0) {
        setCnAlat(getUnitCn(matchUnits[0]));
        setNamaAlat(getUnitName(matchUnits[0]));
        setHmPengisian((matchUnits[0] as any).currentHours || 1200);
      } else if (equipmentList.length > 0) {
        setCnAlat(getUnitCn(equipmentList[0]));
        setNamaAlat(getUnitName(equipmentList[0]));
        setHmPengisian((equipmentList[0] as any).currentHours || 1200);
      } else {
        setCnAlat('');
        setNamaAlat('');
        setHmPengisian('');
      }
    } else {
      setSelectedJenis('');
      setCnAlat('');
      setNamaAlat('');
      setHmPengisian('');
    }

    // 4. Nama Operator (semua jabatan)
    if (allOperatorsList.length > 0) {
      setOperatorName(allOperatorsList[0].nama);
      setOperatorJabatan(allOperatorsList[0].jabatan || '');
    } else {
      setOperatorName('');
      setOperatorJabatan('');
    }

    const defaultDriver = manpowerList.find(m => m.jabatan.toLowerCase().includes('driver')) || manpowerList[0];
    setDriverFtName(defaultDriver?.nama || '');

    const defaultPic = manpowerList[0];
    setPicFogName(defaultPic?.nama || currentUser.fullName || currentUser.username);

    setFlowmeterStart('');
    setFlowmeterStop('');
    setQty('');
    setLokasi('Tambang -Front Pit');
    setRemark('');
    setErrorMsg('');
    setShowModal(true);
  };

  const handleOpenEdit = (item: FuelDistributionRecord) => {
    if (!canEdit) return;
    setEditingId(item.id);
    setNoBon(item.noBon);
    setCnAlat(item.cnAlat);
    setNamaAlat(item.namaAlat);
    setSelectedJenis(item.jenisAlat || '');
    setOperatorName(item.operatorName);
    setOperatorJabatan(item.operatorJabatan || '');
    setHmPengisian(item.hmPengisian ?? item.hm ?? '');
    setTanggal(item.tanggal);
    setJam(item.jam || '08:00');
    setFlowmeterStart(item.flowmeterStart);
    setFlowmeterStop(item.flowmeterStop);
    setQty(item.qty);
    setDriverFtName(item.driverFtName || '');
    setPicFogName(item.picFogName || '');
    setLokasi(item.lokasi || 'Tambang -Front Pit');
    setRemark(item.remark || item.catatan || '');
    setErrorMsg('');
    setShowModal(true);
  };

  const handleFlowmeterChange = (startVal: number | '', stopVal: number | '') => {
    setFlowmeterStart(startVal);
    setFlowmeterStop(stopVal);
    if (typeof startVal === 'number' && typeof stopVal === 'number') {
      const diff = stopVal - startVal;
      if (diff >= 0) {
        setQty(diff);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmitForm) {
      setErrorMsg('Akses Ditolak: Anda tidak memiliki izin untuk menyimpan atau mengubah data distribusi fuel.');
      return;
    }
    if (!noBon.trim()) {
      setErrorMsg('1. No Bon (Manual) wajib diisi!');
      return;
    }
    if (!tanggal) {
      setErrorMsg('Tanggal pengisian wajib dipilih!');
      return;
    }
    if (!jam.trim()) {
      setErrorMsg('Jam pengisian (24 Jam) wajib diisi!');
      return;
    }
    if (!cnAlat.trim()) {
      setErrorMsg('CN Alat wajib dipilih dari Modul 1 Asset!');
      return;
    }
    if (!operatorName.trim()) {
      setErrorMsg('Operator Name wajib dipilih!');
      return;
    }
    if (hmPengisian === '' || Number(hmPengisian) < 0) {
      setErrorMsg('HM Pengisian wajib diisi angka valid!');
      return;
    }
    if (qty === '' || Number(qty) <= 0) {
      setErrorMsg('Qty Pengisian harus lebih dari 0 Liter!');
      return;
    }

    const res = onSave(
      {
        noBon: noBon.trim(),
        cnAlat,
        namaAlat,
        jenisAlat: selectedJenis,
        operatorName: operatorName.trim(),
        operatorJabatan,
        hm: Number(hmPengisian),
        hmPengisian: Number(hmPengisian),
        tanggal,
        jam,
        flowmeterStart: Number(flowmeterStart) || 0,
        flowmeterStop: Number(flowmeterStop) || 0,
        qty: Number(qty),
        driverFtName,
        picFogName,
        lokasi,
        remark: remark.trim(),
      },
      editingId || undefined
    );

    if (res.success) {
      setShowModal(false);
    } else {
      setErrorMsg(res.message);
    }
  };

  const handleDelete = (id: string) => {
    if (!canDelete) return;
    onDelete(id);
    setDeleteConfirmId(null);
  };

  // Daftar unit unik untuk filter
  const availableUnitList = useMemo(() => {
    const set = new Set<string>();
    fuelDistributions.forEach((item) => {
      if (item.cnAlat) set.add(item.cnAlat.trim().toUpperCase());
    });
    return Array.from(set).sort();
  }, [fuelDistributions]);

  const filteredList = useMemo(() => {
    const base = fuelDistributions.filter((item) => {
      const q = searchTerm.toLowerCase().trim();
      const matchSearch =
        !q ||
        item.noBon.toLowerCase().includes(q) ||
        item.cnAlat.toLowerCase().includes(q) ||
        item.namaAlat.toLowerCase().includes(q) ||
        (item.jenisAlat || '').toLowerCase().includes(q) ||
        item.operatorName.toLowerCase().includes(q) ||
        (item.operatorJabatan || '').toLowerCase().includes(q) ||
        (item.driverFtName || '').toLowerCase().includes(q) ||
        (item.picFogName || '').toLowerCase().includes(q) ||
        (item.lokasi || '').toLowerCase().includes(q) ||
        (item.remark || item.catatan || '').toLowerCase().includes(q);

      const matchUnit = filterUnit === 'ALL' || (item.cnAlat || '').trim().toUpperCase() === filterUnit.trim().toUpperCase();
      const matchRange = matchesDateRange(item.tanggal, startDate, endDate);

      return matchSearch && matchUnit && matchRange;
    });

    return [...base].sort((a, b) => {
      if (sortBy === 'DATE_ASC') {
        return getTimestampMs(a.tanggal, a.jam) - getTimestampMs(b.tanggal, b.jam);
      }
      if (sortBy === 'QTY_DESC') {
        return (Number(b.qty) || 0) - (Number(a.qty) || 0);
      }
      if (sortBy === 'UNIT') {
        const cmp = (a.cnAlat || '').localeCompare(b.cnAlat || '', 'id');
        if (cmp !== 0) return cmp;
      }
      return getTimestampMs(b.tanggal, b.jam) - getTimestampMs(a.tanggal, a.jam);
    });
  }, [fuelDistributions, searchTerm, filterUnit, startDate, endDate, sortBy]);

  // Pengelompokan baris untuk Sub Total per Unit atau per Hari
  const groupedList = useMemo(() => {
    if (sortBy !== 'UNIT' && sortBy !== 'DATE') return null;
    const map = new Map<string, { key: string; label: string; items: FuelDistributionRecord[]; subtotalLtr: number }>();
    filteredList.forEach((item) => {
      const key = sortBy === 'UNIT' ? (item.cnAlat || 'LAINNYA').trim().toUpperCase() : (item.tanggal || '-');
      const label = sortBy === 'UNIT'
        ? `${item.cnAlat || 'LAINNYA'}${item.namaAlat ? ` • ${item.namaAlat}` : ''}`
        : `Tanggal: ${item.tanggal}`;
      const cur = map.get(key) || { key, label, items: [], subtotalLtr: 0 };
      cur.items.push(item);
      cur.subtotalLtr += Number(item.qty) || 0;
      map.set(key, cur);
    });
    return Array.from(map.values()).sort((a, b) =>
      sortBy === 'DATE' ? b.key.localeCompare(a.key) : a.key.localeCompare(b.key)
    );
  }, [filteredList, sortBy]);

  const totalFuelDistributed = fuelDistributions.reduce((acc, curr) => acc + (Number(curr.qty) || 0), 0);
  const totalFilteredQty = useMemo(() => {
    return filteredList.reduce((acc, curr) => acc + (Number(curr.qty) || 0), 0);
  }, [filteredList]);

  const sortOptionsList = [
    { value: 'DATE_DESC', label: 'Tanggal Terbaru' },
    { value: 'DATE_ASC', label: 'Tanggal Terlama' },
    { value: 'UNIT', label: 'Per Unit (+Subtotal)' },
    { value: 'DATE', label: 'Per Hari (+Subtotal)' },
    { value: 'QTY_DESC', label: 'Qty Terbanyak (Ltr)' },
  ];

  // Direct Print Preview Sesuai Tabel Aktif
  const handleDirectPrintPreview = () => {
    if (!canPrintPreview && !canExport) return;
    const sortLabel = sortOptionsList.find((o) => o.value === sortBy)?.label || 'Tanggal Terbaru';
    const filterParts: string[] = [];
    if (filterUnit !== 'ALL') filterParts.push(`Unit: ${filterUnit}`);
    if (searchTerm.trim()) filterParts.push(`Cari: "${searchTerm.trim()}"`);

    const mapRow = (item: FuelDistributionRecord, num: number): (string | number)[] => [
      num,
      item.noBon || '-',
      `${item.tanggal}\n${item.jam || '-'}`,
      `${item.cnAlat}${item.jenisAlat ? ` (${item.jenisAlat})` : ''}\n${item.namaAlat || ''}`,
      `${item.operatorName || '-'}\n${item.operatorJabatan || ''}`,
      (Number(item.hmPengisian ?? item.hm) || 0).toLocaleString('id-ID'),
      `${(Number(item.flowmeterStart) || 0).toLocaleString('id-ID')} - ${(Number(item.flowmeterStop) || 0).toLocaleString('id-ID')}`,
      `${(Number(item.qty) || 0).toLocaleString('id-ID')} L`,
      item.driverFtName || '-',
      item.picFogName || '-',
      item.lokasi || '-',
      item.remark || item.catatan || '-',
    ];

    let pdfRows: (string | number)[][] = [];
    let pdfGroups: { headerText: string; rows: (string | number)[][]; subtotalText?: string }[] | undefined;

    if (groupedList) {
      let rowNum = 1;
      pdfGroups = groupedList.map((grp) => ({
        headerText: `${sortBy === 'UNIT' ? `UNIT: ${grp.label}` : grp.label} (${grp.items.length} Bon Transaksi)`,
        rows: grp.items.map((item) => mapRow(item, rowNum++)),
        subtotalText: `SUBTOTAL ${sortBy === 'UNIT' ? `UNIT [${grp.key}]` : `TANGGAL [${grp.key}]`} (${grp.items.length} Bon): ${grp.subtotalLtr.toLocaleString('id-ID')} Liter`,
      }));
    } else {
      pdfRows = filteredList.map((item, idx) => mapRow(item, idx + 1));
    }

    const result = generateFogTableReportPDF({
      reportTitle: 'LAPORAN DISTRIBUSI BBM SOLAR KE UNIT ALAT',
      reportSubtitle: 'Dispensing Armada Fuel Truck (FT-01) ke Alat Berat Quarry',
      accentColor: [234, 88, 12],
      periodeLabel: formatPeriodeLabel(startDate, endDate),
      sortLabel,
      filterInfo: filterParts.join(' • '),
      headers: [
        'No',
        'No Bon',
        'Tanggal & Jam',
        'Unit (CN & Nama)',
        'Operator',
        'HM',
        'Flowmeter (Start-Stop)',
        'Qty (Ltr)',
        'Driver FT',
        'PIC FOG',
        'Lokasi Pit',
        'Catatan',
      ],
      rows: pdfRows,
      groups: pdfGroups,
      grandTotalRow: [
        {
          content: `GRAND TOTAL DISTRIBUSI SOLAR (${filteredList.length} Bon Transaksi)`,
          colSpan: 7,
          styles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'right' },
        },
        {
          content: `${totalFilteredQty.toLocaleString('id-ID')} Ltr`,
          styles: { fillColor: [30, 41, 59], textColor: [251, 146, 60], fontStyle: 'bold', halign: 'right' },
        },
        {
          content: '',
          colSpan: 4,
          styles: { fillColor: [30, 41, 59] },
        },
      ],
      columnStyles: {
        0: { cellWidth: 7, halign: 'center' },
        1: { cellWidth: 19, fontStyle: 'bold' },
        2: { cellWidth: 20, halign: 'center' },
        3: { cellWidth: 30 },
        4: { cellWidth: 25 },
        5: { cellWidth: 14, halign: 'right' },
        6: { cellWidth: 26, halign: 'center' },
        7: { cellWidth: 18, halign: 'right', fontStyle: 'bold' },
        8: { cellWidth: 22 },
        9: { cellWidth: 22 },
        10: { cellWidth: 24 },
        11: { cellWidth: 'auto' },
      },
      kpis: [
        { label: 'Total Bon Transaksi', value: `${filteredList.length} Lembar Bon`, accent: 'slate' },
        { label: 'Total Solar Tersalur', value: `${totalFilteredQty.toLocaleString('id-ID')} Liter`, accent: 'amber' },
        { label: 'Rata-Rata / Bon', value: `${filteredList.length > 0 ? Math.round(totalFilteredQty / filteredList.length).toLocaleString('id-ID') : 0} Ltr`, accent: 'emerald' },
      ],
      signatories,
      currentUser,
      filenamePrefix: 'Laporan_Distribusi_Fuel_Unit',
    });

    setPreviewPdfUrl(result.blobUrl);
    setPreviewFilename(result.filename);
    setPreviewDownloadFn(() => result.download);
    setShowPdfPreview(true);
  };

  // Export CSV dengan Kop PT BATU KALI WELANG AMPUH
  const handleExportCSV = () => {
    if (!canExport || filteredList.length === 0) {
      return;
    }
    const headers = ['NO BON', 'TANGGAL', 'JAM', 'JENIS ALAT', 'CN ALAT', 'NAMA ALAT', 'HM PENGISIAN', 'QTY SOLAR', 'SATUAN', 'LOKASI', 'OPERATOR', 'JABATAN OPERATOR', 'FLOWMETER START', 'FLOWMETER STOP', 'DRIVER FT', 'PIC FOG', 'CATATAN'];
    const rows = filteredList.map((item) => [
      `"${(item.noBon || '').replace(/"/g, '""')}"`,
      `"${item.tanggal}"`,
      `"${item.jam || ''}"`,
      `"${(item.jenisAlat || '-').replace(/"/g, '""')}"`,
      `"${(item.cnAlat || '').replace(/"/g, '""')}"`,
      `"${(item.namaAlat || '').replace(/"/g, '""')}"`,
      `"${item.hmPengisian ?? item.hm ?? 0}"`,
      `"${item.qty ?? 0}"`,
      `"Ltr"`,
      `"${(item.lokasi || '').replace(/"/g, '""')}"`,
      `"${(item.operatorName || '').replace(/"/g, '""')}"`,
      `"${(item.operatorJabatan || '-').replace(/"/g, '""')}"`,
      `"${item.flowmeterStart ?? 0}"`,
      `"${item.flowmeterStop ?? 0}"`,
      `"${(item.driverFtName || '-').replace(/"/g, '""')}"`,
      `"${(item.picFogName || '-').replace(/"/g, '""')}"`,
      `"${(item.remark || item.catatan || '').replace(/"/g, '""')}"`,
    ]);
    const csv = '\uFEFF' + [
      `"PT BATU KALI WELANG AMPUH - LAPORAN DISTRIBUSI BBM SOLAR"`,
      `"Tanggal Cetak: ${new Date().toLocaleDateString('id-ID')} | Total Catatan: ${filteredList.length} | Dicetak oleh: ${currentUser.fullName || currentUser.username}"`,
      '',
      headers.join(','),
      ...rows.map(r => r.join(','))
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Distribusi_Solar_PT_BATU_KALI_WELANG_AMPUH_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Action Bar */}
      <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-5 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-orange-500/10 border border-orange-500/20 text-orange-400">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-stone-100 font-mono tracking-wide uppercase">
                5. DISTRIBUTION FUEL (DISPENSING KE UNIT ALAT)
              </h2>
              <p className="text-xs text-stone-400 mt-0.5">
                Pencatatan pengisian solar ke unit alat berat (Excavator, Dump Truck, Loader, Genset) menggunakan No Bon Manual & Flowmeter.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              placeholder="Cari No Bon, CN, Operator, Catatan..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-3 py-2 bg-stone-950/80 border border-stone-800 rounded-xl text-xs text-stone-200 placeholder-stone-500 focus:outline-none focus:border-orange-500/50 w-56 sm:w-64"
            />
          </div>

          {canExport && (
            <button
              type="button"
              onClick={handleExportCSV}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 font-bold text-xs transition active:scale-95"
              title="Export CSV Distribusi Solar (PT BATU KALI WELANG AMPUH)"
            >
              <Download className="w-4 h-4 text-orange-400" />
              <span>Export CSV</span>
            </button>
          )}

          {(canPrintPreview || canExport) && (
            <button
              id="btn-export-pdf-fuel-distribution"
              type="button"
              onClick={handleDirectPrintPreview}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/50 text-orange-300 font-bold text-xs font-mono transition active:scale-95 whitespace-nowrap"
              title="Buka Print Preview Langsung Sesuai Tabel Distribusi Fuel"
            >
              <Eye className="w-4 h-4 text-orange-400" />
              <span>Print Preview</span>
            </button>
          )}

          {canInsert ? (
            <button
              id="btn-add-fuel-distribution"
              type="button"
              onClick={handleOpenAdd}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-stone-950 font-bold text-xs shadow-lg shadow-orange-500/20 transition active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>+ Catat Bon Pengisian Fuel</span>
            </button>
          ) : (
            <button
              id="btn-add-fuel-distribution"
              type="button"
              disabled
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-stone-800 text-stone-500 border border-stone-700 font-bold text-xs cursor-not-allowed opacity-75"
              title="Akun Anda tidak memiliki izin menambah data di Modul 4"
            >
              <Lock className="w-4 h-4 text-stone-500" />
              <span>+ Catat Bon (Terkunci)</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-4 flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-orange-500/10 text-orange-400 border border-orange-500/20">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-mono uppercase text-stone-400">Total Distribusi Fuel Unit</div>
            <div className="text-lg font-black font-mono text-orange-400">
              {(totalFuelDistributed ?? 0).toLocaleString('id-ID')} <span className="text-xs font-normal text-stone-400">Liter</span>
            </div>
          </div>
        </div>

        <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-4 flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-mono uppercase text-stone-400">Total Bon Diterbitkan</div>
            <div className="text-lg font-black font-mono text-stone-100">
              {fuelDistributions.length} <span className="text-xs font-normal text-stone-400">Lembar Bon</span>
            </div>
          </div>
        </div>

        <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-4 flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <Tractor className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-mono uppercase text-stone-400">Rata-rata Konsumsi / Unit</div>
            <div className="text-lg font-black font-mono text-emerald-400">
              {fuelDistributions.length > 0 ? Math.round((totalFuelDistributed ?? 0) / fuelDistributions.length).toLocaleString('id-ID') : 0} <span className="text-xs font-normal text-stone-400">Ltr/Bon</span>
            </div>
          </div>
        </div>
      </div>

      {/* Validasi 3 Pihak Inline (Modul 3 Pattern) */}
      <FogValidationBar
        manpowerList={manpowerList}
        signatories={signatories}
        administrasiList={resolvedSig.administrasiList}
        kabagList={resolvedSig.kabagList}
        onChange={updateSignatories}
        onSave={saveSignatories}
        accentColor="orange"
      />

      {/* FILTER TANGGAL DI AWAL & URUTKAN / SORT BY */}
      <FogDateSortToolbar
        startDate={startDate}
        endDate={endDate}
        onStartDateChange={setStartDate}
        onEndDateChange={setEndDate}
        sortBy={sortBy}
        onSortByChange={(val) => setSortBy(val as any)}
        sortOptions={sortOptionsList}
        hasActiveFilter={Boolean(startDate || endDate || filterUnit !== 'ALL' || searchTerm || sortBy !== 'DATE_DESC')}
        onResetAll={() => {
          setStartDate('');
          setEndDate('');
          setFilterUnit('ALL');
          setSearchTerm('');
          setSortBy('DATE_DESC');
        }}
        extraFilters={
          <div className="flex items-center gap-1.5 bg-stone-950 px-3 py-1.5 rounded-xl border border-stone-800">
            <span className="text-[10px] text-stone-400 font-mono uppercase">Unit:</span>
            <select
              value={filterUnit}
              onChange={(e) => setFilterUnit(e.target.value)}
              className="bg-stone-950 text-xs text-stone-200 font-mono focus:outline-none"
            >
              <option value="ALL">Semua Unit ({availableUnitList.length})</option>
              {availableUnitList.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
          </div>
        }
        resultSummary={
          <>
            <span>
              Periode: <strong className="text-amber-400">{formatPeriodeLabel(startDate, endDate)}</strong> • Urutan:{' '}
              <strong className="text-stone-200">{sortOptionsList.find((o) => o.value === sortBy)?.label}</strong>
              {filterUnit !== 'ALL' && ` • Filter Unit: ${filterUnit}`}
            </span>
            <span>
              Total Hasil: <strong className="text-stone-100">{filteredList.length}</strong> bon •{' '}
              <strong className="text-orange-400">{totalFilteredQty.toLocaleString('id-ID')}</strong> Liter
            </span>
          </>
        }
      />

      {/* Table Data Distribusi Fuel */}
      <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs sm:text-sm font-black text-stone-100 font-mono tracking-wide uppercase">
            LOG TRANSAKSI PENGISIAN FUEL KE UNIT ALAT (TOTAL: {filteredList.length})
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-stone-300">
            <thead className="bg-stone-950 text-[11px] font-mono uppercase text-stone-400 border-y border-stone-800">
              <tr>
                <th className="py-3 px-3">1. No Bon</th>
                <th className="py-3 px-3">Tanggal &amp; Jam (24 Jam)</th>
                <th className="py-3 px-3">Unit (Jenis, CN &amp; Nama Alat)</th>
                <th className="py-3 px-3">Operator &amp; Jabatan</th>
                <th className="py-3 px-3 text-right">HM</th>
                <th className="py-3 px-3 font-mono">Flowmeter (Start - Stop)</th>
                <th className="py-3 px-3 text-right">Qty (Ltr)</th>
                <th className="py-3 px-3">Driver FT</th>
                <th className="py-3 px-3">PIC FOG</th>
                <th className="py-3 px-3">Lokasi Pit</th>
                <th className="py-3 px-3 min-w-[160px]">Catatan</th>
                <th className="py-3 px-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-800/60 font-sans">
              {groupedList ? (
                groupedList.map((grp) => (
                  <React.Fragment key={grp.key}>
                    {/* Header Group */}
                    <tr className="bg-blue-950/40 border-y border-blue-500/30">
                      <td colSpan={12} className="py-2 px-3 font-mono font-bold text-blue-300 text-xs">
                        ▸ {sortBy === 'UNIT' ? `UNIT: ${grp.label}` : grp.label} ({grp.items.length} Bon Transaksi)
                      </td>
                    </tr>
                    {grp.items.map((item) => (
                      <tr key={item.id} className="hover:bg-stone-800/30 transition">
                        <td className="py-3 px-3 font-mono font-bold text-orange-400 whitespace-nowrap">
                          {item.noBon}
                        </td>
                        <td className="py-3 px-3 font-mono text-stone-300 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 font-bold text-stone-200">
                            <Calendar className="w-3 h-3 text-orange-400" />
                            <span>{item.tanggal}</span>
                          </div>
                          <div className="text-[10px] text-stone-400 font-mono flex items-center gap-1 mt-0.5">
                            <Clock className="w-3 h-3 text-blue-400" />
                            <span>{item.jam} (24 Jam)</span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-stone-100 font-mono flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[11px]">
                              {item.cnAlat}
                            </span>
                            {item.jenisAlat && (
                              <span className="px-1.5 py-0.5 rounded bg-stone-800 text-stone-400 border border-stone-700 text-[10px] font-sans">
                                {item.jenisAlat}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-stone-400 mt-0.5">{item.namaAlat}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-stone-200">{item.operatorName}</div>
                          <div className="text-[10px] text-blue-400 font-mono">{item.operatorJabatan || 'Semua Jabatan'}</div>
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-stone-200 text-right">
                          {(item.hmPengisian ?? item.hm ?? 0).toLocaleString('id-ID')} <span className="text-[10px] text-stone-500 font-normal">HM</span>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-stone-300">
                          {(item.flowmeterStart ?? 0).toLocaleString('id-ID')} → {(item.flowmeterStop ?? 0).toLocaleString('id-ID')}
                        </td>
                        <td className="py-3 px-3 font-mono font-black text-orange-400 text-right text-sm">
                          {(item.qty ?? 0).toLocaleString('id-ID')} Ltr
                        </td>
                        <td className="py-3 px-3 font-mono text-amber-300/90 whitespace-nowrap">
                          {item.driverFtName || '-'}
                        </td>
                        <td className="py-3 px-3 font-mono text-emerald-300/90 whitespace-nowrap">
                          {item.picFogName || '-'}
                        </td>
                        <td className="py-3 px-3">
                          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-stone-800 text-emerald-400 border border-stone-700">
                            {item.lokasi || 'Tambang -Front Pit'}
                          </span>
                        </td>
                        <td className="py-3 px-3 max-w-[220px]">
                          {item.remark || item.catatan ? (
                            <div className="text-[11px] text-amber-200/95 bg-amber-950/30 border border-amber-500/20 rounded-lg px-2 py-1 whitespace-pre-wrap break-words leading-snug">
                              {item.remark || item.catatan}
                            </div>
                          ) : (
                            <span className="text-stone-600 font-mono">-</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              disabled={!canEdit}
                              onClick={() => handleOpenEdit(item)}
                              className={`p-1.5 rounded-lg transition border ${
                                canEdit
                                  ? 'bg-stone-800 hover:bg-stone-700 text-stone-300 border-stone-700'
                                  : 'bg-stone-900/60 text-stone-600 border-stone-800 cursor-not-allowed'
                              }`}
                              title={canEdit ? 'Edit Data Bon' : 'Tidak ada izin Edit'}
                            >
                              {canEdit ? <Edit3 className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              disabled={!canDelete}
                              onClick={() => canDelete && setDeleteConfirmId(item.id)}
                              className={`p-1.5 rounded-lg transition border ${
                                canDelete
                                  ? 'bg-rose-950/40 hover:bg-rose-900/60 border-rose-800/40 text-rose-300'
                                  : 'bg-stone-900/60 text-stone-600 border-stone-800 cursor-not-allowed'
                              }`}
                              title={canDelete ? 'Hapus Data Bon' : 'Tidak ada izin Hapus'}
                            >
                              {canDelete ? <Trash2 className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {/* Baris Subtotal Group */}
                    <tr className="bg-amber-500/10 border-b-2 border-amber-500/30 font-mono font-bold text-amber-300">
                      <td colSpan={6} className="py-2 px-3 text-right uppercase text-[11px] tracking-wider">
                        SUBTOTAL {sortBy === 'UNIT' ? `UNIT [${grp.key}]` : `TANGGAL [${grp.key}]`} ({grp.items.length} Bon):
                      </td>
                      <td className="py-2 px-3 text-right font-black text-amber-400 text-sm">
                        {grp.subtotalLtr.toLocaleString('id-ID')} Ltr
                      </td>
                      <td colSpan={5}></td>
                    </tr>
                  </React.Fragment>
                ))
              ) : (
                filteredList.map((item) => (
                  <tr key={item.id} className="hover:bg-stone-800/30 transition">
                    <td className="py-3 px-3 font-mono font-bold text-orange-400 whitespace-nowrap">
                      {item.noBon}
                    </td>
                    <td className="py-3 px-3 font-mono text-stone-300 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 font-bold text-stone-200">
                        <Calendar className="w-3 h-3 text-orange-400" />
                        <span>{item.tanggal}</span>
                      </div>
                      <div className="text-[10px] text-stone-400 font-mono flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3 text-blue-400" />
                        <span>{item.jam} (24 Jam)</span>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-stone-100 font-mono flex items-center gap-1.5 flex-wrap">
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[11px]">
                          {item.cnAlat}
                        </span>
                        {item.jenisAlat && (
                          <span className="px-1.5 py-0.5 rounded bg-stone-800 text-stone-400 border border-stone-700 text-[10px] font-sans">
                            {item.jenisAlat}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-stone-400 mt-0.5">{item.namaAlat}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-stone-200">{item.operatorName}</div>
                      <div className="text-[10px] text-blue-400 font-mono">{item.operatorJabatan || 'Semua Jabatan'}</div>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-stone-200 text-right">
                      {(item.hmPengisian ?? item.hm ?? 0).toLocaleString('id-ID')} <span className="text-[10px] text-stone-500 font-normal">HM</span>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-stone-300">
                      {(item.flowmeterStart ?? 0).toLocaleString('id-ID')} → {(item.flowmeterStop ?? 0).toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-3 font-mono font-black text-orange-400 text-right text-sm">
                      {(item.qty ?? 0).toLocaleString('id-ID')} Ltr
                    </td>
                    <td className="py-3 px-3 font-mono text-amber-300/90 whitespace-nowrap">
                      {item.driverFtName || '-'}
                    </td>
                    <td className="py-3 px-3 font-mono text-emerald-300/90 whitespace-nowrap">
                      {item.picFogName || '-'}
                    </td>
                    <td className="py-3 px-3">
                      <span className="inline-block px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-stone-800 text-emerald-400 border border-stone-700">
                        {item.lokasi || 'Tambang -Front Pit'}
                      </span>
                    </td>
                    <td className="py-3 px-3 max-w-[220px]">
                      {item.remark || item.catatan ? (
                        <div className="text-[11px] text-amber-200/95 bg-amber-950/30 border border-amber-500/20 rounded-lg px-2 py-1 whitespace-pre-wrap break-words leading-snug">
                          {item.remark || item.catatan}
                        </div>
                      ) : (
                        <span className="text-stone-600 font-mono">-</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => handleOpenEdit(item)}
                          className={`p-1.5 rounded-lg transition border ${
                            canEdit
                              ? 'bg-stone-800 hover:bg-stone-700 text-stone-300 border-stone-700'
                              : 'bg-stone-900/60 text-stone-600 border-stone-800 cursor-not-allowed'
                          }`}
                          title={canEdit ? 'Edit Data Bon' : 'Tidak ada izin Edit'}
                        >
                          {canEdit ? <Edit3 className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          disabled={!canDelete}
                          onClick={() => canDelete && setDeleteConfirmId(item.id)}
                          className={`p-1.5 rounded-lg transition border ${
                            canDelete
                              ? 'bg-rose-950/40 hover:bg-rose-900/60 border-rose-800/40 text-rose-300'
                              : 'bg-stone-900/60 text-stone-600 border-stone-800 cursor-not-allowed'
                          }`}
                          title={canDelete ? 'Hapus Data Bon' : 'Tidak ada izin Hapus'}
                        >
                          {canDelete ? <Trash2 className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}

              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-8 text-center text-stone-500">
                    Belum ada data transaksi bon pengisian fuel untuk unit alat yang sesuai filter.
                  </td>
                </tr>
              ) : (
                <tr className="bg-stone-950 font-mono font-bold text-stone-100 border-t-2 border-stone-700">
                  <td colSpan={6} className="py-3 px-3 text-right uppercase text-xs tracking-wider text-amber-400">
                    GRAND TOTAL DISTRIBUSI ({filteredList.length} Bon Transaksi):
                  </td>
                  <td className="py-3 px-3 text-right font-black text-amber-400 text-base">
                    {totalFilteredQty.toLocaleString('id-ID')} Ltr
                  </td>
                  <td colSpan={5}></td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL INPUT / EDIT DISTRIBUSI FUEL */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-sm overflow-y-auto overscroll-contain animate-fadeIn">
          <div className="bg-stone-900 border border-stone-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden max-h-[90dvh] sm:max-h-[92dvh] flex flex-col my-auto">
            <div className="shrink-0 flex items-center justify-between p-4 border-b border-stone-800 bg-stone-950">
              <div className="flex items-center gap-2 min-w-0">
                <Flame className="w-4 h-4 text-orange-400 shrink-0" />
                <h3 className="text-sm font-black text-stone-100 font-mono tracking-wide uppercase truncate">
                  {editingId ? 'Edit Bon Pengisian Fuel' : 'Form Pengisian Fuel Unit Alat (No Bon)'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-2 rounded-lg text-stone-400 hover:text-stone-200 hover:bg-stone-800 shrink-0"
                aria-label="Tutup modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 space-y-4 text-xs">
              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Baris 1: 1. No Bon (Manual) & Tanggal (Gform style) & Jam (24 Jam) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* 1. No Bon dibuat Manual */}
                <div>
                  <label className="block text-stone-300 font-semibold mb-1 flex items-center justify-between">
                    <span>1. No Bon (Input Manual) <span className="text-amber-400">*</span></span>
                    <button
                      type="button"
                      onClick={() => {
                        const randomBon = `BON-${new Date().getFullYear()}/${(new Date().getMonth() + 1).toString().padStart(2, '0')}/${Math.floor(1000 + Math.random() * 9000)}`;
                        setNoBon(randomBon);
                      }}
                      className="text-[10px] text-orange-400 hover:text-orange-300 underline font-mono"
                      title="Klik untuk mengisi saran format No Bon otomatis"
                    >
                      + Contoh No Bon
                    </button>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ketik No Bon Manual (cth: BON-001)..."
                    value={noBon}
                    onChange={(e) => setNoBon(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-950 border border-stone-800 rounded-xl text-orange-400 font-mono font-bold focus:outline-none focus:border-orange-500/60 placeholder:text-stone-600"
                  />
                  <p className="text-[10px] text-stone-500 mt-1">
                    Input manual nomor bon fisik / voucher solar di lapangan.
                  </p>
                </div>

                {/* 2. Tanggal dibuat pemilihan tanggal seperti di Gform */}
                <div>
                  <label className="block text-stone-300 font-semibold mb-1 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-orange-400" />
                    <span>Tanggal Pengisian <span className="text-amber-400">*</span></span>
                  </label>
                  <div className="relative">
                    <input
                      type="date"
                      required
                      value={tanggal}
                      onChange={(e) => setTanggal(e.target.value)}
                      className="w-full px-3 py-2 bg-stone-950 border border-stone-800 rounded-xl text-stone-200 font-mono focus:outline-none focus:border-orange-500/60 cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-1 mt-1.5">
                    <div className="text-[10px] font-mono text-amber-300/90 truncate max-w-[130px]" title={formatGformDate(tanggal)}>
                      {formatGformDate(tanggal) || 'Pilih tanggal'}
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setTanggal(new Date().toISOString().split('T')[0])}
                        className="px-1.5 py-0.5 rounded text-[9.5px] font-mono bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700"
                      >
                        Hari Ini
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const y = new Date();
                          y.setDate(y.getDate() - 1);
                          setTanggal(y.toISOString().split('T')[0]);
                        }}
                        className="px-1.5 py-0.5 rounded text-[9.5px] font-mono bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700"
                      >
                        Kemarin
                      </button>
                    </div>
                  </div>
                </div>

                {/* 3. Jam Pengisian dibuat saja 24 jam jangan AM/PM */}
                <div>
                  <label className="block text-stone-300 font-semibold mb-1 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-blue-400" />
                    <span>Jam Pengisian (24 Jam) <span className="text-amber-400">*</span></span>
                  </label>
                  <TimeInput24Hour
                    value={jam}
                    onChange={(val) => setJam(val)}
                    placeholder="08:00"
                  />
                  <p className="text-[10px] text-stone-500 mt-1">
                    Format 24 jam (01:00 - 24:00) tanpa AM/PM.
                  </p>
                </div>
              </div>

              {/* Baris 2: Jenis (berdasarkan "JENIS" di Modul 1) & CN_NEW (dikelompokkan berdasarkan JENIS) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-stone-950/70 rounded-xl border border-stone-800">
                {/* 4. Jenis (berdasarkan "JENIS" di modul 1) */}
                <div>
                  <label className="block text-stone-300 font-semibold mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-amber-400" />
                      <span>Jenis (Reff "JENIS" Modul 1)</span>
                    </span>
                    <span className="text-amber-400">*</span>
                  </label>
                  <select
                    value={selectedJenis}
                    onChange={(e) => handleSelectJenis(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-900 border border-stone-800 rounded-xl text-amber-400 font-bold focus:outline-none focus:border-orange-500/60"
                  >
                    <option value="">-- Pilih Jenis Alat di Modul 1 --</option>
                    {availableJenisList.map((j) => (
                      <option key={j} value={j}>{j}</option>
                    ))}
                  </select>
                  <p className="text-[10px] text-stone-500 mt-1">
                    Mengelompokkan dan memfilter pilihan CN_NEW di sebelah kanan.
                  </p>
                </div>

                {/* 5. CN_NEW (Pilihan di kelompok kan berdasarkan pilihan pada JENIS) */}
                <div>
                  <label className="block text-stone-300 font-semibold mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-teal-400" />
                      <span>CN_NEW (Dikelompokkan Sesuai JENIS)</span>
                    </span>
                    <span className="text-amber-400">*</span>
                  </label>
                  <select
                    required
                    value={cnAlat}
                    onChange={(e) => handleCnAlatChange(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-900 border border-stone-800 rounded-xl text-stone-100 font-mono font-bold focus:outline-none focus:border-orange-500/60"
                  >
                    <option value="">
                      {selectedJenis 
                        ? `-- Pilih CN_NEW (Kelompok: ${selectedJenis}) --` 
                        : '-- Pilih CN_NEW (Dikelompokkan Sesuai JENIS) --'}
                    </option>
                    {selectedJenis ? (
                      availableUnitsForSelectedJenis.length > 0 ? (
                        availableUnitsForSelectedJenis.map((u: any, uIdx: number) => (
                          <option key={`${u.id}_${uIdx}`} value={getUnitCn(u)}>
                            {getUnitCn(u)} — {getUnitName(u)} [{u.jenis || selectedJenis}]
                          </option>
                        ))
                      ) : (
                        <option value="" disabled>(Belum ada unit terdaftar di Modul 1 untuk {selectedJenis})</option>
                      )
                    ) : (
                      availableJenisList.map((j) => {
                        const matchUnits = equipmentList.filter(
                          (u: any) => (u.jenis || u.category || '').trim().toLowerCase() === j.toLowerCase()
                        );
                        if (matchUnits.length === 0) return null;
                        return (
                          <optgroup key={j} label={`Kelompok JENIS: ${j}`}>
                            {matchUnits.map((u: any, uIdx: number) => (
                              <option key={`${u.id}_${uIdx}`} value={getUnitCn(u)}>
                                {getUnitCn(u)} — {getUnitName(u)}
                              </option>
                            ))}
                          </optgroup>
                        );
                      })
                    )}
                  </select>
                  <div className="flex items-center gap-2 mt-1">
                    <input
                      type="text"
                      placeholder="Atau ketik CN_NEW manual..."
                      value={cnAlat}
                      onChange={(e) => handleCnAlatChange(e.target.value)}
                      className="w-full px-2.5 py-1 bg-stone-900 border border-stone-800 rounded-lg text-stone-200 font-mono text-xs focus:outline-none focus:border-orange-500/60 placeholder:text-stone-600"
                    />
                    {namaAlat && (
                      <span className="text-[10px] text-stone-400 truncate max-w-[170px] font-mono shrink-0">
                        {namaAlat}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Baris 3: 6. Nama Operator (DropDown semua Jabatan) & HM Pengisian */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* 6. Nama Operator (DropDown semua Jabatan atau Input Manual Non-Manpower) */}
                <div className="space-y-1">
                  <label className="block text-stone-300 font-semibold mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-blue-400" />
                      <span>6. Nama Operator / Penerima</span>
                    </span>
                    <span className="text-amber-400">*</span>
                  </label>
                  <select
                    value={isManualOperator ? '__MANUAL__' : operatorName}
                    onChange={(e) => handleSelectOperator(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-950 border border-stone-800 rounded-xl text-stone-100 font-semibold focus:outline-none focus:border-orange-500/60"
                  >
                    <option value="">-- Pilih Operator / Personil (Semua Jabatan Modul 2) --</option>
                    <option value="__MANUAL__">✎ Input Manual (Orang Tidak Terdaftar di List Manpower)</option>
                    {allOperatorsList.map((m) => (
                      <option key={m.id || m.nama} value={m.nama}>
                        {m.nama} — [{m.jabatan || 'KARYAWAN'}]
                      </option>
                    ))}
                  </select>
                  <div className="flex flex-wrap items-center justify-between gap-2 mt-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10.5px] font-mono text-stone-400">Jabatan:</span>
                      <span className="px-2 py-0.5 rounded-lg bg-blue-500/20 text-blue-300 border border-blue-500/30 text-[10.5px] font-mono font-bold">
                        {operatorJabatan || 'Semua Jabatan'}
                      </span>
                    </div>
                    <input
                      type="text"
                      required
                      placeholder="Ketik nama manual jika tidak ada di list..."
                      value={operatorName}
                      onChange={(e) => handleManualOperatorChange(e.target.value)}
                      className="flex-1 min-w-[170px] px-2.5 py-1 bg-stone-900 border border-stone-800 rounded-lg text-stone-200 text-[11px] focus:outline-none focus:border-orange-500/60 placeholder:text-stone-600"
                    />
                  </div>
                </div>

                {/* HM Pengisian Unit */}
                <div>
                  <label className="block text-stone-300 font-semibold mb-1">
                    HM Pengisian Unit <span className="text-amber-400">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    placeholder="Contoh: 1450.5"
                    value={hmPengisian}
                    onChange={(e) => setHmPengisian(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full px-3 py-2 bg-stone-950 border border-stone-800 rounded-xl text-stone-200 font-mono font-bold focus:outline-none focus:border-orange-500/60"
                  />
                  <p className="text-[10px] text-stone-500 mt-1">
                    Angka meteran jam kerja (Hour Meter) unit saat diisi.
                  </p>
                </div>
              </div>

              {/* Baris 4: Flowmeter & Qty */}
              <div className="p-3.5 bg-stone-950/70 rounded-xl border border-stone-800/80 space-y-3">
                <div className="text-[11px] font-mono font-bold uppercase text-orange-400 flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5" />
                  <span>Nozzel Dispenser FT / Fuel Station</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-stone-300 font-semibold mb-1">
                      Flowmeter Start
                    </label>
                    <input
                      type="number"
                      placeholder="Start angka meter"
                      value={flowmeterStart}
                      onChange={(e) => handleFlowmeterChange(e.target.value === '' ? '' : Number(e.target.value), flowmeterStop)}
                      className="w-full px-3 py-2 bg-stone-900 border border-stone-800 rounded-xl text-stone-200 font-mono focus:outline-none focus:border-orange-500/60"
                    />
                  </div>

                  <div>
                    <label className="block text-stone-300 font-semibold mb-1">
                      Flowmeter Stop
                    </label>
                    <input
                      type="number"
                      placeholder="Stop angka meter"
                      value={flowmeterStop}
                      onChange={(e) => handleFlowmeterChange(flowmeterStart, e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full px-3 py-2 bg-stone-900 border border-stone-800 rounded-xl text-stone-200 font-mono focus:outline-none focus:border-orange-500/60"
                    />
                  </div>

                  <div>
                    <label className="block text-stone-300 font-semibold mb-1">
                      Qty Pengisian (Liter) <span className="text-amber-400">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      placeholder="Qty (Stop - Start)"
                      value={qty}
                      onChange={(e) => setQty(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full px-3 py-2 bg-stone-900 border border-orange-500/50 rounded-xl text-orange-400 font-mono font-black text-sm focus:outline-none"
                    />
                  </div>
                </div>
                <span className="text-[10px] text-stone-500 block">
                  *Qty dihitung otomatis dari Flowmeter Stop dikurangi Flowmeter Start.
                </span>
              </div>

              {/* Baris 5: Driver FT, PIC FOG & Lokasi */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-stone-300 font-semibold mb-1">
                    Driver Fuel Truck
                  </label>
                  <select
                    value={driverFtName}
                    onChange={(e) => setDriverFtName(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-950 border border-stone-800 rounded-xl text-stone-200 focus:outline-none focus:border-orange-500/60 font-mono text-xs"
                  >
                    {sortedManpowerByJabatan.map((m) => (
                      <option key={m.id} value={m.nama}>
                        [{m.jabatan}] {m.nama}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-stone-300 font-semibold mb-1">
                    PIC FOG Petugas
                  </label>
                  <select
                    value={picFogName}
                    onChange={(e) => setPicFogName(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-950 border border-stone-800 rounded-xl text-stone-200 focus:outline-none focus:border-orange-500/60 font-mono text-xs"
                  >
                    {sortedManpowerByJabatan.map((m) => (
                      <option key={m.id} value={m.nama}>
                        [{m.jabatan}] {m.nama}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-stone-300 font-semibold mb-1">
                    Lokasi Kerja / Pengisian
                  </label>
                  <select
                    value={lokasi}
                    onChange={(e) => setLokasi(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-950 border border-stone-800 rounded-xl text-emerald-400 font-semibold focus:outline-none focus:border-orange-500/60"
                  >
                    <option value="Tambang -Front Pit">Tambang -Front Pit</option>
                    <option value="Pabrik-Crusher">Pabrik-Crusher</option>
                    <option value="Workshop Quarry">Workshop Quarry</option>
                    <option value="Other - Area Lain">Other - Area Lain</option>
                  </select>
                  {lokasi === 'Other - Area Lain' && (
                    <input
                      type="text"
                      placeholder="Ketik lokasi kerja spesifik..."
                      onChange={(e) => setLokasi(e.target.value || 'Other - Area Lain')}
                      className="w-full mt-1.5 px-3 py-1.5 bg-stone-900 border border-stone-800 rounded-xl text-stone-200 text-xs focus:outline-none focus:border-orange-500/60"
                    />
                  )}
                </div>
              </div>

              {/* Baris 6: Catatan (Personil Non-Manpower & Keterangan) */}
              <div className="p-3.5 bg-amber-950/15 border border-amber-500/25 rounded-xl">
                <label className="block text-amber-300 font-semibold mb-1 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-amber-400" />
                  <span>Catatan (Personil Non-List Manpower / Keterangan Tambahan)</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="Catat nama orang/operator yang tidak terdaftar di List Manpower, departemen terkait, atau keterangan kondisi pengisian..."
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-950 border border-stone-800 rounded-xl text-stone-200 placeholder-stone-600 focus:outline-none focus:border-amber-500/60"
                />
                <p className="text-[10px] text-stone-400 mt-1">
                  Akan ditampilkan di kolom Catatan tabel Distribusi Fuel, CSV Export, dan Print Preview PDF.
                </p>
              </div>

              </div>

              <div className="shrink-0 flex justify-end gap-2.5 px-4 sm:px-5 py-3 border-t border-stone-800 bg-stone-950/95">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 min-h-[40px] rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-300 font-semibold text-xs whitespace-nowrap"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 min-h-[40px] rounded-xl bg-orange-500 hover:bg-orange-400 text-stone-950 font-black text-xs shadow-lg shadow-orange-500/20 whitespace-nowrap"
                >
                  {editingId ? 'Simpan Perubahan' : 'Terbitkan Bon Pengisian'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE MODAL */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-stone-900 border border-stone-800 rounded-2xl w-full max-w-sm p-5 shadow-2xl text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <div>
              <h4 className="text-sm font-bold text-stone-100 font-mono">Hapus Bon Distribusi Fuel?</h4>
              <p className="text-xs text-stone-400 mt-1">
                Data bon ini akan dihapus dan mempengaruhi total pengeluaran solar unit alat berat.
              </p>
            </div>
            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={() => setDeleteConfirmId(null)}
                className="px-4 py-2 rounded-xl bg-stone-800 text-stone-300 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleDelete(deleteConfirmId)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-600/30"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Direct Print Preview Modal (Tanpa Masuk Sub-Form) */}
      <PdfPreviewModal
        isOpen={showPdfPreview}
        onClose={() => setShowPdfPreview(false)}
        title="Pratinjau Laporan Distribusi Fuel ke Unit Alat"
        subtitle={`Periode: ${formatPeriodeLabel(startDate, endDate)} • Urutan: ${sortOptionsList.find((o) => o.value === sortBy)?.label}`}
        pdfBlobUrl={previewPdfUrl}
        filename={previewFilename}
        onDownload={canExport && previewDownloadFn ? previewDownloadFn : undefined}
        signatoriesSummary={{
          pembuat: signatories.pembuatName,
          diperiksa: signatories.diperiksaName,
          diketahui: signatories.disetujuiName,
        }}
      />
    </div>
  );
};
