import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { GraduationCap, Lock, User, Eye, EyeOff, Download, ArrowRight } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const { isInstallable, installApp } = usePWAInstall();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    try {
      setLoading(true);
      const ok = await login(username.trim(), password);
      if (ok) {
        navigate('/', { replace: true });
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col px-5 sm:px-6 relative overflow-y-auto z-20">
      <div className="flex flex-col items-center justify-center min-h-full max-w-[400px] mx-auto w-full py-10 md:py-16">
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-[#FEC204]/10 border border-[#FEC204]/30 flex items-center justify-center mb-5 shadow-[0_12px_40px_rgba(254,194,4,0.12)]">
            <GraduationCap className="text-[#FEC204] w-8 h-8 md:w-10 md:h-10" strokeWidth={2} />
          </div>

          <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
            Wissen Edu
          </h1>
          <p className="text-[11px] uppercase font-bold tracking-[0.22em] text-[#FEC204] mt-1.5 text-center">
            O&apos;quv Markazi Tizimi
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="w-full flex flex-col gap-4 bg-[#141417]/95 backdrop-blur-xl border border-white/[0.08] rounded-2xl p-6 md:p-7 shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
        >
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-white/45 mb-2">
              Foydalanuvchi nomi
            </label>
            <div className="relative">
              <div className="absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none">
                <User size={17} className="text-white/40" />
              </div>
              <input
                type="text"
                autoFocus
                autoComplete="username"
                placeholder="Loginni kiriting"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-black/40 border border-white/10 rounded-xl h-12 pl-10 pr-4 outline-none focus:border-[#FEC204]/70 focus:bg-black/60 transition-all font-medium text-sm text-white placeholder:text-white/30"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-white/45 mb-2">
              Parol
            </label>
            <div className="relative">
              <div className="absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none">
                <Lock size={17} className="text-white/40" />
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Parolni kiriting"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-black/40 border border-white/10 rounded-xl h-12 pl-10 pr-11 outline-none focus:border-[#FEC204]/70 focus:bg-black/60 transition-all font-medium text-sm text-white placeholder:text-white/30"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Parolni yashirish" : "Parolni ko'rsatish"}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-white/40 hover:text-white transition-colors"
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !username.trim() || !password}
            className="h-12 w-full rounded-xl bg-[#FEC204] hover:bg-[#eab308] active:scale-[0.99] text-[#09090b] font-bold text-sm flex items-center justify-center gap-2 mt-2 transition-all shadow-[0_8px_24px_rgba(254,194,4,0.2)] disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap"
          >
            <span>{loading ? 'Kirilmoqda...' : 'Tizimga kirish'}</span>
            {!loading && <ArrowRight size={16} strokeWidth={2.5} />}
          </button>
        </form>

        {isInstallable && (
          <button
            type="button"
            onClick={installApp}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-semibold text-white/75 hover:text-white transition-colors whitespace-nowrap"
          >
            <Download size={14} className="text-[#FEC204]" />
            <span>Ilovani qurilmaga o&apos;rnatish</span>
          </button>
        )}
      </div>
    </div>
  );
}
