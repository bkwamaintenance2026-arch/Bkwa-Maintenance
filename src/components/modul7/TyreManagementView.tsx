import React, { useState, useEffect } from 'react';
import {
  AssetUnit,
  HeavyEquipment,
  ManpowerData,
  TyrePressureCheckRecord,
  UserAccount,
} from '../../types';
import {
  getAllTyrePressureChecks,
  addOrUpdateTyrePressureCheck,
  deleteTyrePressureCheck,
  isDeveloper,
  canUserInsertModule,
  canUserEditModule,
  canUserDeleteModule,
} from '../../utils/storage';
import { TyreCheckPressureSubView } from './TyreCheckPressureSubView';
import {
  Gauge,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';

interface TyreManagementViewProps {
  units: (AssetUnit | HeavyEquipment)[];
  manpowerList?: ManpowerData[];
  currentUser: UserAccount;
  onBackToMainMenu?: () => void;
}

export const TyreManagementView: React.FC<TyreManagementViewProps> = ({
  units,
  currentUser,
  onBackToMainMenu,
}) => {
  const isDev = isDeveloper(currentUser);
  const canInsert = isDev || canUserInsertModule(currentUser, 7);
  const canEdit = isDev || canUserEditModule(currentUser, 7);
  const canDelete = isDev || canUserDeleteModule(currentUser, 7);

  const [pressureChecks, setPressureChecks] = useState<TyrePressureCheckRecord[]>([]);
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const refreshAllData = () => {
    setPressureChecks(getAllTyrePressureChecks());
  };

  useEffect(() => {
    refreshAllData();
    const handleSync = (e: Event) => {
      const custom = e as CustomEvent<{ collection?: string; action?: string }>;
      if (
        !custom.detail?.collection ||
        custom.detail.collection === 'tyre_pressure_checks' ||
        custom.detail.action === 'pullAll'
      ) {
        refreshAllData();
      }
    };
    window.addEventListener('bkwa-firestore-synced', handleSync);
    return () => window.removeEventListener('bkwa-firestore-synced', handleSync);
  }, []);

  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  const handleSavePressureCheck = (
    data: Omit<TyrePressureCheckRecord, 'id' | 'createdAt' | 'updatedAt'>,
    idToEdit?: string
  ) => {
    const allowed = idToEdit ? canEdit : canInsert;
    if (!allowed) {
      const msg = idToEdit
        ? 'Akses ditolak: Anda tidak memiliki izin Edit data pada Modul 7.'
        : 'Akses ditolak: Anda tidak memiliki izin Tambah data (Insert) pada Modul 7.';
      setToastMessage({ type: 'error', text: msg });
      return { success: false, message: msg };
    }
    const res = addOrUpdateTyrePressureCheck(data, idToEdit);
    if (res.success) {
      refreshAllData();
      setToastMessage({ type: 'success', text: res.message });
    } else {
      setToastMessage({ type: 'error', text: res.message });
    }
    return res;
  };

  const handleDeletePressureCheck = (id: string) => {
    if (!canDelete) {
      const msg = 'Akses ditolak: Anda tidak memiliki izin Delete data pada Modul 7.';
      setToastMessage({ type: 'error', text: msg });
      return { success: false, message: msg };
    }
    const res = deleteTyrePressureCheck(id);
    if (res.success) {
      refreshAllData();
      setToastMessage({ type: 'success', text: res.message });
    } else {
      setToastMessage({ type: 'error', text: res.message });
    }
    return res;
  };

  return (
    <div className="space-y-5">
      {/* Top Bar Navigation */}
      <div className="flex items-center justify-between gap-4">
        {onBackToMainMenu ? (
          <button
            type="button"
            onClick={onBackToMainMenu}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-stone-300 hover:text-stone-100 border border-stone-800 text-xs font-semibold transition whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-emerald-400" />
            <span>Kembali ke Menu Utama</span>
          </button>
        ) : (
          <div />
        )}

        <div className="text-xs text-stone-400 whitespace-nowrap">
          Modul 7 · Tyre Management
        </div>
      </div>

      {/* Tab Bar (Reset: Mulai dari Tab 1 Check Pressure) */}
      <div className="bg-stone-900 border border-stone-800 rounded-xl p-1.5 flex items-center gap-1.5">
        <button
          type="button"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold whitespace-nowrap shrink-0"
        >
          <Gauge className="w-4 h-4" />
          <span>1. Check Pressure</span>
        </button>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`p-3.5 rounded-lg border flex items-center gap-2 text-xs ${
            toastMessage.type === 'success'
              ? 'bg-emerald-950/80 border-emerald-500/60 text-emerald-200'
              : 'bg-rose-950/80 border-rose-500/60 text-rose-200'
          }`}
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Tab 1 Content: Check Pressure */}
      <TyreCheckPressureSubView
        units={units}
        pressureChecks={pressureChecks}
        currentUser={currentUser}
        onSavePressureCheck={handleSavePressureCheck}
        onDeletePressureCheck={handleDeletePressureCheck}
      />
    </div>
  );
};
