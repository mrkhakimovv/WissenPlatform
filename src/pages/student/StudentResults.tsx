import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { Exam } from '../../types';
import { Clock, Trophy, RotateCw } from 'lucide-react';
import { motion } from 'motion/react';

export default function StudentResults() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'results' | 'rating'>('results');
  const [results, setResults] = useState<any[]>([]);
  const [ratings, setRatings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchResults = async () => {
      if (!user?.id) return;
      try {
        setLoading(true);
        if (activeTab === 'results') {
          const q = query(
            collection(db, 'exam_results'),
            where('studentId', '==', user.id)
          );
          const snap = await getDocs(q);

          const examsSnap = await getDocs(collection(db, 'exams'));
          const examsMap = new Map<string, Exam>();
          examsSnap.docs.forEach(d => examsMap.set(d.id, { id: d.id, ...d.data() } as Exam));

          const resData = snap.docs.map(d => {
            const data = d.data();
            return {
              id: d.id,
              ...data,
              examTitle: data.examTitle || examsMap.get(data.examId)?.title || "Noma'lum imtihon",
              examSubject: data.examSubject || examsMap.get(data.examId)?.subject || '',
              examDate: data.examDate || examsMap.get(data.examId)?.date || data.submittedAt || '',
              examTestId: data.testId || examsMap.get(data.examId)?.testId || null,
              examType: examsMap.get(data.examId)?.examType,
            };
          }).filter(r => r.examType !== 'certificate');

          const grouped = new Map();
          resData.forEach((res: any) => {
            if (!grouped.has(res.examId)) {
              grouped.set(res.examId, { ...res, allScores: [`${res.score}/${res.total}`] });
            } else {
              const currentBest = grouped.get(res.examId);
              const currentPercent = currentBest.total > 0 ? currentBest.score / currentBest.total : 0;
              const newPercent = res.total > 0 ? res.score / res.total : 0;

              currentBest.allScores.push(`${res.score}/${res.total}`);

              if (newPercent > currentPercent || (newPercent === currentPercent && new Date(res.submittedAt).getTime() > new Date(currentBest.submittedAt).getTime())) {
                const updated = { ...res, allScores: currentBest.allScores };
                grouped.set(res.examId, updated);
              } else {
                grouped.set(res.examId, currentBest);
              }
            }
          });

          const bestResults = Array.from(grouped.values());
          bestResults.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
          setResults(bestResults);
        } else {
          const snap = await getDocs(collection(db, 'exam_results'));
          const bestPerStudentExam = new Map();

          snap.docs.forEach(d => {
            const data = d.data();
            if (!data.studentId || !data.examId) return;
            const key = `${data.studentId}_${data.examId}`;
            const currentBest = bestPerStudentExam.get(key) || { score: -1, total: 0 };
            const p1 = currentBest.total > 0 ? currentBest.score / currentBest.total : 0;
            const p2 = data.total > 0 ? data.score / data.total : 0;
            if (p2 > p1 || currentBest.score === -1) {
              bestPerStudentExam.set(key, { studentId: data.studentId, studentName: data.studentName, score: data.score, total: data.total });
            }
          });

          const finalRatings = new Map();
          bestPerStudentExam.forEach(val => {
            const student = finalRatings.get(val.studentId) || { studentId: val.studentId, studentName: val.studentName, totalScore: 0, maxScore: 0, examsCount: 0 };
            student.totalScore += val.score;
            student.maxScore += val.total;
            student.examsCount += 1;
            finalRatings.set(val.studentId, student);
          });

          const ratingsList = Array.from(finalRatings.values()).map(r => ({
            ...r,
            percent: r.maxScore > 0 ? Math.round((r.totalScore / r.maxScore) * 100) : 0
          }));

          ratingsList.sort((a, b) => {
            if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
            return b.percent - a.percent;
          });
          setRatings(ratingsList);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchResults();
  }, [user, activeTab]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-[#FEC204] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-white tracking-tight">
            {activeTab === 'results' ? 'Natijalar' : 'Reyting'}
          </h1>
          <p className="text-xs text-white/45 font-medium">
            {activeTab === 'results' ? 'Sizning ishlagan testlaringiz natijalari' : "Barcha o'quvchilarning test ishlash reytingi"}
          </p>
        </div>

        <div className="flex items-center gap-1 bg-black/40 p-1 rounded-xl border border-white/[0.08] self-start">
          <button
            onClick={() => setActiveTab('results')}
            className={`px-4 h-9 rounded-lg text-xs font-semibold transition-colors ${activeTab === 'results' ? 'bg-[#FEC204] text-[#09090b]' : 'text-white/55 hover:text-white'}`}
          >
            Natijalar
          </button>
          <button
            onClick={() => setActiveTab('rating')}
            className={`px-4 h-9 rounded-lg text-xs font-semibold transition-colors ${activeTab === 'rating' ? 'bg-[#FEC204] text-[#09090b]' : 'text-white/55 hover:text-white'}`}
          >
            Reyting
          </button>
        </div>
      </div>

      {activeTab === 'results' ? (
        results.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {results.map((res) => {
              const dateStr = new Date(res.submittedAt).toLocaleDateString('uz-UZ', {
                year: 'numeric', month: 'long', day: 'numeric',
                hour: '2-digit', minute: '2-digit'
              });
              const percent = res.total > 0 ? Math.round((res.score / res.total) * 100) : 0;

              return (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  key={res.id}
                  className="bg-[#141417] border border-white/[0.08] rounded-2xl p-5 hover:border-white/15 transition-colors"
                >
                  <div className="flex justify-between items-start gap-3 mb-4">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-white leading-snug mb-1">{res.examTitle}</h3>
                      <div className="flex items-center gap-1.5 text-xs font-semibold flex-wrap">
                        <span className="text-[#FEC204]">
                          {res.examTestId
                            ? (res.examSubject === 'Mavzulashtirilgan' ? 'Mavzulashtirilgan test' : res.examSubject)
                            : 'Imtihon'}
                        </span>
                        {!res.examTestId && res.examSubject && (
                          <>
                            <span className="text-white/25">·</span>
                            <span className="text-[#FEC204]">{res.examSubject}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="text-2xl font-bold text-white leading-none">
                        {res.score} <span className="text-sm text-white/40 font-medium">/ {res.total}</span>
                      </div>
                      <div className="text-xs font-semibold text-[#FEC204] mt-1">{percent}%</div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 tabular-nums">
                    <div className="flex items-center gap-2 text-xs text-white/55 bg-black/30 border border-white/[0.06] px-3 py-2 rounded-xl">
                      <Clock size={14} className="text-white/35 shrink-0" />
                      <span>Topshirildi: {dateStr}</span>
                    </div>
                    {res.allScores && res.allScores.length > 1 && (
                      <div className="flex flex-col gap-1 text-xs text-white/55 bg-black/30 border border-white/[0.06] px-3 py-2 rounded-xl">
                        <div className="flex items-center gap-2">
                          <RotateCw size={13} className="text-white/35 shrink-0" />
                          <span>Eng yuqori natija ({res.attempts}-urinishda)</span>
                        </div>
                        <div className="pl-5 text-[11px] text-white/40">
                          Barcha natijalar: {res.allScores.join(', ')}
                        </div>
                      </div>
                    )}
                    {(!res.allScores || res.allScores.length <= 1) && res.attempts > 0 && (
                      <div className="flex items-center gap-2 text-xs text-white/55 bg-black/30 border border-white/[0.06] px-3 py-2 rounded-xl">
                        <RotateCw size={13} className="text-white/35 shrink-0" />
                        <span>1 ta urinish</span>
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        ) : (
          <div className="bg-[#141417] border border-dashed border-white/10 rounded-2xl px-6 py-16 flex flex-col items-center justify-center">
            <div className="w-14 h-14 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mb-4">
              <Trophy size={24} className="text-white/35" />
            </div>
            <h3 className="text-base font-bold text-white mb-1.5">Natijalar yo'q</h3>
            <p className="text-xs text-white/45 text-center max-w-sm">Siz hali hech qanday onlayn imtihon topshirmagansiz.</p>
          </div>
        )
      ) : (
        ratings.length > 0 ? (
          <div className="flex flex-col gap-2.5">
            {ratings.map((r, i) => {
              const isMe = user?.id === r.studentId;
              return (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  key={r.studentId}
                  className={`rounded-2xl p-4 flex items-center gap-4 border transition-colors ${
                    isMe
                      ? 'bg-[#FEC204]/[0.08] border-[#FEC204]/30'
                      : 'bg-[#141417] border-white/[0.08]'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 tabular-nums border ${
                    i === 0
                      ? 'bg-[#FEC204] border-[#FEC204] text-[#09090b]'
                      : i === 1
                        ? 'bg-zinc-300 border-zinc-300 text-[#09090b]'
                        : i === 2
                          ? 'bg-amber-700/80 border-amber-600 text-white'
                          : 'bg-black/40 border-white/10 text-white/60'
                  }`}>
                    {i + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-white leading-tight truncate">{r.studentName || 'Nomsiz o\'quvchi'}</h4>
                      {isMe && (
                        <span className="px-2 py-0.5 rounded-md bg-[#FEC204]/20 text-[#FEC204] text-[10px] font-bold">Siz</span>
                      )}
                    </div>
                    <p className="text-xs text-white/45 mt-1 tabular-nums">{r.examsCount} ta test ishlagan</p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-base font-bold text-white leading-none">
                      {r.totalScore} <span className="text-xs text-white/40 font-medium">/ {r.maxScore}</span>
                    </div>
                    <div className="text-xs font-semibold text-[#FEC204] mt-1">{r.percent}%</div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        ) : (
          <div className="bg-[#141417] border border-dashed border-white/10 rounded-2xl px-6 py-16 flex flex-col items-center justify-center">
            <div className="w-14 h-14 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mb-4">
              <Trophy size={24} className="text-[#FEC204]" />
            </div>
            <h3 className="text-base font-bold text-white mb-1.5">Reyting bo'sh</h3>
            <p className="text-xs text-white/45 text-center max-w-sm">Hali hech kim test ishlamagan ko'rinadi.</p>
          </div>
        )
      )}
    </div>
  );
}
