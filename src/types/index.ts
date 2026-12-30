export type UserRole = 'ADMIN' | 'KARYAWAN';

// 4 Tingkatan Akun Resmi BKWA Sesuai Spesifikasi:
// 1. DEVELOPER: Full access semua modul, form registrasi aset, otorisasi, export, dsb.
// 2. ADMIN: Bisa Input dan Export modul 3, 4, & 5.
// 3. KHUSUS: Bisa Export modul 1 (Daftar Aset Unit), modul 2 (Daftar Manpower), export modul 3, 4, & 5.
// 4. MEMBER: Hanya Viewer modul 3 dan Input modul 5 (P2H).
export type AccountTier = 'DEVELOPER' | 'ADMIN' | 'KHUSUS' | 'MEMBER';

// Otorisasi Hak Akses: Bisa Mengisi (Input & Edit) vs Hanya View (Lihat Saja)
export type UserAccessLevel = 'BISA_MENGISI' | 'HANYA_VIEW';

// Matriks Izin Granular per Modul (Viewer, Input, Edit, Delete, Export)
export interface ModulePermissionSet {
  viewer: boolean; // Jika false: HIDE modul dari navigasi & launcher
  input: boolean;  // Izin input / create data baru
  edit: boolean;   // Izin edit data yang sudah ada
  delete: boolean; // Izin hapus data
  export: boolean; // Izin export CSV/print
}

export interface GranularUserPermissions {
  modul1?: ModulePermissionSet; // Modul 1: Asset Registration
  modul2?: ModulePermissionSet; // Modul 2: Manpower Management
  modul3?: ModulePermissionSet; // Modul 3: Maintenance Database
  modul4?: ModulePermissionSet; // Modul 4: FOG (Inventory Fuel & Oil)
  modul5?: ModulePermissionSet; // Modul 5: Divisi Operation & P2H
  modul6?: ModulePermissionSet; // Modul 6: Spare Part Inventory
  modul7?: ModulePermissionSet; // Modul 7: Tyre Management System
  modul8?: ModulePermissionSet; // Modul 8: Master Part Katalog
}

export interface UserModulePermissions {
  modul1Asset?: boolean;        // Hak input Modul 1: Registrasi Asset (Hanya Developer)
  modul2Manpower?: boolean;     // Hak input Modul 2: Data Manpower
  modul3Maintenance?: boolean;  // Hak input Modul 3: Maintenance Database
  modul4Inventory?: boolean;    // Hak input Modul 4: FOG (Fuel, Oil & Grease)
  modul5P2H?: boolean;          // Hak input Modul 5: Input Form P2H
  modul6SparePart?: boolean;    // Hak input Modul 6: Inventory Management (Spare Part)
  modul7Tyre?: boolean;         // Hak input Modul 7: Tyre Management System
  modul8MasterPart?: boolean;   // Hak input Modul 8: Master Part Katalog
  canExportModul1?: boolean;
  canExportModul2?: boolean;
  canExportModul3?: boolean;
  canExportModul4?: boolean;
  canExportModul5?: boolean;
  canExportModul6?: boolean;
  canExportModul7?: boolean;
  canExportModul8?: boolean;
}

export interface UserAccount {
  id: string;
  username: string;
  email?: string;                 // Email resmi untuk login di HP karyawan
  fullName: string;
  role: UserRole;
  accountTier?: AccountTier;      // 'DEVELOPER' | 'ADMIN' | 'KHUSUS' | 'MEMBER'
  password?: string;
  department?: string;
  jabatan?: string;
  manpowerId?: string;
  phone?: string;
  status: 'AKTIF' | 'NONAKTIF';
  accessLevel?: UserAccessLevel; // 'BISA_MENGISI' (Editor) | 'HANYA_VIEW' (Viewer)
  modulePermissions?: UserModulePermissions;
  permissions?: GranularUserPermissions; // Izin granular per modul 1 s/d 7 (Viewer, Input, Edit, Delete, Export)
  createdAt: string;
  updatedAt?: string;
  lastLogin?: string;
}

export type OperationalStatus = 
  | 'Operasi Etika 05'
  | 'Operasi Etika 09'
  | 'Breakdown'
  | 'Stanby'
  | 'OPERASI'
  | 'STANDBY'
  | 'BREAKDOWN'
  | 'MAINTENANCE'
  | string;

export const ASSET_STATUS_OPTIONS = [
  'Operasi Etika 05',
  'Operasi Etika 09',
  'Breakdown',
  'Stanby',
] as const;

export type UnitCategory = string;

export interface ActivityLog {
  id: string;
  tanggal: string;
  aksi: 'REGISTRASI' | 'CREATE' | 'UPDATE' | 'HAPUS' | 'DELETE' | 'STATUS_CHANGE';
  user: string;
  role: UserRole;
  keterangan: string;
  detailUnit?: string;
}

export type BarcodeFuelStatus = 
  | 'TERPASANG' 
  | 'AKTIF' 
  | 'RUSAK' 
  | 'BELUM ADA' 
  | 'HILANG';

export const BARCODE_FUEL_STATUS_OPTIONS: {
  value: BarcodeFuelStatus;
  label: string;
  badgeClass: string;
  colorClass: string;
}[] = [
  { value: 'TERPASANG', label: 'Terpasang', badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', colorClass: 'text-emerald-400' },
  { value: 'AKTIF', label: 'Aktif Normal', badgeClass: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40', colorClass: 'text-emerald-400' },
  { value: 'RUSAK', label: 'Rusak / Pudar', badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40', colorClass: 'text-amber-400' },
  { value: 'BELUM ADA', label: 'Belum Ada', badgeClass: 'bg-stone-700/50 text-stone-300 border-stone-600', colorClass: 'text-stone-400' },
  { value: 'HILANG', label: 'Hilang / Lepas', badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40', colorClass: 'text-rose-400' },
];

export interface AssetUnit {
  id: string;
  // Field-field resmi Modul 1 Registrasi Asset sesuai spesifikasi:
  cnNew: string;           // CN_NEW (Wajib)
  namaAlat: string;        // NAMA ALAT (Wajib)
  jenis: string;           // JENIS (e.g. Excavator, Dump Truck, Stone Crusher, dsb.)
  classUnit: string;       // CLASS (e.g. Heavy Duty, Medium, Light, Plant)
  loc: string;             // LOC (Lokasi: Pit Purwosari, Crusher Plant, Workshop, dsb.)
  status: OperationalStatus; // STATUS (OPERASI, STANDBY, BREAKDOWN, MAINTENANCE)
  brandMerk: string;       // BRAND/MERK (Komatsu, Caterpillar, Hino, Shanbao, dll.)
  snUnit: string;          // SN UNIT (Serial Number Unit / No Rangka)
  modelUnit: string;       // MODEL UNIT (PC200-8, 320D, FM 260, dll.)
  engineModel: string;     // ENGINE MODEL (SAA6D107E, C4.4, J08E, dll.)
  snEngine: string;        // SN ENGINE (Serial Number Mesin)
  merkEngine: string;      // MERK ENGINE (Komatsu, CAT, Hino, Perkins, dll.)

  // Setting Operator & Barcode Fuel (Sub Menu Modul 1)
  operatorName?: string;             // Nama operator/sopir dari Modul 2
  operatorManpowerId?: string;       // Referensi ID Manpower Modul 2
  operatorJabatan?: string;          // Jabatan manpower (Operator / Sopir / dll)
  operatorJob?: string;              // Job pekerjaan (diketik manual)
  barcodeFuelStatus?: BarcodeFuelStatus | string; // Status Barcode Fuel (TERPASANG, AKTIF, RUSAK, BELUM ADA, HILANG)
  operatorRemark?: string;           // Kolom Remark catatan setting operator
  operatorUpdatedAt?: string;        // Timestamp pembaruan
  operatorUpdatedBy?: string;        // Nama staf yang memperbarui

  // Metadata sistem
  tanggalRegistrasi: string;
  terakhirDiperbarui: string;
  catatan?: string;
  riwayatLog?: ActivityLog[];
}

// --- MODUL 2: DATA MANPOWER ---
export type ManpowerJabatan = 
  | 'OWNER'
  | 'MANAGEMENT'
  | 'KABAG WORKSHOP'
  | 'ADMINISTRASI'
  | 'MEKANIK'
  | 'HELPER MEKANIK'
  | 'OPERATOR LOADER'
  | 'OPERATOR EXCA'
  | 'SOPIR LOKASI'
  | 'DRIVER FUEL TRUCK'
  | 'PETUGAS FOG'
  | 'PETUGAS INVENTORY'
  | 'PKL'
  | 'DEPARTEMEN LAIN';

export const MANPOWER_JABATAN_OPTIONS: ManpowerJabatan[] = [
  'OWNER',
  'MANAGEMENT',
  'KABAG WORKSHOP',
  'ADMINISTRASI',
  'MEKANIK',
  'HELPER MEKANIK',
  'OPERATOR LOADER',
  'OPERATOR EXCA',
  'SOPIR LOKASI',
  'DRIVER FUEL TRUCK',
  'PETUGAS FOG',
  'PETUGAS INVENTORY',
  'PKL',
  'DEPARTEMEN LAIN',
];

export type StatusKaryawan = 
  | 'Etika 05 Sby'
  | 'TETAP'
  | 'KONTRAK'
  | 'HARIAN LEPAS'
  | 'KEMITRAAN'
  | 'MAGANG'
  | 'PENSIUN'
  | 'PHK'
  | 'RESIGN';

export const STATUS_KARYAWAN_OPTIONS: StatusKaryawan[] = [
  'Etika 05 Sby',
  'TETAP',
  'KONTRAK',
  'HARIAN LEPAS',
  'KEMITRAAN',
  'MAGANG',
  'PENSIUN',
  'PHK',
  'RESIGN',
];

export type ManpowerSite =
  | 'Etika'
  | 'Etika 03 (Malang)'
  | 'Etika 05 (Japanan)'
  | 'Etika 09 (Purwosari)'
  | 'Etika 07 (Sby)';

export const MANPOWER_SITE_OPTIONS: ManpowerSite[] = [
  'Etika',
  'Etika 03 (Malang)',
  'Etika 05 (Japanan)',
  'Etika 09 (Purwosari)',
  'Etika 07 (Sby)',
];

export type StatusKerjaKaryawan = 
  | 'NORMAL'
  | 'TUKAR_SHIFT'
  | 'DINAS_LUAR'
  | 'CUTI'
  | 'IZIN'
  | 'SAKIT'
  | 'STANDBY';

export const STATUS_KERJA_OPTIONS: { value: StatusKerjaKaryawan; label: string; color: string }[] = [
  { value: 'NORMAL', label: 'Hadir Normal', color: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' },
  { value: 'TUKAR_SHIFT', label: 'Tukar Jam / Shift', color: 'bg-amber-500/10 text-amber-400 border-amber-500/30' },
  { value: 'DINAS_LUAR', label: 'Dinas Luar', color: 'bg-blue-500/10 text-blue-400 border-blue-500/30' },
  { value: 'CUTI', label: 'Cuti', color: 'bg-purple-500/10 text-purple-400 border-purple-500/30' },
  { value: 'IZIN', label: 'Izin', color: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30' },
  { value: 'SAKIT', label: 'Sakit', color: 'bg-rose-500/10 text-rose-400 border-rose-500/30' },
  { value: 'STANDBY', label: 'Standby / Cadangan', color: 'bg-stone-500/10 text-stone-300 border-stone-500/30' },
];

export interface ManpowerData {
  id: string;
  nik: string;               // NIK (Digunakan sebagai Password login akun karyawan)
  nama: string;              // NAMA Karyawan
  jabatan: ManpowerJabatan | string; // JABATAN (Pilihan dropdown)
  noWa: string;              // NO WA (Digunakan sebagai Username login akun karyawan)
  statusKaryawan: StatusKaryawan | string; // STATUS KARYAWAN (TETAP, KONTRAK, HARIAN LEPAS, KEMITRAAN, MAGANG, PENSIUN, PHK, RESIGN)
  site?: ManpowerSite | string; // SITE PENEMPATAN (Etika, Etika 03 (Malang), Etika 05 (Japanan), Etika 09 (Purwosari), Etika 07 (Sby))
  tglMasukKerja: string;     // TGL. MASUK KERJA (Opsional, format YYYY-MM-DD atau DD/MM/YYYY)
  keterangan: string;        // KETERANGAN (Opsional)
  // Catatan Presensi & Status Kerja (Tukar Jam Kerja, Dinas Luar, Cuti/Izin, Sakit, dsb.):
  statusKerja?: StatusKerjaKaryawan | string;
  catatanKerja?: string;
  tglCatatan?: string;
  // Jatah Cuti Tahunan Manual (Angka 0 = tidak mendapat cuti)
  jatahCutiTahunan?: number;
  // Otorisasi Akses Sistem (Didaftarkan oleh Akun Developer di Modul 2):
  isUserAccountActive?: boolean;        // Aktifkan login sistem untuk karyawan ini
  permissions?: GranularUserPermissions; // Pilihan centang izin per modul (Viewer, Input, Edit, Delete, Export)
  createdAt: string;
  updatedAt: string;
}

export interface HolidayDateItem {
  id: string;
  date: string;       // YYYY-MM-DD
  name: string;
  source: 'PRESET' | 'MANUAL';
  createdAt?: string;
}

export interface HolidayCalendarConfig {
  customHolidays: HolidayDateItem[];   // Tanggal merah tambahan manual oleh admin/developer
  removedPresetDates: string[];      // Tanggal preset YYYY-MM-DD yang dihapus/dinonaktifkan manual
  updatedAt?: string;
  updatedBy?: string;
}

// Sub-Modul 2: Catatan Harian Manpower (Jabatan, Filter Nama, Jam Start - Stop, Fitur Fullday, Keterangan, Catatan)
export type KeteranganCatatanManpower =
  | 'Hadir'
  | 'Ijin'
  | 'Sakit'
  | 'Alpha / Tanpa Keterangan'
  | 'Cuti'
  | 'Dinas Luar'
  | 'Tukar jam'
  | 'Lembur';

export const KETERANGAN_CATATAN_MANPOWER_OPTIONS: {
  value: KeteranganCatatanManpower;
  label: string;
  badgeClass: string;
  colorClass: string;
}[] = [
  { value: 'Hadir', label: 'Hadir', badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30', colorClass: 'text-emerald-400' },
  { value: 'Ijin', label: 'Ijin', badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30', colorClass: 'text-amber-400' },
  { value: 'Sakit', label: 'Sakit', badgeClass: 'bg-rose-500/15 text-rose-400 border-rose-500/30', colorClass: 'text-rose-400' },
  { value: 'Alpha / Tanpa Keterangan', label: 'Alpha / Tanpa Keterangan', badgeClass: 'bg-red-500/20 text-red-400 border-red-500/40', colorClass: 'text-red-400' },
  { value: 'Cuti', label: 'Cuti', badgeClass: 'bg-purple-500/15 text-purple-400 border-purple-500/30', colorClass: 'text-purple-400' },
  { value: 'Dinas Luar', label: 'Dinas Luar', badgeClass: 'bg-blue-500/15 text-blue-400 border-blue-500/30', colorClass: 'text-blue-400' },
  { value: 'Tukar jam', label: 'Tukar jam', badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30', colorClass: 'text-amber-400' },
  { value: 'Lembur', label: 'Lembur', badgeClass: 'bg-orange-500/15 text-orange-400 border-orange-500/30', colorClass: 'text-orange-400' },
];

export interface CatatanHarianManpowerRecord {
  id: string;
  tanggal: string;              // YYYY-MM-DD (Tanggal Catatan dari Date Picker)
  jabatan: string;              // Dropdown dari Modul 2
  nama: string;                 // Dropdown dari Filter Jabatan
  manpowerId?: string;          // Referensi ID Manpower jika ada
  nik?: string;                 // NIK jika ada
  isFullday: boolean;           // Fitur Fullday (true/false)
  jamStart: string;             // Jam Start (HH:mm)
  jamStop: string;              // Jam Stop (HH:mm)
  istirahat?: string;           // Istirahat (cth: "1 Jam", "30 Menit", "-")
  durasiLembur?: string;        // Durasi lembur otomatis (cth: "4 Jam")
  keterangan: KeteranganCatatanManpower | string; // Hadir, Sakit, Ijin, Cuti, Dinas Luar, Tukar jam, Lembur
  catatan: string;              // Catatan
  dibuatOleh?: string;          // Personil Administrasi yang membuat catatan (Modul 2 Manpower)
  disetujuiOleh?: string;       // Kabag Workshop (Dodik Mariyadi)
  statusApproval?: 'MENUNGGU_APPROVAL' | 'DISETUJUI'; // Status approval oleh Kabag Workshop
  tglApproval?: string;         // YYYY-MM-DD tanggal disetujui
  createdAt: string;
  updatedAt: string;
}

// Sub-Modul: Remark / Monitoring Pekerjaan Khusus Mekanik & Anak Magang
export type MechanicJobCategory =
  | 'NON_UNIT'          // Non-Unit (Genset, Pompa Tambang, Crusher, dll.)
  | 'MAINTENANCE_UNIT'  // Maintenance Unit Alat Berat Quarry
  | 'FABRIKASI'         // Fabrikasi & Pengelasan Workshop
  | 'SARANA_PRASARANA'  // Sarana & Fasilitas Quarry
  | 'LISTRIK_PANEL'     // Kelistrikan & Panel Plant
  | 'DINAS_LUAR'        // Dinas Luar / Belanja Sparepart
  | 'STANDBY_LAIN';     // Standby / Perapian Tools / Lain-lain

export const MECHANIC_JOB_CATEGORIES: { value: MechanicJobCategory; label: string; badgeColor: string }[] = [
  { value: 'NON_UNIT', label: 'Non-Unit (Genset / Pompa / Crusher)', badgeColor: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  { value: 'MAINTENANCE_UNIT', label: 'Maintenance Unit Alat Berat', badgeColor: 'bg-blue-500/15 text-blue-300 border-blue-500/30' },
  { value: 'FABRIKASI', label: 'Fabrikasi & Pengelasan Workshop', badgeColor: 'bg-orange-500/15 text-orange-300 border-orange-500/30' },
  { value: 'SARANA_PRASARANA', label: 'Sarana & Prasarana Quarry', badgeColor: 'bg-teal-500/15 text-teal-300 border-teal-500/30' },
  { value: 'LISTRIK_PANEL', label: 'Kelistrikan & Panel Plant', badgeColor: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30' },
  { value: 'DINAS_LUAR', label: 'Dinas Luar / Belanja Sparepart', badgeColor: 'bg-purple-500/15 text-purple-300 border-purple-500/30' },
  { value: 'STANDBY_LAIN', label: 'Standby / Tools / Lainnya', badgeColor: 'bg-stone-700 text-stone-300 border-stone-600' },
];

export interface MechanicWorkLogRecord {
  id: string;
  tanggal: string;              // YYYY-MM-DD
  jamMulai?: string;            // HH:mm
  jamSelesai?: string;          // HH:mm
  manpowerId?: string;          // ID referensi ke data karyawan
  namaMekanik: string;          // Nama Mekanik / Helper / Anak Magang
  jabatan: string;              // Jabatan (Mekanik, Helper, PKL, Magang)
  kategoriPekerjaan: MechanicJobCategory;
  lokasiPekerjaan: string;      // Workshop, Pit Tambang, Crusher Plant, dll.
  uraianPekerjaan: string;      // Remark deskripsi pekerjaan yang dikerjakan
  statusPekerjaan: 'DALAM_PROSES' | 'SELESAI' | 'TERTUNDA';
  supervisorPic?: string;       // Supervisor / Kabag Workshop PIC
  catatanTambahan?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ModuleInfo {
  id: number;
  code: string;
  title: string;
  subtitle: string;
  description: string;
  status: 'AKTIF' | 'MENUNGGU_MODUL';
  badge: string;
}

// --- MODUL 3: DASHBOARD MAINTENANCE ---

export type BreakdownComponentOption =
  | 'Engine'
  | 'Transmisi'
  | 'Torque Converter'
  | 'Clutch Mechanism'
  | 'Propeller & Join'
  | 'Differential & Hub'
  | 'Hydraulic'
  | 'Air System'
  | 'Electric System'
  | 'Fuel System'
  | 'Pneumatic System'
  | 'Under Carriage'
  | 'Attachment'
  | 'Cabin'
  | 'Other';

export const BREAKDOWN_COMPONENT_OPTIONS: BreakdownComponentOption[] = [
  'Engine',
  'Transmisi',
  'Torque Converter',
  'Clutch Mechanism',
  'Propeller & Join',
  'Differential & Hub',
  'Hydraulic',
  'Air System',
  'Electric System',
  'Fuel System',
  'Pneumatic System',
  'Under Carriage',
  'Attachment',
  'Cabin',
  'Other',
];

export type BreakdownProgressOption =
  | 'On Progress'
  | 'Waiting Mechanic'
  | 'Waiting Part'
  | 'Rest Time'
  | 'Waiting Instruksi'
  | 'Waiting Transportasi'
  | 'Cuaca Buruk';

export const BREAKDOWN_PROGRESS_OPTIONS: BreakdownProgressOption[] = [
  'On Progress',
  'Waiting Mechanic',
  'Waiting Part',
  'Rest Time',
  'Waiting Instruksi',
  'Waiting Transportasi',
  'Cuaca Buruk',
];

export type BreakdownStatusUnitOption = 'BREAKDOWN' | 'READY' | 'LIMIT OPERASI' | 'PLANNING';

export const BREAKDOWN_STATUS_UNIT_OPTIONS: BreakdownStatusUnitOption[] = [
  'BREAKDOWN',
  'READY',
  'LIMIT OPERASI',
];

export const PLANNING_STATUS_UNIT_OPTIONS: BreakdownStatusUnitOption[] = [
  'PLANNING',
  'BREAKDOWN',
  'LIMIT OPERASI',
  'READY',
];

export type BreakdownTypeOption = 'SCHEDULE' | 'UNSCHEDULE' | 'ACCIDENT' | 'BACKLOG';

export const BREAKDOWN_TYPE_OPTIONS: BreakdownTypeOption[] = [
  'SCHEDULE',
  'UNSCHEDULE',
  'ACCIDENT',
  'BACKLOG',
];

export type PartSatuanOption = 'Pcs' | 'Set' | 'Ltr' | 'Drum' | 'Pail' | 'Mtr' | 'Pack';

export const PART_SATUAN_OPTIONS: PartSatuanOption[] = [
  'Pcs',
  'Set',
  'Ltr',
  'Drum',
  'Pail',
  'Mtr',
  'Pack',
];

export interface BreakdownPartJasaItem {
  no: number;
  jenis: 'Part' | 'Jasa';
  namaPart: string;
  partNumber: string;
  qty: number | string;
  satuan: PartSatuanOption | string;
  remark?: string;
}

export interface BreakdownUpdateEntry {
  id: string;
  startJob: string; // Tanggal mulai pekerjaan perbaikan (YYYY-MM-DD)
  tanggal?: string; // Tanggal pekerjaan (alias kompatibel)
  jamStart?: string; // Jam mulai pekerjaan (format 24 jam HH:mm, cth: 08:00, 14:30)
  jamFinish?: string; // Jam selesai pekerjaan (format 24 jam HH:mm, cth: 17:00, 22:15)
  finishJob?: string; // Jam/tanggal selesai (alias kompatibel)
  endDate?: string; // Tanggal selesai pekerjaan (YYYY-MM-DD)
  jamPekerjaan?: string; // Rentang jam kerja (alias teks)
  plannedExecutionDate?: string; // Opsional: Rencana Tanggal Eksekusi Backlog (YYYY-MM-DD)
  detailKerusakan: string; // Detail kerusakan perbaikan
  detailPekerjaan?: string; // Detail tindakan / perbaikan (alias kompatibel)
  progress: BreakdownProgressOption | string;
  statusUnit: BreakdownStatusUnitOption | string;
  pic1?: string;
  pic2?: string;
  pic3?: string;
  remark?: string;
  partsJasa?: BreakdownPartJasaItem[];
  kebutuhanPart?: string; // Teks ringkasan jika ada
  updatedBy: string;
  createdAt: string;
}

export interface BreakdownRecord {
  id: string;
  noNotifikasi: string; // Format otomatis nomor laporan (Contoh: 260001)
  noMaintenanceOrder?: string; // Format: 2 digit th + 4 digit no urut (Contoh: 260001)
  endDate?: string; // Tanggal selesai breakdown
  
  // Sub Modul 1 Fields
  tanggal: string;      // Tanggal Unit mulai Breakdown / Tanggal Temuan Backlog
  jamBreakdown?: string; // Jam mulai breakdown (format 24 jam HH:mm)
  hm?: string | number; // Hours Meter
  jenis: string;        // JENIS alat berat (dari Modul 1)
  noUnit: string;       // NO UNIT (CN_NEW terpilih dari dropdown berdasar JENIS)
  namaAlat?: string;    // NAMA ALAT (reff Modul 1)
  noLama: string;       // NO LAMA / NAMA ALAT
  lokasi: string;       // Lokasi breakdown (Text bebas)
  pelapor: string;      // PELAPOR (dari DATA Manpower di Modul 2)
  jabatan: string;      // Jabatan (muncul otomatis saat pelapor dipilih)
  component: BreakdownComponentOption | string; // Pilihan component yang rusak
  breakdownType?: BreakdownTypeOption | string; // SCHEDULE | UNSCHEDULE | ACCIDENT | BACKLOG
  detailProblem: string; // Detail Problem awal (Text bebas, read-only saat update)

  // Backlog Planning & Execution Tracking
  plannedExecutionDate?: string; // Opsional: Rencana Tanggal Eksekusi Backlog (YYYY-MM-DD, bisa kosong)
  executionStartDate?: string;   // Tanggal mulai eksekusi aktual saat Backlog beralih dari PLANNING ke BREAKDOWN
  executionStartTime?: string;   // Jam mulai eksekusi aktual (HH:mm)
  
  // Sub Modul 2 Fields (Update Breakdown terkini)
  startJob?: string;
  jamStart?: string;    // Jam mulai pekerjaan (format 24 jam HH:mm)
  jamFinish?: string;   // Jam selesai pekerjaan (format 24 jam HH:mm)
  detailKerusakan?: string;
  progress?: BreakdownProgressOption | string;
  statusUnit: BreakdownStatusUnitOption | string; // BREAKDOWN | READY | LIMIT OPERASI | PLANNING
  pic1?: string;
  pic2?: string;
  pic3?: string;
  remark?: string;
  partsJasa?: BreakdownPartJasaItem[];

  // Downtime tracking
  downtimeHours?: number; // Jam dunia downtime
  completedAt?: string;   // Timestamp saat status beralih ke READY / LIMIT OPERASI

  // Riwayat pembaruan progres
  riwayatUpdate: BreakdownUpdateEntry[];

  createdAt: string;
  updatedAt: string;
}

// ==========================================
// MODUL 4: INVENTORY MANAGEMENT
// Sub Modul:
// 1. Data Suplier
// 2. Input Stock (FUEL) + Top 5 Last Transaksi
// 3. Data Transfer Fuel (Tangki-FT)
// 4. Input Stock Oli
// 5. Distribution Fuel
// 6. Distribution Oli
// ==========================================

export type FogSatuanOption = 'Ltr' | 'Kg' | 'Drum' | 'Pail';
export const FOG_SATUAN_OPTIONS: FogSatuanOption[] = ['Ltr', 'Kg', 'Drum', 'Pail'];

export const DEFAULT_FOG_NAMA_BARANG: string[] = [
  'SOLAR',
  'TURALIK 52 PERTAMINA',
  'RORED HDA SAE 90',
  'SAE 15W 40',
  'ATF',
];

// 1. Data Suplier
export interface SupplierRecord {
  id: string;
  namaDistributor: string; // a. Nama Distributor
  alamat: string;          // b. Alamat
  noTelpWa: string;        // c. NO Tlp/WA
  email: string;           // d. Email
  itemName: string;        // e. Item Name (e.g. Solar B35, Oli Hidrolik Turalik 52, dll)
  createdAt: string;
  updatedAt: string;
}

// 2. Input Stock (FUEL)
export interface FuelStockInputRecord {
  id: string;
  distributor: string;            // a. Distributor (Dropdown reff by "Data SUplier")
  snReffNo: string;               // b. SN/Reff No
  platNomor: string;              // c. Plat Nomor
  driverName: string;             // d. Driver Name
  qtySupplier: number;            // e. qty (Suplier)
  flowmeterStart: number;         // f. Flowmeter Start
  flowmeterEnd: number;           // g. Flowmeter End
  actualQtyFlowmeter: number;     // h. Actual Qty Flowmeter (End - Start)
  hasilUkurStickSebelum: number | string; // i. Hasil Ukur Tangki Utama (Level Sounding)
  hasilUkurTangkiUtama?: number | string; // Alias / label i keterangan Hasil Ukur Tangki Utama
  hasilUkurStickSesudah?: number | string; // Backward compatibility
  // j. Hasil Timbang (Gross, Tare, Nett) - Proses Timbang Sebelum & Sesudah di PT BKWA
  timbangGross?: number | string; // Timbang Isi / Sebelum (kg)
  timbangTare?: number | string;  // Timbang Kosong / Sesudah (kg)
  timbangNett?: number | string;  // Selisih Bersih (Gross - Tare) (kg)
  hasilTimbang?: string;          // String rekap "Gross: ... kg, Tare: ... kg, Nett: ... kg"
  picFogName: string;             // k. PIC FOG Name : (dropdown reff nama Manpower di modul 2)
  picFogJabatan?: string;
  tanggal: string;                // l. Tanggal
  jam: string;                    //    dan jam Input
  remark?: string;                // m. Remark
  createdAt: string;
  updatedAt: string;
}

// 3. Data Transfer Fuel (Tangki-FT)
export interface FuelTransferRecord {
  id: string;
  tanggal: string;                // a. Tanggal
  jam: string;                    //    & jam
  namaDriverFt: string;           // b. Nama Driver FT (dropdown reff nama Manpower di modul 2)
  driverFtJabatan?: string;
  picFog: string;                 // c. PIC FOG (dropdown reff nama Manpower di modul 2)
  picFogJabatan?: string;
  flowmeterStart: number;         // d. Flowmeter Start
  flowmeterStop: number;          // e. Flowmeter STop
  qty: number;                    // f. Qty (Stop - Start)
  remark?: string;
  createdAt: string;
  updatedAt: string;
}

// 4. Input Stock Oli
export interface OilStockInputRecord {
  id: string;
  distributor: string;            // a. Distributor (Dropdown reff by "Data SUplier")
  tanggal: string;                // b. Tanggal
  jam: string;                    //    dan jam input
  namaOli: string;                // c. Nama Oli (TURALIK 52 PERTAMINA, RORED HDA SAE 90, SAE 15W 40, ATF, dll)
  qty: number;                    // d. Qty
  satuan?: FogSatuanOption | string;
  picGudangMaterial: string;      // e. PIC Gudang Material (dropdown reff Manpower)
  picGudangJabatan?: string;
  remark?: string;                // f. Remark
  createdAt: string;
  updatedAt: string;
}

// 5. Distribution Fuel
export interface FuelDistributionRecord {
  id: string;
  noBon: string;                  // 1. No Bon
  cnAlat: string;                 // 2. CN alat (Dropdown Modul 1)
  namaAlat: string;               // 3. Nama ALat (Otomatis dari CN)
  jenisAlat?: string;             // Jenis Alat Modul 1
  operatorName: string;           // 4. Operator Name
  operatorJabatan?: string;
  hm: number;                     // 5. HM
  hmPengisian?: number;
  tanggal: string;                // 6. Tanggal
  jam: string;                    //    dan Jam
  flowmeterStart: number;         // 7. Flowmeter Start
  flowmeterStop: number;          // 8. Flowmeter Stop
  qty: number;                    // 9. Qty (Stop - Start)
  driverFtName?: string;
  picFogName?: string;
  lokasi?: string;
  remark?: string;
  catatan?: string;
  createdAt: string;
  updatedAt: string;
}

// 6. Distribution Oli
export interface OilDistributionRecord {
  id: string;
  noBon?: string;
  noUnit: string;                 // 1. No Unit (Dropdown sesuai CN di Modul 1)
  namaUnit?: string;              // Nama Alat Modul 1
  namaAlat?: string;              // Nama Alat Modul 1
  hmUnit: number;                 // 2. HM unit
  jenisOli: string;               // 3. Jenis Oli (dropdown TURALIK 52 PERTAMINA, RORED HDA SAE 90, SAE 15W 40, ATF, dll)
  qty: number;                    // 4. Qty
  satuan?: FogSatuanOption | string;
  rincianKerusakan: string;       // 5. Rincian Kerusakan
  picMekanik: string;             // 6. PIC Mekanik (Manpower Modul 2)
  picMekanikJabatan?: string;
  picGudangMaterial: string;      // 7. PIC Gudang Material (Manpower Modul 2)
  picGudangJabatan?: string;
  tanggal?: string;
  jam?: string;
  remark?: string;
  createdAt: string;
  updatedAt: string;
}

export type HeavyEquipment = AssetUnit;

// Sisa Periode Sebelumnya & Konfigurasi Kapasitas Tangki (Manual Setting)
export interface InventoryPeriodBalance {
  sisaPeriodeLaluFuelTangki: number; // Ltr
  sisaPeriodeLaluFuelFT: number;     // Ltr
  sisaPeriodeLaluOli: Record<string, number>; // per varian oli (Ltr)
  sisaPeriodeLaluGrease?: Record<string, number>; // per varian grease (Kg)
  kapasitasTangkiUtama?: number;     // Kapasitas Tangki Solar Utama Manual (Ltr) - dapat diganti manual jika tangki diganti
  kapasitasFuelTruck?: number;       // Kapasitas Fuel Truck FT-01 Manual (Ltr)
}

// ==========================================
// MODUL 4: SUB MODUL GREASE (GEMUK PELUMAS)
// ==========================================
export const DEFAULT_GREASE_TYPES: string[] = [
  'GREASE CHASSIS EP-2',
  'GREASE MP-3 MULTIPURPOSE',
  'GREASE HEAVY DUTY HT COMPLEX',
  'GREASE MOLY EP-2 (CAT/KOMATSU)',
];

export interface GreaseStockRecord {
  id: string;
  distributor: string;
  tanggal: string;
  jam: string;
  namaGrease: string;
  qty: number;
  satuan: 'Kg' | 'Pail' | 'Drum';
  picGudang: string;
  picGudangJabatan?: string;
  remark?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GreaseDistributionRecord {
  id: string;
  noBon?: string;
  tanggal: string;
  jam: string;
  noUnit: string;
  namaAlat: string;
  hmUnit: number;
  namaGrease: string;
  qty: number;
  satuan: 'Kg' | 'Pail' | 'Tube';
  lokasiPelumasan: string; // Pin & Bushing, Chassis, Wheel Hub, Swing Bearing, dll
  picMekanik: string;
  picMekanikJabatan?: string;
  remark?: string;
  createdAt: string;
  updatedAt: string;
}

// Legacy FOG Types for compatibility
export type FogDistributionLokasiOption = 'Pabrik' | 'Tambang' | 'Other';
export const FOG_DISTRIBUTION_LOKASI_OPTIONS: FogDistributionLokasiOption[] = ['Pabrik', 'Tambang', 'Other'];
export type FogJenisCategory = 'Fuel' | 'Oil' | 'Grease';
export const FOG_JENIS_CATEGORIES: FogJenisCategory[] = ['Fuel', 'Oil', 'Grease'];

export interface FogStockInputRecord {
  id: string;
  tanggal: string;
  jam: string;
  pic: string;
  picJabatan?: string;
  jenis: FogJenisCategory | string;
  namaBarang: string;
  lokasiDari: string;
  lokasiKe: string;
  flowmeterStart: number;
  flowmeterEnd: number;
  qty: number;
  satuan: FogSatuanOption | string;
  identitasTransportPengirim: string;
  identitasArmada: string;
  dokumenNumber: string;
  remark?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FogFuelDistributionRecord {
  id: string;
  tanggal: string;
  jam?: string;
  jamPengisian: string;
  noUnit: string;
  namaAlat?: string;
  jenisUnit?: string;
  namaOperator: string;
  operatorJabatan?: string;
  hmPengisian: number;
  lokasi: FogDistributionLokasiOption | string;
  lokasiDetail?: string;
  driverFt: string;
  driverFtJabatan?: string;
  picFog: string;
  picFogJabatan?: string;
  flowmeterStart: number;
  flowmeterEnd: number;
  qty: number;
  satuan: FogSatuanOption | string;
  dokumenNumber: string;
  remark?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FogOilDistributionRecord {
  id: string;
  tanggal: string;
  jam?: string;
  jamPengisian: string;
  petugas: string;
  petugasJabatan?: string;
  noUnit: string;
  namaAlat?: string;
  jenisUnit?: string;
  jenisBarang: string;
  jenisOli?: string;
  qty: number;
  satuan: FogSatuanOption | string;
  hmPengisian: number;
  dokumenNumber: string;
  lokasi?: string;
  remark?: string;
  createdAt: string;
  updatedAt: string;
}

export type FogDistributionRecord = FogFuelDistributionRecord;

// ==========================================
// MODUL 5: INPUT FORM P2H UNIT
// Sub Modul & Struktur:
// Bagian 1: Informasi Umum (Operator, Timestamp, No Unit berdasar jenis, HM/KM)
// Bagian 2: Checklist Pemeriksaan:
//   a. WalkAround Check (6 items + Catatan & Upload Foto Kerusakan)
//   b. Pemeriksaan Kabin & Operational (3 items + Catatan & Upload Foto Kerusakan)
//   c. Pelaporan & Validasi Akhir (Layak Operasi / Tidak Layak, Tanda Tangan Konfirmasi)
//   d. Tombol Cepat Check All OK
// ==========================================

export type P2HCheckStatus = 'OK' | 'RUSAK_ABNORMAL' | 'TIDAK_ADA';
export type P2HKelayakanStatus = 'LAYAK_OPERASI' | 'TIDAK_LAYAK';

export interface P2HCheckItem {
  id: string;
  itemNo: number;
  category: 'WALKAROUND' | 'KABIN_OPERASIONAL';
  title: string;
  description: string;
  status: P2HCheckStatus;
  catatanKerusakan?: string;
  fotoKerusakan?: string; // Data URL Base64 image
}

export interface P2HRecord {
  id: string;
  noP2H: string; // Format otomatis: P2H-YYMM-00001
  timestamp: string; // Timestamp real-time saat pengisian
  tanggal: string;   // YYYY-MM-DD
  jam: string;       // HH:mm
  
  // Bagian 1: Informasi Umum
  operatorName: string;    // Dropdown dari Manpower
  operatorJabatan?: string;
  jenisAlat: string;       // Pilihan jenis dari Modul 1
  noUnit: string;          // CN_NEW terpilih
  namaAlat: string;        // Otomatis muncul
  brandMerk?: string;
  modelUnit?: string;
  hmKm: number | string;   // HM / KM (Type Number)

  // Bagian 2: Checklist Items
  items: P2HCheckItem[];

  // Bagian 2c: Pelaporan & Validasi Akhir
  statusKelayakan: P2HKelayakanStatus; // 'LAYAK_OPERASI' | 'TIDAK_LAYAK'
  catatanUmum?: string;
  persetujuanJujur: boolean; // Checkbox konfirmasi kejujuran
  operatorSignatureName: string;
  confirmedAt: string;

  // Metadata
  createdByUserId?: string;
  createdByEmail?: string;
  createdAt: string;
  updatedAt: string;
}

// Kategori Muatan Ritase Dump Truck (Checker Tambang PT BKWA)
export type KategoriRitaseTambang = 
  | 'Batu Baik'
  | 'Batu Pecelan'
  | 'Imbal Plant'
  | 'Imbal Tanah'
  | 'Lokasian';

export const KATEGORI_RITASE_TAMBANG: KategoriRitaseTambang[] = [
  'Batu Baik',
  'Batu Pecelan',
  'Imbal Plant',
  'Imbal Tanah',
  'Lokasian',
];

// Sub Modul 2: Setting Fleet (Alokasi No Unit, Nama Operator, Lokasi Kerja & Hitung Ritase Checker Tambang)
export interface FleetSettingRecord {
  id: string;
  tanggal: string;              // YYYY-MM-DD
  jamStartOperasi?: string;     // Jam Start Operasi (HH:mm)
  jamFinishOperasi?: string;    // Jam Finish Operasi (HH:mm)
  shift?: 'Shift 1' | 'Shift 2' | 'Non-Shift' | string;
  noUnit: string;               // CN_NEW Alat / No Unit (e.g. DT-01, EX-01)
  namaAlat?: string;            // Nama Alat (e.g. Dump Truck Hino 500)
  jenisAlat?: string;           // Kategori / JENIS (berdasarkan "JENIS" di modul 1)
  namaOperator: string;         // Nama Operator bertugas (Operator & Sopir saja)
  operatorJabatan?: string;     // Jabatan operator
  lokasiKerja: string;          // Lokasi Kerja (Pit Purwosari, Crusher Plant, dll)
  fleetGroup?: string;          // Kelompok Fleet (Fleet A, Fleet B, Fleet Crusher, dll)
  statusFleet?: 'OPERASI' | 'STANDBY' | 'BREAKDOWN' | string;
  catatan?: string;             // Catatan tugas / remark

  // FITUR HITUNG RITASE OLEH CHECKER TAMBANG (Khususnya Dump Truck)
  ritaseBatuBaik?: number;      // 1. Batu Baik (Rit)
  ritaseBatuPecelan?: number;   // 2. Batu Pecelan (Rit)
  ritaseImbalPlant?: number;    // 3. Imbal Plant (Rit)
  ritaseImbalTanah?: number;    // 4. Imbal Tanah (Rit)
  ritaseLokasian?: number;      // 5. Lokasian (Rit)
  totalRitase?: number;         // Total seluruh ritase
  namaChecker?: string;         // Nama Checker Tambang yang bertugas
  catatanChecker?: string;      // Catatan Checker Tambang
  namaKTT?: string;             // Nama Kepala Tehnik Tambang (KTT) untuk pengesahan laporan

  source: 'MANUAL' | 'SYNC_P2H'; // Indikator sumber: input manual atau sinkronisasi dari P2H
  p2hRefId?: string;            // Reff ID record P2H jika disinkronkan
  p2hNo?: string;               // No Dokumen P2H terkait jika hasil sinkronisasi
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// MODUL 6: INVENTORY MANAGEMENT (SPARE PART)
// Sub Modul 1: Input Spare Part (Incoming Part/Component, Stock PN, Qty & Satuan)
// Sub Modul 2: Transaksi Spare Part (List Unit Breakdown & Reff MO, Order Part, Kurangi Stok / Permintaan Barang)
// ==========================================

export interface SparePartItem {
  id: string;
  partNumber: string;       // PN (Part Number)
  namaBarang: string;       // Nama barang / komponen
  qty: number;              // Stock kuantitas
  satuan: string;           // Satuan (Pcs, Set, Box, Roll, Unit, dll)
  kategori?: string;        // Engine, Hidrolik, Filter, Undercarriage, Electrical, Baut, dll
  lokasiRak?: string;       // Lokasi Rak / Bin di Workshop
  minStock?: number;        // Batas stok minimum
  keterangan?: string;      // Keterangan spesifikasi
  createdAt: string;
  updatedAt: string;
}

export interface SparePartTransactionItem {
  no: number;
  jenis?: 'Part' | 'Jasa';
  partNumber: string;
  namaBarang: string;
  qtyDiminta: number;
  qtyDikeluarkan: number;
  satuan: string;
  statusKetersediaan: 'TERSEDIA' | 'SEBAGIAN' | 'HABIS';
  keterangan?: string;
}

export interface SparePartTransaction {
  id: string;
  noTransaksi: string;          // Contoh: TRX-260001
  tanggal: string;              // YYYY-MM-DD
  jam: string;                  // HH:mm
  noMaintenanceOrder: string;   // Reff No Maintenance Order (cth: 260001)
  noUnit: string;               // No Unit Breakdown (CN New)
  namaAlat?: string;            // Nama Alat
  jenisAlat?: string;           // Jenis Alat
  detailProblem?: string;       // Detail Problem / Kerusakan
  pemohonMekanik: string;       // Nama Mekanik / Teknisi Pemohon
  status: 'SELESAI' | 'SEBAGIAN' | 'PERMINTAAN_BARANG';
  items: SparePartTransactionItem[];
  catatan?: string;
  createdBy?: string;
  createdAt: string;
}

export interface PurchaseRequestItem {
  no: number;
  jenis?: 'Part' | 'Jasa';
  partNumber: string;
  namaBarang: string;
  qtyDiminta: number;
  satuan: string;
  keterangan?: string;
  estimasiHarga?: number;
}

export interface PurchaseRequest {
  id: string;
  noPermintaan: string;         // Contoh: SPB-260001 / PR-260001
  tanggal: string;
  jam: string;
  noMaintenanceOrder: string;   // Reff No Maintenance Order terkait
  noUnit: string;               // No Unit (CN New)
  namaAlat?: string;
  pemohon: string;              // Nama Pemohon / Mekanik
  jabatanPemohon?: string;
  urgensi: 'NORMAL' | 'URGENT' | 'EMERGENCY';
  alasanPermintaan: string;     // Keterangan / Alasan Permintaan Barang
  items: PurchaseRequestItem[];
  status: 'DIAJUKAN' | 'DISETUJUI' | 'DIPROSES' | 'SELESAI';
  disetujuiOleh?: string;
  createdAt: string;
}

// Status Pemenuhan Supply Barang dari Malang
export type SupplyFulfillmentStatus = 'PENDING' | 'PARSIAL' | 'TERPENUHI';

export const SUPPLY_STATUS_OPTIONS: {
  value: SupplyFulfillmentStatus;
  label: string;
  color: string;
  badge: string;
}[] = [
  { value: 'PENDING', label: 'Belum Disupply (Outstanding)', color: 'text-rose-400', badge: 'bg-rose-500/10 text-rose-400 border border-rose-500/20' },
  { value: 'PARSIAL', label: 'Supply Parsial / Sebagian', color: 'text-amber-400', badge: 'bg-amber-500/10 text-amber-400 border border-amber-500/20' },
  { value: 'TERPENUHI', label: 'Terpenuhi Lengkap', color: 'text-emerald-400', badge: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' },
];

// Tracking Pemenuhan Suku Cadang per Item (Unit Breakdown atau Non-Unit)
export interface PartSupplyItemTracking {
  id: string;
  sourceType: 'UNIT_BREAKDOWN' | 'NON_UNIT';
  jenis?: 'Part' | 'Jasa';         // Jenis kebutuhan: Part atau Jasa perbaikan
  refNumber: string;               // No MO (cth: 260001) atau No SPB Non-Unit (cth: SPB-NU-260001)
  breakdownId?: string;            // ID Breakdown Record terkait
  noUnit?: string;                 // CN New
  namaAlat?: string;               // Model / Nama Alat
  partKey: string;                 // Unique key: refNumber + '-' + itemIndex / partNumber
  partNumber: string;
  namaPart: string;
  qtyDiminta: number;
  qtyDiterima: number;
  satuan: string;
  status: SupplyFulfillmentStatus;
  tanggalRequest?: string;         // YYYY-MM-DD tanggal permintaan dari Update Breakdown / SPB
  tanggalSupply?: string;          // YYYY-MM-DD kedatangan / selesai supply
  noSuratJalanMalang?: string;     // No DO / Resi / Surat Jalan dari Malang
  catatan?: string;
  updatedBy?: string;
  updatedAt: string;
}

// Form Permintaan Barang Khusus Non-Unit
export type NonUnitCategory = 'TOOLS_ALAT_KERJA' | 'KONSUMABEL_WORKSHOP' | 'FASILITAS_UMUM';

export const NON_UNIT_CATEGORY_OPTIONS: {
  value: NonUnitCategory;
  label: string;
  desc: string;
  color: string;
}[] = [
  { value: 'TOOLS_ALAT_KERJA', label: 'Tools & Alat Kerja', desc: 'Kunci-kunci, impact, multimeter, jack stand, SST', color: 'text-blue-400 border-blue-500/30 bg-blue-500/10' },
  { value: 'KONSUMABEL_WORKSHOP', label: 'Konsumabel Workshop', desc: 'WD-40, majun/kain lap, kawat las, gas, grease, sabun', color: 'text-amber-400 border-amber-500/30 bg-amber-500/10' },
  { value: 'FASILITAS_UMUM', label: 'Fasilitas Umum', desc: 'Lampu penerangan, terpal, selang kompresor, APD workshop', color: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10' },
];

export interface NonUnitPurchaseRequestItem {
  no: number;
  namaBarang: string;
  spesifikasi?: string;
  qtyDiminta: number;
  satuan: string;
  keterangan?: string;
}

export interface NonUnitPurchaseRequest {
  id: string;
  noPermintaan: string;            // Format: SPB-NU-260001
  tanggal: string;                 // YYYY-MM-DD
  jam: string;                     // HH:mm
  kategori: NonUnitCategory;
  pemohon: string;                 // Nama Pemohon (dari Modul 2)
  jabatanPemohon: string;
  urgensi: 'NORMAL' | 'URGENT' | 'EMERGENCY';
  alasanPermintaan: string;
  items: NonUnitPurchaseRequestItem[];
  statusSupply: SupplyFulfillmentStatus;
  statusPengajuan: 'DIAJUKAN' | 'DISETUJUI' | 'SELESAI';
  disetujuiOleh?: string;
  diperiksaOleh?: string;
  dibuatOleh?: string;
  tanggalSupply?: string;
  noSuratJalanMalang?: string;
  catatanSupply?: string;
  createdAt: string;
  updatedAt: string;
}


// ============================================================
// MODUL 7: TYRE MANAGEMENT SYSTEM
// ============================================================

export type TyreStatus = 'AVAILABLE' | 'INSTALLED' | 'SCRAP' | 'USED_READY' | 'VULKANISIR' | 'SEND_VULKANISIR';
export type TyreJenis = 'New' | 'Used' | 'Vulkanisir';

// 1. Sub Modul 1: Registrasi Tyre
export interface TyreRegistration {
  id: string;
  kodeTyre: string;             // Generate otomatis ET09-xxxx (cth: ET09-0001)
  merkTyre: string;             // Merk ban (Bridgestone, Giti, Michelin, GoodYear, Advance, Triangle, dll)
  ukuranTyre: string;           // Ukuran ban (11.00R20, 12.00R24, 23.5R25, 26.5R25, 29.5R25, 10.00-20, dll)
  codeExpired: string;          // Code Expired (cth: 4825 atau YYYY-MM / tanggal expired)
  initialDepthThread?: number;  // Kedalaman kembangan awal mm (standar 25-30 mm)
  status: TyreStatus;           // Status: 'AVAILABLE' (Gudang) | 'INSTALLED' (Terpasang) | 'SCRAP' (Afkir)
  currentUnit?: string;         // CN New unit jika terpasang (cth: DT01)
  currentPosisi?: string;       // Posisi ban saat terpasang (FL, FR, RL1, RL2, RR1, RR2)
  currentDepthThread?: number;  // Kedalaman kembangan saat ini mm
  catatan?: string;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

// 2. Sub Modul 2.a: Install / Pemasangan Tyre
export interface TyreInstallRecord {
  id: string;
  cnNew: string;                // Sesuai List di Modul 1 (hanya yang menggunakan Tyre/Ban)
  namaAlat?: string;            // Nama alat otomatis
  hmKm: number;                 // HM/KM unit saat pasang
  tanggal: string;              // Tanggal pemasangan (YYYY-MM-DD)
  jenisTyre: TyreJenis;         // New / Used / Vulkanisir
  kodeTyre: string;             // Kode Tyre (ET09-xxxx)
  posisi: string;               // Posisi ban (FL, FR, RL1, RL2, RR1, RR2, Posisi 1-4, dll)
  depthThread: number;          // Depth Thread (kedalaman kembangan mm saat pasang)
  pic: string;                  // PIC (List Mekanik di Modul 2)
  picJabatan?: string;
  remark: string;               // Catatan pemasangan
  createdAt: string;
  updatedAt: string;
}

// 2. Sub Modul 2.b: Remove / Pelepasan Tyre
export interface TyreRemoveRecord {
  id: string;
  cnNew: string;                // Sesuai List di Modul 1 (hanya yang menggunakan Tyre/Ban)
  namaAlat?: string;            // Nama alat otomatis
  hmKm: number;                 // HM/KM unit saat pelepasan
  tanggal: string;              // Tanggal pelepasan (YYYY-MM-DD)
  jenisTyre: TyreJenis;         // New / Used / Vulkanisir
  kodeTyre: string;             // Kode Tyre (ET09-xxxx)
  posisi: string;               // Posisi ban saat dilepas
  depthThread: number;          // Depth Thread (kedalaman kembangan mm sisa saat dilepas)
  pic: string;                  // PIC (List Mekanik di Modul 2)
  picJabatan?: string;
  remark: string;               // Catatan pelepasan (Aus tipis, Robek, Pecah, Ganti baru, Rotasi, dll)
  statusSetelahDilepas?: 'SCRAP' | 'USED_READY' | 'SEND_VULKANISIR';
  createdAt: string;
  updatedAt: string;
}

// Pilihan Posisi Ban Baku untuk Dump Truck, Wheel Loader, dan Support Fleet
export const TYRE_POSITION_OPTIONS = [
  { value: 'FL', label: 'FL - Front Left (Depan Kiri)', category: 'FRONT' },
  { value: 'FR', label: 'FR - Front Right (Depan Kanan)', category: 'FRONT' },
  { value: 'RL1', label: 'RL1 - Rear Left Out (Belakang Kiri Luar)', category: 'REAR' },
  { value: 'RL2', label: 'RL2 - Rear Left In (Belakang Kiri Dalam)', category: 'REAR' },
  { value: 'RR1', label: 'RR1 - Rear Right Out (Belakang Kanan Luar)', category: 'REAR' },
  { value: 'RR2', label: 'RR2 - Rear Right In (Belakang Kanan Dalam)', category: 'REAR' },
  { value: 'POS-1', label: 'Posisi 1 - Depan Kiri (Wheel Loader)', category: 'LOADER' },
  { value: 'POS-2', label: 'Posisi 2 - Depan Kanan (Wheel Loader)', category: 'LOADER' },
  { value: 'POS-3', label: 'Posisi 3 - Belakang Kiri (Wheel Loader)', category: 'LOADER' },
  { value: 'POS-4', label: 'Posisi 4 - Belakang Kanan (Wheel Loader)', category: 'LOADER' },
  { value: 'SPARE', label: 'SPARE - Ban Cadangan / Serep', category: 'SPARE' },
];

export const TYRE_JENIS_OPTIONS: TyreJenis[] = ['New', 'Used', 'Vulkanisir'];

// ============================================================
// MODUL 7 (REBUILD): TAB 1 - CHECK PRESSURE TYRE
// ============================================================

export type WheelLayoutType = '4_WHEELS' | '6_WHEELS' | '10_WHEELS';

export type TyrePressureAllowedJenis = 'Dump Truck' | 'Support' | 'Wheel Loader';

export const TYRE_PRESSURE_ALLOWED_JENIS: TyrePressureAllowedJenis[] = [
  'Dump Truck',
  'Support',
  'Wheel Loader',
];

export type TyrePressureStatus = 'OK_SESUAI' | 'OK_TAMBAH_ANGIN';

export const TYRE_PRESSURE_STATUS_OPTIONS: {
  value: TyrePressureStatus;
  label: string;
  shortLabel: string;
}[] = [
  { value: 'OK_SESUAI', label: 'OK - Pressure sesuai', shortLabel: 'OK' },
  { value: 'OK_TAMBAH_ANGIN', label: 'OK setelah penambahan angin', shortLabel: 'OK +Angin' },
];

export const TYRE_PRESSURE_STANDARDS = {
  cold: {
    title: 'Standar Pressure Kondisi Dingin',
    front: '110-115 psi',
    rear: '120-125 psi',
  },
  hot: {
    title: 'Standar Pressure Kondisi Operasi/Panas',
    front: '125-130 psi',
    rear: '138-144 psi',
  },
  note: 'Pengecekan utamakan dalam Kondisi Dingin',
} as const;

export interface TyrePressurePositionSpec {
  positionCode: string;
  positionLabel: string;
  axleGroup: string;
  side: 'L' | 'R';
}

export interface TyrePressureReading {
  positionCode: string;
  positionLabel: string;
  psi: number;
  status?: TyrePressureStatus;
}

export interface TyrePressureCheckRecord {
  id: string;
  tanggal: string;              // Tanggal pengecekan (YYYY-MM-DD)
  jenisUnit?: string;           // Jenis Unit Modul 1 (Dump Truck / Support / Wheel Loader)
  cnNew: string;                // CN_NEW Unit (Modul 1)
  namaAlat: string;             // Nama Alat otomatis dari Modul 1
  hmKm: number;                 // HM/KM unit saat check pressure
  wheelLayout: WheelLayoutType; // Layout jumlah roda unit
  readings: TyrePressureReading[]; // Nilai PSI + status untuk setiap posisi ban
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export const TYRE_PRESSURE_LAYOUTS: Record<
  WheelLayoutType,
  {
    label: string;
    shortLabel: string;
    axles: {
      axleTitle: string;
      left: TyrePressurePositionSpec[];
      right: TyrePressurePositionSpec[];
    }[];
  }
> = {
  '4_WHEELS': {
    label: '4 Roda (Wheel Loader / Support)',
    shortLabel: '4 Roda',
    axles: [
      {
        axleTitle: 'As Depan',
        left: [{ positionCode: '#1', positionLabel: '#1 - Depan Kiri', axleGroup: 'As Depan', side: 'L' }],
        right: [{ positionCode: '#2', positionLabel: '#2 - Depan Kanan', axleGroup: 'As Depan', side: 'R' }],
      },
      {
        axleTitle: 'As Belakang',
        left: [{ positionCode: '#3', positionLabel: '#3 - Belakang Kiri', axleGroup: 'As Belakang', side: 'L' }],
        right: [{ positionCode: '#4', positionLabel: '#4 - Belakang Kanan', axleGroup: 'As Belakang', side: 'R' }],
      },
    ],
  },
  '6_WHEELS': {
    label: '6 Roda (Dump Truck Engkel / Support 6 Roda)',
    shortLabel: '6 Roda',
    axles: [
      {
        axleTitle: 'As Depan',
        left: [{ positionCode: '#1', positionLabel: '#1 - Depan Kiri', axleGroup: 'As Depan', side: 'L' }],
        right: [{ positionCode: '#2', positionLabel: '#2 - Depan Kanan', axleGroup: 'As Depan', side: 'R' }],
      },
      {
        axleTitle: 'As Belakang (Ganda)',
        left: [
          { positionCode: '#3', positionLabel: '#3 - Belakang Kiri Luar', axleGroup: 'As Belakang', side: 'L' },
          { positionCode: '#4', positionLabel: '#4 - Belakang Kiri Dalam', axleGroup: 'As Belakang', side: 'L' },
        ],
        right: [
          { positionCode: '#5', positionLabel: '#5 - Belakang Kanan Dalam', axleGroup: 'As Belakang', side: 'R' },
          { positionCode: '#6', positionLabel: '#6 - Belakang Kanan Luar', axleGroup: 'As Belakang', side: 'R' },
        ],
      },
    ],
  },
  '10_WHEELS': {
    label: '10 Roda (Dump Truck Tronton / 6x4)',
    shortLabel: '10 Roda',
    axles: [
      {
        axleTitle: 'As Depan',
        left: [{ positionCode: '#1', positionLabel: '#1 - Depan Kiri', axleGroup: 'As Depan', side: 'L' }],
        right: [{ positionCode: '#2', positionLabel: '#2 - Depan Kanan', axleGroup: 'As Depan', side: 'R' }],
      },
      {
        axleTitle: 'As Tengah (Drive 1)',
        left: [
          { positionCode: '#3', positionLabel: '#3 - Tengah Kiri Luar', axleGroup: 'As Tengah', side: 'L' },
          { positionCode: '#4', positionLabel: '#4 - Tengah Kiri Dalam', axleGroup: 'As Tengah', side: 'L' },
        ],
        right: [
          { positionCode: '#5', positionLabel: '#5 - Tengah Kanan Dalam', axleGroup: 'As Tengah', side: 'R' },
          { positionCode: '#6', positionLabel: '#6 - Tengah Kanan Luar', axleGroup: 'As Tengah', side: 'R' },
        ],
      },
      {
        axleTitle: 'As Belakang (Drive 2)',
        left: [
          { positionCode: '#7', positionLabel: '#7 - Belakang Kiri Luar', axleGroup: 'As Belakang', side: 'L' },
          { positionCode: '#8', positionLabel: '#8 - Belakang Kiri Dalam', axleGroup: 'As Belakang', side: 'L' },
        ],
        right: [
          { positionCode: '#9', positionLabel: '#9 - Belakang Kanan Dalam', axleGroup: 'As Belakang', side: 'R' },
          { positionCode: '#10', positionLabel: '#10 - Belakang Kanan Luar', axleGroup: 'As Belakang', side: 'R' },
        ],
      },
    ],
  },
};

// ============================================================
// MODUL 4: SUB MODUL OUT FIELD FUEL USED (SPBU LUAR)
// ============================================================

export type OutFieldFuelJobType = 
  | 'Batu Baik'
  | 'Batu Pecelan'
  | 'Imbal Tanah'
  | 'Imbal Plant'
  | 'Lokasian';

export const OUT_FIELD_FUEL_JOBS: OutFieldFuelJobType[] = [
  'Batu Baik',
  'Batu Pecelan',
  'Imbal Tanah',
  'Imbal Plant',
  'Lokasian',
];

export interface OutFieldFuelRecord {
  id: string;
  noTransaksi: string;       // Otomatis generate (OFF-xxxx)
  tanggal: string;           // Tanggal pengisian (YYYY-MM-DD)
  jam: string;               // Jam pengisian (format 24 jam HH:mm)
  jenisAlat: string;         // Berdasarkan JENIS di Modul 1
  kodeSpbu: string;          // Kode SPBU
  cnNew: string;             // CN_NEW dikelompokkan sesuai Jenis
  namaAlat: string;          // Otomatis muncul ketika CN_NEW dipilih
  hmKm?: number;             // HM / KM unit saat pengisian SPBU luar
  jmlLtr: number;            // Jumlah (Ltr)
  // Job & Ritase:
  job: OutFieldFuelJobType | string; // Pilihan Job utama
  ritaseBatuBaik: number;
  ritaseBatuPecelan: number;
  ritaseImbalTanah: number;
  ritaseImbalPlant: number;
  ritaseLokasian: number;
  ritaseTotal: number;       // Hasil penjumlahan ritase di kolom Job
  // Nominal Keuangan:
  hargaSolarPerLiter: number;// Harga solar (Manual-Akun Developer yg merubah harga solar)
  nominalPembelianFuel: number; // Subtotal kalkulasi: Jml Ltr x Harga Solar
  angkaPembulatan: number;   // Angka pembulatan dari pembelian solar di SPBU (+/- Rp)
  nominalFuelSetelahPembulatan: number; // Nominal pembelian solar setelah pembulatan
  lainLain?: string;         // Catatan / pengeluaran lain-lain (Text)
  nominalLainLain: number;   // Nominal Lain lain (currency Rp)
  totalNominal: number;      // Total Pengeluaran = (Nominal Fuel Setelah Pembulatan + Nominal Lain-lain)
  // Pembayaran Cash ke Sopir & Rekonsiliasi:
  nominalCashSopir: number;  // Nominal uang cash yang diberikan ke sopir (Rp)
  sisaSelisihCash: number;   // Sisa cash = (Nominal cash yg diberikan sopir - Pengeluaran total)
  // Operator / Driver:
  namaOperator?: string;
  jabatanOperator?: string;
  catatan?: string;
  createdAt: string;
  updatedAt?: string;
}

// ==========================================
// MODUL 8: MASTER PART & MATERIAL KATALOG
// ==========================================
export type MasterPartKategori = 'Fast Moving' | 'Slow Moving' | 'Death Stock';
export type MasterPartJenis = 'Genuine Part' | 'OEM';
export type MasterPartFungsi = 'Part Service' | 'Consumable' | 'Tool';
export type MasterPartRelationType = 'In Line' | 'Interchange';

export const MASTER_PART_KATEGORI_OPTIONS: MasterPartKategori[] = [
  'Fast Moving',
  'Slow Moving',
  'Death Stock',
];

export const MASTER_PART_JENIS_OPTIONS: MasterPartJenis[] = [
  'Genuine Part',
  'OEM',
];

export const MASTER_PART_FUNGSI_OPTIONS: MasterPartFungsi[] = [
  'Part Service',
  'Consumable',
  'Tool',
];

export const MASTER_PART_RELATION_OPTIONS: MasterPartRelationType[] = [
  'In Line',
  'Interchange',
];

export interface MasterPartInterchangeItem {
  id: string;
  noUrut?: number;
  kategori: MasterPartKategori;
  jenisPart: MasterPartJenis;
  merk: string;
  fungsi: MasterPartFungsi;
  namaPart: string;
  pn: string;
  qty: number;
  minStock?: number;
  satuan?: string;
  remark?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MasterPartItem {
  id: string;
  unitId?: string;                   // ID unit di Modul 1
  noUrut?: number;                   // No - No urut Part
  jenisUnit: string;                 // Jenis Unit dari Registrasi Asset (Modul 1)
  noUnit: string;                    // No Unit (CN New dari Registrasi Asset)
  namaAlat?: string;                 // Nama Alat (Auto dari Modul 1)
  modelUnit?: string;                // Model / Tipe Unit
  brandMerk?: string;                // Brand Merk Unit
  kategoriPart?: MasterPartKategori; // Fast Moving, Slow Moving, Death Stock
  kategori: MasterPartKategori;      // Kategori Part
  jenisPart: MasterPartJenis;        // Genuine Part, OEM
  merkPart?: string;                 // Merek dari part tersebut
  merk: string;                      // Merk Part
  fungsi: MasterPartFungsi;          // Part Service, Consumable, Tool
  itemBagian?: string;               // ITEM/BAGIAN komponen unit (Engine, Hydraulic, Electrical, dll.)
  namaPart: string;                  // Nama dari part tersebut
  pn: string;                        // Part Number (PN)
  qty: number;                       // Jumlah Part
  minStock?: number;                 // Minimum Stock (Safety Stock)
  satuan?: string;                   // Pcs, Set, Unit, Liter, Box, dll.
  partRelationType?: MasterPartRelationType; // In Line atau Interchange
  interchangeParts?: MasterPartInterchangeItem[]; // Sub-tabel part pengganti bila Interchange
  remark?: string;                   // Remark / Catatan
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// MODUL 8 TAB RPL: RECOMMENDED PART LIST (SERVICE PERIODIC)
// ==========================================
export const RPL_INTERVAL_OPTIONS = [
  '250 HM',
  '500 HM',
  '1000 HM',
  '2000 HM',
  'Periodic Lainnya',
] as const;

export interface RplSelectedOrderOption {
  source: 'PARENT' | 'INTERCHANGE';
  interchangeId?: string;
  pn: string;
  namaPart: string;
  merk?: string;
  satuan?: string;
  remark?: string;
}

export interface RplPackageItem {
  id: string;
  masterPartId: string;
  pn: string;
  namaPart: string;
  merk: string;
  kategori: MasterPartKategori;
  jenisPart: MasterPartJenis;
  fungsi: MasterPartFungsi;
  satuan: string;
  qtyNeeded: number;
  notes?: string;
  selectedOrderOption?: RplSelectedOrderOption;
}

export interface RplPackage {
  id: string;
  packagePn: string;                 // PN Paket RPL (misal RPL-EX200-250HM)
  packageName: string;               // Nama Paket Service Periodic
  serviceInterval: string;           // 250 HM, 500 HM, 1000 HM, 2000 HM, dll
  jenisUnit: string;                 // Jenis Unit target atau Non Unit / Semua Unit
  modelUnit?: string;                // Model Unit target (berdasarkan Modul 1)
  noUnit?: string;                   // Daftar No Unit terkait / ALL / NON-UNIT
  notes?: string;                    // Catatan tambahan paket
  items: RplPackageItem[];
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// MODUL 4: STANDAR KONSUMSI FUEL PER JENIS & MODEL UNIT
// ==========================================
export interface FuelConsumptionStandardEntry {
  jenisUnit: string;
  modelUnit?: string; // Model unit spesifik (mis. PC200-8, 320D, FM 260). Kosong = default Jenis Unit
  maxLtrPerHm?: number; // Batas wajar maksimal pemakaian solar (Liter / HM) - opsional jika memakai range S-Mode / H-Mode
  sModeRange?: string; // Range konsumsi standar S-Mode (mis. "38-42" Ltr/HM)
  hModeRange?: string; // Range konsumsi standar H-Mode (mis. "44-48" Ltr/HM)
  catatan?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type FuelConsumptionStandardsMap = Record<string, FuelConsumptionStandardEntry>;



