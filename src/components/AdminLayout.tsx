import { useConfirm } from '../contexts/ConfirmContext';
import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  Home,
  BookOpen,
  LogOut,
  FileText,
  Megaphone,
  QrCode,
  X,
  Copy,
  CheckCircle2,
  Database,
  Award,
  UserPlus,
  Globe,
  Send,
  Users,
  CreditCard,
  CalendarCheck,
  GraduationCap,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { QRCodeSVG } from 'qrcode.react';
import AdminAddStudentModal from './AdminAddStudentModal';

export default function AdminLayout() {
  const { confirm } = useConfirm();
  const { logout, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const isStudentsPage = location.pathname.includes('/admin/students');

  let navItems = [
    { to: '.', icon: <Home size={18} strokeWidth={2} />, label: 'Asosiy' },
    { to: 'more', icon: <BookOpen size={18} strokeWidth={2} />, label: 'Boshqa' },
    { to: 'milliy-sertifikat', icon: <Award size={18} strokeWidth={2} />, label: 'Milliy Sertifikat' },
    { to: 'sat', icon: <Globe size={18} strokeWidth={2} />, label: 'SAT Baza' },
    { to: 'tests', icon: <Database size={18} strokeWidth={2} />, label: 'Testlar bazasi' },
    { to: 'exams', icon: <FileText size={18} strokeWidth={2} />, label: 'Imtihonlar' },
    { to: 'homeworks', icon: <GraduationCap size={18} strokeWidth={2} />, label: 'Vazifalar' },
    { to: 'news', icon: <Megaphone size={18} strokeWidth={2} />, label: 'Yangiliklar' },
    { to: 'telegram-bot', icon: <Send size={18} strokeWidth={2} />, label: 'Telegram Bot' },
  ];

  if (user?.role === 'teacher') {
    navItems = navItems.filter((item) =>
      ['.', 'homeworks', 'tests', 'sat', 'milliy-sertifikat', 'exams'].includes(item.to)
    );
  }

  const routeTitles: Record<string, string> = {
    '/admin': 'Boshqaruv paneli',
    '/admin/more': "Qo'shimcha bo'limlar",
    '/admin/milliy-sertifikat': 'Milliy Sertifikat',
    '/admin/sat': 'SAT Baza',
    '/admin/tests': 'Testlar bazasi',
    '/admin/exams': 'Imtihonlar',
    '/admin/homeworks': 'Vazifalar',
    '/admin/news': 'Yangiliklar',
    '/admin/telegram-bot': 'Telegram Bot',
    '/admin/students': "O'quvchilar",
    '/admin/groups': 'Guruhlar',
    '/admin/payments': "To'lovlar",
    '/admin/attendance': 'Davomat',
  };

  const currentSectionTitle =
    routeTitles[location.pathname.replace(/\/$/, '')] || 'Admin Panel';

  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [isAddStudentModalOpen, setIsAddStudentModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopyLink = () => {
    const link = `${window.location.origin}/qoshil`;
    navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleLogout = async () => {
    if (
      await confirm({
        title: 'Diqqat',
        message: 'Rostdan tizimdan chiqmoqchimisiz?',
      })
    ) {
      logout().then(() => navigate('/login', { replace: true }));
    }
  };

  return (
    <div className="flex flex-col md:flex-row h-full w-full bg-transparent">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 bg-[#111114]/95 backdrop-blur-xl shrink-0 border-r border-white/[0.07] px-4 py-5">
        <div className="flex items-center gap-3 px-2 mb-7 mt-1">
          <div className="w-9 h-9 rounded-xl bg-[#FEC204] flex items-center justify-center text-[#09090b] font-black text-[15px] shadow-[0_4px_14px_rgba(254,194,4,0.28)] shrink-0">
            W
          </div>
          <div className="min-w-0">
            <h1 className="text-white text-[18px] font-black tracking-tight leading-none">
              Wissen Edu
            </h1>
            <p className="text-white/40 text-[11px] font-medium mt-1 truncate">
              {user?.role === 'teacher' ? "O'qituvchi kabineti" : 'Admin boshqaruvi'}
            </p>
          </div>
        </div>

        <nav className="flex flex-col gap-1 flex-1 overflow-y-auto custom-scrollbar pr-0.5">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              replace
              end={item.to === '.'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 h-10 rounded-xl text-[13.5px] whitespace-nowrap transition-all duration-150 ${
                  isActive
                    ? 'bg-[#FEC204] text-[#09090b] font-bold shadow-[0_6px_18px_-6px_rgba(254,194,4,0.45)]'
                    : 'text-white/60 font-medium hover:text-white hover:bg-white/[0.05]'
                }`
              }
            >
              <span className="shrink-0">{item.icon}</span>
              <span className="truncate">{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="pt-3 mt-3 border-t border-white/[0.07]">
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-3.5 h-10 rounded-xl text-white/55 hover:text-rose-400 hover:bg-rose-500/10 transition-all text-left w-full text-[13.5px] font-semibold cursor-pointer"
          >
            <LogOut size={18} strokeWidth={2} />
            <span>Chiqish</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-col flex-1 h-full overflow-hidden relative">
        {/* Mobile Top Header */}
        <header className="md:hidden h-14 px-4 flex items-center justify-between shrink-0 border-b border-white/[0.07] bg-[#09090b]/80 backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#FEC204] flex items-center justify-center text-[#09090b] font-black text-[13px] shrink-0">
              W
            </div>
            <div className="min-w-0">
              <h1 className="text-white text-[15px] font-black tracking-tight leading-tight truncate">
                {currentSectionTitle}
              </h1>
              <p className="text-white/40 text-[10px] font-medium truncate">Wissen Edu</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isStudentsPage && (
              <>
                <button
                  onClick={() => setIsAddStudentModalOpen(true)}
                  className="w-9 h-9 rounded-xl bg-[#FEC204]/15 flex items-center justify-center text-[#FEC204] border border-[#FEC204]/25 active:scale-95 transition-all"
                  title="O'quvchi qo'shish"
                >
                  <UserPlus size={17} />
                </button>
                <button
                  onClick={() => setIsInviteModalOpen(true)}
                  className="w-9 h-9 rounded-xl bg-white/[0.06] flex items-center justify-center text-white/80 border border-white/10 active:scale-95 transition-all"
                  title="O'quvchi qabul qilish"
                >
                  <QrCode size={17} />
                </button>
              </>
            )}
            <button
              onClick={handleLogout}
              className="w-9 h-9 rounded-xl bg-white/[0.05] border border-white/[0.08] flex items-center justify-center text-white/70 hover:text-rose-400 active:scale-95 transition-all"
              title="Chiqish"
            >
              <LogOut size={16} />
            </button>
          </div>
        </header>

        {/* Desktop Top Header */}
        <header className="hidden md:flex h-16 px-8 items-center justify-between shrink-0 border-b border-white/[0.06] bg-[#09090b]/60 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-[15px] font-bold text-white/90 truncate">{currentSectionTitle}</span>
            {location.pathname !== '/admin' && (
              <div className="hidden lg:flex items-center gap-1.5 text-[12px] text-white/40 pl-3 border-l border-white/10">
                <button
                  type="button"
                  onClick={() => navigate('/admin/students')}
                  className="px-2.5 py-1 rounded-lg hover:bg-white/[0.06] hover:text-white/80 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Users size={13} /> O'quvchilar
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/admin/attendance')}
                  className="px-2.5 py-1 rounded-lg hover:bg-white/[0.06] hover:text-white/80 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <CalendarCheck size={13} /> Davomat
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/admin/payments')}
                  className="px-2.5 py-1 rounded-lg hover:bg-white/[0.06] hover:text-white/80 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <CreditCard size={13} /> To'lovlar
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isStudentsPage && (
              <div className="flex items-center gap-2 mr-1">
                <button
                  onClick={() => setIsAddStudentModalOpen(true)}
                  className="h-9 px-3.5 rounded-xl bg-[#FEC204] text-[#09090b] font-bold text-[12.5px] inline-flex items-center gap-1.5 hover:brightness-105 active:scale-95 transition-all whitespace-nowrap cursor-pointer"
                >
                  <UserPlus size={15} />
                  <span>O'quvchi qo'shish</span>
                </button>
                <button
                  onClick={() => setIsInviteModalOpen(true)}
                  className="h-9 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/10 text-white/85 border border-white/10 font-semibold text-[12.5px] inline-flex items-center gap-1.5 active:scale-95 transition-all whitespace-nowrap cursor-pointer"
                >
                  <QrCode size={15} className="text-[#FEC204]" />
                  <span>QR orqali qabul</span>
                </button>
              </div>
            )}

            <div className="flex items-center gap-3 pl-3 border-l border-white/[0.08]">
              <div className="flex flex-col items-end">
                <span className="text-[13.5px] font-bold text-white leading-tight whitespace-nowrap">
                  {user?.fullName || 'Administrator'}
                </span>
                <span className="text-[11px] text-white/45 font-medium whitespace-nowrap">
                  {user?.role === 'teacher' ? "O'qituvchi" : 'Boshqaruv'}
                </span>
              </div>
              <div className="w-9 h-9 rounded-xl bg-[#FEC204] flex items-center justify-center text-[#09090b] font-black text-[13px] uppercase shrink-0">
                {user?.fullName ? user.fullName.substring(0, 2) : 'AD'}
              </div>
            </div>
          </div>
        </header>

        {/* Main Content Scrollable */}
        <div className="flex-1 overflow-y-auto overscroll-y-contain p-4 md:p-7 scroll-smooth w-full max-w-7xl mx-auto">
          <Outlet />
        </div>

        {/* Mobile Bottom Nav */}
        <nav className="md:hidden w-full bg-[#111114]/95 backdrop-blur-xl border-t border-white/[0.08] flex items-center justify-start px-2 z-30 shrink-0 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-1.5 overflow-x-auto gap-1 scrollbar-hide">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              replace
              end={item.to === '.'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center min-w-[68px] h-12 px-2 rounded-xl gap-1 transition-all shrink-0 ${
                  isActive
                    ? 'text-[#FEC204] bg-[#FEC204]/10'
                    : 'text-white/45 hover:text-white/75'
                }`
              }
            >
              {item.icon}
              <span className="text-[10px] font-semibold truncate max-w-[64px]">
                {item.label}
              </span>
            </NavLink>
          ))}
        </nav>

        {isAddStudentModalOpen && (
          <AdminAddStudentModal onClose={() => setIsAddStudentModalOpen(false)} />
        )}

        {isInviteModalOpen && (
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-md z-[100] flex flex-col items-center justify-center p-4 animate-in fade-in duration-200"
            onClick={() => setIsInviteModalOpen(false)}
          >
            <div
              className="w-full max-w-[390px] bg-[#141417] border border-white/10 rounded-2xl p-7 flex flex-col items-center text-center shadow-2xl relative"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={() => setIsInviteModalOpen(false)}
                className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center bg-white/[0.06] rounded-lg hover:bg-white/10 text-white/60 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
              <h2 className="text-[19px] font-black text-white mb-1.5">
                O'quvchi qabul qilish
              </h2>
              <p className="text-[13px] text-white/55 mb-6 leading-relaxed">
                Ushbu QR kodni o'quvchilarga ko'rsating. Ular skanerlab platformadan ro'yxatdan o'tishlari mumkin.
              </p>

              <div className="bg-white p-4 rounded-2xl mb-6 shadow-[0_0_32px_rgba(254,194,4,0.12)]">
                <QRCodeSVG
                  value={`${window.location.origin}/qoshil`}
                  size={190}
                  level="H"
                  includeMargin={false}
                />
              </div>

              <div className="w-full flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={`${window.location.origin}/qoshil`}
                  className="flex-1 bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 text-[12px] text-white/75 outline-none"
                />
                <button
                  onClick={handleCopyLink}
                  className="w-11 h-11 flex items-center justify-center bg-[#FEC204] text-[#09090b] rounded-xl hover:brightness-105 transition-all shrink-0 cursor-pointer"
                  title="Havolani nusxalash"
                >
                  {copied ? <CheckCircle2 size={18} /> : <Copy size={18} />}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
