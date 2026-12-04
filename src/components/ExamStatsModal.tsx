import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs, getDoc, doc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Exam, Group, User, TestData } from '../types';
import { X, Clock, CheckCircle2, XCircle, AlertCircle, Download } from 'lucide-react';
import * as XLSX from 'xlsx';
import Latex from 'react-latex-next';
import 'katex/dist/katex.min.css';

interface Props {
  exam: Exam;
  groupName: string;
  onClose: () => void;
}

export default function ExamStatsModal({ exam, groupName, onClose }: Props) {
  const [loading, setLoading] = useState(true);
  const [results, setResults] = useState<any[]>([]);
  const [students, setStudents] = useState<User[]>([]);
  const [testData, setTestData] = useState<TestData | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        // Fetch test data to know question correctness
        let testIdToFetch = exam.testId;
        if (!testIdToFetch && exam.testSources && exam.testSources.length > 0) {
          testIdToFetch = exam.testSources[0].testId;
        }

        if (testIdToFetch) {
          const testSnap = await getDoc(doc(db, 'tests', testIdToFetch));
          if (testSnap.exists()) {
            setTestData(testSnap.data() as TestData);
          }
        }

        // Fetch students
        let studentsQ;
        if (exam.groupId) {
          studentsQ = query(collection(db, 'users'), where('role', '==', 'student'), where('groupId', '==', exam.groupId));
        } else {
          studentsQ = query(collection(db, 'users'), where('role', '==', 'student'));
        }
        const studentDocs = await getDocs(studentsQ);
        const stData: User[] = [];
        studentDocs.forEach(d => stData.push({ id: d.id, ...(d.data() as any) } as User));
        setStudents(stData);

        // Fetch results
        const resultsQ = query(collection(db, 'exam_results'), where('examId', '==', exam.id));
        const resDocs = await getDocs(resultsQ);
        const rData: any[] = [];
        resDocs.forEach(d => rData.push({ id: d.id, ...d.data() }));
        
        // Group by studentId and keep the best score, but also save all attempts info
        const groupedResults = new Map();
        rData.forEach(r => {
          if (!groupedResults.has(r.studentId)) {
            groupedResults.set(r.studentId, { ...r, allAttemptsDetails: [r] });
          } else {
            const existing = groupedResults.get(r.studentId);
            const currentPercent = existing.total > 0 ? existing.score / existing.total : 0;
            const newPercent = r.total > 0 ? r.score / r.total : 0;
            
            existing.allAttemptsDetails.push(r);
            
            if (newPercent > currentPercent || (newPercent === currentPercent && new Date(r.submittedAt).getTime() > new Date(existing.submittedAt).getTime())) {
              r.attempts = Math.max(r.attempts || 1, existing.attempts || 1);
              r.allAttemptsDetails = existing.allAttemptsDetails;
              groupedResults.set(r.studentId, r);
            } else {
              existing.attempts = Math.max(r.attempts || 1, existing.attempts || 1);
            }
          }
        });
        
        setResults(Array.from(groupedResults.values()).sort((a, b) => b.score - a.score));

      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [exam]);

  const formatTime = (seconds: number) => {
    if (!seconds) return '-';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m} daq ${s} soniya`;
  };

  const getWrongAnswers = (result: any) => {
    // Agar resultda to'g'ridan-to'g'ri wrongAnswers saqlangan bo'lsa (yangi versiya)
    if (result.wrongAnswers && Array.isArray(result.wrongAnswers)) {
      return result.wrongAnswers.map((w: any) => w.questionIndex);
    }
    // Eski versiya
    if (!testData || !result.answers) return [];
    const wrong: number[] = [];
    testData.questions.forEach((q: any, idx: number) => {
      const ans = result.answers[idx];
      
      // We also need to check if the student missed the question entirely
      if (ans === undefined || ans === null) {
        wrong.push(idx + 1);
        return;
      }
      
      if (q.isOpenEnded) {
        if (String(ans).trim() !== String(q.correctAnswerText).trim()) {
          wrong.push(idx + 1);
        }
      } else {
        if (ans !== q.correctOptionIndex) {
          wrong.push(idx + 1);
        }
      }
    });
    return wrong;
  };

  const exportToExcel = () => {
    // Topshirganlar
    const submittedData = results.map(r => {
      const wrongAnswers = getWrongAnswers(r);
      return {
        'Ism-sharifi': r.studentName,
        'Natija (To\'g\'ri javoblar)': `${r.score}/${r.total}`,
        'Foiz': `${Math.round((r.score / r.total) * 100)}%`,
        'Vaqt': formatTime(r.timeSpent),
        'Urinishlar soni': r.attempts || 1,
        'Xato qilingan savollar': wrongAnswers.join(', '),
        'Topshirilgan vaqt': new Date(r.submittedAt).toLocaleString('uz-UZ')
      };
    });

    // Topshirmaganlar
    const unsubmittedStudents = students.filter(s => !results.some(r => r.studentId === s.id));
    const unsubmittedData = unsubmittedStudents.map(s => ({
      'Ism-sharifi': s.fullName,
      'Holat': 'Topshirmagan'
    }));

    const wb = XLSX.utils.book_new();
    
    if (submittedData.length > 0) {
      const wsSubmitted = XLSX.utils.json_to_sheet(submittedData);
      XLSX.utils.book_append_sheet(wb, wsSubmitted, "Topshirganlar");
    }

    if (unsubmittedData.length > 0) {
      const wsUnsubmitted = XLSX.utils.json_to_sheet(unsubmittedData);
      XLSX.utils.book_append_sheet(wb, wsUnsubmitted, "Topshirmaganlar");
    }

    if (submittedData.length === 0 && unsubmittedData.length === 0) {
       const wsEmpty = XLSX.utils.json_to_sheet([{'Xabar': "Ma'lumot topilmadi"}]);
       XLSX.utils.book_append_sheet(wb, wsEmpty, "Natijalar");
    }

    XLSX.writeFile(wb, `${exam.title} - Natijalar.xlsx`);
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-[#141417] rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col border border-white/[0.08] shadow-2xl">
        <div className="p-5 sm:p-6 border-b border-white/[0.08] flex items-center justify-between bg-[#141417]">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-white">{exam.title} — Statistikalar</h2>
            <p className="text-xs sm:text-sm text-white/50 mt-0.5">Guruh: {groupName || 'Barcha guruhlar'}</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={exportToExcel} className="flex items-center gap-2 px-3.5 h-9 bg-[#FEC204]/10 hover:bg-[#FEC204]/20 border border-[#FEC204]/20 text-[#FEC204] rounded-xl transition-colors text-xs sm:text-sm font-semibold">
              <Download size={15} />
              Excel (.xlsx)
            </button>
            <button onClick={onClose} className="w-9 h-9 bg-white/[0.04] border border-white/[0.08] hover:bg-white/10 rounded-xl flex items-center justify-center transition-colors text-white/60 hover:text-white">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-8 custom-scrollbar">
          {loading ? (
            <div className="flex justify-center py-12">
              <div className="w-8 h-8 border-2 border-[#FEC204] border-t-transparent rounded-full animate-spin"></div>
            </div>
          ) : (
            <>
              {/* To'g'ri javoblar kaliti */}
              {exam.testSources && exam.testSources.length > 0 ? (
                <div className="bg-black/30 border border-[#FEC204]/25 rounded-xl p-4">
                  <h3 className="text-xs font-bold text-[#FEC204] uppercase tracking-wider mb-1">
                    Blok test
                  </h3>
                  <p className="text-white/60 text-sm">
                    Bu imtihon turli testlardan yig'ilgan (aralash). Har bir o'quvchiga savollar tasodifiy tartibda berilgani sababli umumiy javoblar kaliti yo'q.
                  </p>
                </div>
              ) : testData && testData.questions && testData.questions.length > 0 ? (
                <div>
                  <h3 className="text-xs font-semibold text-white/50 uppercase tracking-wider mb-3">
                    To'g'ri javoblar kaliti
                  </h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-2">
                    {testData.questions.map((q, idx) => {
                      let correctStr = '';
                      if (q.isOpenEnded) {
                        correctStr = String(q.correctAnswerText || '');
                      } else {
                        const labels = ['A', 'B', 'C', 'D', 'E', 'F'];
                        const optLabel = labels[q.correctOptionIndex] || '?';
                        const optText = q.options && q.options[q.correctOptionIndex] ? q.options[q.correctOptionIndex] : '';
                        correctStr = `${optLabel}) ${optText}`;
                      }

                      return (
                        <div key={idx} className="bg-black/30 border border-white/[0.06] rounded-xl p-2.5 flex items-start gap-2">
                          <span className="text-[#FEC204] text-xs font-bold mt-0.5 tabular-nums">
                            {idx + 1}.
                          </span>
                          <span className="text-white/85 text-xs font-medium leading-snug break-words overflow-x-auto no-scrollbar">
                            <Latex>{correctStr}</Latex>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="text-white/45 text-xs italic">
                  (Test savollari topilmadi. Kalitni ko'rsatish imkonsiz)
                </div>
              )}

              {/* Natijalar */}
              <div>
                <h3 className="text-base font-bold text-white mb-3.5 flex items-center gap-2">
                  <CheckCircle2 className="text-emerald-400" size={18} />
                  Topshirgan o'quvchilar <span className="tabular-nums text-white/60">({results.length})</span>
                </h3>
                {results.length === 0 ? (
                  <p className="text-white/45 text-sm">Hali hech kim imtihonni topshirmagan.</p>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5">
                    {results.map(r => {
                      const wrongAnswers = getWrongAnswers(r);
                      return (
                        <div key={r.id} className={`p-4 rounded-xl border flex flex-col md:flex-row gap-4 md:items-center ${wrongAnswers.length > 0 ? 'bg-red-500/[0.04] border-red-500/15' : 'bg-black/30 border-white/[0.06]'}`}>
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold text-white text-sm">{r.studentName}</div>
                            <div className="text-xs text-white/45 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                              <span className="flex items-center gap-1"><Clock size={12}/> {new Date(r.submittedAt).toLocaleString('uz-UZ')}</span>
                              <span>Vaqt: {formatTime(r.timeSpent)}</span>
                              {r.attempts > 1 ? (
                                <span>Eng yuqori natija ({r.attempts} ta urinishdan)</span>
                              ) : (
                                <span>1 ta urinish</span>
                              )}
                            </div>

                            {r.allAttemptsDetails && r.allAttemptsDetails.length > 1 && (
                              <div className="mt-2.5 flex flex-col gap-1">
                                <div className="text-[10px] uppercase font-semibold text-white/35">Barcha urinishlar tarixi:</div>
                                <div className="flex flex-col gap-1 max-h-[84px] overflow-y-auto custom-scrollbar">
                                  {r.allAttemptsDetails
                                    .sort((a: any, b: any) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())
                                    .map((att: any, idx: number) => (
                                      <div key={idx} className="flex items-center gap-3 text-[11px] text-white/45 bg-black/40 border border-white/[0.05] px-2.5 py-1.5 rounded-lg tabular-nums">
                                        <span className="font-semibold text-white/75">{att.score}/{att.total}</span>
                                        <span className="flex items-center gap-1"><Clock size={10}/> {new Date(att.submittedAt).toLocaleString('uz-UZ')}</span>
                                        <span>Vaqt: {formatTime(att.timeSpent)}</span>
                                      </div>
                                    ))}
                                </div>
                              </div>
                            )}
                          </div>

                          {wrongAnswers.length > 0 ? (
                            <div className="w-full md:w-auto flex-1 md:max-w-[250px]">
                              <div className="text-[11px] text-red-400 mb-1.5 font-semibold">Xato qilingan savollar:</div>
                              <div className="flex flex-wrap gap-1 max-h-[60px] overflow-y-auto custom-scrollbar tabular-nums">
                                {wrongAnswers.map((w: any) => (
                                  <span key={w} className="px-2 py-0.5 bg-red-500/10 text-red-400 text-[11px] rounded-md border border-red-500/20 font-medium">{w}</span>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div className="w-full md:w-auto flex-1 md:max-w-[250px]" />
                          )}

                          <div className="text-right shrink-0">
                            <div className="text-xl font-bold text-[#FEC204] tabular-nums">{r.score}/{r.total}</div>
                            <div className="text-[11px] text-white/45">To'g'ri javoblar</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Topshirmaganlar */}
              <div>
                <h3 className="text-base font-bold text-white mb-3.5 flex items-center gap-2">
                  <AlertCircle className="text-red-400" size={18} />
                  Topshirmagan o'quvchilar <span className="tabular-nums text-white/60">({students.filter(s => !results.some(r => r.studentId === s.id)).length})</span>
                </h3>
                <div className="flex flex-wrap gap-2">
                  {students.filter(s => !results.some(r => r.studentId === s.id)).map(s => (
                    <div key={s.id} className="px-3 py-1.5 bg-red-500/10 border border-red-500/20 text-red-400 rounded-xl text-xs font-medium">
                      {s.fullName}
                    </div>
                  ))}
                  {students.filter(s => !results.some(r => r.studentId === s.id)).length === 0 && (
                    <p className="text-white/45 text-sm">Barcha o'quvchilar topshirgan.</p>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
