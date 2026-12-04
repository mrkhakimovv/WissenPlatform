import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { collection, onSnapshot, query, getDocs, where } from '../../lib/firebase';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { Exam, Group } from '../../types';
import { Calendar, Clock, RefreshCw, Play, ClipboardList } from 'lucide-react';
import { motion } from 'motion/react';
import StudentTestTake from './StudentTestTake';

export default function StudentExams() {
  const { user } = useAuth();
  const [exams, setExams] = useState<Exam[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [takingExam, setTakingExam] = useState<Exam | null>(null);

  useEffect(() => {
    if (!user) return;

    const getGroups = async () => {
      const snap = await getDocs(query(collection(db, 'groups')));
      setGroups(snap.docs.map(d => ({ id: d.id, ...d.data() } as Group)));
    };
    getGroups();

    const unsubExams = onSnapshot(query(collection(db, 'exams')), snap => {
      const allExams = snap.docs.map(d => ({ id: d.id, ...d.data() } as Exam));
      const userGroups = user?.groups?.length ? user.groups : (user?.groupId ? [user.groupId] : []);

      const myExams = allExams.filter(e => {
        if (e.examType === 'sat' || e.examType === 'certificate') return false;
        const hasGroup = (e.groupIds && e.groupIds.length > 0) || e.groupId;
        if (!hasGroup) return true;
        if (e.groupIds && e.groupIds.length > 0) {
          return e.groupIds.some(id => userGroups.includes(id));
        }
        return e.groupId && userGroups.includes(e.groupId);
      });

      myExams.sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : new Date(a.date).getTime();
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : new Date(b.date).getTime();
        return timeB - timeA;
      });

      setExams(myExams);
    });

    const unsubResults = onSnapshot(query(collection(db, 'exam_results'), where('studentId', '==', user.id)), snap => {
      setResults(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });

    return () => {
      unsubExams();
      unsubResults();
    };
  }, [user]);

  const getGroupsName = (exam: Exam) => {
    if (exam.groupIds && exam.groupIds.length > 0) {
      return exam.groupIds.map(id => groups.find(g => g.id === id)?.name).filter(Boolean).join(', ');
    }
    if (exam.groupId) {
      return groups.find(g => g.id === exam.groupId)?.name || 'Noma\'lum guruh';
    }
    return 'Barcha guruhlar uchun';
  };

  const upcomingExams = exams.filter(e => e.status !== 'ended');
  const pastExams = exams.filter(e => e.status === 'ended').reverse();

  const renderExamCard = (exam: Exam, isPast: boolean) => {
    const attemptsCount = results.filter(r => r.examId === exam.id).length;
    const maxAttempts = exam.maxAttempts || 1;
    const isAllowedRetake = exam.allowedRetakes?.includes(user?.id || "");
    const canAttempt = attemptsCount < maxAttempts || isAllowedRetake;

    const isOnlineTest = exam.isOnline || (exam.testSources && exam.testSources.length > 0) || exam.testId;
    const showNewTag = !isPast && isOnlineTest && attemptsCount === 0;
    const disabled = !canAttempt || (exam.status === 'ended' && !isAllowedRetake);

    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        key={exam.id}
        className={`bg-[#141417] border border-white/[0.08] rounded-2xl p-5 flex flex-col transition-colors ${isPast ? 'opacity-65' : 'hover:border-white/15'}`}
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-white leading-snug mb-1">{exam.title}</h3>
            <div className="flex items-center gap-1.5 text-xs font-medium flex-wrap">
              <span className="text-[#FEC204] font-semibold">
                {exam.testId
                  ? (exam.subject === 'Mavzulashtirilgan' ? 'Mavzulashtirilgan test' : exam.subject)
                  : 'Imtihon'}
              </span>
              {!exam.testId && exam.subject && (
                <>
                  <span className="text-white/25">·</span>
                  <span className="text-[#FEC204] font-semibold">{exam.subject}</span>
                </>
              )}
              <span className="text-white/25">·</span>
              <span className="text-white/55">{getGroupsName(exam)}</span>
            </div>
          </div>
          {showNewTag && (
            <span className="px-2.5 py-0.5 rounded-lg bg-[#FEC204]/15 border border-[#FEC204]/25 text-[#FEC204] text-[11px] font-semibold shrink-0">
              Yangi
            </span>
          )}
        </div>

        <div className="space-y-2 mb-4 text-sm text-white/65 tabular-nums">
          <div className="flex items-center gap-2">
            <Calendar size={14} className="text-white/40 shrink-0" />
            <span>{new Date(exam.date).toLocaleDateString('uz-UZ')}</span>
          </div>
          <div className="flex items-center gap-2">
            <Clock size={14} className="text-white/40 shrink-0" />
            <span>{exam.startTime} · Davomiyligi: {exam.duration} daqiqa</span>
          </div>

          {isOnlineTest && (
            <div className="flex items-center gap-2">
              <RefreshCw size={14} className="text-white/40 shrink-0" />
              <span>Urinishlar: {attemptsCount} / {maxAttempts}</span>
            </div>
          )}
        </div>

        {exam.description && (
          <p className="text-xs text-white/55 bg-black/30 border border-white/[0.06] p-3 rounded-xl mb-4 leading-relaxed">
            {exam.description}
          </p>
        )}

        {isOnlineTest && (
          <button
            onClick={() => {
              if (exam.status === 'ended' && !isAllowedRetake) {
                toast.error("Ushbu imtihon admin tomonidan yakunlangan.");
              } else if (canAttempt) {
                setTakingExam(exam);
              } else {
                toast.error(`Siz ushbu testni ${maxAttempts} marta ishlagansiz. Boshqa urinish qolmadi.`);
              }
            }}
            className={`w-full mt-auto h-11 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors border ${
              disabled
                ? 'bg-white/[0.03] text-white/35 border-white/[0.06] cursor-not-allowed'
                : attemptsCount > 0
                  ? 'bg-white/[0.04] text-white border-white/10 hover:bg-white/[0.08]'
                  : 'bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] border-transparent'
            }`}
          >
            {(exam.status === 'ended' && !isAllowedRetake) ? (
              'Yakunlangan'
            ) : attemptsCount > 0 ? (
              canAttempt ? (
                <>
                  <RefreshCw size={15} /> Qayta ishlash
                </>
              ) : 'Urinishlar tugagan'
            ) : (
              <>
                <Play size={15} fill="currentColor" /> Testni boshlash
              </>
            )}
          </button>
        )}
      </motion.div>
    );
  };

  return (
    <div className="space-y-6 pb-6">
      {takingExam && (
        <StudentTestTake exam={takingExam} onClose={() => setTakingExam(null)} />
      )}
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-white tracking-tight">Imtihonlar</h1>
        <p className="text-xs text-white/45 font-medium">Sizning kelgusi imtihon va olimpiadalaringiz</p>
      </div>

      {upcomingExams.length > 0 && (
        <div className="space-y-3.5">
          <h2 className="text-xs font-semibold text-white/50 uppercase tracking-wider">Faol Imtihonlar</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {upcomingExams.map(exam => renderExamCard(exam, false))}
          </div>
        </div>
      )}

      {pastExams.length > 0 && (
        <div className="space-y-3.5 pt-2">
          <h2 className="text-xs font-semibold text-white/50 uppercase tracking-wider">O'tgan Imtihonlar</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pastExams.map(exam => renderExamCard(exam, true))}
          </div>
        </div>
      )}

      {exams.length === 0 && (
        <div className="bg-[#141417] border border-dashed border-white/10 rounded-2xl px-6 py-16 flex flex-col items-center justify-center">
          <div className="w-14 h-14 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mb-4">
            <ClipboardList size={24} className="text-white/35" />
          </div>
          <h3 className="text-base font-bold text-white mb-1.5">Hali imtihonlar yo'q</h3>
          <p className="text-xs text-white/45 text-center max-w-sm">Sizning guruhlaringiz uchun hali imtihonlar belgilanmagan.</p>
        </div>
      )}
    </div>
  );
}
