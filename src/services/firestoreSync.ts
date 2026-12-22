import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
  getDocs,
  getDoc,
  runTransaction,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, testConnection } from './firebase';

// Helper sanitasi: Firestore menolak field bernilai `undefined`, ubah ke `null` atau buang
export function sanitizeForFirestore<T>(data: T): any {
  if (data === null || data === undefined) return null;
  if (Array.isArray(data)) {
    return data.map((item) => sanitizeForFirestore(item));
  }
  if (typeof data === 'object') {
    const sanitized: Record<string, any> = {};
    for (const [key, val] of Object.entries(data)) {
      if (val !== undefined) {
        sanitized[key] = sanitizeForFirestore(val);
      } else {
        sanitized[key] = null;
      }
    }
    return sanitized;
  }
  return data;
}

const SYNC_OUTBOX_KEY = 'bkwa_sync_outbox_v1';
const CLOUD_BREAKDOWN_COUNTER_KEY = 'bkwa_cloud_breakdown_counter_v1';

export interface SyncOutboxItem {
  queueId: string;
  action: 'UPSERT' | 'DELETE';
  collectionName: string;
  docId: string;
  payload?: any;
  attempts: number;
  lastError?: string;
  queuedAt: string;
}

export interface SyncStatus {
  connected: boolean;
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncTime: string | null;
  error: string | null;
  totalSyncedItems: number;
  pendingOutboxCount: number;
  lastOutboxFlushAt: string | null;
}

function safeReadJsonArray<T = any>(storageKey: string): T[] {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function safeWriteLocalStorage(storageKey: string, value: string): boolean {
  try {
    localStorage.setItem(storageKey, value);
    return true;
  } catch (err) {
    console.warn(`Peringatan penyimpanan lokal [${storageKey}]:`, err);
    // Coba bebaskan ruang jika QuotaExceededError (misal dari log aktivitas lama)
    try {
      const logsRaw = localStorage.getItem('bkwa_activity_logs_v2');
      if (logsRaw && logsRaw.length > 8000) {
        const logs = JSON.parse(logsRaw);
        if (Array.isArray(logs)) {
          localStorage.setItem('bkwa_activity_logs_v2', JSON.stringify(logs.slice(0, 15)));
          localStorage.setItem(storageKey, value);
          return true;
        }
      }
    } catch {
      // Abaikan jika tetap penuh
    }
    return false;
  }
}

export function getPendingOutboxItems(): SyncOutboxItem[] {
  return safeReadJsonArray<SyncOutboxItem>(SYNC_OUTBOX_KEY);
}

function savePendingOutboxItems(items: SyncOutboxItem[]): void {
  safeWriteLocalStorage(SYNC_OUTBOX_KEY, JSON.stringify(items));
}

let currentSyncStatus: SyncStatus = {
  connected: typeof navigator !== 'undefined' ? navigator.onLine : true,
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  isSyncing: false,
  lastSyncTime: null,
  error: null,
  totalSyncedItems: 0,
  pendingOutboxCount: typeof window !== 'undefined' ? getPendingOutboxItems().length : 0,
  lastOutboxFlushAt: null,
};

const listeners = new Set<(status: SyncStatus) => void>();

export function getSyncStatus(): SyncStatus {
  return currentSyncStatus;
}

export function subscribeSyncStatus(fn: (status: SyncStatus) => void): () => void {
  listeners.add(fn);
  fn(currentSyncStatus);
  return () => {
    listeners.delete(fn);
  };
}

function updateStatus(updates: Partial<SyncStatus>) {
  currentSyncStatus = {
    ...currentSyncStatus,
    ...updates,
    pendingOutboxCount:
      updates.pendingOutboxCount !== undefined
        ? updates.pendingOutboxCount
        : getPendingOutboxItems().length,
  };
  listeners.forEach((fn) => fn(currentSyncStatus));
}

function enqueueOutboxItem(item: Omit<SyncOutboxItem, 'queueId' | 'attempts' | 'queuedAt'>): void {
  const list = getPendingOutboxItems();
  const queueId = `${item.collectionName}::${item.docId}`;
  const idx = list.findIndex((x) => x.queueId === queueId);
  const nextEntry: SyncOutboxItem = {
    ...item,
    queueId,
    attempts: idx >= 0 ? list[idx].attempts + 1 : 0,
    queuedAt: new Date().toISOString(),
  };
  if (idx >= 0) {
    list[idx] = nextEntry;
  } else {
    list.push(nextEntry);
  }
  savePendingOutboxItems(list);
  updateStatus({ pendingOutboxCount: list.length });
}

function removeOutboxItem(collectionName: string, docId: string): void {
  const list = getPendingOutboxItems();
  const queueId = `${collectionName}::${docId}`;
  const filtered = list.filter((x) => x.queueId !== queueId);
  if (filtered.length !== list.length) {
    savePendingOutboxItems(filtered);
    updateStatus({ pendingOutboxCount: filtered.length });
  }
}

// Helper penentu Document ID deterministik untuk mencegah data ganda (duplikat) di Firestore
export function getDeterministicDocId(collectionName: string, item: any): string {
  if (!item) return String(Date.now());
  
  if (collectionName === 'units') {
    if (item._firestoreDocId) return String(item._firestoreDocId);
    // Normalisasi CN unit: 'DT-01', 'DT 01', 'dt01' -> 'dt01'
    const rawCn = (item.cnNew || item.nomorLambung || item.kodeUnit || item.namaAlat || item.id || '').toString();
    const cleanCn = rawCn.toLowerCase().replace(/[^a-z0-9]/g, '');
    return cleanCn ? `unit_${cleanCn}` : String(item.id || Date.now());
  }

  if (collectionName === 'manpower') {
    if (item._firestoreDocId) return String(item._firestoreDocId);
    const nik = (item.nik || '').toString().toLowerCase().replace(/[^a-z0-9]/g, '');
    let wa = (item.noWa || '').toString().replace(/\D/g, '');
    if (wa.startsWith('0')) wa = '62' + wa.slice(1);
    const name = (item.nama || item.id || '').toString().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (nik) return `mp_nik_${nik}`;
    if (wa) return `mp_wa_${wa}`;
    return name ? `mp_nama_${name}` : String(item.id || Date.now());
  }

  if (collectionName === 'users') {
    const username = (item.username || '').toString().trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    return username ? `user_${username}` : String(item.id || Date.now());
  }

  if (collectionName === 'breakdowns') {
    // Prioritaskan _firestoreDocId yang sudah ada atau ID unik permanen record (bd-<timestamp>-<rand>)
    // agar dua HP yang kebetulan menghasilkan noNotifikasi 26XXXX sama TIDAK saling menimpa di Firestore!
    if (item._firestoreDocId) return String(item._firestoreDocId).trim();
    if (item.id) return String(item.id).trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    const no = (item.noNotifikasi || item.noMaintenanceOrder || '').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return no ? `bd_${no}` : `bd_${Date.now()}`;
  }

  if (collectionName === 'p2h_records') {
    const no = (item.noP2H || item.id || '').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return no ? `p2h_${no}` : String(item.id || Date.now());
  }

  // Modul 4: Sub-modul FOG
  if (collectionName === 'out_field_fuel') {
    const no = (item.noTransaksi || item.noBon || item.id || '').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return no ? `off_${no}` : String(item.id || Date.now());
  }
  if (collectionName === 'fuel_distributions') {
    const no = (item.noBon || item.id || '').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return no ? `fdist_${no}` : String(item.id || Date.now());
  }
  if (collectionName === 'oil_distributions') {
    const no = (item.noBon || item.id || '').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return no ? `odist_${no}` : String(item.id || Date.now());
  }
  if (collectionName === 'fuel_stocks') {
    const no = (item.snReffNo || item.noSuratJalan || item.noPo || item.id || '').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return no ? `fstock_${no}` : String(item.id || Date.now());
  }
  if (collectionName === 'oil_stocks') {
    const no = (item.noSuratJalan || item.noPo || item.id || '').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return no ? `ostock_${no}` : String(item.id || Date.now());
  }
  if (collectionName === 'fuel_transfers') {
    const no = (item.noTransfer || item.id || '').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return no ? `ftrf_${no}` : String(item.id || Date.now());
  }
  if (collectionName === 'suppliers') {
    const name = (item.namaDistributor || item.namaSupplier || item.nama || item.kodeSupplier || item.id || '').toString().toLowerCase().replace(/[^a-z0-9]/g, '_');
    return name ? `supp_${name}` : String(item.id || Date.now());
  }
  if (collectionName === 'grease_stocks') {
    const no = (item.noSuratJalan || item.noPo || item.id || '').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return no ? `gstock_${no}` : String(item.id || Date.now());
  }
  if (collectionName === 'grease_distributions') {
    const no = (item.noBon || item.id || '').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return no ? `gdist_${no}` : String(item.id || Date.now());
  }
  if (collectionName === 'mechanic_work_logs') {
    const no = (item.id || '').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return no ? `mwl_${no}` : String(Date.now());
  }
  if (collectionName === 'daily_manpower_logs') {
    const no = (item.id || '').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return no ? `dml_${no}` : String(Date.now());
  }
  if (collectionName === 'master_parts') {
    const id = (item.id || '').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return id ? `mpart_${id}` : `mpart_${Date.now()}`;
  }
  if (collectionName === 'rpl_packages') {
    const id = (item.id || item.packagePn || '').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return id ? `rpl_${id}` : `rpl_${Date.now()}`;
  }
  if (collectionName === 'part_supply_trackings') {
    const key = (item.partKey || item.id || '').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return key ? `pst_${key.slice(0, 110)}` : `pst_${Date.now()}`;
  }
  if (collectionName === 'non_unit_purchase_requests') {
    const key = (item.noPermintaan || item.id || '').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return key ? `spb_nu_${key}` : `spb_nu_${Date.now()}`;
  }
  if (collectionName === 'tyre_pressure_checks') {
    const id = (item.id || '').toString().trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return id ? `tp_${id}` : `tp_${Date.now()}`;
  }

  if (collectionName === 'settings') {
    if (item._firestoreDocId) return String(item._firestoreDocId).trim();
    if (item.id) return String(item.id).trim();
    return '';
  }

  return String(item.id || Date.now());
}

// Tombstone Tracker: Mencegah data yang telah dihapus di-restore kembali oleh Firestore Listener
const DELETED_TOMBSTONE_KEY = 'bkwa_deleted_tombstones_v1';

// Bersihkan tombstone lama khusus `breakdowns` yang berbasis nomor notifikasi (26XXXX / bd_26XXXX)
// agar browser laptop tidak memblokir input baru dari HP lain yang memakai nomor urut yang sama.
export function sanitizeLegacyBreakdownTombstones(): void {
  try {
    const raw = localStorage.getItem(DELETED_TOMBSTONE_KEY);
    if (!raw) return;
    const map: Record<string, string[]> = JSON.parse(raw);
    const list = map['breakdowns'];
    if (!Array.isArray(list) || list.length === 0) return;
    const cleaned = list.filter((entry) => {
      const val = String(entry || '').trim();
      if (!val) return false;
      // Buang pola nomor seri 6 digit (misal 260001) atau bd_260001
      if (/^\d{4,}$/.test(val)) return false;
      if (/^bd_\d{4,}$/.test(val)) return false;
      return true;
    });
    if (cleaned.length !== list.length) {
      map['breakdowns'] = cleaned;
      safeWriteLocalStorage(DELETED_TOMBSTONE_KEY, JSON.stringify(map));
      console.log(`[Sync] Membersihkan ${list.length - cleaned.length} tombstone nomor seri usang di breakdowns.`);
    }
  } catch (e) {
    console.warn('Error sanitizing breakdown tombstones:', e);
  }
}

export function getBreakdownTombstoneCount(): number {
  try {
    const raw = localStorage.getItem(DELETED_TOMBSTONE_KEY);
    if (!raw) return 0;
    const map: Record<string, string[]> = JSON.parse(raw);
    return Array.isArray(map['breakdowns']) ? map['breakdowns'].length : 0;
  } catch {
    return 0;
  }
}

export function recordTombstone(collectionName: string, ids: string[]): void {
  try {
    const raw = localStorage.getItem(DELETED_TOMBSTONE_KEY);
    const map: Record<string, string[]> = raw ? JSON.parse(raw) : {};
    const existing = new Set(map[collectionName] || []);
    ids.forEach((id) => {
      const clean = id ? String(id).trim() : '';
      if (!clean) return;
      // Untuk breakdowns, jangan pernah simpan nomor seri 26XXXX sebagai tombstone
      if (collectionName === 'breakdowns' && (/^\d{4,}$/.test(clean) || /^bd_\d{4,}$/.test(clean))) {
        return;
      }
      existing.add(clean);
    });
    map[collectionName] = Array.from(existing);
    safeWriteLocalStorage(DELETED_TOMBSTONE_KEY, JSON.stringify(map));
  } catch (e) {
    console.warn('Error saving tombstone:', e);
  }
}

export function removeTombstone(collectionName: string, id: string): void {
  try {
    const raw = localStorage.getItem(DELETED_TOMBSTONE_KEY);
    if (!raw) return;
    const map: Record<string, string[]> = JSON.parse(raw);
    if (!map[collectionName]) return;
    const cleanId = String(id).trim();
    map[collectionName] = map[collectionName].filter((x) => x !== cleanId);
    safeWriteLocalStorage(DELETED_TOMBSTONE_KEY, JSON.stringify(map));
  } catch (e) {
    console.warn('Error removing tombstone:', e);
  }
}

export function isTombstoned(collectionName: string, item: any): boolean {
  if (!item) return false;
  try {
    const raw = localStorage.getItem(DELETED_TOMBSTONE_KEY);
    if (!raw) return false;
    const map: Record<string, string[]> = JSON.parse(raw);
    const list = map[collectionName];
    if (!list || list.length === 0) return false;
    const set = new Set(list);

    if (item.id && set.has(String(item.id).trim())) return true;

    if (collectionName === 'breakdowns') {
      // Hanya cocokkan _firestoreDocId jika bukan pola seri generik bd_26XXXX
      if (
        item._firestoreDocId &&
        !/^bd_\d{4,}$/.test(String(item._firestoreDocId).trim()) &&
        set.has(String(item._firestoreDocId).trim())
      ) {
        return true;
      }
      return false;
    }

    if (item._firestoreDocId && set.has(String(item._firestoreDocId).trim())) return true;
    const detId = getDeterministicDocId(collectionName, item);
    if (detId && set.has(detId.trim())) return true;

    return false;
  } catch {
    return false;
  }
}

const CLOUD_SYNCED_COLS_KEY = 'bkwa_cloud_synced_cols_v1';

// Pelacak in-memory item yang sedang proses upload (setDoc) agar onSnapshot yang datang bersamaan
// tidak sempat menghilangkan item yang baru saja disimpan sebelum server mengonfirmasi.
const inFlightUpserts = new Map<string, Map<string, { payload: any; updatedAtMs: number }>>();

function trackInFlightUpsert(collectionName: string, docId: string, payload: any): void {
  if (!collectionName || !docId) return;
  let colMap = inFlightUpserts.get(collectionName);
  if (!colMap) {
    colMap = new Map();
    inFlightUpserts.set(collectionName, colMap);
  }
  colMap.set(docId, { payload, updatedAtMs: Date.now() });
}

function clearInFlightUpsert(collectionName: string, docId: string): void {
  const colMap = inFlightUpserts.get(collectionName);
  if (!colMap) return;
  colMap.delete(docId);
  if (colMap.size === 0) {
    inFlightUpserts.delete(collectionName);
  }
}

function getActiveInFlightUpserts(collectionName: string, serverDocIds: Set<string>): any[] {
  const colMap = inFlightUpserts.get(collectionName);
  if (!colMap || colMap.size === 0) return [];
  const now = Date.now();
  const result: any[] = [];
  for (const [docId, entry] of colMap.entries()) {
    if (serverDocIds.has(docId) || now - entry.updatedAtMs > 15000) {
      colMap.delete(docId);
      continue;
    }
    result.push(entry.payload);
  }
  if (colMap.size === 0) {
    inFlightUpserts.delete(collectionName);
  }
  return result;
}

function isCollectionCloudSynced(collectionName: string): boolean {
  try {
    const raw = localStorage.getItem(CLOUD_SYNCED_COLS_KEY);
    if (!raw) return false;
    const arr = JSON.parse(raw);
    return Array.isArray(arr) && arr.includes(collectionName);
  } catch {
    return false;
  }
}

function markCollectionCloudSynced(collectionName: string): void {
  try {
    const raw = localStorage.getItem(CLOUD_SYNCED_COLS_KEY);
    const arr: string[] = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(arr) ? arr : [];
    if (!list.includes(collectionName)) {
      list.push(collectionName);
      safeWriteLocalStorage(CLOUD_SYNCED_COLS_KEY, JSON.stringify(list));
    }
  } catch {
    // Abaikan jika gagal menulis penanda
  }
}

function isPendingOutboxDelete(collectionName: string, item: any, pendingDeleteIds: Set<string>): boolean {
  if (!item || pendingDeleteIds.size === 0) return false;
  if (item.id && pendingDeleteIds.has(String(item.id).trim())) return true;
  if (item._firestoreDocId && pendingDeleteIds.has(String(item._firestoreDocId).trim())) return true;
  const detId = getDeterministicDocId(collectionName, item);
  if (detId && pendingDeleteIds.has(detId.trim())) return true;
  return false;
}

function reconcileCollectionSnapshot(
  collectionName: string,
  localStorageKey: string,
  entityType: string,
  docsData: any[],
  isFromCache: boolean
): { items: any[]; changed: boolean; skipped: boolean } {
  const pendingOutbox = getPendingOutboxItems();
  const pendingUpserts = pendingOutbox
    .filter((q) => q.collectionName === collectionName && q.action === 'UPSERT' && q.payload)
    .map((q) => q.payload);
  const pendingDeleteIds = new Set(
    pendingOutbox
      .filter((q) => q.collectionName === collectionName && q.action === 'DELETE' && q.docId)
      .map((q) => String(q.docId).trim())
  );

  const serverDocIds = new Set(
    docsData.map((d) => String(d?._firestoreDocId || d?.id || '').trim()).filter(Boolean)
  );
  const inFlightList = getActiveInFlightUpserts(collectionName, serverDocIds);

  const rawLocal = localStorage.getItem(localStorageKey);
  const localData = safeReadJsonArray(localStorageKey);

  // Jika snapshot berasal dari cache memori lokal (belum ada respons server) dan kosong,
  // jangan timpa data lokal karena perangkat mungkin sedang offline.
  if (isFromCache && docsData.length === 0 && pendingUpserts.length === 0 && inFlightList.length === 0) {
    return { items: localData, changed: false, skipped: true };
  }

  if (!isFromCache && docsData.length > 0) {
    markCollectionCloudSynced(collectionName);
  }

  const hasSyncedBefore =
    isCollectionCloudSynced(collectionName) ||
    localData.some((x) => Boolean(x && x._firestoreDocId));

  // Saat snapshot berasal langsung dari Server Firestore (bukan cache) dan koleksi sudah aktif di Cloud,
  // Firestore menjadi sumber kebenaran penuh sehingga item yang dihapus di perangkat lain ikut terhapus di HP/PC ini.
  const isAuthoritativeServerSync = !isFromCache && (docsData.length > 0 || hasSyncedBefore);

  if (!isAuthoritativeServerSync && docsData.length === 0 && pendingUpserts.length === 0 && inFlightList.length === 0) {
    return { items: localData, changed: false, skipped: true };
  }

  const combined = isAuthoritativeServerSync
    ? [...docsData, ...pendingUpserts, ...inFlightList]
    : [...localData, ...docsData, ...pendingUpserts, ...inFlightList];

  const deduped = deduplicateEntityList(entityType, combined).filter(
    (item) =>
      !isTombstoned(collectionName, item) &&
      !isPendingOutboxDelete(collectionName, item, pendingDeleteIds)
  );

  const serialized = JSON.stringify(deduped);
  const changed = rawLocal !== serialized;
  if (changed) {
    safeWriteLocalStorage(localStorageKey, serialized);
  }

  return { items: deduped, changed, skipped: false };
}

// Push 1 item ke koleksi Firestore secara realtime (dengan dukungan antrean offline outbox)
export async function syncItemToFirestore(collectionName: string, rawId: string, data: any): Promise<void> {
  if (!data) return;
  // Jika item ini sebelumnya pernah di-tombstone, hapus tanda tombstone karena user menyimpan baru
  removeTombstone(collectionName, rawId);
  if (data.id) removeTombstone(collectionName, data.id);

  const detId =
    collectionName === 'settings' && rawId
      ? String(rawId).trim()
      : getDeterministicDocId(collectionName, data);
  const docId = detId || String(rawId || Date.now());
  removeTombstone(collectionName, docId);

  const cleanData = sanitizeForFirestore({
    ...data,
    id: data.id || rawId || docId,
    _firestoreDocId: docId,
    _updatedAtServer: new Date().toISOString(),
  });

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    enqueueOutboxItem({
      action: 'UPSERT',
      collectionName,
      docId,
      payload: cleanData,
      lastError: 'Perangkat sedang offline',
    });
    updateStatus({ isOnline: false, connected: false, error: 'Menunggu koneksi internet' });
    return;
  }

  trackInFlightUpsert(collectionName, docId, cleanData);

  try {
    const docRef = doc(db, collectionName, docId);
    if (collectionName === 'settings') {
      await setDoc(docRef, cleanData);
    } else {
      await setDoc(docRef, cleanData, { merge: true });
    }
    removeOutboxItem(collectionName, docId);
    updateStatus({
      connected: true,
      isOnline: true,
      error: null,
      lastSyncTime: new Date().toLocaleTimeString('id-ID', { hour12: false }),
    });
  } catch (err) {
    clearInFlightUpsert(collectionName, docId);
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error(`Gagal sync ke Firestore [${collectionName}/${docId}], masuk antrean outbox:`, err);
    enqueueOutboxItem({
      action: 'UPSERT',
      collectionName,
      docId,
      payload: cleanData,
      lastError: errMsg,
    });
    updateStatus({ connected: false, error: errMsg });
    if (errMsg.toLowerCase().includes('permission-denied') || errMsg.toLowerCase().includes('insufficient permissions')) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `${collectionName}/${docId}`);
      } catch (_) {}
    }
  }
}

// Hapus docId lama di Firestore jika key deterministik berubah saat edit (tanpa mencatat tombstone pada id utama)
export async function deleteStaleFirestoreDoc(collectionName: string, oldDocId: string): Promise<void> {
  if (!oldDocId) return;
  clearInFlightUpsert(collectionName, oldDocId);
  try {
    await deleteDoc(doc(db, collectionName, oldDocId));
  } catch (err) {
    console.warn(`deleteStaleFirestoreDoc [${collectionName}/${oldDocId}]:`, err);
  }
}

// Batch commit array item ke Firestore secara atomik (mencegah race condition onSnapshot saat update massal seperti hak akses)
export async function batchSyncToFirestore(collectionName: string, items: any[]): Promise<void> {
  if (!Array.isArray(items) || items.length === 0) return;
  try {
    const nowIso = new Date().toISOString();
    const chunkSize = 400;
    for (let i = 0; i < items.length; i += chunkSize) {
      const chunk = items.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      chunk.forEach((item) => {
        if (!item) return;
        if (item.id) removeTombstone(collectionName, item.id);
        const docId = getDeterministicDocId(collectionName, item);
        removeTombstone(collectionName, docId);
        const docRef = doc(db, collectionName, docId);
        const cleanData = sanitizeForFirestore({
          ...item,
          id: item.id || docId,
          _firestoreDocId: docId,
          _updatedAtServer: item.updatedAt || nowIso,
        });
        trackInFlightUpsert(collectionName, docId, cleanData);
        batch.set(docRef, cleanData, { merge: true });
      });
      await batch.commit();
    }
    updateStatus({
      connected: true,
      isOnline: true,
      error: null,
      lastSyncTime: new Date().toLocaleTimeString('id-ID', { hour12: false }),
    });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error(`Gagal batch sync [${collectionName}]:`, err);
    updateStatus({ connected: false, error: errMsg });
    throw err;
  }
}

// Hapus 1 item dari Firestore secara permanen dan cegah kemunculan kembali
export async function deleteItemFromFirestore(collectionName: string, rawId: string, itemData?: any): Promise<void> {
  const tombstoneIds = new Set<string>();
  const deleteTargets = new Set<string>();

  if (rawId) {
    const cleanRaw = String(rawId).trim();
    tombstoneIds.add(cleanRaw);
    deleteTargets.add(cleanRaw);
  }

  if (itemData) {
    if (itemData.id) {
      const cleanItemId = String(itemData.id).trim();
      tombstoneIds.add(cleanItemId);
      deleteTargets.add(cleanItemId);
    }
    if (itemData._firestoreDocId) {
      const fId = String(itemData._firestoreDocId).trim();
      deleteTargets.add(fId);
      if (collectionName !== 'breakdowns' || !/^bd_\d{4,}$/.test(fId)) {
        tombstoneIds.add(fId);
      }
    }
    const detId = getDeterministicDocId(collectionName, itemData);
    if (detId) {
      deleteTargets.add(detId.trim());
      if (collectionName !== 'breakdowns' || !/^bd_\d{4,}$/.test(detId.trim())) {
        tombstoneIds.add(detId.trim());
      }
    }
    if (collectionName === 'breakdowns') {
      // Hapus juga kemungkinan docId legacy di Firestore jika doc tsb memang milik item ini
      const notif = (itemData.noNotifikasi || '').toString().trim();
      if (notif && !itemData._firestoreDocId) {
        deleteTargets.add(`bd_${notif.replace(/[^a-zA-Z0-9_-]/g, '_')}`);
      }
    }
  } else if (collectionName !== 'breakdowns') {
    deleteTargets.add(rawId);
  }

  // Catat ke daftar tombstone lokal (berbasis ID unik agar tidak memblokir nomor baru di perangkat lain)
  recordTombstone(collectionName, Array.from(tombstoneIds));

  // Jika ada UPSERT tertunda di outbox atau sedang in-flight untuk target ini, bersihkan
  deleteTargets.forEach((docId) => {
    removeOutboxItem(collectionName, docId);
    clearInFlightUpsert(collectionName, docId);
  });

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    deleteTargets.forEach((docId) => {
      enqueueOutboxItem({
        action: 'DELETE',
        collectionName,
        docId,
        lastError: 'Menunggu online untuk menghapus di Cloud',
      });
    });
    updateStatus({ isOnline: false, connected: false });
    return;
  }

  let anyError = false;
  for (const docId of deleteTargets) {
    try {
      const docRef = doc(db, collectionName, docId);
      await deleteDoc(docRef);
    } catch (e) {
      anyError = true;
      const errMsg = e instanceof Error ? e.message : String(e);
      console.warn(`deleteDoc notice [${collectionName}/${docId}]:`, e);
      enqueueOutboxItem({
        action: 'DELETE',
        collectionName,
        docId,
        lastError: errMsg,
      });
    }
  }

  if (!anyError) {
    updateStatus({
      connected: true,
      isOnline: true,
      error: null,
      lastSyncTime: new Date().toLocaleTimeString('id-ID', { hour12: false }),
    });
  }
}

// Helper pembanding timestamp untuk memilih versi data paling baru saat merge Firestore + Local
function getEntityTimestampMs(item: any): number {
  if (!item) return 0;
  const candidates = [
    item.updatedAt,
    item._updatedAtServer,
    item.operatorUpdatedAt,
    item.terakhirDiperbarui,
    item.createdAt,
    item.tanggalRegistrasi,
  ];
  for (const c of candidates) {
    if (!c) continue;
    const ms = Date.parse(String(c));
    if (!isNaN(ms)) return ms;
  }
  return 0;
}

function mergeBreakdownRecords(existing: any, incoming: any): any {
  const existingTs = getEntityTimestampMs(existing);
  const incomingTs = getEntityTimestampMs(incoming);
  const newer = incomingTs >= existingTs ? incoming : existing;
  const older = incomingTs >= existingTs ? existing : incoming;

  // Gabungkan riwayatUpdate berdasarkan id atau createdAt+tanggal agar tidak ada update harian dari 2 HP yang hilang
  const historyMap = new Map<string, any>();
  const addHistory = (arr: any[]) => {
    if (!Array.isArray(arr)) return;
    arr.forEach((h, idx) => {
      if (!h) return;
      const hKey = String(h.id || h.createdAt || `${h.tanggal || ''}_${h.jamStart || ''}_${h.detailPekerjaan || h.detailKerusakan || idx}`);
      if (historyMap.has(hKey)) {
        historyMap.set(hKey, { ...historyMap.get(hKey), ...h });
      } else {
        historyMap.set(hKey, h);
      }
    });
  };
  addHistory(older?.riwayatUpdate);
  addHistory(newer?.riwayatUpdate);

  const mergedHistory = Array.from(historyMap.values()).sort((a, b) => {
    const ka = String(a?.createdAt || `${a?.startJob || a?.tanggal || ''}T${a?.jamStart || '00:00'}`);
    const kb = String(b?.createdAt || `${b?.startJob || b?.tanggal || ''}T${b?.jamStart || '00:00'}`);
    return kb.localeCompare(ka);
  });

  return {
    ...older,
    ...newer,
    _firestoreDocId: newer?._firestoreDocId || older?._firestoreDocId,
    riwayatUpdate: mergedHistory.length > 0 ? mergedHistory : (newer?.riwayatUpdate || older?.riwayatUpdate || []),
  };
}

function mergeByRecency(existing: any, incoming: any): any {
  const existingTs = getEntityTimestampMs(existing);
  const incomingTs = getEntityTimestampMs(incoming);
  if (incomingTs >= existingTs) {
    return { ...existing, ...incoming };
  }
  return { ...incoming, ...existing };
}

// Helper cerdas pembersih & penggabung data duplikat lokal (Deduplication Engine)
export function deduplicateEntityList(collectionName: string, list: any[]): any[] {
  if (!Array.isArray(list) || list.length <= 1) return list || [];

  if (collectionName === 'units') {
    // 1. Deduplikasi berdasarkan id terlebih dahulu (menangani edit CN_NEW agar tidak duplikat)
    const byId = new Map<string, any>();
    const noIdItems: any[] = [];
    list.forEach((item) => {
      if (!item) return;
      const id = (item.id || '').toString().trim();
      if (id) {
        if (byId.has(id)) {
          byId.set(id, mergeByRecency(byId.get(id), item));
        } else {
          byId.set(id, item);
        }
      } else {
        noIdItems.push(item);
      }
    });

    const stage1 = [...Array.from(byId.values()), ...noIdItems];
    const map = new Map<string, any>();
    const seenIds = new Set<string>();

    stage1.forEach((item) => {
      if (!item) return;
      // Normalisasi cerdas: 'DT-01', 'DT 01', 'dt01' -> 'dt01'
      const rawCn = (item.cnNew || item.nomorLambung || item.kodeUnit || item.namaAlat || item.id || '').toString();
      const key = rawCn.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!key) return;
      if (map.has(key)) {
        map.set(key, mergeByRecency(map.get(key), item));
      } else {
        map.set(key, item);
      }
    });

    const dedupedUnits: any[] = [];
    map.forEach((item) => {
      let id = (item.id || '').toString().trim();
      if (!id || seenIds.has(id)) {
        id = `asset-${Date.now()}-${Math.random().toString(36).substr(2, 6)}-${dedupedUnits.length}`;
        item.id = id;
      }
      seenIds.add(id);
      dedupedUnits.push(item);
    });

    return dedupedUnits;
  }

  if (collectionName === 'manpower') {
    // 1. Deduplikasi berdasarkan id terlebih dahulu agar edit NIK / No WA / Nama tidak memunculkan baris duplikat
    const byId = new Map<string, any>();
    const noIdItems: any[] = [];
    list.forEach((item) => {
      if (!item) return;
      const id = (item.id || '').toString().trim();
      if (id) {
        if (byId.has(id)) {
          byId.set(id, mergeByRecency(byId.get(id), item));
        } else {
          byId.set(id, item);
        }
      } else {
        noIdItems.push(item);
      }
    });

    const stage1 = [...Array.from(byId.values()), ...noIdItems];
    const map = new Map<string, any>();
    stage1.forEach((item) => {
      if (!item) return;
      const nikKey = (item.nik || '').toString().toLowerCase().replace(/[^a-z0-9]/g, '');
      let waKey = (item.noWa || '').toString().replace(/\D/g, '');
      if (waKey.startsWith('0')) waKey = '62' + waKey.slice(1);
      const nameKey = (item.nama || '').toString().toLowerCase().replace(/[^a-z0-9]/g, '');
      const jabKey = (item.jabatan || '').toString().toLowerCase().replace(/[^a-z0-9]/g, '');
      const primaryKey = nikKey
        ? `nik_${nikKey}`
        : waKey
        ? `wa_${waKey}`
        : nameKey
        ? `name_${nameKey}_${jabKey}`
        : item.id
        ? `id_${item.id}`
        : '';
      if (!primaryKey) return;

      if (map.has(primaryKey)) {
        const merged = mergeByRecency(map.get(primaryKey), item);
        merged.noWa = merged.noWa || map.get(primaryKey).noWa || item.noWa;
        map.set(primaryKey, merged);
      } else {
        map.set(primaryKey, item);
      }
    });
    return Array.from(map.values());
  }

  if (collectionName === 'users') {
    const map = new Map<string, any>();
    list.forEach((item) => {
      if (!item) return;
      const key = (item.username || item.id || '').toString().trim().toLowerCase();
      if (!key) return;
      if (map.has(key)) {
        map.set(key, mergeByRecency(map.get(key), item));
      } else {
        map.set(key, item);
      }
    });
    return Array.from(map.values());
  }

  if (collectionName === 'breakdowns') {
    // Deduplikasi aman: utamakan ID unik record / _firestoreDocId agar dua HP yang bentrok noNotifikasi 26XXXX
    // TIDAK saling menimpa atau menghilangkan laporan satu sama lain!
    const byId = new Map<string, any>();
    list.forEach((item) => {
      if (!item) return;
      const unitNorm = (item.noUnit || '').toString().toLowerCase().replace(/[^a-z0-9]/g, '');
      const key = item.id
        ? `id_${String(item.id).trim()}`
        : item._firestoreDocId
        ? `fdoc_${String(item._firestoreDocId).trim()}`
        : `legacy_${String(item.noNotifikasi || item.noMaintenanceOrder || '').trim()}_${unitNorm}_${item.tanggal || ''}`;
      if (!key) return;
      if (byId.has(key)) {
        byId.set(key, mergeBreakdownRecords(byId.get(key), item));
      } else {
        byId.set(key, item);
      }
    });
    return Array.from(byId.values());
  }

  if (collectionName === 'p2h_records') {
    const map = new Map<string, any>();
    list.forEach((item) => {
      if (!item) return;
      const key = (item.noP2H || item.id || '').toString().trim();
      if (!key) return;
      map.set(key, item);
    });
    return Array.from(map.values());
  }

  // Modul 4: Sub-modul FOG
  if (collectionName === 'out_field_fuel') {
    const map = new Map<string, any>();
    list.forEach((item) => {
      if (!item) return;
      const key = (item.noTransaksi || item.noBon || item.id || '').toString().trim().toLowerCase();
      if (!key) return;
      map.set(key, item);
    });
    return Array.from(map.values());
  }

  if (collectionName === 'fuel_distributions' || collectionName === 'oil_distributions' || collectionName === 'grease_distributions') {
    const map = new Map<string, any>();
    list.forEach((item) => {
      if (!item) return;
      const key = (item.noBon || item.id || '').toString().trim().toLowerCase();
      if (!key) return;
      map.set(key, item);
    });
    return Array.from(map.values());
  }

  if (collectionName === 'fuel_stocks' || collectionName === 'oil_stocks' || collectionName === 'grease_stocks') {
    const map = new Map<string, any>();
    list.forEach((item) => {
      if (!item) return;
      const key = (item.snReffNo || item.noSuratJalan || item.noPo || item.id || '').toString().trim().toLowerCase();
      if (!key) return;
      map.set(key, item);
    });
    return Array.from(map.values());
  }

  if (collectionName === 'fuel_transfers') {
    const map = new Map<string, any>();
    list.forEach((item) => {
      if (!item) return;
      const key = (item.noTransfer || item.id || '').toString().trim().toLowerCase();
      if (!key) return;
      map.set(key, item);
    });
    return Array.from(map.values());
  }

  if (collectionName === 'suppliers') {
    const map = new Map<string, any>();
    list.forEach((item) => {
      if (!item) return;
      const key = (item.namaDistributor || item.namaSupplier || item.nama || item.kodeSupplier || item.id || '').toString().trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!key) return;
      map.set(key, item);
    });
    return Array.from(map.values());
  }

  if (collectionName === 'master_parts') {
    const map = new Map<string, any>();
    list.forEach((item) => {
      if (!item) return;
      const key = String(item.id || `${item.noUnit || ''}_${item.pn || ''}_${item.namaPart || ''}`).trim().toLowerCase();
      if (!key) return;
      map.set(key, item);
    });
    return Array.from(map.values());
  }

  if (collectionName === 'rpl_packages') {
    const map = new Map<string, any>();
    list.forEach((item) => {
      if (!item) return;
      const key = String(item.id || item.packagePn || '').trim().toLowerCase();
      if (!key) return;
      map.set(key, item);
    });
    return Array.from(map.values());
  }

  if (collectionName === 'part_supply_trackings') {
    const map = new Map<string, any>();
    list.forEach((item) => {
      if (!item) return;
      const key = String(item.partKey || item.id || '').trim().toLowerCase();
      if (!key) return;
      if (map.has(key)) {
        map.set(key, mergeByRecency(map.get(key), item));
      } else {
        map.set(key, item);
      }
    });
    return Array.from(map.values());
  }

  if (collectionName === 'non_unit_purchase_requests') {
    const map = new Map<string, any>();
    list.forEach((item) => {
      if (!item) return;
      const key = String(item.noPermintaan || item.id || '').trim().toLowerCase();
      if (!key) return;
      if (map.has(key)) {
        map.set(key, mergeByRecency(map.get(key), item));
      } else {
        map.set(key, item);
      }
    });
    return Array.from(map.values());
  }

  if (collectionName === 'tyre_pressure_checks') {
    const map = new Map<string, any>();
    list.forEach((item) => {
      if (!item) return;
      const key = String(item.id || '').trim();
      if (!key) return;
      if (map.has(key)) {
        map.set(key, mergeByRecency(map.get(key), item));
      } else {
        map.set(key, item);
      }
    });
    return Array.from(map.values());
  }

  // Default: deduplikasi berdasarkan id
  const map = new Map<string, any>();
  list.forEach((item) => {
    if (item && item.id) {
      map.set(String(item.id), item);
    }
  });
  return Array.from(map.values());
}

// Pembersihan otomatis data lokal jika sebelumnya ada duplikasi di browser
export function cleanLocalDuplicates(): void {
  try {
    const cleanKey = (storageKey: string, entityType: string) => {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const deduped = deduplicateEntityList(entityType, parsed);
        const serialized = JSON.stringify(deduped);
        if (serialized !== raw) {
          localStorage.setItem(storageKey, serialized);
          console.log(`[Clean] Membersihkan duplikat/menormalkan data di [${storageKey}].`);
        }
      }
    };

    // 1. Bersihkan Units (Modul 1)
    cleanKey('bkwa_asset_units_v2', 'units');

    // 2. Bersihkan Manpower (Modul 2)
    cleanKey('bkwa_manpower_list_v1', 'manpower');

    // 3. Bersihkan Users
    cleanKey('bkwa_users_list_v4', 'users');

    // 4. Bersihkan Breakdowns (Modul 3)
    cleanKey('bkwa_breakdown_records_v1', 'breakdowns');

    // 5. Bersihkan FOG (Modul 4)
    cleanKey('bkwa_inventory_out_field_fuel_v1', 'out_field_fuel');
    cleanKey('bkwa_inventory_fuel_dist_v2', 'fuel_distributions');
    cleanKey('bkwa_inventory_oil_dist_v2', 'oil_distributions');
    cleanKey('bkwa_inventory_fuel_stock_v2', 'fuel_stocks');
    cleanKey('bkwa_inventory_oil_stock_v2', 'oil_stocks');
    cleanKey('bkwa_inventory_fuel_transfer_v2', 'fuel_transfers');
    cleanKey('bkwa_inventory_suppliers_v2', 'suppliers');
    cleanKey('bkwa_inventory_grease_stocks_v1', 'grease_stocks');
    cleanKey('bkwa_inventory_grease_dist_v1', 'grease_distributions');
    cleanKey('bkwa_master_parts_v1', 'master_parts');
    cleanKey('bkwa_rpl_packages_v1', 'rpl_packages');
    cleanKey('bkwa_part_supply_trackings_v1', 'part_supply_trackings');
    cleanKey('bkwa_non_unit_purchase_requests_v1', 'non_unit_purchase_requests');
    cleanKey('bkwa_tyre_pressure_checks_v1', 'tyre_pressure_checks');
  } catch (e) {
    console.warn('Error saat membersihkan duplikat lokal:', e);
  }
}

// Fungsi Khusus: Reset data lokal Modul 1, 2, 4 di Laptop (Pertahankan Modul 3 Breakdown di laptop ini)
// Sesuai permintaan: data Modul 1, 2, 4 berasal dari PC Kantor (Live Cloud), sedangkan Modul 3 dari Laptop ini
export function clearLocalModules124Keep3(): void {
  try {
    // Kosongkan cache lokal Modul 1 & Modul 2
    localStorage.removeItem('bkwa_asset_units_v2');
    localStorage.removeItem('bkwa_manpower_list_v1');

    // Kosongkan cache lokal Modul 4 (FOG)
    localStorage.removeItem('bkwa_inventory_out_field_fuel_v1');
    localStorage.removeItem('bkwa_inventory_fuel_dist_v2');
    localStorage.removeItem('bkwa_inventory_oil_dist_v2');
    localStorage.removeItem('bkwa_inventory_fuel_stock_v2');
    localStorage.removeItem('bkwa_inventory_oil_stock_v2');
    localStorage.removeItem('bkwa_inventory_fuel_transfer_v2');
    localStorage.removeItem('bkwa_inventory_suppliers_v2');
    localStorage.removeItem('bkwa_inventory_grease_stocks_v1');
    localStorage.removeItem('bkwa_inventory_grease_dist_v1');
    localStorage.removeItem('bkwa_fog_distribution_v1');
    localStorage.removeItem('bkwa_fog_stock_inputs_v1');
    localStorage.removeItem('bkwa_fog_oil_distribution_v1');

    console.log('[Sync] Data lokal Modul 1, 2, 4 berhasil di-reset. Data Modul 3 (Maintenance Breakdown) tetap aman.');
  } catch (err) {
    console.error('Error clearing local modules 1, 2, 4:', err);
  }
}

// Jalankan pembersihan awal & sanitasi tombstone breakdown usang saat script dimuat
sanitizeLegacyBreakdownTombstones();
cleanLocalDuplicates();

// ===================== CLOUD COUNTER BREAKDOWN (26XXXX TERPUSAT) =====================
export function getCachedCloudBreakdownCounter(year2Digits: string): number {
  try {
    const raw = localStorage.getItem(CLOUD_BREAKDOWN_COUNTER_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    const val = Number(parsed?.byYear?.[year2Digits] || 0);
    return isNaN(val) ? 0 : val;
  } catch {
    return 0;
  }
}

export function updateCachedCloudBreakdownCounter(year2Digits: string, serialNum: number): void {
  try {
    const raw = localStorage.getItem(CLOUD_BREAKDOWN_COUNTER_KEY);
    const parsed = raw ? JSON.parse(raw) : { byYear: {} };
    const prev = Number(parsed?.byYear?.[year2Digits] || 0);
    if (serialNum > prev) {
      parsed.byYear = { ...(parsed.byYear || {}), [year2Digits]: serialNum };
      parsed.updatedAt = new Date().toISOString();
      safeWriteLocalStorage(CLOUD_BREAKDOWN_COUNTER_KEY, JSON.stringify(parsed));
    }
  } catch {
    // Abaikan error storage
  }
}

function getMaxBreakdownSerialFromList(records: any[], year2Digits: string, excludeId?: string): number {
  let maxVal = 0;
  records.forEach((r) => {
    if (!r || (excludeId && r.id === excludeId)) return;
    const candidates = [r.noNotifikasi, r.noMaintenanceOrder];
    candidates.forEach((c) => {
      const str = String(c || '').trim();
      if (str.startsWith(year2Digits) && str.length >= 6) {
        const suffix = parseInt(str.slice(year2Digits.length), 10);
        if (!isNaN(suffix) && suffix > maxVal) maxVal = suffix;
      }
    });
  });
  return maxVal;
}

export async function syncBreakdownCounterFromCloud(): Promise<void> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'breakdown_counter'));
    if (snap.exists()) {
      const data = snap.data();
      safeWriteLocalStorage(CLOUD_BREAKDOWN_COUNTER_KEY, JSON.stringify(data));
    }
  } catch (e) {
    console.warn('Notice membaca settings/breakdown_counter:', e);
  }
}

// Reservasi nomor 26XXXX secara atomik di Firestore untuk Breakdown baru agar 2 HP tidak bentrok nomor urut
export async function syncNewBreakdownWithCloudCounter(newRecord: any, year2Digits: string): Promise<void> {
  if (!newRecord) return;

  const rawNo = String(newRecord.noNotifikasi || newRecord.noMaintenanceOrder || '').trim();
  const localSerial = rawNo.startsWith(year2Digits) ? parseInt(rawNo.slice(year2Digits.length), 10) || 1 : 1;

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await syncItemToFirestore('breakdowns', newRecord.id, newRecord);
    return;
  }

  let finalRecord = { ...newRecord };
  try {
    const counterRef = doc(db, 'settings', 'breakdown_counter');
    const localBreakdowns = safeReadJsonArray('bkwa_breakdown_records_v1');
    const maxLocalOther = getMaxBreakdownSerialFromList(localBreakdowns, year2Digits, newRecord.id);

    const assignedSerial = await runTransaction(db, async (tx) => {
      const snap = await tx.get(counterRef);
      const data = snap.exists() ? snap.data() : {};
      const cloudCurrent = Number(data?.byYear?.[year2Digits] || 0);
      const nextSerial = Math.max(cloudCurrent + 1, localSerial, maxLocalOther + 1);
      tx.set(
        counterRef,
        {
          byYear: {
            ...(data?.byYear || {}),
            [year2Digits]: nextSerial,
          },
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      return nextSerial;
    });

    updateCachedCloudBreakdownCounter(year2Digits, assignedSerial);
    localStorage.setItem('bkwa_breakdown_counter_v1', String(assignedSerial));

    const assignedNo = `${year2Digits}${String(assignedSerial).padStart(4, '0')}`;
    if (assignedNo !== rawNo) {
      finalRecord = {
        ...newRecord,
        noNotifikasi: assignedNo,
        noMaintenanceOrder: assignedNo,
        updatedAt: new Date().toISOString(),
      };
      // Perbarui catatan lokal dengan nomor resmi anti-bentrok
      const list = safeReadJsonArray('bkwa_breakdown_records_v1');
      const idx = list.findIndex((r: any) => r?.id === newRecord.id);
      if (idx !== -1) {
        list[idx] = finalRecord;
        safeWriteLocalStorage('bkwa_breakdown_records_v1', JSON.stringify(list));
      }
    }
  } catch (err) {
    console.warn('Cloud counter transaction fallback (tetap simpan breakdown via sync/outbox):', err);
  }

  await syncItemToFirestore('breakdowns', finalRecord.id, finalRecord);
  window.dispatchEvent(new CustomEvent('bkwa-firestore-synced', { detail: { collection: 'breakdowns' } }));
}

// ===================== FLUSH OUTBOX OTOMATIS =====================
let isFlushingOutbox = false;

export async function flushSyncOutbox(): Promise<{ processed: number; remaining: number }> {
  if (isFlushingOutbox) {
    return { processed: 0, remaining: getPendingOutboxItems().length };
  }
  const queue = getPendingOutboxItems();
  if (queue.length === 0) {
    return { processed: 0, remaining: 0 };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    updateStatus({ isOnline: false, connected: false, pendingOutboxCount: queue.length });
    return { processed: 0, remaining: queue.length };
  }

  isFlushingOutbox = true;
  updateStatus({ isSyncing: true, isOnline: true });
  let processed = 0;
  const remainingList: SyncOutboxItem[] = [];

  for (const item of queue) {
    try {
      const docRef = doc(db, item.collectionName, item.docId);
      if (item.action === 'DELETE') {
        await deleteDoc(docRef);
      } else if (item.payload) {
        await setDoc(docRef, sanitizeForFirestore(item.payload), { merge: true });
      }
      processed++;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      remainingList.push({
        ...item,
        attempts: (item.attempts || 0) + 1,
        lastError: errMsg,
      });
    }
  }

  savePendingOutboxItems(remainingList);
  isFlushingOutbox = false;

  updateStatus({
    isSyncing: false,
    connected: remainingList.length === 0,
    pendingOutboxCount: remainingList.length,
    lastOutboxFlushAt: new Date().toLocaleTimeString('id-ID', { hour12: false }),
    lastSyncTime: processed > 0 ? new Date().toLocaleTimeString('id-ID', { hour12: false }) : currentSyncStatus.lastSyncTime,
    error: remainingList.length > 0 ? remainingList[0].lastError || 'Sebagian antrean gagal dikirim' : null,
  });

  if (processed > 0) {
    window.dispatchEvent(new CustomEvent('bkwa-firestore-synced', { detail: { action: 'flushOutbox', processed } }));
  }

  return { processed, remaining: remainingList.length };
}

// Unggah SEMUA modul (Modul 1 s/d Modul 7 lengkap) ke Cloud Firestore secara menyeluruh
export async function uploadAllLocalDataToFirestore(): Promise<{ success: boolean; message: string; count: number }> {
  updateStatus({ isSyncing: true, error: null });
  let count = 0;

  try {
    // Helper uploader koleksi
    const uploadCollectionFromKey = async (localStorageKey: string, firestoreCol: string, entityType: string) => {
      const raw = localStorage.getItem(localStorageKey);
      if (!raw) return;
      try {
        let parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          // Bersihkan duplikat terlebih dahulu
          parsed = deduplicateEntityList(entityType, parsed);
          localStorage.setItem(localStorageKey, JSON.stringify(parsed));
          for (const item of parsed) {
            if (item) {
              const docId = getDeterministicDocId(firestoreCol, item);
              await syncItemToFirestore(firestoreCol, docId, item);
              count++;
            }
          }
        }
      } catch (err) {
        console.warn(`Gagal parse & upload ${localStorageKey}:`, err);
      }
    };

    // 1. Akun Pengguna
    await uploadCollectionFromKey('bkwa_users_list_v4', 'users', 'users');

    // 2. Modul 1: Asset Units
    await uploadCollectionFromKey('bkwa_asset_units_v2', 'units', 'units');

    // 3. Modul 2: Manpower
    await uploadCollectionFromKey('bkwa_manpower_list_v1', 'manpower', 'manpower');

    // 4. Modul 3: Breakdown Records
    await uploadCollectionFromKey('bkwa_breakdown_records_v1', 'breakdowns', 'breakdowns');

    // 5. Modul 4: FOG (LENGKAP SEMUA SUB-MODUL & OUT FIELD FUEL)
    await uploadCollectionFromKey('bkwa_inventory_out_field_fuel_v1', 'out_field_fuel', 'out_field_fuel');
    await uploadCollectionFromKey('bkwa_inventory_fuel_dist_v2', 'fuel_distributions', 'fuel_distributions');
    await uploadCollectionFromKey('bkwa_inventory_oil_dist_v2', 'oil_distributions', 'oil_distributions');
    await uploadCollectionFromKey('bkwa_inventory_fuel_stock_v2', 'fuel_stocks', 'fuel_stocks');
    await uploadCollectionFromKey('bkwa_inventory_oil_stock_v2', 'oil_stocks', 'oil_stocks');
    await uploadCollectionFromKey('bkwa_inventory_fuel_transfer_v2', 'fuel_transfers', 'fuel_transfers');
    await uploadCollectionFromKey('bkwa_inventory_suppliers_v2', 'suppliers', 'suppliers');
    await uploadCollectionFromKey('bkwa_inventory_grease_stocks_v1', 'grease_stocks', 'grease_stocks');
    await uploadCollectionFromKey('bkwa_inventory_grease_dist_v1', 'grease_distributions', 'grease_distributions');
    await uploadCollectionFromKey('bkwa_fog_distribution_v1', 'fog_fuel_distributions', 'fog_fuel_distributions');
    await uploadCollectionFromKey('bkwa_fog_stock_inputs_v1', 'fog_stock_inputs', 'fog_stock_inputs');
    await uploadCollectionFromKey('bkwa_fog_oil_distribution_v1', 'fog_oil_distributions', 'fog_oil_distributions');

    // 6. Modul 5: P2H Records
    await uploadCollectionFromKey('bkwa_p2h_records_v1', 'p2h_records', 'p2h_records');

    // 7. Modul 6: Spare Parts, PR, Monitoring Supply & SPB Non-Unit
    await uploadCollectionFromKey('bkwa_spare_parts_v1', 'spare_parts', 'spare_parts');
    await uploadCollectionFromKey('bkwa_sp_transactions_v1', 'spare_part_transactions', 'spare_part_transactions');
    await uploadCollectionFromKey('bkwa_purchase_requests_v1', 'purchase_requests', 'purchase_requests');
    await uploadCollectionFromKey('bkwa_part_supply_trackings_v1', 'part_supply_trackings', 'part_supply_trackings');
    await uploadCollectionFromKey('bkwa_non_unit_purchase_requests_v1', 'non_unit_purchase_requests', 'non_unit_purchase_requests');

    // 8. Modul 7: Tyre Management System
    await uploadCollectionFromKey('bkwa_tyre_registrations_v1', 'tyre_records', 'tyre_records');
    await uploadCollectionFromKey('bkwa_tyre_installs_v1', 'tyre_installs', 'tyre_installs');
    await uploadCollectionFromKey('bkwa_tyre_removes_v1', 'tyre_removes', 'tyre_removes');
    await uploadCollectionFromKey('bkwa_tyre_pressure_checks_v1', 'tyre_pressure_checks', 'tyre_pressure_checks');

    // 9. Activity Logs
    await uploadCollectionFromKey('bkwa_activity_logs_v2', 'activity_logs', 'activity_logs');

    // 10. Modul 8: Master Part & Material Katalog + RPL Packages
    await uploadCollectionFromKey('bkwa_master_parts_v1', 'master_parts', 'master_parts');
    await uploadCollectionFromKey('bkwa_rpl_packages_v1', 'rpl_packages', 'rpl_packages');

    // 11. Settings: Standar Konsumsi Fuel (Modul 4)
    try {
      const fuelStdRaw = localStorage.getItem('bkwa_fuel_consumption_standards_v1');
      if (fuelStdRaw) {
        const fuelStdParsed = JSON.parse(fuelStdRaw);
        if (fuelStdParsed && typeof fuelStdParsed === 'object') {
          await syncItemToFirestore('settings', 'fuel_consumption_standards', fuelStdParsed);
          count++;
        }
      }
    } catch (err) {
      console.warn('Gagal upload settings/fuel_consumption_standards:', err);
    }

    updateStatus({
      connected: true,
      isSyncing: false,
      lastSyncTime: new Date().toLocaleTimeString('id-ID', { hour12: false }),
      totalSyncedItems: count,
    });

    return {
      success: true,
      message: `Berhasil menyinkronkan seluruh modul (Modul 1 s/d 8, total ${count} data) ke Cloud Firebase Firestore secara terpusat!`,
      count,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    updateStatus({ isSyncing: false, error: errMsg });
    return {
      success: false,
      message: `Gagal upload ke Firestore: ${errMsg}`,
      count,
    };
  }
}

// Tarik (Download/Fetch) SELURUH data dari Cloud Firestore ke browser ini secara instan
export async function downloadAllFirestoreDataToLocal(): Promise<{ 
  success: boolean; 
  message: string; 
  count: number; 
  breakdown: Record<string, number> 
}> {
  updateStatus({ isSyncing: true, error: null });
  let totalCount = 0;
  const breakdown: Record<string, number> = {};

  // Bersihkan dulu tombstone usang nomor 26XXXX sebelum menarik data
  sanitizeLegacyBreakdownTombstones();

  // Kirim antrean tertunda dulu jika sedang online
  if (typeof navigator === 'undefined' || navigator.onLine) {
    await flushSyncOutbox();
  }

  const pullCollection = async (collectionName: string, localStorageKey: string, entityType: string) => {
    try {
      const snap = await getDocs(collection(db, collectionName));
      const docsData: any[] = [];
      snap.forEach((d) => docsData.push({ ...d.data(), _firestoreDocId: d.id }));
      breakdown[collectionName] = docsData.length;

      const { items: reconciled, skipped } = reconcileCollectionSnapshot(
        collectionName,
        localStorageKey,
        entityType,
        docsData,
        snap.metadata.fromCache
      );

      if (!skipped) {
        totalCount += reconciled.length;

        if (collectionName === 'breakdowns') {
          const y2 = String(new Date().getFullYear()).slice(-2);
          const maxCloud = getMaxBreakdownSerialFromList(reconciled, y2);
          if (maxCloud > 0) updateCachedCloudBreakdownCounter(y2, maxCloud);
        }
      }
    } catch (e) {
      console.warn(`Gagal menarik koleksi ${collectionName}:`, e);
      breakdown[collectionName] = 0;
    }
  };

  try {
    // 1. Akun Pengguna & Hak Akses
    await pullCollection('users', 'bkwa_users_list_v4', 'users');

    // 2. Modul 1: Asset Units
    await pullCollection('units', 'bkwa_asset_units_v2', 'units');

    // 3. Modul 2: Manpower
    await pullCollection('manpower', 'bkwa_manpower_list_v1', 'manpower');

    // 4. Modul 3: Breakdown Records
    await pullCollection('breakdowns', 'bkwa_breakdown_records_v1', 'breakdowns');

    // 5. Modul 4: FOG (Semua Sub-Modul)
    await pullCollection('out_field_fuel', 'bkwa_inventory_out_field_fuel_v1', 'out_field_fuel');
    await pullCollection('fuel_distributions', 'bkwa_inventory_fuel_dist_v2', 'fuel_distributions');
    await pullCollection('oil_distributions', 'bkwa_inventory_oil_dist_v2', 'oil_distributions');
    await pullCollection('fuel_stocks', 'bkwa_inventory_fuel_stock_v2', 'fuel_stocks');
    await pullCollection('oil_stocks', 'bkwa_inventory_oil_stock_v2', 'oil_stocks');
    await pullCollection('fuel_transfers', 'bkwa_inventory_fuel_transfer_v2', 'fuel_transfers');
    await pullCollection('suppliers', 'bkwa_inventory_suppliers_v2', 'suppliers');
    await pullCollection('grease_stocks', 'bkwa_inventory_grease_stocks_v1', 'grease_stocks');
    await pullCollection('grease_distributions', 'bkwa_inventory_grease_dist_v1', 'grease_distributions');
    await pullCollection('fog_fuel_distributions', 'bkwa_fog_distribution_v1', 'fog_fuel_distributions');
    await pullCollection('fog_stock_inputs', 'bkwa_fog_stock_inputs_v1', 'fog_stock_inputs');
    await pullCollection('fog_oil_distributions', 'bkwa_fog_oil_distribution_v1', 'fog_oil_distributions');

    // 6. Modul 5: P2H Records
    await pullCollection('p2h_records', 'bkwa_p2h_records_v1', 'p2h_records');

    // 7. Modul 6: Spare Parts, PR, Monitoring Supply & SPB Non-Unit
    await pullCollection('spare_parts', 'bkwa_spare_parts_v1', 'spare_parts');
    await pullCollection('spare_part_transactions', 'bkwa_sp_transactions_v1', 'spare_part_transactions');
    await pullCollection('purchase_requests', 'bkwa_purchase_requests_v1', 'purchase_requests');
    await pullCollection('part_supply_trackings', 'bkwa_part_supply_trackings_v1', 'part_supply_trackings');
    await pullCollection('non_unit_purchase_requests', 'bkwa_non_unit_purchase_requests_v1', 'non_unit_purchase_requests');

    // 8. Modul 7: Tyre Management System
    await pullCollection('tyre_records', 'bkwa_tyre_registrations_v1', 'tyre_records');
    await pullCollection('tyre_installs', 'bkwa_tyre_installs_v1', 'tyre_installs');
    await pullCollection('tyre_removes', 'bkwa_tyre_removes_v1', 'tyre_removes');
    await pullCollection('tyre_pressure_checks', 'bkwa_tyre_pressure_checks_v1', 'tyre_pressure_checks');

    // 9. Activity Logs
    await pullCollection('activity_logs', 'bkwa_activity_logs_v2', 'activity_logs');

    // 10. Modul 8: Master Part & Material Katalog + RPL Packages
    await pullCollection('master_parts', 'bkwa_master_parts_v1', 'master_parts');
    await pullCollection('rpl_packages', 'bkwa_rpl_packages_v1', 'rpl_packages');

    // 11. Settings: Kalender Tanggal Merah (Modul 2), Standar Konsumsi Fuel (Modul 4) & Counter Breakdown (Modul 3)
    try {
      const holidaySnap = await getDoc(doc(db, 'settings', 'national_holidays_config'));
      if (holidaySnap.exists()) {
        const data = holidaySnap.data();
        safeWriteLocalStorage('bkwa_holiday_calendar_v1', JSON.stringify(data));
      }
    } catch (e) {
      console.warn('Gagal menarik settings/national_holidays_config:', e);
    }

    try {
      const fuelStdSnap = await getDoc(doc(db, 'settings', 'fuel_consumption_standards'));
      if (fuelStdSnap.exists()) {
        const data = fuelStdSnap.data();
        safeWriteLocalStorage('bkwa_fuel_consumption_standards_v1', JSON.stringify(data));
      }
    } catch (e) {
      console.warn('Gagal menarik settings/fuel_consumption_standards:', e);
    }

    try {
      const printLogoSnap = await getDoc(doc(db, 'settings', 'print_logo_config'));
      if (printLogoSnap.exists()) {
        const data = printLogoSnap.data();
        safeWriteLocalStorage('bkwa_print_logo_config_v1', JSON.stringify(data));
        window.dispatchEvent(new CustomEvent('bkwa-print-logo-updated'));
      }
    } catch (e) {
      console.warn('Gagal menarik settings/print_logo_config:', e);
    }

    await syncBreakdownCounterFromCloud();

    updateStatus({
      connected: true,
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
      isSyncing: false,
      error: null,
      lastSyncTime: new Date().toLocaleTimeString('id-ID', { hour12: false }),
      totalSyncedItems: totalCount,
    });

    window.dispatchEvent(new CustomEvent('bkwa-firestore-synced', { detail: { action: 'pullAll' } }));

    return {
      success: true,
      message: `Berhasil menarik total ${totalCount} data dari Cloud Firestore ke browser ini!`,
      count: totalCount,
      breakdown,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    updateStatus({ isSyncing: false, connected: false, error: errMsg });
    return {
      success: false,
      message: `Gagal menarik data dari Firestore: ${errMsg}`,
      count: totalCount,
      breakdown,
    };
  }
}

// Tarik cepat khusus Modul 3 Breakdown + flush outbox (tombol Sinkronkan Sekarang di Modul 3)
export async function syncBreakdownsNow(): Promise<{
  success: boolean;
  count: number;
  flushed: number;
  message: string;
}> {
  updateStatus({ isSyncing: true, error: null });
  sanitizeLegacyBreakdownTombstones();
  try {
    const flushRes = await flushSyncOutbox();
    await syncBreakdownCounterFromCloud();
    const snap = await getDocs(collection(db, 'breakdowns'));
    const docsData: any[] = [];
    snap.forEach((d) => docsData.push({ ...d.data(), _firestoreDocId: d.id }));

    const { items: reconciled } = reconcileCollectionSnapshot(
      'breakdowns',
      'bkwa_breakdown_records_v1',
      'breakdowns',
      docsData,
      snap.metadata.fromCache
    );

    const y2 = String(new Date().getFullYear()).slice(-2);
    const maxCloud = getMaxBreakdownSerialFromList(reconciled, y2);
    if (maxCloud > 0) updateCachedCloudBreakdownCounter(y2, maxCloud);

    updateStatus({
      connected: true,
      isOnline: true,
      isSyncing: false,
      error: null,
      lastSyncTime: new Date().toLocaleTimeString('id-ID', { hour12: false }),
    });
    window.dispatchEvent(new CustomEvent('bkwa-firestore-synced', { detail: { collection: 'breakdowns', action: 'syncNow' } }));

    return {
      success: true,
      count: reconciled.length,
      flushed: flushRes.processed,
      message: `Sinkronisasi selesai: ${reconciled.length} data Breakdown aktif di Cloud${flushRes.processed > 0 ? `, ${flushRes.processed} antrean terkirim` : ''}.`,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    updateStatus({ isSyncing: false, connected: false, error: errMsg });
    return {
      success: false,
      count: safeReadJsonArray('bkwa_breakdown_records_v1').length,
      flushed: 0,
      message: `Gagal sinkronisasi Cloud: ${errMsg}`,
    };
  }
}

// Pemulihan paksa khusus Laptop: hapus seluruh tombstone & cache lokal Breakdown, lalu tarik bersih dari Firestore
export async function clearBreakdownTombstonesAndForcePull(): Promise<{
  success: boolean;
  count: number;
  message: string;
}> {
  updateStatus({ isSyncing: true, error: null });
  try {
    // 1. Kosongkan daftar tombstone lokal khusus breakdowns
    const rawTomb = localStorage.getItem(DELETED_TOMBSTONE_KEY);
    if (rawTomb) {
      const map: Record<string, string[]> = JSON.parse(rawTomb);
      delete map['breakdowns'];
      safeWriteLocalStorage(DELETED_TOMBSTONE_KEY, JSON.stringify(map));
    }

    // 2. Kirim outbox yang mungkin belum terkirim lebih dulu
    await flushSyncOutbox();

    // 3. Tarik data asli langsung dari Firestore (abaikan cache breakdown lokal lama kecuali yg masih ada di outbox)
    const snap = await getDocs(collection(db, 'breakdowns'));
    const docsData: any[] = [];
    snap.forEach((d) => docsData.push({ ...d.data(), _firestoreDocId: d.id }));

    const pendingUpserts = getPendingOutboxItems()
      .filter((q) => q.collectionName === 'breakdowns' && q.action === 'UPSERT' && q.payload)
      .map((q) => q.payload);

    const cleanList = deduplicateEntityList('breakdowns', [...docsData, ...pendingUpserts]);
    safeWriteLocalStorage('bkwa_breakdown_records_v1', JSON.stringify(cleanList));

    await syncBreakdownCounterFromCloud();
    const y2 = String(new Date().getFullYear()).slice(-2);
    const maxCloud = getMaxBreakdownSerialFromList(cleanList, y2);
    if (maxCloud > 0) updateCachedCloudBreakdownCounter(y2, maxCloud);

    updateStatus({
      connected: true,
      isOnline: true,
      isSyncing: false,
      error: null,
      lastSyncTime: new Date().toLocaleTimeString('id-ID', { hour12: false }),
    });
    window.dispatchEvent(new CustomEvent('bkwa-firestore-synced', { detail: { collection: 'breakdowns', action: 'forcePull' } }));

    return {
      success: true,
      count: cleanList.length,
      message: `Berhasil memulihkan ${cleanList.length} data Breakdown bersih langsung dari Cloud Firestore!`,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    updateStatus({ isSyncing: false, connected: false, error: errMsg });
    return {
      success: false,
      count: 0,
      message: `Gagal memulihkan data Breakdown dari Cloud: ${errMsg}`,
    };
  }
}

// Cek jumlah data riil yang ada di Cloud Firestore saat ini untuk setiap modul
export async function checkFirestoreDatabaseCounts(): Promise<{
  categories: { module: string; name: string; count: number; collection: string; status: 'ready' | 'empty' }[];
  total: number;
}> {
  const collectionList = [
    { module: 'Modul 1', name: 'Asset Alat Berat & Armada', collection: 'units' },
    { module: 'Modul 2', name: 'Manpower Tim Workshop', collection: 'manpower' },
    { module: 'Modul 3', name: 'Breakdown & Maintenance Order', collection: 'breakdowns' },
    { module: 'Modul 4', name: 'Out Field Fuel (SPBU Luar)', collection: 'out_field_fuel' },
    { module: 'Modul 4', name: 'Distribusi Solar Harian', collection: 'fuel_distributions' },
    { module: 'Modul 4', name: 'Stok Solar Masuk Tangki', collection: 'fuel_stocks' },
    { module: 'Modul 4', name: 'Transfer Tangki Induk ke FT', collection: 'fuel_transfers' },
    { module: 'Modul 4', name: 'Distribusi Pelumas Oli', collection: 'oil_distributions' },
    { module: 'Modul 4', name: 'Stok Pelumas Oli Masuk', collection: 'oil_stocks' },
    { module: 'Modul 4', name: 'Pemakaian Grease Pelumas', collection: 'grease_distributions' },
    { module: 'Modul 4', name: 'Stok Grease Masuk', collection: 'grease_stocks' },
    { module: 'Modul 4', name: 'Daftar Suplier & Distributor FOG', collection: 'suppliers' },
    { module: 'Modul 5', name: 'Pemeriksaan P2H Harian Unit', collection: 'p2h_records' },
    { module: 'Modul 6', name: 'Inventory Master Spare Part', collection: 'spare_parts' },
    { module: 'Modul 6', name: 'Purchase Request (PR)', collection: 'purchase_requests' },
    { module: 'Modul 6', name: 'Monitoring Supply Part & Jasa', collection: 'part_supply_trackings' },
    { module: 'Modul 6', name: 'SPB Non-Unit Workshop', collection: 'non_unit_purchase_requests' },
    { module: 'Modul 7', name: 'Registrasi Master Tyre (Ban)', collection: 'tyre_records' },
    { module: 'Modul 7', name: 'Check Pressure Tyre', collection: 'tyre_pressure_checks' },
    { module: 'Modul 8', name: 'Master Part & Material Katalog', collection: 'master_parts' },
    { module: 'Modul 8', name: 'Paket RPL Service Periodic', collection: 'rpl_packages' },
    { module: 'Sistem', name: 'Akun Pengguna & Hak Akses', collection: 'users' },
  ];

  let total = 0;
  const categories: { module: string; name: string; count: number; collection: string; status: 'ready' | 'empty' }[] = [];

  for (const item of collectionList) {
    try {
      const snap = await getDocs(collection(db, item.collection));
      const count = snap.size;
      total += count;
      categories.push({
        ...item,
        count,
        status: count > 0 ? 'ready' : 'empty'
      });
    } catch (_) {
      categories.push({
        ...item,
        count: 0,
        status: 'empty'
      });
    }
  }

  return { categories, total };
}

// Verifikasi koneksi Cloud Firestore & kirim antrean tertunda tanpa membebani seluruh koleksi saat startup
export async function verifyCloudConnectionAndFlush(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    updateStatus({ isOnline: false, connected: false, error: 'Perangkat sedang offline' });
    return false;
  }
  const ok = await testConnection();
  if (ok) {
    updateStatus({
      connected: true,
      isOnline: true,
      error: null,
      lastSyncTime: new Date().toLocaleTimeString('id-ID', { hour12: false }),
    });
    if (getPendingOutboxItems().length > 0) {
      await flushSyncOutbox();
    }
  } else {
    updateStatus({
      connected: false,
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    });
  }
  return ok;
}

// Pasang Real-Time onSnapshot listener ke Firestore secara bertahap (staggered waves)
// agar tidak memicu kemacetan koneksi 35 target sekaligus saat halaman pertama kali dibuka.
export function setupRealtimeFirestoreListeners(onUpdateCallback?: (collection: string) => void): () => void {
  const unsubscribes: (() => void)[] = [];
  const timers: number[] = [];
  let disposed = false;

  const attachListener = (collectionName: string, localStorageKey: string, entityType: string) => {
    if (disposed) return;
    try {
      const colRef = collection(db, collectionName);
      const unsub = onSnapshot(
        colRef,
        (snapshot) => {
          try {
            const docsData: any[] = [];
            snapshot.forEach((docSnap) => {
              docsData.push({ ...docSnap.data(), _firestoreDocId: docSnap.id });
            });

            if (!snapshot.metadata.fromCache) {
              updateStatus({
                connected: true,
                isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
                error: null,
                lastSyncTime: new Date().toLocaleTimeString('id-ID', { hour12: false }),
              });
            }

            const { items: reconciled, changed, skipped } = reconcileCollectionSnapshot(
              collectionName,
              localStorageKey,
              entityType,
              docsData,
              snapshot.metadata.fromCache
            );

            if (!skipped) {
              if (collectionName === 'breakdowns') {
                const y2 = String(new Date().getFullYear()).slice(-2);
                const maxCloud = getMaxBreakdownSerialFromList(reconciled, y2);
                if (maxCloud > 0) updateCachedCloudBreakdownCounter(y2, maxCloud);
              }

              updateStatus({
                connected: true,
                isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
                error: null,
                lastSyncTime: new Date().toLocaleTimeString('id-ID', { hour12: false }),
                totalSyncedItems: reconciled.length,
              });

              if (changed) {
                if (onUpdateCallback) {
                  onUpdateCallback(collectionName);
                }
                window.dispatchEvent(new CustomEvent('bkwa-firestore-synced', { detail: { collection: collectionName } }));
              }
            }
          } catch (snapshotProcessErr) {
            console.warn(`Error memproses snapshot [${collectionName}]:`, snapshotProcessErr);
          }
        },
        (error) => {
          console.warn(`Firestore listener notice pada [${collectionName}]:`, error);
          if (error.code === 'unavailable') {
            updateStatus({ connected: false, error: error.message });
          } else if (error.code === 'permission-denied') {
            updateStatus({ error: `Akses koleksi [${collectionName}] ditolak oleh Firestore Rules` });
            try {
              handleFirestoreError(error, OperationType.LIST, collectionName);
            } catch (_) {}
          }
        }
      );
      unsubscribes.push(unsub);
    } catch (e) {
      console.warn(`Gagal subscribe koleksi ${collectionName}:`, e);
    }
  };

  const attachSettingsListeners = () => {
    if (disposed) return;
    try {
      const holidayUnsub = onSnapshot(
        doc(db, 'settings', 'national_holidays_config'),
        (docSnap) => {
          if (docSnap.exists()) {
            safeWriteLocalStorage('bkwa_holiday_calendar_v1', JSON.stringify(docSnap.data()));
            if (onUpdateCallback) onUpdateCallback('settings');
            window.dispatchEvent(new CustomEvent('bkwa-firestore-synced', { detail: { collection: 'settings' } }));
          }
        },
        (err) => {
          console.warn('Firestore listener notice pada [settings/national_holidays_config]:', err);
        }
      );
      unsubscribes.push(holidayUnsub);
    } catch (e) {
      console.warn('Gagal subscribe settings/national_holidays_config:', e);
    }

    try {
      const counterUnsub = onSnapshot(
        doc(db, 'settings', 'breakdown_counter'),
        (docSnap) => {
          if (docSnap.exists()) {
            safeWriteLocalStorage(CLOUD_BREAKDOWN_COUNTER_KEY, JSON.stringify(docSnap.data()));
          }
        },
        (err) => {
          console.warn('Firestore listener notice pada [settings/breakdown_counter]:', err);
        }
      );
      unsubscribes.push(counterUnsub);
    } catch (e) {
      console.warn('Gagal subscribe settings/breakdown_counter:', e);
    }

    try {
      const fuelStdUnsub = onSnapshot(
        doc(db, 'settings', 'fuel_consumption_standards'),
        (docSnap) => {
          if (docSnap.exists()) {
            safeWriteLocalStorage('bkwa_fuel_consumption_standards_v1', JSON.stringify(docSnap.data()));
            if (onUpdateCallback) onUpdateCallback('settings');
            window.dispatchEvent(new CustomEvent('bkwa-fuel-standards-updated'));
            window.dispatchEvent(new CustomEvent('bkwa-firestore-synced', { detail: { collection: 'settings' } }));
          }
        },
        (err) => {
          console.warn('Firestore listener notice pada [settings/fuel_consumption_standards]:', err);
        }
      );
      unsubscribes.push(fuelStdUnsub);
    } catch (e) {
      console.warn('Gagal subscribe settings/fuel_consumption_standards:', e);
    }

    try {
      const printLogoUnsub = onSnapshot(
        doc(db, 'settings', 'print_logo_config'),
        (docSnap) => {
          if (docSnap.exists()) {
            safeWriteLocalStorage('bkwa_print_logo_config_v1', JSON.stringify(docSnap.data()));
            window.dispatchEvent(new CustomEvent('bkwa-print-logo-updated'));
            if (onUpdateCallback) onUpdateCallback('settings');
          }
        },
        (err) => {
          console.warn('Firestore listener notice pada [settings/print_logo_config]:', err);
        }
      );
      unsubscribes.push(printLogoUnsub);
    } catch (e) {
      console.warn('Gagal subscribe settings/print_logo_config:', e);
    }
  };

  const scheduleWave = (delayMs: number, fn: () => void) => {
    if (delayMs === 0) {
      fn();
      return;
    }
    const id = window.setTimeout(() => {
      if (!disposed) fn();
    }, delayMs);
    timers.push(id);
  };

  // Gelombang 1 (0ms): Data inti login, aset, manpower, breakdown & pengaturan
  scheduleWave(0, () => {
    attachListener('users', 'bkwa_users_list_v4', 'users');
    attachListener('units', 'bkwa_asset_units_v2', 'units');
    attachListener('manpower', 'bkwa_manpower_list_v1', 'manpower');
    attachListener('breakdowns', 'bkwa_breakdown_records_v1', 'breakdowns');
    attachSettingsListeners();
  });

  // Gelombang 2 (300ms): Catatan harian, mekanik, P2H, master part & RPL
  scheduleWave(300, () => {
    attachListener('daily_manpower_logs', 'bkwa_daily_manpower_logs_v1', 'daily_manpower_logs');
    attachListener('mechanic_work_logs', 'bkwa_mechanic_work_logs_v1', 'mechanic_work_logs');
    attachListener('p2h_records', 'bkwa_p2h_records_v1', 'p2h_records');
    attachListener('master_parts', 'bkwa_master_parts_v1', 'master_parts');
    attachListener('rpl_packages', 'bkwa_rpl_packages_v1', 'rpl_packages');
  });

  // Gelombang 3A (700ms): Modul 4 FOG (bagian 1)
  scheduleWave(700, () => {
    attachListener('out_field_fuel', 'bkwa_inventory_out_field_fuel_v1', 'out_field_fuel');
    attachListener('fuel_distributions', 'bkwa_inventory_fuel_dist_v2', 'fuel_distributions');
    attachListener('oil_distributions', 'bkwa_inventory_oil_dist_v2', 'oil_distributions');
    attachListener('fuel_stocks', 'bkwa_inventory_fuel_stock_v2', 'fuel_stocks');
    attachListener('oil_stocks', 'bkwa_inventory_oil_stock_v2', 'oil_stocks');
    attachListener('fuel_transfers', 'bkwa_inventory_fuel_transfer_v2', 'fuel_transfers');
  });

  // Gelombang 3B (1100ms): Modul 4 FOG (bagian 2)
  scheduleWave(1100, () => {
    attachListener('suppliers', 'bkwa_inventory_suppliers_v2', 'suppliers');
    attachListener('grease_stocks', 'bkwa_inventory_grease_stocks_v1', 'grease_stocks');
    attachListener('grease_distributions', 'bkwa_inventory_grease_dist_v1', 'grease_distributions');
    attachListener('fog_fuel_distributions', 'bkwa_fog_distribution_v1', 'fog_fuel_distributions');
    attachListener('fog_stock_inputs', 'bkwa_fog_stock_inputs_v1', 'fog_stock_inputs');
    attachListener('fog_oil_distributions', 'bkwa_fog_oil_distribution_v1', 'fog_oil_distributions');
  });

  // Gelombang 4A (1500ms): Modul 6 Spare Parts & PR
  scheduleWave(1500, () => {
    attachListener('spare_parts', 'bkwa_spare_parts_v1', 'spare_parts');
    attachListener('spare_part_transactions', 'bkwa_sp_transactions_v1', 'spare_part_transactions');
    attachListener('purchase_requests', 'bkwa_purchase_requests_v1', 'purchase_requests');
    attachListener('part_supply_trackings', 'bkwa_part_supply_trackings_v1', 'part_supply_trackings');
    attachListener('non_unit_purchase_requests', 'bkwa_non_unit_purchase_requests_v1', 'non_unit_purchase_requests');
  });

  // Gelombang 4B (1900ms): Modul 7 Tyre & Log Aktivitas
  scheduleWave(1900, () => {
    attachListener('tyre_records', 'bkwa_tyre_registrations_v1', 'tyre_records');
    attachListener('tyre_installs', 'bkwa_tyre_installs_v1', 'tyre_installs');
    attachListener('tyre_removes', 'bkwa_tyre_removes_v1', 'tyre_removes');
    attachListener('tyre_pressure_checks', 'bkwa_tyre_pressure_checks_v1', 'tyre_pressure_checks');
    attachListener('activity_logs', 'bkwa_activity_logs_v2', 'activity_logs');
  });

  return () => {
    disposed = true;
    timers.forEach((id) => window.clearTimeout(id));
    unsubscribes.forEach((unsub) => unsub());
  };
}

// Lifecycle otomatis: pantau event online/offline, fokus tab (visibilitychange), & retry antrean outbox jika ada
export function startAutoSyncLifecycle(onSynced?: () => void): () => void {
  const handleOnline = async () => {
    updateStatus({ isOnline: true });
    await verifyCloudConnectionAndFlush();
    await syncBreakdownsNow();
    if (onSynced) onSynced();
  };

  const handleOffline = () => {
    updateStatus({ isOnline: false, connected: false, error: 'Perangkat sedang offline' });
  };

  const handleVisibilityChange = async () => {
    if (document.visibilityState === 'visible' && navigator.onLine && getPendingOutboxItems().length > 0) {
      await flushSyncOutbox();
      if (onSynced) onSynced();
    }
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  // Interval ringan 20 detik HANYA mengirim jika ada item tertunda di outbox
  const retryInterval = window.setInterval(async () => {
    if (navigator.onLine && getPendingOutboxItems().length > 0) {
      await flushSyncOutbox();
      if (onSynced) onSynced();
    }
  }, 20000);

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.clearInterval(retryInterval);
  };
}
