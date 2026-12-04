import toast from 'react-hot-toast';
import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, query, getDocs, where, orderBy } from '../../lib/firebase';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { Exam, Group } from '../../types';
import { Calendar, Clock, MapPin, Book, PlayCircle, Lock, Play, FileText, ClipboardList } from 'lucide-react';
import { motion } from 'motion/react';
import StudentTestTake from './StudentTestTake';
import StudentVocabModal from './StudentVocabModal';
import StudentResultHistoryModal from '../../components/StudentResultHistoryModal';

export default function StudentSAT() {
  const { user } = useAuth();
  const [exams, setExams] = useState<Exam[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [takingExam, setTakingExam] = useState<Exam | null>(null);
  const [activeTab, setActiveTab] = useState<'lessons' | 'exams'>('lessons');
  const [lessons, setLessons] = useState<any[]>([]);
  const [practicingVocab, setPracticingVocab] = useState<any>(null);
  const [results, setResults] = useState<any[]>([]);
  const [testsData, setTestsData] = useState<Record<string, any>>({});
  const [selectedResult, setSelectedResult] = useState<any>(null);

  useEffect(() => {
    const getGroups = async () => {
      const snap = await getDocs(query(collection(db, 'groups')));
      setGroups(snap.docs.map(d => ({ id: d.id, ...d.data() } as Group)));
    };
    getGroups();

    const getTests = async () => {
      const snap = await getDocs(collection(db, 'tests'));
      const td: Record<string, any> = {};
      snap.docs.forEach(d => {
        td[d.id] = d.data();
      });
      setTestsData(td);
    };
    getTests();

    let unsubResults: any;
    if (user?.id) {
      unsubResults = onSnapshot(query(collection(db, 'exam_results'), where('studentId', '==', user.id)), snap => {
        setResults(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      });
    }

    const unsubLessons = onSnapshot(query(collection(db, 'sat_lessons'), orderBy('createdAt', 'asc')), snap => {
      let fetchedLessons = snap.docs.map(d => ({ id: d.id, ...d.data() } as any));
      const userGroups = user?.groups?.length ? user.groups : (user?.groupId ? [user.groupId] : []);

      fetchedLessons = fetchedLessons.filter(lesson =>
        lesson.assignedGroups && lesson.assignedGroups.some((gId: string) => userGroups.includes(gId))
      );

      setLessons(fetchedLessons);
    });

    const unsubExams = onSnapshot(query(collection(db, 'exams')), snap => {
      const allExams = snap.docs.map(d => ({ id: d.id, ...d.data() } as Exam));
      const userGroups = user?.groups?.length ? user.groups : (user?.groupId ? [user.groupId] : []);

      const myExams = allExams.filter(e => e.examType === 'sat' && (!e.groupId || userGroups.includes(e.groupId)));

      myExams.sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : new Date(a.date).getTime();
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : new Date(b.date).getTime();
        return timeB - timeA;
      });

      setExams(myExams);
    });

    return () => {
      unsubExams();
      unsubLessons();
      if (unsubResults) unsubResults();
    };
  }, [user]);

  const getGroupName = (groupId?: string) => {
    if (!groupId) return 'Barcha guruhlar uchun';
    const g = groups.find(x => x.id === groupId);
    return g ? g.name : 'Noma\'lum guruh';
  };

  const now = new Date();
  const upcomingExams = exams.filter(e => new Date(e.date) >= new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  const pastExams = exams.filter(e => new Date(e.date) < new Date(now.getFullYear(), now.getMonth(), now.getDate())).reverse();

  const userGroups = user?.groups?.length ? user.groups : (user?.groupId ? [user.groupId] : []);

  const renderExamCard = (exam: Exam, isPast: boolean) => (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      key={exam.id}
      className={`bg-[#141417] border border-white/[0.08] rounded-2xl p-5 flex flex-col transition-colors ${isPast ? 'opacity-65' : 'hover:border-white/15'}`}
    >
      <div className="mb-3">
        <h3 className="text-base font-bold text-white leading-snug mb-1">{exam.title}</h3>
        <div className="flex items-center gap-1.5 text-xs font-semibold flex-wrap">
          <span className="text-[#FEC204]">{exam.subject}</span>
          <span className="text-white/25">·</span>
          <span className="text-white/55">{getGroupName(exam.groupId)}</span>
        </div>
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
        <div className="flex items-center gap-2">
          <MapPin size={14} className="text-white/40 shrink-0" />
          <span>{exam.location}</span>
        </div>
      </div>

      {exam.description && (
        <p className="text-xs text-white/55 bg-black/30 border border-white/[0.06] p-3 rounded-xl mb-4">{exam.description}</p>
      )}

      {((exam.isOnline || (exam.testSources && exam.testSources.length > 0) || exam.testId) && !isPast) && (
        <button onClick={() => setTakingExam(exam)} className="w-full mt-auto h-11 rounded-xl font-semibold text-sm bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] transition-colors flex items-center justify-center gap-2">
          <Play size={15} fill="currentColor" /> Testni boshlash
        </button>
      )}
    </motion.div>
  );

  return (
    <div className="space-y-6 pb-6">
      {practicingVocab && (
        <StudentVocabModal lesson={practicingVocab} onClose={() => setPracticingVocab(null)} />
      )}
      {takingExam && (
        <StudentTestTake exam={takingExam} onClose={() => setTakingExam(null)} />
      )}
      <div className="flex flex-col md:flex-row justify-between md:items-center gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-white tracking-tight">
            {activeTab === 'exams' ? 'SAT Imtihonlar' : 'SAT Darslar'}
          </h1>
          <p className="text-xs text-white/45 font-medium">Sizning kelgusi imtihon va darslaringiz</p>
        </div>

        <div className="flex items-center gap-1 bg-black/40 p-1 rounded-xl border border-white/[0.08] shrink-0 self-start md:self-auto">
          <button
            onClick={() => setActiveTab('lessons')}
            className={`px-5 h-9 rounded-lg font-semibold text-xs transition-colors ${activeTab === 'lessons' ? 'bg-[#FEC204] text-[#09090b]' : 'text-white/55 hover:text-white'}`}
          >
            Darslar
          </button>
          <button
            onClick={() => setActiveTab('exams')}
            className={`px-5 h-9 rounded-lg font-semibold text-xs transition-colors ${activeTab === 'exams' ? 'bg-[#FEC204] text-[#09090b]' : 'text-white/55 hover:text-white'}`}
          >
            Imtihonlar
          </button>
        </div>
      </div>

      {activeTab === 'exams' && (
        <>
          {upcomingExams.length > 0 && (
            <div className="space-y-3.5">
              <h2 className="text-xs font-semibold text-white/50 uppercase tracking-wider">Kelgusi SAT Imtihonlar</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {upcomingExams.map(exam => renderExamCard(exam, false))}
              </div>
            </div>
          )}

          {pastExams.length > 0 && (
            <div className="space-y-3.5 pt-2">
              <h2 className="text-xs font-semibold text-white/50 uppercase tracking-wider">O'tgan SAT Imtihonlar</h2>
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
        </>
      )}

      {activeTab === 'lessons' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {lessons.map(lesson => (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              key={lesson.id}
              className="bg-[#141417] border border-white/[0.08] rounded-2xl p-5 flex flex-col h-full hover:border-white/15 transition-colors"
            >
              <h3 className="text-lg font-bold text-white mb-4">{lesson.title}</h3>
              <div className="mt-auto space-y-3 flex flex-col justify-end">
                {(() => {
                  const isUnlocked = lesson.activeGroups && lesson.activeGroups.some((gId: string) => userGroups.includes(gId));
                  if (!isUnlocked) {
                    const testInfo = lesson.homeworkTestId ? testsData[lesson.homeworkTestId] : null;
                    return (
                      <div className="flex-1 flex flex-col">
                        <div className="space-y-3 flex flex-col h-full">
                          <div className="flex-1 flex flex-col items-center justify-center bg-black/30 rounded-xl border border-white/[0.06] p-4 min-h-[150px]">
                            <div className="w-11 h-11 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mb-3">
                              <Lock size={18} className="text-white/50" />
                            </div>
                            <p className="text-xs text-white/65 font-semibold uppercase tracking-wider text-center">Dars qulflangan</p>
                            <p className="text-[11px] text-white/40 mt-1 text-center px-3">O'qituvchi darsni boshlamaguncha bu bo'lim yopiq</p>
                          </div>

                          <div className="bg-black/30 rounded-xl p-3.5 border border-white/[0.06] space-y-2 tabular-nums">
                            <div className="flex justify-between items-center text-xs">
                              <span className="text-white/50 flex items-center gap-2">
                                <FileText size={14} className="text-white/35" /> Savollar soni
                              </span>
                              <span className="font-semibold text-white">{testInfo?.questions?.length || '—'} ta</span>
                            </div>
                            <div className="flex justify-between items-center text-xs">
                              <span className="text-white/50 flex items-center gap-2">
                                <Clock size={14} className="text-white/35" /> Ajratilgan vaqt
                              </span>
                              <span className="font-semibold text-white">{testInfo?.duration ? `${testInfo.duration} daqiqa` : 'Cheklanmagan'}</span>
                            </div>
                          </div>

                          <div className="mt-auto space-y-2">
                            <button
                              disabled
                              className="w-full h-11 rounded-xl font-semibold text-sm bg-white/[0.04] text-white/30 border border-white/[0.06] cursor-not-allowed flex items-center justify-center gap-2"
                            >
                              <PlayCircle size={16} /> Uyga vazifani boshlash
                            </button>
                            <button
                              disabled
                              className="w-full h-10 rounded-xl font-semibold text-xs bg-white/[0.03] text-white/25 border border-white/[0.06] cursor-not-allowed flex items-center justify-center gap-2"
                            >
                              <Book size={15} /> Lug'atlarni yodlash
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div className="flex-1 flex flex-col">
                      {(() => {
                        const lessonResults = lesson.homeworkTestId ? results.filter(r => r.testId === lesson.homeworkTestId).sort((a, b) => new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime()) : [];
                        const result = lessonResults[0];
                        const testInfo = lesson.homeworkTestId ? testsData[lesson.homeworkTestId] : null;

                        return (
                          <div className="space-y-3 flex flex-col h-full">
                            {result ? (
                              <div
                                onClick={() => setSelectedResult(result)}
                                className="w-full p-4 rounded-xl bg-[#FEC204]/[0.07] border border-[#FEC204]/25 flex flex-col items-center justify-center gap-1 cursor-pointer hover:bg-[#FEC204]/[0.12] transition-colors tabular-nums"
                              >
                                <span className="text-[11px] font-semibold text-[#FEC204] uppercase tracking-wider">Oxirgi natijangiz</span>
                                <div className="flex items-baseline gap-1 text-white">
                                  <span className="text-3xl font-bold">{result.score}</span>
                                  <span className="text-sm font-medium text-white/50">/{result.total}</span>
                                </div>
                              </div>
                            ) : <div className="flex-1" />}

                            <div className="bg-black/30 rounded-xl p-3.5 border border-white/[0.06] space-y-2 tabular-nums">
                              <div className="flex justify-between items-center text-xs">
                                <span className="text-white/50 flex items-center gap-2">
                                  <FileText size={14} className="text-white/35" /> Savollar soni
                                </span>
                                <span className="font-semibold text-white">{testInfo?.questions?.length || '—'} ta</span>
                              </div>
                              <div className="flex justify-between items-center text-xs">
                                <span className="text-white/50 flex items-center gap-2">
                                  <Clock size={14} className="text-white/35" /> Ajratilgan vaqt
                                </span>
                                <span className="font-semibold text-white">{testInfo?.duration ? `${testInfo.duration} daqiqa` : 'Cheklanmagan'}</span>
                              </div>
                            </div>

                            <div className="mt-auto space-y-2">
                              <button
                                onClick={() => {
                                  if (!lesson.homeworkTestId) {
                                    toast.error("Ushbu dars uchun uyga vazifa biriktirilmagan");
                                    return;
                                  }
                                  setTakingExam({
                                    id: lesson.id + '_hw_' + Date.now(),
                                    title: lesson.title + ' - Uyga vazifa',
                                    testId: lesson.homeworkTestId,
                                    examType: 'sat',
                                    subject: 'Homework',
                                    date: new Date().toISOString(),
                                    duration: testInfo?.duration || 0,
                                    location: 'Online',
                                    groupId: ''
                                  } as Exam);
                                }}
                                className={`w-full h-11 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors ${lesson.homeworkTestId ? 'bg-[#FEC204] text-[#09090b] hover:bg-[#eab308]' : 'bg-white/[0.04] text-white/40 border border-white/[0.06] cursor-not-allowed'}`}
                              >
                                <PlayCircle size={17} /> {result ? 'Qayta ishlash' : 'Uyga vazifani boshlash'}
                              </button>

                              <button
                                onClick={() => setPracticingVocab(lesson)}
                                className="w-full h-10 rounded-xl font-semibold text-xs bg-white/[0.04] text-white/80 hover:bg-white/[0.08] hover:text-white transition-colors border border-white/[0.08] flex items-center justify-center gap-2"
                              >
                                <Book size={15} /> Lug'atlarni yodlash
                              </button>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  );
                })()}
              </div>
            </motion.div>
          ))}
          {lessons.length === 0 && (
            <div className="col-span-full bg-[#141417] border border-dashed border-white/10 rounded-2xl px-6 py-16 flex flex-col items-center justify-center">
              <div className="w-14 h-14 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mb-4">
                <Book size={24} className="text-white/35" />
              </div>
              <h3 className="text-base font-bold text-white mb-1.5">Hali darslar yo'q</h3>
              <p className="text-xs text-white/45 text-center max-w-sm">Sizning guruhlaringiz uchun hali darslar faollashtirilmagan.</p>
            </div>
          )}
        </div>
      )}

      {selectedResult && (
        <StudentResultHistoryModal
          result={selectedResult}
          onClose={() => setSelectedResult(null)}
        />
      )}
    </div>
  );
}
