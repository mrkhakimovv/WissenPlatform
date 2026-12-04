import { useConfirm } from '../contexts/ConfirmContext';
import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  CalendarDays,
  LogOut,
  FileText,
  GraduationCap,
  BarChart2,
  Megaphone,
  Award,
  Globe,
  HelpCircle,
  X,
} from 'lucide-react';
import StudentProfile from '../pages/student/StudentProfile';
import { useAuth } from '../contexts/AuthContext';
import NotificationCenter from './NotificationCenter';
import QuickStartModal from './QuickStartModal';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';

export default function StudentLayout() {
  const { confirm } = useConfirm();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    if (
      await confirm({
        title: 'Diqqat',
        message: 'Rostdan tizimdan chiqmoqchimisiz?',
      })
    ) {
      await logout();
      navigate('/login', { replace: true });
    }
  };

  const location = useLocation();
  const isProfile = location.pathname.endsWith('/profile');
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isQuickStartOpen, setIsQuickStartOpen] = useState(false);

  const [unattemptedExamsCount, setUnattemptedExamsCount] = useState(0);
  const [unreadNewsCount, setUnreadNewsCount] = useState(0);

  useEffect(() => {
    if (!user) return;

    let allExams: any[] = [];
    let results: any[] = [];

    const calculateBadge = () => {
      const now = new Date();
      const userGroups = user?.groups?.length
        ? user.groups
        : user?.groupId
        ? [user.groupId]
        : [];

      const myExams = allExams.filter((e) => {
        if (e.examType === 'sat' || e.examType === 'certificate') return false;
        const hasGroup = (e.groupIds && e.groupIds.length > 0) || e.groupId;
        if (!hasGroup) return true;
        if (e.groupIds && e.groupIds.length > 0) {
          return e.groupIds.some((id: string) => userGroups.includes(id));
        }
        return e.groupId && userGroups.includes(e.groupId);
      });
      const upcomingExams = myExams.filter(
        (e) =>
          new Date(e.date) >=
          new Date(now.getFullYear(), now.getMonth(), now.getDate())
      );

      const unattempted = upcomingExams.filter((exam) => {
        const isOnlineTest =
          exam.isOnline ||
          (exam.testSources && exam.testSources.length > 0) ||
          exam.testId;
        const attempted = results.some((r) => r.examId === exam.id);
        return isOnlineTest && !attempted;
      });

      setUnattemptedExamsCount(unattempted.length);
    };

    const unsubExams = onSnapshot(query(collection(db, 'exams')), (snap) => {
      allExams = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      calculateBadge();
    });

    const unsubResults = onSnapshot(
      query(collection(db, 'exam_results'), where('studentId', '==', user.id)),
      (snap) => {
        results = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        calculateBadge();
      }
    );

    const unsubNews = onSnapshot(
      query(collection(db, 'news'), where('active', '==', true)),
      (snap) => {
        const readNewsIds = JSON.parse(
          localStorage.getItem(`readNews_${user.id}`) || '[]'
        );
        let unread = 0;
        snap.docs.forEach((d) => {
          if (!readNewsIds.includes(d.id)) unread++;
        });
        setUnreadNewsCount(unread);
      }
    );

    return () => {
      unsubExams();
      unsubResults();
      unsubNews();
    };
  }, [user]);

  const navItems = [
    { to: '.', icon: <Home size={18} strokeWidth={2} />, label: 'Asosiy' },
    { to: 'schedule', icon: <CalendarDays size={18} strokeWidth={2} />, label: 'Jadval' },
    { to: 'homeworks', icon: <FileText size={18} strokeWidth={2} />, label: 'Vazifalar' },
    { to: 'sat', icon: <Globe size={18} strokeWidth={2} />, label: 'SAT' },
    { to: 'milliy-sertifikat', icon: <Award size={18} strokeWidth={2} />, label: 'Milliy Sertifikat' },
    {
      to: 'exams',
      icon: <GraduationCap size={18} strokeWidth={2} />,
      label: 'Imtihonlar',
      badgeCount: unattemptedExamsCount,
    },
    { to: 'results', icon: <BarChart2 size={18} strokeWidth={2} />, label: 'Natijalar' },
    {
      to: 'news',
      icon: <Megaphone size={18} strokeWidth={2} />,
      label: 'Yangiliklar',
      badgeCount: unreadNewsCount,
    },
  ];

  const routeTitles: Record<string, string> = {
    '/student': 'Asosiy sahifa',
    '/student/schedule': 'Dars jadvali',
    '/student/homeworks': 'Uy vazifalari',
    '/student/sat': 'SAT mashg‘ulotlari',
    '/student/milliy-sertifikat': 'Milliy Sertifikat',
    '/student/exams': 'Imtihonlar',
    '/student/results': 'Natijalar va reyting',
    '/student/news': 'Yangiliklar',
    '/student/payments': "To'lovlar",
    '/student/attendance': 'Davomat',
  };

  const currentSectionTitle =
    routeTitles[location.pathname.replace(/\/$/, '')] || "O'quvchi Kabineti";

  return (
    <div className="flex flex-col md:flex-row h-full w-full bg-transparent">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 bg-[#111114]/95 backdrop-blur-xl shrink-0 border-r border-white/[0.07] px-4 py-5 relative z-30">
        <div className="flex items-center gap-3 px-2 mb-7 mt-1">
          <div className="w-9 h-9 rounded-xl bg-[#FEC204] flex items-center justify-center text-[#09090b] font-black text-[15px] shadow-[0_4px_14px_rgba(254,194,4,0.28)] shrink-0">
            W
          </div>
          <div className="min-w-0">
            <h1 className="text-white text-[17px] font-black tracking-tight leading-none truncate">
              {user?.fullName || "O'quvchi"}
            </h1>
            <p className="text-white/40 text-[11px] font-medium mt-1 truncate">
              O'quvchi kabineti
            </p>
          </div>
        </div>

        <nav className="flex flex-col gap-1 flex-1 overflow-y-auto custom-scrollbar pr-0.5 relative z-30">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              replace
              end={item.to === '.'}
              className={({ isActive }) =>
                `flex items-center justify-between gap-2.5 px-3.5 h-10 rounded-xl text-[13.5px] whitespace-nowrap transition-all duration-150 ${
                  isActive
                    ? 'bg-[#FEC204] text-[#09090b] font-bold shadow-[0_6px_18px_-6px_rgba(254,194,4,0.45)]'
                    : 'text-white/60 font-medium hover:text-white hover:bg-white/[0.05]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="shrink-0">{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badgeCount ? (
                    <span
                      className={`px-1.5 min-w-[20px] h-5 rounded-md text-[11px] font-bold inline-flex items-center justify-center tabular-nums shrink-0 ${
                        isActive
                          ? 'bg-black/15 text-[#09090b]'
                          : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                      }`}
                    >
                      {item.badgeCount}
                    </span>
                  ) : null}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="pt-3 mt-3 border-t border-white/[0.07] space-y-1">
          <button
            onClick={() => setIsQuickStartOpen(true)}
            className="flex items-center gap-3 px-3.5 h-10 rounded-xl transition-all text-[#FEC204] bg-[#FEC204]/10 hover:bg-[#FEC204]/15 border border-[#FEC204]/20 font-semibold text-[13.5px] w-full cursor-pointer"
          >
            <HelpCircle size={18} strokeWidth={2} />
            <span>Qo'llanma</span>
          </button>

          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-3.5 h-10 rounded-xl transition-all text-white/55 hover:bg-rose-500/10 hover:text-rose-400 font-semibold text-[13.5px] w-full cursor-pointer"
          >
            <LogOut size={18} strokeWidth={2} />
            <span>Chiqish</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-col flex-1 h-full overflow-hidden relative">
        {/* Mobile Top Header */}
        {!isProfile && (
          <header className="md:hidden h-14 px-4 flex items-center justify-between shrink-0 border-b border-white/[0.07] bg-[#09090b]/80 backdrop-blur-md relative z-20">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#FEC204] flex items-center justify-center text-[#09090b] font-black text-[13px] shrink-0">
                W
              </div>
              <div className="min-w-0">
                <h1 className="text-white text-[15px] font-black tracking-tight leading-tight truncate">
                  {currentSectionTitle}
                </h1>
                <p className="text-white/40 text-[10px] font-medium truncate">
                  {user?.fullName || "O'quvchi"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 ml-2">
              <button
                onClick={() => setIsQuickStartOpen(true)}
                className="w-9 h-9 rounded-xl bg-[#FEC204]/10 border border-[#FEC204]/25 flex items-center justify-center text-[#FEC204] active:scale-95 transition-all"
                title="Qo'llanma"
              >
                <HelpCircle size={17} />
              </button>
              <NotificationCenter />
              <button
                type="button"
                onClick={() => setIsProfileOpen(true)}
                className="w-9 h-9 rounded-xl bg-[#FEC204] flex items-center justify-center text-[#09090b] font-black text-[13px] shrink-0 active:scale-95 transition-all"
              >
                {user?.fullName?.substring(0, 2).toUpperCase() || 'ST'}
              </button>
            </div>
          </header>
        )}

        {/* Desktop Top Header */}
        <header className="hidden md:flex h-16 px-8 items-center justify-between shrink-0 relative z-20 border-b border-white/[0.06] bg-[#09090b]/60 backdrop-blur-md">
          <span className="text-[15px] font-bold text-white/90 truncate">
            {currentSectionTitle}
          </span>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => setIsQuickStartOpen(true)}
              className="flex items-center gap-2 px-3.5 h-9 rounded-xl bg-white/[0.06] hover:bg-white/10 text-white/85 border border-white/10 text-[12.5px] font-semibold transition-all cursor-pointer whitespace-nowrap"
            >
              <HelpCircle size={15} className="text-[#FEC204]" />
              <span>Qo'llanma</span>
            </button>
            <NotificationCenter />
            <button
              type="button"
              className="flex items-center gap-3 pl-3 border-l border-white/[0.08] cursor-pointer hover:opacity-85 transition-opacity text-left"
              onClick={() => setIsProfileOpen(true)}
            >
              <div className="flex flex-col items-end">
                <span className="text-[13.5px] font-bold text-white leading-tight whitespace-nowrap">
                  {user?.fullName || "O'quvchi"}
                </span>
                <span className="text-[11px] text-white/45 font-medium whitespace-nowrap">
                  Talaba
                </span>
              </div>
              <div className="w-9 h-9 rounded-xl bg-[#FEC204] flex items-center justify-center text-[#09090b] font-black text-[13px] shrink-0">
                {user?.fullName?.substring(0, 2).toUpperCase() || 'ST'}
              </div>
            </button>
          </div>
        </header>

        {/* Main Content Scrollable */}
        <div
          className={`flex-1 overflow-y-auto overscroll-y-contain scroll-smooth relative z-10 w-full max-w-7xl mx-auto p-4 md:p-7 ${
            isProfile ? 'md:p-7 p-0' : ''
          }`}
        >
          <Outlet />
        </div>

        {/* Mobile Bottom Nav */}
        <nav className="md:hidden w-full bg-[#111114]/95 backdrop-blur-xl border-t border-white/[0.08] flex items-center px-2 z-30 shrink-0 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-1.5 overflow-x-auto gap-1 scrollbar-hide">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              replace
              end={item.to === '.'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center min-w-[66px] h-12 px-2 rounded-xl gap-1 transition-all relative shrink-0 ${
                  isActive
                    ? 'text-[#FEC204] bg-[#FEC204]/10'
                    : 'text-white/45 hover:text-white/75'
                }`
              }
            >
              {item.icon}
              <span className="text-[10px] font-semibold truncate max-w-[62px]">
                {item.label}
              </span>
              {item.badgeCount ? (
                <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 bg-rose-500 rounded-md flex items-center justify-center text-white text-[9px] font-bold tabular-nums">
                  {item.badgeCount}
                </span>
              ) : null}
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Profile Slideover */}
      {isProfileOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setIsProfileOpen(false)}
          />
          <div className="relative w-full max-w-md bg-[#111114] border-l border-white/[0.08] h-full flex flex-col shadow-2xl animate-in slide-in-from-right duration-200">
            <div className="flex items-center justify-between px-5 h-16 border-b border-white/[0.07] shrink-0">
              <h2 className="text-[16px] font-bold text-white">Profil</h2>
              <button
                onClick={() => setIsProfileOpen(false)}
                className="w-8 h-8 rounded-lg bg-white/[0.06] flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X size={17} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-y-contain p-5">
              <StudentProfile />
            </div>
            <div className="p-4 border-t border-white/[0.07] shrink-0">
              <button
                onClick={handleLogout}
                className="w-full flex justify-center items-center gap-2 h-11 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20 font-bold text-[13.5px] hover:bg-rose-500/20 transition-colors cursor-pointer"
              >
                <LogOut size={17} />
                <span>Tizimdan chiqish</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Start Modal */}
      <QuickStartModal
        isOpen={isQuickStartOpen}
        onClose={() => setIsQuickStartOpen(false)}
        defaultRole="student"
      />
    </div>
  );
}
