import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { Phone, Mail, BookOpen, CalendarIcon, Download, Bell, Lock, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { requestNotificationPermission } from '../../lib/messaging';
import { db, doc, getDoc, collection, query, where, getDocs } from '../../lib/firebase';
import { Group, Attendance } from '../../types';
import { format } from 'date-fns';
import { BarChart, Bar, XAxis, Tooltip, ResponsiveContainer } from 'recharts';

export default function StudentProfile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [group, setGroup] = useState<Group | null>(null);
  const [attendanceRate, setAttendanceRate] = useState<number>(0);
  const [monthsCount, setMonthsCount] = useState<number>(0);
  const { isInstallable, installApp } = usePWAInstall();

  useEffect(() => {
    async function loadData() {
      if (!user) return;

      const userGroups = user.groups?.length ? user.groups : (user.groupId ? [user.groupId] : []);
      if (userGroups.length > 0) {
        try {
          const groupDocs = await Promise.all(userGroups.map(id => getDoc(doc(db, 'groups', id))));
          const fetchedGroups = groupDocs.filter(d => d.exists()).map(d => ({ id: d.id, ...d.data() } as Group));
          if (fetchedGroups.length > 0) {
            setGroup(fetchedGroups[0]);
          }
        } catch (e) {
          console.error('Error loading group', e);
        }
      }

      try {
        const q = query(collection(db, 'attendance'), where('studentId', '==', user.id));
        const snap = await getDocs(q);
        const records = snap.docs.map(d => d.data() as Attendance);
        const presentCount = records.filter(r => r.status === 'present').length;
        const totalCount = records.length;
        setAttendanceRate(totalCount > 0 ? Math.round((presentCount / totalCount) * 100) : 0);
      } catch (e) {
        console.error('Error loading attendance', e);
      }

      if (user.joinedDate) {
        const start = new Date(user.joinedDate);
        const now = new Date();
        const diffTime = Math.abs(now.getTime() - start.getTime());
        const diffMonths = Math.ceil(diffTime / (1000 * 60 * 60 * 24 * 30));
        setMonthsCount(diffMonths);
      }
    }
    loadData();
  }, [user]);

  const joinedDateFormatted = user?.joinedDate ? format(new Date(user.joinedDate), 'dd.MM.yyyy') : 'Noma\'lum';
  const groupText = group ? `${group.subject} · ${group.name}` : (user?.subject ? user.subject : 'Biriktirilmagan');

  const handleSwitchAccount = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="space-y-6 pt-2 pb-6 max-w-2xl mx-auto">
      {/* Profile Header */}
      <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-6 flex flex-col items-center text-center">
        <div className="relative mb-3.5">
          <div className="w-[72px] h-[72px] rounded-2xl bg-[#FEC204] flex items-center justify-center text-2xl font-bold text-[#09090b]">
            {user?.fullName?.substring(0, 2).toUpperCase() || 'ST'}
          </div>
          <div className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-[#141417]" />
        </div>

        <h1 className="text-xl font-bold text-white tracking-tight">{user?.fullName || "O'quvchi"}</h1>
        <p className="text-xs text-white/50 font-medium mt-0.5 mb-3">
          {user?.subject ? `${user.subject} o'quvchisi` : 'Wissen Edu o\'quvchisi'}
        </p>

        <span className="px-2.5 py-1 bg-[#FEC204]/10 border border-[#FEC204]/25 text-[#FEC204] text-[11px] uppercase font-semibold tracking-wider rounded-lg tabular-nums">
          ID: {user?.id?.substring(0, 8).toUpperCase() || 'WSSN-102'}
        </span>

        <div className="grid grid-cols-2 gap-3 w-full mt-5 pt-5 border-t border-white/[0.06] tabular-nums">
          <div className="bg-black/30 border border-white/[0.06] rounded-xl p-3">
            <p className="text-[11px] text-white/45 font-medium">Umumiy davomat</p>
            <p className="text-lg font-bold text-white mt-0.5">{attendanceRate}%</p>
          </div>
          <div className="bg-black/30 border border-white/[0.06] rounded-xl p-3">
            <p className="text-[11px] text-white/45 font-medium">A'zolik muddati</p>
            <p className="text-lg font-bold text-white mt-0.5">{monthsCount || 1} oy</p>
          </div>
        </div>
      </div>

      {/* Activity Chart */}
      <div>
        <h2 className="text-xs uppercase tracking-wider font-semibold text-white/45 mb-2.5 px-1">Kunlik faollik vaqti (Daqiqa)</h2>
        <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-4 h-48 flex items-center justify-center">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={Array.from({ length: 7 }).map((_, i) => {
              const d = new Date();
              d.setDate(d.getDate() - 6 + i);
              const ds = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
              return { date: ds.slice(-5).replace('-', '.'), mins: user?.dailyUsage?.[ds] || 0 };
            })}>
              <XAxis dataKey="date" stroke="#ffffff50" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                contentStyle={{ backgroundColor: '#141417', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', color: '#fff', fontSize: '12px' }}
                itemStyle={{ color: '#FEC204' }}
                labelStyle={{ color: 'rgba(255,255,255,0.5)' }}
              />
              <Bar dataKey="mins" name="Daqiqa" fill="#FEC204" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Personal Info */}
      <div>
        <h2 className="text-xs uppercase tracking-wider font-semibold text-white/45 mb-2.5 px-1">Shaxsiy ma'lumotlar</h2>
        <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-2 space-y-1">
          <div className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/[0.03] transition-colors">
            <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 shrink-0"><Phone size={16} /></div>
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-medium text-white/45">Telefon</p>
              <p className="text-sm font-semibold text-white tabular-nums">{user?.phone || 'Ko\'rsatilmagan'}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/[0.03] transition-colors">
            <div className="w-9 h-9 rounded-xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center text-violet-400 shrink-0"><Mail size={16} /></div>
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-medium text-white/45">Login</p>
              <p className="text-sm font-semibold text-white truncate">{user?.username}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/[0.03] transition-colors">
            <div className="w-9 h-9 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 shrink-0"><Lock size={16} /></div>
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-medium text-white/45">Parol</p>
              <p className="text-sm font-semibold text-white">{user?.password || 'Ko\'rsatilmagan'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Education Info */}
      <div>
        <h2 className="text-xs uppercase tracking-wider font-semibold text-white/45 mb-2.5 px-1">O'quv ma'lumotlari</h2>
        <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-2 space-y-1">
          <div className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/[0.03] transition-colors">
            <div className="w-9 h-9 rounded-xl bg-[#FEC204]/10 border border-[#FEC204]/20 flex items-center justify-center text-[#FEC204] shrink-0"><BookOpen size={16} /></div>
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-medium text-white/45">Guruh</p>
              <p className="text-sm font-semibold text-white truncate">{groupText}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/[0.03] transition-colors">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0"><CalendarIcon size={16} /></div>
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-medium text-white/45">O'quv kursi boshlandi</p>
              <p className="text-sm font-semibold text-white tabular-nums">{joinedDateFormatted}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div>
        <h2 className="text-xs uppercase tracking-wider font-semibold text-white/45 mb-2.5 px-1">Sozlamalar</h2>
        <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-2 space-y-1">
          <button
            onClick={() => requestNotificationPermission()}
            className="w-full flex items-center gap-3 p-2.5 hover:bg-white/[0.04] rounded-xl transition-colors text-left"
          >
            <div className="w-9 h-9 rounded-xl bg-[#FEC204]/10 border border-[#FEC204]/20 flex items-center justify-center text-[#FEC204] shrink-0"><Bell size={16} /></div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-white">Bildirishnomalarni yoqish</p>
              <p className="text-xs text-white/45">Yangi xabarlarni o'tkazib yubormaslik uchun</p>
            </div>
          </button>

          {isInstallable && (
            <button
              onClick={installApp}
              className="w-full flex items-center gap-3 p-2.5 hover:bg-white/[0.04] rounded-xl transition-colors text-left"
            >
              <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 shrink-0"><Download size={16} /></div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-white">Ilovani o'rnatish</p>
                <p className="text-xs text-white/45">Qurilmangiz ekraniga qo'shish</p>
              </div>
            </button>
          )}

          <button
            onClick={handleSwitchAccount}
            className="w-full flex items-center gap-3 p-2.5 hover:bg-red-500/10 rounded-xl transition-colors text-left"
          >
            <div className="w-9 h-9 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 shrink-0"><LogOut size={16} /></div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-red-400">Hisobdan chiqish</p>
              <p className="text-xs text-white/45">Boshqa profilga o'tish</p>
            </div>
          </button>
        </div>
      </div>

      <p className="text-center text-xs font-medium text-white/35 py-2">Wissen Edu</p>
    </div>
  );
}
