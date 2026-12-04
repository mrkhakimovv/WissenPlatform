import React, { useState, useEffect } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { collection, query, where, onSnapshot } from '../../lib/firebase';
import { db } from '../../lib/firebase';
import { Attendance } from '../../types';

export default function StudentAttendance() {
  const { user } = useAuth();
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [currentDate, setCurrentDate] = useState(new Date());

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'attendance'), where('studentId', '==', user.id));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data: Attendance[] = [];
      snapshot.forEach(doc => {
        data.push({ id: doc.id, ...doc.data() } as Attendance);
      });
      setAttendance(data);
    });
    return () => unsubscribe();
  }, [user]);

  const prevMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  };

  const nextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  };

  const monthName = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr'][currentDate.getMonth()];
  const year = currentDate.getFullYear();
  const daysInMonth = new Date(year, currentDate.getMonth() + 1, 0).getDate();
  const firstDayOfMonth = new Date(year, currentDate.getMonth(), 1).getDay();

  let startOffset = firstDayOfMonth - 1;
  if (startOffset < 0) startOffset = 6;

  const currentMonthAttendance = attendance.filter(a => {
    const d = new Date(a.date);
    return d.getMonth() === currentDate.getMonth() && d.getFullYear() === currentDate.getFullYear();
  });

  const presentCount = currentMonthAttendance.filter(a => a.status === 'present').length;
  const absentCount = currentMonthAttendance.filter(a => a.status === 'absent').length;
  const totalCount = presentCount + absentCount || 1;
  const attendanceRate = Math.round((presentCount / totalCount) * 100);

  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  return (
    <div className="space-y-6 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-white tracking-tight">Davomat</h1>
          <p className="text-xs font-medium text-white/45">Oylik dars qatnashuvi hisoboti</p>
        </div>
        <div className="flex items-center gap-1.5 bg-[#141417] border border-white/[0.08] p-1 rounded-xl">
          <button onClick={prevMonth} className="w-8 h-8 rounded-lg hover:bg-white/[0.06] flex items-center justify-center transition-colors">
            <ChevronLeft size={16} className="text-white" />
          </button>
          <span className="px-2.5 text-xs font-semibold text-[#FEC204] tabular-nums min-w-[105px] text-center">{monthName}, {year}</span>
          <button onClick={nextMonth} className="w-8 h-8 rounded-lg hover:bg-white/[0.06] flex items-center justify-center transition-colors">
            <ChevronRight size={16} className="text-white" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400 font-bold text-xl tabular-nums shrink-0">
            {presentCount}
          </div>
          <div>
            <p className="text-xs font-semibold text-white/45">Kelgan kunlar</p>
            <p className="text-base font-bold text-white mt-0.5">Qatnashdi</p>
          </div>
        </div>

        <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-red-500/10 border border-red-500/25 flex items-center justify-center text-red-400 font-bold text-xl tabular-nums shrink-0">
            {absentCount}
          </div>
          <div>
            <p className="text-xs font-semibold text-white/45">Kelmagan kunlar</p>
            <p className="text-base font-bold text-white mt-0.5">Qoldirdi</p>
          </div>
        </div>

        <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-5 flex flex-col justify-center">
          <div className="flex justify-between items-baseline mb-2.5">
            <p className="text-xs font-semibold text-white/45">O'rtacha ko'rsatkich</p>
            <p className="text-2xl font-bold text-white tabular-nums leading-none">
              {presentCount + absentCount === 0 ? 0 : attendanceRate}%
            </p>
          </div>
          <div className="w-full h-2 bg-white/[0.08] rounded-full overflow-hidden">
            <div className="bg-emerald-500 h-full rounded-full transition-all duration-300" style={{ width: `${presentCount + absentCount === 0 ? 0 : attendanceRate}%` }} />
          </div>
        </div>
      </div>

      <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold text-white">Oylik kalendar</h2>
          <CalendarIcon size={16} className="text-white/40" />
        </div>

        <div className="grid grid-cols-7 gap-2 mb-2">
          {['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'].map(d => (
            <div key={d} className="text-center text-xs font-semibold text-white/40 py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-2 tabular-nums">
          {Array.from({ length: startOffset }).map((_, i) => (
            <div key={`empty-${i}`} className="aspect-square" />
          ))}
          {days.map(day => {
            const dayStr = String(day).padStart(2, '0');
            const monthStr = String(currentDate.getMonth() + 1).padStart(2, '0');
            const dateString = `${year}-${monthStr}-${dayStr}`;

            const dayAttendance = currentMonthAttendance.find(a => a.date === dateString);
            const status = dayAttendance ? dayAttendance.status : 'empty';

            let style = 'bg-black/30 border-white/[0.06] text-white/40';
            if (status === 'present') style = 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400';
            else if (status === 'absent') style = 'bg-red-500/10 border-red-500/25 text-red-400';
            else if (status === 'excused') style = 'bg-amber-500/10 border-amber-500/25 text-amber-400';

            return (
              <div key={day} className={`aspect-square flex items-center justify-center rounded-xl border font-semibold text-sm ${style}`}>
                {day}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap justify-center gap-4 pt-5 mt-5 border-t border-white/[0.06]">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded bg-emerald-500/20 border border-emerald-500/40" />
            <span className="text-xs font-medium text-white/65">Keldi</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded bg-red-500/20 border border-red-500/40" />
            <span className="text-xs font-medium text-white/65">Kelmadi</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded bg-amber-500/20 border border-amber-500/40" />
            <span className="text-xs font-medium text-white/65">Sababli</span>
          </div>
        </div>
      </div>
    </div>
  );
}
