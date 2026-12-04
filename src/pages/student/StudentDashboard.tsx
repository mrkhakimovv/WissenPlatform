import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { collection, onSnapshot, query, where, doc, getDoc } from '../../lib/firebase';
import { db } from '../../lib/firebase';
import {
  CheckCircle2,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Clock,
  MapPin,
  Bell,
  X,
  ArrowUpRight,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { NewsItem, Group, Exam } from '../../types';
import { requestNotificationPermission } from '../../lib/messaging';
import toast from 'react-hot-toast';

export default function StudentDashboard() {
  const { user } = useAuth();
  const [attendance, setAttendance] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [currentNewsIndex, setCurrentNewsIndex] = useState(0);
  const [exams, setExams] = useState<Exam[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [showNotifPrompt, setShowNotifPrompt] = useState(false);

  useEffect(() => {
    if ('Notification' in window && Notification.permission !== 'granted') {
      const timer = setTimeout(() => setShowNotifPrompt(true), 1200);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleEnableNotif = async () => {
    if (Notification.permission === 'denied') {
      toast.error("Bildirishnomalar bloklangan. Brauzer sozlamalaridan ruxsat bering va sahifani yangilang.");
      return;
    }
    await requestNotificationPermission();
    if (Notification.permission === 'granted') {
      setShowNotifPrompt(false);
      toast.success('Bildirishnomalar yoqildi');
    }
  };

  useEffect(() => {
    if (!user) return;
    const qAtt = query(collection(db, 'attendance'), where('studentId', '==', user.id));
    const unsubAtt = onSnapshot(qAtt, (snap) => setAttendance(snap.docs.map((d) => d.data())));

    const qPay = query(collection(db, 'payments'), where('studentId', '==', user.id));
    const unsubPay = onSnapshot(qPay, (snap) => {
      setPayments(snap.docs.map((d) => d.data()));
    });

    const qNews = query(collection(db, 'news'), where('active', '==', true));
    const unsubNews = onSnapshot(qNews, (snap) => {
      const data = snap.docs.map((d) => ({ id: d.id, ...d.data() } as NewsItem));
      data.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
      setNews(data);
    });

    return () => {
      unsubAtt();
      unsubPay();
      unsubNews();
    };
  }, [user]);

  useEffect(() => {
    async function fetchGroupAndSchedules() {
      const userGroups = user?.groups?.length ? user.groups : user?.groupId ? [user.groupId] : [];
      if (userGroups.length === 0) return;

      const groupDocs = await Promise.all(userGroups.map((id) => getDoc(doc(db, 'groups', id))));
      const fetchedGroups = groupDocs
        .filter((d) => d.exists())
        .map((d) => ({ id: d.id, ...d.data() } as Group));
      setGroups(fetchedGroups);

      const unsubExams = onSnapshot(query(collection(db, 'exams')), (snap) => {
        const allExams = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Exam));
        const myExams = allExams.filter((e) => {
          if (e.examType === 'sat' || e.examType === 'certificate') return false;
          const hasGroup = (e.groupIds && e.groupIds.length > 0) || e.groupId;
          if (!hasGroup) return true;
          if (e.groupIds && e.groupIds.length > 0) {
            return e.groupIds.some((id) => userGroups.includes(id));
          }
          return e.groupId && userGroups.includes(e.groupId);
        });
        const now = new Date();
        const upcoming = myExams.filter(
          (e) => new Date(e.date) >= new Date(now.getFullYear(), now.getMonth(), now.getDate())
        );
        upcoming.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
        setExams(upcoming);
      });

      return () => {
        unsubExams();
      };
    }

    const cleanup = fetchGroupAndSchedules();
    return () => {
      cleanup.then((unsub) => {
        if (typeof unsub === 'function') unsub();
      });
    };
  }, [user]);

  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (news.length === 0 || isPaused) return;
    const timer = setInterval(() => {
      setCurrentNewsIndex((prev) => (prev + 1) % news.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [news.length, isPaused]);

  const handleManualNav = (index: number) => {
    setCurrentNewsIndex(index);
    setIsPaused(true);
    setTimeout(() => setIsPaused(false), 10000);
  };

  const nextNews = () => handleManualNav((currentNewsIndex + 1) % news.length);
  const prevNews = () => handleManualNav((currentNewsIndex - 1 + news.length) % news.length);

  const todayDate = new Date();
  const presentCount = attendance.filter((a) => a.status === 'present').length;
  const totalCount = attendance.length || 1;
  const attendanceRate = attendance.length === 0 ? 0 : Math.round((presentCount / totalCount) * 100);

  const currentMonth = todayDate.getMonth() + 1;
  const currentYear = todayDate.getFullYear();
  const hasPaid = payments.some(
    (p) => p.status === 'paid' && p.month === currentMonth && p.year === currentYear
  );

  const monthNames = [
    'Yanvar',
    'Fevral',
    'Mart',
    'Aprel',
    'May',
    'Iyun',
    'Iyul',
    'Avgust',
    'Sentyabr',
    'Oktyabr',
    'Noyabr',
    'Dekabr'
  ];

  const currentNews = news.length > 0 ? news[currentNewsIndex] : null;

  return (
    <div className="space-y-6 pb-6 overflow-x-hidden">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FEC204]">
            O&apos;quvchi kabineti
          </p>
          <h1 className="text-xl md:text-2xl font-extrabold text-white tracking-tight mt-0.5">
            Xush kelibsiz, {user?.fullName}
          </h1>
          <p className="text-xs text-white/45 font-medium mt-1">
            {groups.length > 0
              ? `Guruhlaringiz: ${groups.map((g) => g.name).join(' · ')}`
              : 'Bugungi o‘quv rejalaringiz va natijalaringiz'}
          </p>
        </div>
      </div>

      {showNotifPrompt && (
        <div className="bg-[#141417] border border-[#FEC204]/25 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#FEC204]/12 border border-[#FEC204]/25 flex items-center justify-center text-[#FEC204] shrink-0">
              <Bell size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">
                Yangi uy vazifa va imtihonlardan xabardor bo&apos;ling
              </p>
              <p className="text-[11px] text-white/50 truncate">
                Bildirishnomalarni yoqsangiz, muhim xabarlar darhol keladi.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleEnableNotif}
              className="px-3.5 py-2 rounded-xl bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] text-xs font-bold transition-colors whitespace-nowrap"
            >
              Yoqish
            </button>
            <button
              type="button"
              onClick={() => setShowNotifPrompt(false)}
              aria-label="Yopish"
              className="w-8 h-8 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-white/50 hover:text-white flex items-center justify-center transition-colors"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* 3-Column Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 md:gap-4 w-full">
        <Link
          to="attendance"
          className="bg-[#141417] hover:bg-[#18181d] border border-white/[0.08] hover:border-white/[0.16] rounded-2xl p-4 md:p-5 flex flex-col justify-between transition-all min-h-[124px] group"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] uppercase tracking-[0.14em] font-bold text-white/45">
              Davomat
            </p>
            <ArrowUpRight size={15} className="text-white/25 group-hover:text-[#FEC204] transition-colors" />
          </div>
          <p className="text-2xl md:text-3xl font-extrabold tracking-tight text-white tabular-nums mt-2">
            {attendanceRate}%
          </p>
          <div className="w-full h-1.5 bg-white/[0.08] rounded-full mt-3 overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${attendanceRate}%` }}
              className="bg-[#FEC204] h-full rounded-full"
            />
          </div>
        </Link>

        <Link
          to="payments"
          className="bg-[#141417] hover:bg-[#18181d] border border-white/[0.08] hover:border-white/[0.16] rounded-2xl p-4 md:p-5 flex flex-col justify-between transition-all min-h-[124px] group"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] uppercase tracking-[0.14em] font-bold text-white/45">
              To&apos;lov holati
            </p>
            <ArrowUpRight size={15} className="text-white/25 group-hover:text-[#FEC204] transition-colors" />
          </div>
          <div className="flex items-center gap-2 mt-2">
            {hasPaid ? (
              <>
                <CheckCircle2 size={20} className="text-emerald-400 shrink-0" />
                <p className="text-lg md:text-xl font-bold text-white leading-none">To&apos;langan</p>
              </>
            ) : (
              <>
                <AlertCircle size={20} className="text-rose-400 shrink-0" />
                <p className="text-lg md:text-xl font-bold text-rose-400 leading-none">
                  To&apos;lanmagan
                </p>
              </>
            )}
          </div>
          <p className="text-xs font-medium text-white/45 mt-3">
            {monthNames[todayDate.getMonth()]} oyi uchun
          </p>
        </Link>

        <Link
          to="exams"
          className="bg-[#141417] hover:bg-[#18181d] border border-white/[0.08] hover:border-white/[0.16] rounded-2xl p-4 md:p-5 flex flex-col justify-between transition-all min-h-[124px] group"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] uppercase tracking-[0.14em] font-bold text-white/45">
              Kelgusi imtihonlar
            </p>
            <ArrowUpRight size={15} className="text-white/25 group-hover:text-[#FEC204] transition-colors" />
          </div>
          <p className="text-2xl md:text-3xl font-extrabold tracking-tight text-white tabular-nums mt-2">
            {exams.length}
          </p>
          <p className="text-xs font-medium text-white/45 mt-3 truncate">
            {exams.length > 0 ? exams[0].title : 'Rejalashtirilgan imtihonlar'}
          </p>
        </Link>
      </div>

      {/* News Carousel */}
      {news.length > 0 && currentNews && (
        <div className="bg-[#141417] border border-white/[0.08] rounded-2xl overflow-hidden relative flex flex-col group">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentNewsIndex}
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.25 }}
              className="p-5 md:p-6 pb-14 flex flex-col"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-white/60">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: currentNews.color || '#FEC204' }}
                  />
                  <span>{currentNews.tag || 'Yangilik'}</span>
                </div>
                <span className="text-[11px] font-medium text-white/40 tabular-nums">
                  {new Date(currentNews.publishedAt).toLocaleDateString('uz-UZ')}
                </span>
              </div>
              <h3 className="text-base md:text-lg font-bold text-white leading-snug">
                {currentNews.title}
              </h3>
              <p className="text-xs md:text-sm text-white/60 font-normal mt-2 leading-relaxed pr-2 md:pr-16">
                {currentNews.description}
              </p>
            </motion.div>
          </AnimatePresence>

          <div className="absolute right-4 bottom-4 flex gap-1 bg-black/50 backdrop-blur-sm p-1 rounded-xl border border-white/10 z-10">
            <button
              type="button"
              onClick={prevNews}
              aria-label="Oldingi yangilik"
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors"
            >
              <ChevronLeft size={15} className="text-white" />
            </button>
            <button
              type="button"
              onClick={nextNews}
              aria-label="Keyingi yangilik"
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors"
            >
              <ChevronRight size={15} className="text-white" />
            </button>
          </div>

          <div className="absolute left-5 md:left-6 bottom-5 flex gap-1.5 z-10 items-center">
            {news.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`${idx + 1}-yangilik`}
                onClick={() => handleManualNav(idx)}
                className={`h-1.5 rounded-full cursor-pointer transition-all duration-300 ${
                  idx === currentNewsIndex ? 'bg-[#FEC204] w-5' : 'bg-white/20 w-1.5 hover:bg-white/40'
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {/* Upcoming Exams */}
      {exams.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-sm font-bold text-white/85 tracking-tight">Kelgusi Imtihonlar</h2>
            <Link
              to="exams"
              className="text-xs font-semibold text-[#FEC204] hover:underline whitespace-nowrap"
            >
              Barchasini ko&apos;rish
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {exams.map((exam) => (
              <div
                key={exam.id}
                className="bg-[#141417] border border-white/[0.08] rounded-2xl p-4 md:p-5 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm md:text-base font-bold text-white leading-snug">
                    {exam.title}
                  </h3>
                  <span className="text-[11px] font-semibold text-[#FEC204] whitespace-nowrap shrink-0">
                    {exam.subject}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-medium text-white/55 tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar size={13} className="text-[#FEC204]" />
                    {new Date(exam.date).toLocaleDateString('uz-UZ')}
                  </span>
                  <span className="text-white/20">·</span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock size={13} className="text-[#FEC204]" />
                    {exam.startTime} ({exam.duration} daq)
                  </span>
                  {exam.location && (
                    <>
                      <span className="text-white/20">·</span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin size={13} className="text-[#FEC204]" />
                        {exam.location}
                      </span>
                    </>
                  )}
                  <span className="text-white/20">·</span>
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpen size={13} className="text-[#FEC204]" />
                    {exam.subject}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
