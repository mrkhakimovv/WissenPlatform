import React, { useMemo, useState } from 'react';
import { Group } from '../../types';
import { X, FileText, Search, CheckCircle2, Clock, Users, Award } from 'lucide-react';

interface LessonResultItem {
  student: {
    id: string;
    fullName?: string;
    uGroups: string[];
  };
  results: Array<{
    id?: string;
    score: number;
    total: number;
    submittedAt?: string;
  }>;
}

interface AdminSATResultsModalProps {
  lesson: any;
  groups: Group[];
  resultsData: LessonResultItem[];
  isLoading: boolean;
  onClose: () => void;
  onDownloadExcel: (lesson: any) => void;
}

export default function AdminSATResultsModal({
  lesson,
  groups,
  resultsData,
  isLoading,
  onClose,
  onDownloadExcel,
}: AdminSATResultsModalProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'submitted' | 'pending'>('all');

  const summary = useMemo(() => {
    const total = resultsData.length;
    let submitted = 0;
    let percentageSum = 0;

    resultsData.forEach((item) => {
      if (item.results.length > 0) {
        submitted += 1;
        const best = item.results.reduce((prev, cur) => (cur.score > prev.score ? cur : prev));
        if (best.total > 0) {
          percentageSum += (best.score / best.total) * 100;
        }
      }
    });

    const pending = total - submitted;
    const avgPercent = submitted > 0 ? Math.round(percentageSum / submitted) : 0;
    return { total, submitted, pending, avgPercent };
  }, [resultsData]);

  const filteredData = useMemo(() => {
    return resultsData.filter((item) => {
      const hasSubmitted = item.results.length > 0;
      if (statusFilter === 'submitted' && !hasSubmitted) return false;
      if (statusFilter === 'pending' && hasSubmitted) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const name = (item.student.fullName || '').toLowerCase();
        return name.includes(q);
      }
      return true;
    });
  }, [resultsData, searchTerm, statusFilter]);

  const assignedGroupNames = (lesson.assignedGroups || [])
    .map((gId: string) => groups.find((g) => g.id === gId)?.name || gId)
    .join(', ');

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-[#141417] rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col border border-white/10 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-5 md:p-6 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0 bg-[#18181c]">
          <div className="min-w-0">
            <h2 className="text-lg md:text-xl font-bold text-white truncate">
              {lesson.title} — Natijalar
            </h2>
            <p className="text-xs text-white/50 mt-1 truncate">
              Biriktirilgan guruhlar: {assignedGroupNames || "Guruh yo'q"}
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onDownloadExcel(lesson)}
              className="h-10 px-4 rounded-xl bg-[#FEC204]/10 text-[#FEC204] border border-[#FEC204]/25 font-semibold text-xs md:text-sm hover:bg-[#FEC204]/20 transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <FileText size={16} />
              <span>Excelga yuklash</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Yopish"
              className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Summary KPI Strip & Filters */}
        {!isLoading && resultsData.length > 0 && (
          <div className="px-5 md:px-6 py-4 border-b border-white/10 bg-[#111114] space-y-4 shrink-0">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-[#18181c] border border-white/10 rounded-xl px-4 py-3">
                <div className="flex items-center gap-1.5 text-xs text-white/50">
                  <Users size={13} />
                  <span>Jami o'quvchi</span>
                </div>
                <div className="text-xl font-bold text-white mt-1 tabular-nums font-mono">
                  {summary.total}
                </div>
              </div>
              <div className="bg-[#18181c] border border-white/10 rounded-xl px-4 py-3">
                <div className="flex items-center gap-1.5 text-xs text-emerald-400">
                  <CheckCircle2 size={13} />
                  <span>Topshirganlar</span>
                </div>
                <div className="text-xl font-bold text-white mt-1 tabular-nums font-mono">
                  {summary.submitted}
                </div>
              </div>
              <div className="bg-[#18181c] border border-white/10 rounded-xl px-4 py-3">
                <div className="flex items-center gap-1.5 text-xs text-rose-400">
                  <Clock size={13} />
                  <span>Topshirmaganlar</span>
                </div>
                <div className="text-xl font-bold text-white mt-1 tabular-nums font-mono">
                  {summary.pending}
                </div>
              </div>
              <div className="bg-[#18181c] border border-white/10 rounded-xl px-4 py-3">
                <div className="flex items-center gap-1.5 text-xs text-[#FEC204]">
                  <Award size={13} />
                  <span>O'rtacha natija</span>
                </div>
                <div className="text-xl font-bold text-[#FEC204] mt-1 tabular-nums font-mono">
                  {summary.avgPercent}%
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="O'quvchi ismini qidirish..."
                  className="w-full h-10 bg-[#18181c] border border-white/10 rounded-xl pl-9 pr-4 text-sm text-white placeholder:text-white/35 outline-none focus:border-[#FEC204]/60 transition-colors"
                />
              </div>
              <div className="flex items-center gap-1 p-1 bg-[#18181c] border border-white/10 rounded-xl w-fit">
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === 'all'
                      ? 'bg-[#FEC204] text-black'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  Barchasi ({summary.total})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('submitted')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === 'submitted'
                      ? 'bg-[#FEC204] text-black'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  Topshirgan ({summary.submitted})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('pending')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === 'pending'
                      ? 'bg-[#FEC204] text-black'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  Topshirmagan ({summary.pending})
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 md:p-6 custom-scrollbar">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center h-48">
              <div className="w-9 h-9 border-4 border-[#FEC204] border-t-transparent rounded-full animate-spin" />
              <p className="text-white/50 mt-4 text-sm">Natijalar yuklanmoqda...</p>
            </div>
          ) : resultsData.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-white/50 text-sm text-center">
              Bu darsga biriktirilgan guruhlarda hozircha o'quvchilar mavjud emas.
            </div>
          ) : filteredData.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-white/50 text-sm text-center">
              Qidiruv yoki filtr bo'yicha o'quvchilar topilmadi.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredData.map((item) => {
                const { student, results } = item;
                const hasSubmitted = results.length > 0;
                const bestResult = hasSubmitted
                  ? results.reduce((prev, cur) => (cur.score > prev.score ? cur : prev))
                  : null;
                const studentGroupNames = student.uGroups
                  .map((gId) => groups.find((g) => g.id === gId)?.name || gId)
                  .join(', ');

                return (
                  <div
                    key={student.id}
                    className={`p-5 rounded-xl border flex flex-col justify-between transition-colors ${
                      hasSubmitted
                        ? 'bg-[#18181c] border-white/10'
                        : 'bg-[#1a1416] border-rose-500/25'
                    }`}
                  >
                    <div className="flex justify-between items-start gap-3">
                      <div className="min-w-0">
                        <h3 className="font-bold text-white text-base truncate">
                          {student.fullName || "Nomsiz o'quvchi"}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-white/50 mt-1">
                          <span>{studentGroupNames || "Guruh yo'q"}</span>
                          <span aria-hidden="true">·</span>
                          {hasSubmitted ? (
                            <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                              <CheckCircle2 size={12} />
                              Topshirgan
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-rose-400 font-medium">
                              <Clock size={12} />
                              Topshirmagan
                            </span>
                          )}
                        </div>
                      </div>

                      {bestResult && (
                        <div className="text-right shrink-0">
                          <div className="text-[11px] text-white/45 font-medium">Eng yuqori</div>
                          <div className="text-xl font-bold text-[#FEC204] tabular-nums font-mono leading-tight mt-0.5">
                            {bestResult.score}{' '}
                            <span className="text-xs text-white/45 font-semibold">
                              / {bestResult.total}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    {hasSubmitted && (
                      <div className="mt-4 pt-3.5 border-t border-white/10">
                        <div className="text-xs font-medium text-white/45 mb-2">
                          Barcha urinishlar ({results.length} marta)
                        </div>
                        <div className="space-y-1.5 max-h-[130px] overflow-y-auto custom-scrollbar pr-1">
                          {results.map((r, rIdx) => (
                            <div
                              key={r.id || rIdx}
                              className="flex justify-between items-center bg-black/35 px-3 py-2 rounded-lg text-xs border border-white/5"
                            >
                              <span className="text-white/60 tabular-nums font-mono">
                                {r.submittedAt
                                  ? new Date(r.submittedAt).toLocaleString('uz-UZ', {
                                      day: '2-digit',
                                      month: '2-digit',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })
                                  : "Sana yo'q"}
                              </span>
                              <span className="font-bold text-white tabular-nums font-mono">
                                {r.score} / {r.total}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
