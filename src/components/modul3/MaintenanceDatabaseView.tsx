import React, { useState, useEffect } from 'react';
import { 
  AssetUnit, 
  BreakdownRecord, 
  BreakdownPartJasaItem, 
  BreakdownProgressOption, 
  BreakdownStatusUnitOption, 
  BreakdownComponentOption,
  ManpowerData, 
  UserAccount,
  P2HRecord
} from '../../types';
import { InputBreakdownSubView } from './InputBreakdownSubView';
import { DashboardMaintenanceSubView } from './DashboardMaintenanceSubView';
import { DetailBreakdownHistorySubView } from './DetailBreakdownHistorySubView';
import { ActiveBreakdownMonitoringSubView } from './ActiveBreakdownMonitoringSubView';
import { HmKmMonitoringSubView } from './HmKmMonitoringSubView';
import { Wrench, BarChart3, ArrowLeft, History, Clock, Gauge, Cloud, CloudOff, RefreshCw } from 'lucide-react';
import { getSyncStatus, subscribeSyncStatus, syncBreakdownsNow, SyncStatus } from '../../services/firestoreSync';

interface MaintenanceDatabaseViewProps {
  units: AssetUnit[];
  manpowerList: ManpowerData[];
  breakdowns: BreakdownRecord[];
  p2hRecords: P2HRecord[];
  currentUser: UserAccount;
  onSaveBreakdown: (
    data: Omit<BreakdownRecord, 'id' | 'noNotifikasi' | 'createdAt' | 'updatedAt' | 'riwayatUpdate'>
  ) => { success: boolean; message: string; record?: BreakdownRecord };
  onUpdateActivity: (
    id: string,
    updateData: {
      startJob?: string;
      jamStart?: string;
      jamFinish?: string;
      endDate?: string;
      detailKerusakan?: string;
      progress?: BreakdownProgressOption | string;
      statusUnit?: BreakdownStatusUnitOption | string;
      pic1?: string;
      pic2?: string;
      pic3?: string;
      remark?: string;
      partsJasa?: BreakdownPartJasaItem[];
      component?: BreakdownComponentOption | string;
      plannedExecutionDate?: string;
    }
  ) => { success: boolean; message: string; record?: BreakdownRecord };
  onUpdateHistoryEntry?: (
    breakdownId: string,
    entryIdOrCreatedAt: string,
    updatedEntry: Partial<import('../../types').BreakdownUpdateEntry> & {
      component?: BreakdownComponentOption | string;
    }
  ) => { success: boolean; message: string; record?: BreakdownRecord };
  onDeleteBreakdown: (id: string) => { success: boolean; message: string };
  onBackToMainMenu?: () => void;
  onNavigateToP2H?: () => void;
}

export const MaintenanceDatabaseView: React.FC<MaintenanceDatabaseViewProps> = ({
  units,
  manpowerList,
  breakdowns,
  p2hRecords,
  currentUser,
  onSaveBreakdown,
  onUpdateActivity,
  onUpdateHistoryEntry,
  onDeleteBreakdown,
  onBackToMainMenu,
  onNavigateToP2H,
}) => {
  // 5 Menu Utama Sederhana Sesuai Permintaan User:
  // 1 = Input BD
  // 2 = Dashboard Maintenance (Terpadu: Monitoring & Update Bertingkat + Print Preview)
  // 3 = History Breakdown (Detail Breakdown & History Part)
  // 4 = Pareto Analisis PA & MTBF
  // 5 = HM/KM Monitoring (Matriks Tanggal 1-31 dari Distribusi Fuel Modul 4)
  const [activeSubModule, setActiveSubModule] = useState<1 | 2 | 3 | 4 | 5>(2);

  // Target record ID yang dipilih dari Input BD / History untuk dibuka & diexpand langsung di Dashboard Maintenance
  const [selectedBreakdownIdForUpdate, setSelectedBreakdownIdForUpdate] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => getSyncStatus());
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeSyncStatus(setSyncStatus);
    return unsub;
  }, []);

  const handleSyncBreakdownsNow = async () => {
    if (isManualSyncing) return;
    setIsManualSyncing(true);
    setSyncNotice(null);
    const res = await syncBreakdownsNow();
    setIsManualSyncing(false);
    setSyncNotice(res.message);
    window.setTimeout(() => setSyncNotice(null), 4000);
  };

  // Hitung unit aktif breakdown (BD Existing: belum READY dan bukan PLANNING)
  const activeBreakdownCount = React.useMemo(() => {
    return breakdowns.filter((b) => {
      const updates = b.riwayatUpdate;
      let effectiveStatus = (b.statusUnit || 'BREAKDOWN').toUpperCase().trim();
      if (updates && updates.length > 0) {
        const sorted = [...updates].sort((x, y) => (y.createdAt || '').localeCompare(x.createdAt || ''));
        if (sorted[0]?.statusUnit) {
          effectiveStatus = sorted[0].statusUnit.toUpperCase().trim();
        }
      }
      return effectiveStatus !== 'READY' && effectiveStatus !== 'PLANNING';
    }).length;
  }, [breakdowns]);

  const handleNavigateToUpdate = (record: BreakdownRecord) => {
    setSelectedBreakdownIdForUpdate(record.id);
    setActiveSubModule(2);
  };

  return (
    <div className="space-y-6">
      {/* Top Back to Main Menu & Real-Time Cloud Sync Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {onBackToMainMenu ? (
          <button
            id="btn-back-to-menu-modul3"
            type="button"
            onClick={onBackToMainMenu}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-900 border border-stone-800 text-amber-400 hover:text-amber-300 text-xs font-mono font-bold transition shadow whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Menu Utama</span>
          </button>
        ) : (
          <span className="text-[11px] font-mono text-stone-500">
            Modul 3: Database &amp; Dashboard Maintenance
          </span>
        )}

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="flex items-center gap-2 text-stone-400">
            {!syncStatus.isOnline ? (
              <CloudOff className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            ) : syncStatus.isSyncing || isManualSyncing ? (
              <RefreshCw className="w-3.5 h-3.5 text-sky-400 animate-spin shrink-0" />
            ) : (
              <Cloud className={`w-3.5 h-3.5 shrink-0 ${syncStatus.connected ? 'text-emerald-400' : 'text-amber-400'}`} />
            )}
            <span
              className={`font-semibold whitespace-nowrap ${
                !syncStatus.isOnline
                  ? 'text-rose-300'
                  : syncStatus.pendingOutboxCount > 0
                  ? 'text-amber-300'
                  : syncStatus.connected
                  ? 'text-emerald-300'
                  : 'text-amber-300'
              }`}
            >
              {!syncStatus.isOnline
                ? 'Perangkat Offline'
                : syncStatus.isSyncing || isManualSyncing
                ? 'Menyinkronkan Cloud...'
                : syncStatus.pendingOutboxCount > 0
                ? `Antrean Kirim (${syncStatus.pendingOutboxCount})`
                : syncStatus.connected
                ? 'Cloud Live'
                : 'Menunggu Cloud'}
            </span>
            <span aria-hidden="true" className="text-stone-600">·</span>
            <span className="font-mono tabular-nums text-[11px] text-stone-400 whitespace-nowrap">
              {breakdowns.length} MO
            </span>
            {syncStatus.lastSyncTime && (
              <>
                <span aria-hidden="true" className="text-stone-600 hidden sm:inline">·</span>
                <span className="font-mono tabular-nums text-[11px] text-stone-400 hidden sm:inline whitespace-nowrap">
                  Update {syncStatus.lastSyncTime}
                </span>
              </>
            )}
          </div>

          <button
            id="btn-modul3-sync-now"
            type="button"
            onClick={handleSyncBreakdownsNow}
            disabled={isManualSyncing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-200 text-xs font-semibold transition whitespace-nowrap shrink-0 disabled:opacity-50"
            title="Kirim antrean tertunda dan tarik data Breakdown terbaru dari Cloud Firestore"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-sky-400 ${isManualSyncing ? 'animate-spin' : ''}`} />
            <span>Sinkronkan</span>
          </button>
        </div>
      </div>

      {syncNotice && (
        <div className="px-4 py-2.5 rounded-xl bg-stone-900 border border-stone-700 text-xs text-stone-200 flex items-center justify-between">
          <span>{syncNotice}</span>
          <button
            type="button"
            onClick={() => setSyncNotice(null)}
            className="text-stone-400 hover:text-stone-200 text-xs font-semibold ml-3"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Sub Modul Navigation Header */}
      <div className="bg-stone-900/90 border border-stone-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
              MODUL 3
            </span>
            <h1 className="text-lg sm:text-xl font-black text-stone-100 font-mono tracking-wide uppercase">
              DASHBOARD MAINTENANCE
            </h1>
          </div>
          <p className="text-xs text-stone-400 mt-1">
            PT BATU KALI WELANG AMPUH (ETIKA09) • Database Maintenance: Input BD, Monitoring &amp; Update Bertingkat, History Breakdown, Analisis PA &amp; MTBF, dan HM/KM Monitoring.
          </p>
        </div>

        {/* 5 Sub Module Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 bg-stone-950/80 p-1.5 rounded-2xl border border-stone-800 self-start md:self-auto">
          {/* Sub Modul 1: Input BD */}
          <button
            id="tab-submodul-1"
            type="button"
            onClick={() => setActiveSubModule(1)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
              activeSubModule === 1
                ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/20'
                : 'text-stone-400 hover:text-stone-200 hover:bg-stone-800/60'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>1. Input BD</span>
          </button>

          {/* Sub Modul 2: Dashboard Maintenance (Terpadu Monitoring & Update) */}
          <button
            id="tab-submodul-2"
            type="button"
            onClick={() => setActiveSubModule(2)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition relative ${
              activeSubModule === 2
                ? 'bg-amber-500 text-stone-950 shadow-lg shadow-amber-500/20'
                : 'text-stone-400 hover:text-stone-200 hover:bg-stone-800/60'
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-amber-950" />
            <span>2. Dashboard Maintenance</span>
            {activeBreakdownCount > 0 && (
              <span
                className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                  activeSubModule === 2
                    ? 'bg-stone-950 text-amber-300'
                    : 'bg-rose-500/30 text-rose-300 border border-rose-500/50'
                }`}
              >
                {activeBreakdownCount}
              </span>
            )}
          </button>

          {/* Sub Modul 3: History Breakdown */}
          <button
            id="tab-submodul-3"
            type="button"
            onClick={() => setActiveSubModule(3)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
              activeSubModule === 3
                ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/20'
                : 'text-stone-400 hover:text-stone-200 hover:bg-stone-800/60'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>3. History Breakdown</span>
          </button>

          {/* Sub Modul 4: Pareto Analisis PA & MTBF */}
          <button
            id="tab-submodul-4"
            type="button"
            onClick={() => setActiveSubModule(4)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
              activeSubModule === 4
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
                : 'text-stone-400 hover:text-stone-200 hover:bg-stone-800/60'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>4. Pareto Analisis PA &amp; MTBF</span>
          </button>

          {/* Sub Modul 5: HM/KM Monitoring */}
          <button
            id="tab-submodul-5"
            type="button"
            onClick={() => setActiveSubModule(5)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
              activeSubModule === 5
                ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/20'
                : 'text-stone-400 hover:text-stone-200 hover:bg-stone-800/60'
            }`}
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>5. HM/KM Monitoring</span>
          </button>
        </div>
      </div>

      {/* Sub Module Content Display */}
      {activeSubModule === 1 && (
        <InputBreakdownSubView
          units={units}
          manpowerList={manpowerList}
          breakdowns={breakdowns}
          currentUser={currentUser}
          onSaveBreakdown={onSaveBreakdown}
          onNavigateToUpdate={handleNavigateToUpdate}
          onDeleteBreakdown={onDeleteBreakdown}
        />
      )}

      {activeSubModule === 2 && (
        <ActiveBreakdownMonitoringSubView
          units={units}
          breakdowns={breakdowns}
          currentUser={currentUser}
          manpowerList={manpowerList}
          onUpdateActivity={onUpdateActivity}
          onUpdateHistoryEntry={onUpdateHistoryEntry}
          onDeleteBreakdown={onDeleteBreakdown}
          onNavigateToHistory={() => setActiveSubModule(3)}
          initialExpandedId={selectedBreakdownIdForUpdate}
        />
      )}

      {activeSubModule === 3 && (
        <DetailBreakdownHistorySubView
          units={units}
          breakdowns={breakdowns}
          currentUser={currentUser}
          manpowerList={manpowerList}
          onNavigateToUpdate={handleNavigateToUpdate}
          onDeleteBreakdown={onDeleteBreakdown}
        />
      )}

      {activeSubModule === 4 && (
        <DashboardMaintenanceSubView
          breakdowns={breakdowns}
          units={units}
          currentUser={currentUser}
          onBackToMainMenu={onBackToMainMenu}
          onOpenLaporanHarian={() => setActiveSubModule(2)}
        />
      )}

      {activeSubModule === 5 && (
        <HmKmMonitoringSubView
          units={units}
          breakdowns={breakdowns}
          p2hRecords={p2hRecords}
          currentUser={currentUser}
        />
      )}
    </div>
  );
};
