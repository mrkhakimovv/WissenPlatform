import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import {
  Users,
  CheckCircle2,
  FolderKanban,
  CreditCard,
  Award,
  Globe,
  Bot,
  Megaphone,
  ArrowUpRight,
  AlertCircle,
  Clock
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

export default function AdminDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    students: 0,
    archivedStudents: 0,
    unassignedCount: 0,
    paidThisMonth: 0,
    unpaidThisMonth: 0,
    attendanceRate: 0,
    subjects: 0,
    groups: 0,
    hasUnassignedStudents: false,
    hasUpcomingClass: false
  });

  useEffect(() => {
    if (user?.role === 'teacher') {
      navigate('/admin/students', { replace: true });
      return;
    }
    const currentMonth = new Date().getMonth() + 1;
    const currentYear = new Date().getFullYear();
    const startOfMonth = new Date(currentYear, currentMonth - 1, 1).toISOString().split('T')[0];

    const qStudents = query(collection(db, 'users'), where('role', '==', 'student'));
    const unsubStudents = onSnapshot(qStudents, (snap) => {
      let unassignedCount = 0;
      snap.docs.forEach((d) => {
        const data = d.data();
        const studentGroups = data.uGroups || data.groups || (data.groupId ? [data.groupId] : []);
        if (studentGroups.length === 0 && data.status !== 'archived') {
          unassignedCount++;
        }
      });
      const activeDocs = snap.docs.filter((d) => d.data().status !== 'archived');
      const archivedCount = snap.docs.length - activeDocs.length;
      setStats((s) => ({
        ...s,
        students: activeDocs.length,
        archivedStudents: archivedCount,
        unassignedCount,
        hasUnassignedStudents: unassignedCount > 0
      }));
    });

    const qGroups = query(collection(db, 'groups'));
    let groupsData: any[] = [];
    const checkUpcomingClasses = () => {
      const now = new Date();
      const currentDay = now.getDay();
      const currentDayId = currentDay === 0 ? '7' : String(currentDay);
      const currentHours = now.getHours();
      const currentMinutes = now.getMinutes();
      const currentTimeInMins = currentHours * 60 + currentMinutes;

      let hasUpcoming = false;
      for (const group of groupsData) {
        if (group.days && group.days.includes(currentDayId)) {
          const sched = group.schedule?.[currentDayId] || { startTime: group.startTime, endTime: group.endTime };
          if (sched && sched.startTime) {
            const [h, m] = sched.startTime.split(':').map(Number);
            const classTimeInMins = h * 60 + m;
            const diff = classTimeInMins - currentTimeInMins;
            if (diff >= 0 && diff <= 10) {
              hasUpcoming = true;
              break;
            }
          }
        }
      }
      setStats((s) => ({ ...s, hasUpcomingClass: hasUpcoming }));
    };

    const unsubGroups = onSnapshot(qGroups, (snap) => {
      groupsData = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setStats((s) => ({ ...s, groups: snap.docs.length }));
      checkUpcomingClasses();
    });

    const intervalId = setInterval(checkUpcomingClasses, 60000);

    const qSubjects = query(collection(db, 'subjects'));
    const unsubSubjects = onSnapshot(qSubjects, (snap) => {
      setStats((s) => ({ ...s, subjects: snap.docs.length }));
    });

    const qPayments = query(
      collection(db, 'payments'),
      where('month', '==', currentMonth),
      where('year', '==', currentYear)
    );
    const unsubPayments = onSnapshot(qPayments, (snap) => {
      let paid = 0;
      let unpaid = 0;
      snap.docs.forEach((doc) => {
        if (doc.data().status === 'paid') paid++;
        else if (doc.data().status === 'unpaid') unpaid++;
      });
      setStats((s) => ({ ...s, paidThisMonth: paid, unpaidThisMonth: unpaid }));
    });

    const qAttendance = query(collection(db, 'attendance'), where('date', '>=', startOfMonth));
    const unsubAttendance = onSnapshot(qAttendance, (snap) => {
      let present = 0;
      snap.docs.forEach((doc) => {
        if (doc.data().status === 'present' || doc.data().present) present++;
      });
      const total = snap.docs.length || 1;
      setStats((s) => ({
        ...s,
        attendanceRate: snap.docs.length === 0 ? 0 : Math.round((present / total) * 100)
      }));
    });

    return () => {
      unsubGroups();
      clearInterval(intervalId);
      unsubStudents();
      unsubSubjects();
      unsubPayments();
      unsubAttendance();
    };
  }, [navigate, user?.role]);

  const quickLinks = [
    {
      title: "O'quvchilar",
      description: "Barcha faol va arxivdagi o'quvchilar ro'yxati",
      path: '/admin/students',
      icon: Users,
      meta: `${stats.students} faol`
    },
    {
      title: 'Guruhlar',
      description: 'Dars jadvali, xonalar va guruh biriktirish',
      path: '/admin/groups',
      icon: FolderKanban,
      meta: `${stats.groups} ta guruh`
    },
    {
      title: 'Davomat',
      description: "Kunlik dars qatnovini belgilash va tahlil",
      path: '/admin/attendance',
      icon: CheckCircle2,
      meta: `${stats.attendanceRate}% ko'rsatkich`
    },
    {
      title: "To'lovlar",
      description: "Oylik to'lovlar nazorati va qarzdorliklar",
      path: '/admin/payments',
      icon: CreditCard,
      meta: `${stats.paidThisMonth} to'langan`
    },
    {
      title: 'Milliy Sertifikat',
      description: 'Rasch modeli asosidagi testlar va natijalar',
      path: '/admin/milliy-sertifikat',
      icon: Award,
      meta: 'Imtihonlar va testlar'
    },
    {
      title: 'SAT Baza',
      description: 'Raqamli SAT modullari, darslar va natijalar',
      path: '/admin/sat-database',
      icon: Globe,
      meta: 'SAT moduli'
    },
    {
      title: 'Telegram Bot',
      description: 'Bot sozlamalari, xabarlar va ulanishlar',
      path: '/admin/telegram-bot',
      icon: Bot,
      meta: 'Avtomatlashtirish'
    },
    {
      title: 'Yangiliklar',
      description: "O'quvchilar uchun e'lon va xabarnomalar",
      path: '/admin/news',
      icon: Megaphone,
      meta: `${stats.subjects} ta fan`
    }
  ];

  return (
    <div className="space-y-6 md:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FEC204]">
            Boshqaruv markazi
          </p>
          <h1 className="text-xl md:text-2xl font-extrabold text-white tracking-tight mt-0.5">
            Umumiy ko&apos;rsatkichlar
          </h1>
        </div>
        <p className="text-xs font-medium text-white/45 tabular-nums">
          {new Date().toLocaleDateString('uz-UZ', { day: 'numeric', month: 'long', year: 'numeric' })}
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 md:gap-4 w-full">
        <button
          type="button"
          onClick={() => navigate('/admin/students', { replace: true })}
          className="text-left bg-[#141417] hover:bg-[#18181c] border border-white/[0.08] hover:border-white/[0.16] rounded-2xl p-4 md:p-5 transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] uppercase tracking-[0.14em] font-bold text-white/45">
              O&apos;quvchilar
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#FEC204]/10 border border-[#FEC204]/20 flex items-center justify-center text-[#FEC204]">
              <Users size={15} />
            </div>
          </div>
          <p className="text-2xl md:text-3xl font-extrabold tracking-tight text-white tabular-nums">
            {stats.students}
          </p>
          <div className="flex items-center flex-wrap gap-2 mt-2 text-xs font-medium">
            {stats.hasUnassignedStudents ? (
              <span className="inline-flex items-center gap-1 text-[#FEC204]">
                <AlertCircle size={12} />
                <span className="tabular-nums">{stats.unassignedCount} guruhsiz</span>
              </span>
            ) : (
              <span className="text-emerald-400">Barchasi biriktirilgan</span>
            )}
            {stats.archivedStudents > 0 && (
              <span className="text-white/40 tabular-nums">· {stats.archivedStudents} arxiv</span>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/admin/attendance', { replace: true })}
          className="text-left bg-[#141417] hover:bg-[#18181c] border border-white/[0.08] hover:border-white/[0.16] rounded-2xl p-4 md:p-5 transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] uppercase tracking-[0.14em] font-bold text-white/45">
              Davomat
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <CheckCircle2 size={15} />
            </div>
          </div>
          <p className="text-2xl md:text-3xl font-extrabold tracking-tight text-white tabular-nums">
            {stats.attendanceRate}%
          </p>
          <div className="mt-2.5 space-y-1.5">
            <div className="w-full h-1.5 bg-white/[0.07] rounded-full overflow-hidden">
              <div
                className="bg-[#FEC204] h-full rounded-full transition-all duration-500"
                style={{ width: `${stats.attendanceRate}%` }}
              />
            </div>
            {stats.hasUpcomingClass && (
              <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#FEC204]">
                <Clock size={11} />
                <span>Yaqin daqiqalarda dars bor</span>
              </p>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/admin/groups', { replace: true })}
          className="text-left bg-[#141417] hover:bg-[#18181c] border border-white/[0.08] hover:border-white/[0.16] rounded-2xl p-4 md:p-5 transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] uppercase tracking-[0.14em] font-bold text-white/45">
              Guruhlar
            </span>
            <div className="w-8 h-8 rounded-lg bg-white/[0.05] border border-white/10 flex items-center justify-center text-white/75">
              <FolderKanban size={15} />
            </div>
          </div>
          <p className="text-2xl md:text-3xl font-extrabold tracking-tight text-white tabular-nums">
            {stats.groups}
          </p>
          <p className="text-xs font-medium text-white/45 mt-2 tabular-nums">
            Aktiv guruh · {stats.subjects} ta fan
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/admin/payments')}
          className="text-left bg-[#141417] hover:bg-[#18181c] border border-white/[0.08] hover:border-white/[0.16] rounded-2xl p-4 md:p-5 transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] uppercase tracking-[0.14em] font-bold text-white/45">
              To&apos;lovlar
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#FEC204]/10 border border-[#FEC204]/20 flex items-center justify-center text-[#FEC204]">
              <CreditCard size={15} />
            </div>
          </div>
          <p className="text-2xl md:text-3xl font-extrabold tracking-tight text-white tabular-nums">
            {stats.paidThisMonth}
          </p>
          <p className="text-xs font-medium text-white/45 mt-2 tabular-nums">
            Shu oyda to&apos;laganlar
            {stats.unpaidThisMonth > 0 ? ` · ${stats.unpaidThisMonth} kutilmoqda` : ''}
          </p>
        </button>
      </div>

      {/* Quick Navigation Modules */}
      <div className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white/85 tracking-tight">
            Tezkor boshqaruv bo&apos;limlari
          </h2>
          <span className="text-[11px] font-medium text-white/40">
            Kerakli modulga o&apos;ting
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {quickLinks.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => navigate(item.path)}
                className="text-left bg-[#141417] hover:bg-[#18181d] border border-white/[0.08] hover:border-[#FEC204]/35 rounded-2xl p-4 transition-all group flex flex-col justify-between gap-4 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/[0.04] group-hover:bg-[#FEC204]/12 border border-white/[0.08] group-hover:border-[#FEC204]/25 flex items-center justify-center text-white/75 group-hover:text-[#FEC204] transition-colors shrink-0">
                    <Icon size={18} />
                  </div>
                  <ArrowUpRight
                    size={16}
                    className="text-white/25 group-hover:text-[#FEC204] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0"
                  />
                </div>

                <div>
                  <h3 className="text-sm font-bold text-white group-hover:text-[#FEC204] transition-colors">
                    {item.title}
                  </h3>
                  <p className="text-xs text-white/45 mt-1 line-clamp-2 leading-relaxed">
                    {item.description}
                  </p>
                  <p className="text-[11px] font-semibold text-white/60 mt-2.5 tabular-nums">
                    {item.meta}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
