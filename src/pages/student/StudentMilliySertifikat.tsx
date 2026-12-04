import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { db } from '../../lib/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { Exam } from '../../types';
import { Award, Clock, Calendar, X, BarChart3 } from 'lucide-react';
import StudentCertificateTake from './StudentCertificateTake';
import { RaschReport, RaschResult } from '../../lib/rasch';
import RaschStatsPanel from '../../components/RaschStatsPanel';
import { createPortal } from 'react-dom';

export default function StudentMilliySertifikat() {
  const { user } = useAuth();
  const [exams, setExams] = useState<Exam[]>([]);
  const [myResults, setMyResults] = useState<any[]>([]);
  const [takingExam, setTakingExam] = useState<Exam | null>(null);
  const [viewingStats, setViewingStats] = useState<Exam | null>(null);

  useEffect(() => {
    if (!user?.groupId && (!user?.groups || user.groups.length === 0)) return;
    const userGroups = user.groups?.length ? user.groups : [user.groupId];
    const q = query(collection(db, 'exams'), where('examType', '==', 'certificate'));
    const unsub = onSnapshot(q, (snap) => {
      const allExams = snap.docs.map(d => ({ id: d.id, ...d.data() } as Exam));
      const myExams = allExams.filter(e => e.groupIds?.some(g => userGroups.includes(g)));
      setExams(myExams.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
    });
    return unsub;
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(query(collection(db, 'exam_results'), where('studentId', '==', user.id)), (snap) => {
      setMyResults(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    return unsub;
  }, [user]);

  const getMyResult = (exam: Exam): RaschResult | undefined => {
    const rep = exam.raschReport as RaschReport | undefined;
    if (exam.status !== 'ended' || !rep?.results) return undefined;
    return rep.results.find(r => r.studentId === user?.id);
  };

  if (takingExam) {
    return <StudentCertificateTake exam={takingExam} onClose={() => setTakingExam(null)} />;
  }

  return (
    <div className="space-y-6 pb-6">
      <div className="flex items-center gap-3.5">
        <div className="w-11 h-11 rounded-xl bg-[#FEC204]/10 border border-[#FEC204]/25 flex items-center justify-center shrink-0">
          <Award className="text-[#FEC204]" size={22} />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Milliy Sertifikat</h1>
          <p className="text-xs text-white/45 font-medium">Rasch modeli asosida baholanuvchi maxsus imtihonlar va natijalar</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {exams.length === 0 ? (
          <div className="col-span-full bg-[#141417] border border-dashed border-white/10 rounded-2xl px-6 py-16 flex flex-col items-center justify-center">
            <div className="w-14 h-14 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mb-4">
              <Award size={24} className="text-white/35" />
            </div>
            <h3 className="text-base font-bold text-white mb-1">Hozircha faol sertifikat imtihonlari yo'q</h3>
            <p className="text-xs text-white/45">Yangi Rasch imtihonlari tayinlanganda shu yerda ko'rinadi.</p>
          </div>
        ) : (
          exams.map(exam => {
            const result = myResults.find(r => r.examId === exam.id);
            const ended = exam.status === 'ended';
            const isAllowedRetake = exam.allowedRetakes?.includes(user?.id || "");
            const myR = getMyResult(exam);

            return (
              <div key={exam.id} className="bg-[#141417] p-5 rounded-2xl border border-white/[0.08] hover:border-white/15 transition-colors flex flex-col">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold text-white leading-snug mb-1">{exam.title}</h3>
                    <p className="text-xs text-[#FEC204] font-semibold">{exam.subject}</p>
                  </div>
                  {result && (
                    <span className="px-2.5 py-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg text-[11px] font-semibold shrink-0">
                      Topshirilgan
                    </span>
                  )}
                </div>

                <div className="space-y-2 text-white/65 text-sm mb-5 tabular-nums">
                  <div className="flex items-center gap-2">
                    <Calendar size={14} className="text-white/40 shrink-0" />
                    <span>{exam.date}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock size={14} className="text-white/40 shrink-0" />
                    <span>{exam.startTime} · Davomiyligi: {exam.duration} daqiqa</span>
                  </div>
                </div>

                <div className="mt-auto">
                  {!result && (!ended || isAllowedRetake) && (
                    <button onClick={() => setTakingExam(exam)} className="w-full h-11 bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] font-semibold text-sm rounded-xl transition-colors">
                      Imtihonni Boshlash
                    </button>
                  )}
                  {!result && ended && !isAllowedRetake && (
                    <div className="p-3.5 bg-black/30 border border-white/[0.06] text-white/45 rounded-xl text-center text-xs">
                      Imtihon yakunlangan. Siz bu imtihonni topshirmagansiz.
                    </div>
                  )}
                  {result && !ended && (
                    <div className="p-3.5 bg-[#FEC204]/10 border border-[#FEC204]/20 text-[#FEC204] rounded-xl text-center text-xs font-medium">
                      Topshirildi. Natijangiz imtihon <strong className="font-bold">yakunlangandan keyin</strong> chiqadi.
                    </div>
                  )}
                  {result && ended && myR && (
                    <div className="bg-black/30 p-4 rounded-xl border border-white/[0.06]">
                      <div className="flex justify-between items-center mb-3.5 border-b border-white/[0.06] pb-3.5 tabular-nums">
                        <div>
                          <p className="text-white/45 text-[11px] uppercase tracking-wider font-semibold mb-1">Ball (T-shkala)</p>
                          <p className="text-2xl font-bold text-white">{myR.ball.toFixed(1)}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-white/45 text-[11px] uppercase tracking-wider font-semibold mb-1">Daraja</p>
                          <div className={`text-2xl font-bold ${['A+', 'A', 'B+'].includes(myR.grade) ? 'text-emerald-400' : myR.grade === 'NC' ? 'text-red-400' : 'text-[#FEC204]'}`}>
                            {myR.grade}
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-xs mb-3.5 tabular-nums">
                        <div>
                          <span className="text-white/45">To'g'ri javoblar:</span>
                          <p className="font-semibold text-white mt-0.5">{myR.correct} / {exam.raschReport?.stats?.numItems ?? 55}</p>
                        </div>
                        <div>
                          <span className="text-white/45">Qobiliyat (θ):</span>
                          <p className="font-semibold text-white mt-0.5">{myR.theta.toFixed(2)}</p>
                        </div>
                      </div>
                      <button onClick={() => setViewingStats(exam)} className="w-full h-10 bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.08] text-white font-semibold rounded-xl text-xs flex items-center justify-center gap-2 transition-colors">
                        <BarChart3 size={15} /> Batafsil statistika
                      </button>
                    </div>
                  )}
                  {result && ended && !myR && !isAllowedRetake && (
                    <div className="p-3.5 bg-black/30 border border-white/[0.06] text-white/45 rounded-xl text-center text-xs">Natijangiz topilmadi.</div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {viewingStats && viewingStats.raschReport && createPortal(
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[9999] flex items-center justify-center p-4" onClick={() => setViewingStats(null)}>
          <div className="bg-[#141417] rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col border border-white/[0.08] shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-5 border-b border-white/[0.08] shrink-0">
              <div>
                <h2 className="text-lg font-bold text-white">{viewingStats.title} — statistika</h2>
                <p className="text-white/50 text-xs mt-0.5 tabular-nums">{viewingStats.subject} · {viewingStats.date}</p>
              </div>
              <button onClick={() => setViewingStats(null)} className="w-9 h-9 text-white/60 hover:text-white bg-white/[0.04] border border-white/[0.08] hover:bg-white/10 rounded-xl flex items-center justify-center transition-colors">
                <X size={18} />
              </button>
            </div>
            <div className="p-5 flex-1 overflow-y-auto custom-scrollbar">
              <RaschStatsPanel report={viewingStats.raschReport as RaschReport} highlightStudentId={user?.id} examTitle={viewingStats.title} />
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}