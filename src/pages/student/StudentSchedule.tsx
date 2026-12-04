import React, { useState, useEffect } from 'react';
import { MapPin, SearchX } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { doc, getDoc } from '../../lib/firebase';
import { db } from '../../lib/firebase';
import { Group } from '../../types';

const DAYS = [
  { id: 1, name: 'Dushanba', short: 'Du' },
  { id: 2, name: 'Seshanba', short: 'Se' },
  { id: 3, name: 'Chorshanba', short: 'Ch' },
  { id: 4, name: 'Payshanba', short: 'Pa' },
  { id: 5, name: 'Juma', short: 'Ju' },
  { id: 6, name: 'Shanba', short: 'Sha' },
  { id: 7, name: 'Yakshanba', short: 'Ya' },
];

export default function StudentSchedule() {
  const { user } = useAuth();
  const [schedules, setSchedules] = useState<any[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);

  useEffect(() => {
    const userGroups = user?.groups?.length ? user.groups : (user?.groupId ? [user.groupId] : []);
    if (userGroups.length === 0) return;

    const fetchGroups = async () => {
      try {
        const groupDocs = await Promise.all(userGroups.map(id => getDoc(doc(db, 'groups', id))));
        const fetchedGroups = groupDocs.filter(d => d.exists()).map(d => ({ id: d.id, ...d.data() } as Group));
        setGroups(fetchedGroups);
        const mappedSchedules: any[] = [];
        fetchedGroups.forEach(g => {
          if (g.days && g.days.length > 0) {
            g.days.forEach(dayStr => {
              const sched = g.schedule?.[dayStr] || { startTime: g.startTime || '', endTime: g.endTime || '' };
              mappedSchedules.push({
                id: `${g.id}-${dayStr}`,
                groupId: g.id,
                subject: g.subject || '',
                teacherName: g.teacherName || '',
                dayOfWeek: Number(dayStr),
                startTime: sched.startTime || '',
                endTime: sched.endTime || '',
                location: 'Asosiy xona'
              });
            });
          }
        });
        setSchedules(mappedSchedules);
      } catch (err) {
        console.error("Error fetching groups", err);
      }
    };
    fetchGroups();
  }, [user]);

  const getGroupName = (groupId: string) => {
    const g = groups.find(x => x.id === groupId);
    return g ? g.name : '';
  };

  const today = new Date();
  const currentDayOfWeek = today.getDay() || 7;
  const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];

  const scheduleData = DAYS.map(dayInfo => {
    const diff = dayInfo.id - currentDayOfWeek;
    const dateForDay = new Date(today);
    dateForDay.setDate(today.getDate() + diff);
    const dateStr = `${dateForDay.getDate()}-${MONTHS[dateForDay.getMonth()]}, ${dateForDay.getFullYear()}`;
    const isToday = diff === 0;

    const daySchedules = schedules
      .filter(s => Number(s.dayOfWeek) === dayInfo.id)
      .sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));

    return {
      day: dayInfo.name,
      short: dayInfo.short,
      date: dateStr,
      isToday,
      lessons: daySchedules
    };
  });

  return (
    <div className="space-y-6 pb-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-white tracking-tight">Dars Jadvali</h1>
        <p className="text-xs font-medium text-white/45">Haftalik darslar tartibi</p>
      </div>

      <div className="relative mt-6 px-1 md:px-4">
        <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/10 -translate-x-1/2 hidden md:block"></div>
        <div className="absolute left-4 top-0 bottom-0 w-px bg-white/10 md:hidden"></div>

        <div className="space-y-5">
          {scheduleData.map((item, index) => {
            const isLeft = index % 2 === 0;
            return (
              <div key={item.day} className={`relative flex items-center md:justify-between flex-col md:flex-row ${isLeft ? 'md:flex-row-reverse' : ''}`}>
                <div className={`absolute left-[9px] top-5 w-3.5 h-3.5 rounded-full z-10 md:left-1/2 md:-translate-x-1/2 border-2 ${
                  item.isToday
                    ? 'bg-[#FEC204] border-[#09090b] ring-2 ring-[#FEC204]/40'
                    : item.lessons.length > 0
                      ? 'bg-[#141417] border-[#FEC204]'
                      : 'bg-[#141417] border-white/20'
                }`} />
                <div className="hidden md:block w-[46%]" />
                <div className="w-full md:w-[46%] pl-10 md:pl-0">
                  <div className={`bg-[#141417] p-4 rounded-2xl border transition-colors ${
                    item.isToday
                      ? 'border-[#FEC204]/45'
                      : item.lessons.length > 0
                        ? 'border-white/[0.08] hover:border-white/15'
                        : 'border-white/[0.06] opacity-65'
                  }`}>
                    <div className="mb-3 flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <h3 className={`text-base font-bold ${item.lessons.length > 0 || item.isToday ? 'text-white' : 'text-white/45'}`}>{item.day}</h3>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg tabular-nums ${
                          item.isToday ? 'bg-[#FEC204] text-[#09090b]' : 'bg-white/[0.05] text-white/55'
                        }`}>
                          {item.date}
                        </span>
                      </div>
                      {item.lessons.length > 0 && (
                        <span className="text-[11px] font-semibold text-white/50 tabular-nums">
                          {item.lessons.length} ta dars
                        </span>
                      )}
                    </div>

                    {item.lessons.length > 0 ? (
                      <div className="space-y-2.5">
                        {item.lessons.map((lesson, i) => (
                          <div key={i} className="bg-black/30 rounded-xl p-3.5 border border-white/[0.06]">
                            <div className="flex justify-between items-start gap-2 mb-2">
                              <div className="min-w-0">
                                <h4 className="text-sm font-bold text-white truncate">{getGroupName(lesson.groupId)}</h4>
                                {lesson.teacherName && (
                                  <p className="text-xs text-white/45 mt-0.5 truncate">O'qituvchi: {lesson.teacherName}</p>
                                )}
                                <p className="text-xs font-semibold text-[#FEC204] mt-1">{lesson.subject}</p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="text-xs font-semibold text-[#FEC204] font-mono tabular-nums">
                                  {lesson.startTime} – {lesson.endTime}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 pt-2 border-t border-white/[0.06]">
                              <MapPin size={12} className="text-[#FEC204]" />
                              <span className="text-xs font-medium text-white/55">{lesson.location}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="py-1.5 flex items-center gap-2 text-white/35">
                        <SearchX size={15} />
                        <p className="text-xs font-medium">Darslar yo'q</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
