import React, { useState } from 'react';
import { UserAccount } from '../types';
import { BkwaLogo } from './BkwaLogo';
import { getAllUsers, setCurrentUser } from '../utils/storage';
import crusherBg from '../assets/images/quarry_crusher_bg_1789456202821.jpg';
import { 
  KeyRound, 
  Mail, 
  AlertCircle, 
  ArrowRight
} from 'lucide-react';

interface LoginModalProps {
  onLoginSuccess: (user: UserAccount) => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({ onLoginSuccess }) => {
  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanInput = emailOrUsername.trim().toLowerCase();
    const cleanPassword = password.trim();

    if (!cleanInput || !cleanPassword) {
      setError('Silakan masukkan Username / No WA dan Kata Sandi / NIK Anda.');
      return;
    }

    const users = getAllUsers();

    // Helper normalisasi nomor telepon Indonesia (08xxx / 628xxx / +628xxx / 8xxx)
    const normalizePhone = (num: string): string => {
      let digits = (num || '').replace(/[^0-9]/g, '');
      if (digits.startsWith('62')) {
        digits = '0' + digits.slice(2);
      } else if (digits.length >= 9 && digits.startsWith('8')) {
        digits = '0' + digits;
      }
      return digits;
    };

    const inputPhone = normalizePhone(cleanInput);

    // 1. Cek Developer Account (Username "Admin BKWA", Password "Etika09")
    const isDevUserMatch =
      cleanInput === 'admin bkwa' ||
      cleanInput === 'adminbkwa' ||
      cleanInput === 'adminbkwa09' ||
      cleanInput === 'developer' ||
      cleanInput === 'developer@bkwa.co.id' ||
      cleanInput === 'bkwa.maintenance2026@gmail.com';
    const isDevPassMatch = cleanPassword === 'Etika09' || cleanPassword === 'bkwa09';

    if (isDevUserMatch && isDevPassMatch) {
      const devUser = users.find((u) => u.accountTier === 'DEVELOPER' || u.username === 'Admin BKWA') || users[0];
      devUser.lastLogin = new Date().toISOString();
      setCurrentUser(devUser);
      onLoginSuccess(devUser);
      return;
    }

    // 2. Cek Akun Pengguna: Username menggunakan No HP dan Password dibuat oleh Admin
    const matched = users.find((u) => {
      const userMatch = u.username && u.username.toLowerCase().trim() === cleanInput;
      const emailMatch = u.email && u.email.toLowerCase().trim() === cleanInput;
      const nameMatch = u.fullName && u.fullName.toLowerCase().trim() === cleanInput;

      // Pencocokan No HP yang sangat fleksibel (+62, 08, tanpa strip/spasi)
      const uPhoneNormalized = normalizePhone(u.phone || '');
      const uUserNormalized = normalizePhone(u.username || '');
      const phoneMatch = inputPhone.length >= 8 && (
        uPhoneNormalized === inputPhone ||
        uUserNormalized === inputPhone
      );

      const isIdentityMatched = Boolean(userMatch || emailMatch || nameMatch || phoneMatch);
      if (!isIdentityMatched) return false;

      // Verifikasi Password: Dibuat oleh Admin
      const savedPass = (u.password || '').trim();
      const isPasswordMatch = 
        savedPass === cleanPassword || 
        savedPass.toLowerCase() === cleanPassword.toLowerCase() ||
        (cleanPassword === 'user123' && !savedPass) ||
        (cleanPassword === 'admin123' && !savedPass);

      return isPasswordMatch;
    });

    if (!matched) {
      setError('Username / No HP atau Kata Sandi tidak sesuai. Hubungi Admin / Developer untuk mengecek akun atau membuatkan kata sandi Anda di menu Hak Akses.');
      return;
    }

    if (matched.status === 'NONAKTIF') {
      setError('Akun Anda dinonaktifkan. Silakan hubungi Developer.');
      return;
    }

    matched.lastLogin = new Date().toISOString();
    setCurrentUser(matched);
    onLoginSuccess(matched);
  };

  return (
    <div className="min-h-screen min-h-dvh w-full flex items-center justify-center p-3 sm:p-4 pt-safe pb-safe relative overflow-hidden">
      {/* Background Crusher Quarry Batu Pecah PT BKWA */}
      <div 
        className="absolute inset-0 bg-cover bg-center bg-no-repeat transform scale-105 filter blur-[2px] transition-transform duration-1000"
        style={{
          backgroundImage: `url(${crusherBg})`,
        }}
      />
      {/* Ambient Overlay to Ensure High Contrast */}
      <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/85 to-stone-900/80" />
      <div className="absolute inset-0 bg-stone-950/40 backdrop-blur-[1px]" />

      {/* Main Login Card */}
      <div className="relative z-10 w-full max-w-lg bg-white/95 dark:bg-stone-900/95 border border-stone-200 dark:border-stone-700/90 rounded-3xl shadow-2xl shadow-stone-950/95 overflow-hidden backdrop-blur-xl my-4">
        {/* Dominant Company Logo Section */}
        <div className="pt-8 pb-6 px-6 flex flex-col items-center text-center border-b border-stone-200 dark:border-stone-800/80 bg-stone-50/90 dark:bg-stone-900/80">
          <div className="relative mb-3 group">
            <div className="absolute -inset-2 bg-gradient-to-r from-amber-600/30 via-amber-500/20 to-amber-700/30 rounded-3xl blur-md opacity-80" />
            <BkwaLogo size="dominant" variant="card" className="relative shadow-2xl" />
          </div>

          <div>
            <h1 className="text-xl sm:text-2xl font-black text-stone-900 dark:text-stone-100 font-mono tracking-wide mt-1">
              PT BATU KALI WELANG AMPUH
            </h1>
            <p className="text-xs text-stone-600 dark:text-stone-400 mt-1 max-w-sm mx-auto font-medium">
              Maintenance Fleet, Manpower, Inventory & P2H Alat Berat Quarry Purwosari
            </p>
          </div>
        </div>

        {/* Clean Form Section */}
        <div className="p-6 sm:p-8">
          {/* Error Notification */}
          {error && (
            <div className="mb-5 flex items-center gap-2.5 p-3.5 bg-red-50 dark:bg-red-950/70 border border-red-300 dark:border-red-800 rounded-xl text-xs text-red-700 dark:text-red-200">
              <AlertCircle className="w-4 h-4 text-red-500 dark:text-red-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Username / No. HP</span>
                </span>
                <span className="text-[10px] text-stone-500 dark:text-stone-400 font-normal">Gunakan No. WhatsApp atau Username</span>
              </label>
              <input
                id="input-login-email"
                type="text"
                required
                autoComplete="username"
                value={emailOrUsername}
                onChange={(e) => setEmailOrUsername(e.target.value)}
                placeholder="misal: 08123456789 atau username"
                className="w-full bg-stone-100 dark:bg-stone-800/90 border border-stone-300 dark:border-stone-700 rounded-xl px-3.5 py-2.5 text-sm text-stone-900 dark:text-stone-100 placeholder-stone-400 dark:placeholder-stone-500 focus:outline-none focus:ring-2 focus:ring-amber-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Kata Sandi</span>
                </span>
                <span className="text-[10px] text-stone-500 dark:text-stone-400 font-normal">Dibuatkan oleh Admin</span>
              </label>
              <input
                id="input-login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi dari Admin"
                className="w-full bg-stone-100 dark:bg-stone-800/90 border border-stone-300 dark:border-stone-700 rounded-xl px-3.5 py-2.5 text-sm text-stone-900 dark:text-stone-100 placeholder-stone-400 dark:placeholder-stone-500 focus:outline-none focus:ring-2 focus:ring-amber-500 font-mono"
              />
            </div>

            <button
              id="btn-submit-login"
              type="submit"
              className="w-full mt-3 flex items-center justify-center gap-2 py-3.5 rounded-xl text-sm font-bold text-stone-950 bg-amber-500 hover:bg-amber-400 transition shadow-lg shadow-amber-500/25 active:scale-[0.99]"
            >
              <span>Masuk Aplikasi</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Clean Footer Bar */}
        <div className="px-6 py-3.5 bg-stone-100 dark:bg-stone-950/85 border-t border-stone-200 dark:border-stone-800/80 text-center text-[10px] text-stone-600 dark:text-stone-400 flex items-center justify-center gap-2 font-mono">
          <span>PT Batu Kali Welang Ampuh</span>
          <span>•</span>
          <span className="text-amber-600 dark:text-amber-500 font-semibold">Crusher & Quarry Fleet System</span>
        </div>
      </div>
    </div>
  );
};

