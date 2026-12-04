import React, { useState, useEffect } from 'react';
import { TestData, Group, Exam } from '../../types';
import { Trash2, Edit2, Copy, FileText, X, Award, BarChart2, Search, Link2, Sparkles, ExternalLink, Lock, CheckCircle2, PlayCircle } from 'lucide-react';
import { collection, doc, deleteDoc, addDoc, updateDoc, onSnapshot, query, orderBy, getDocs, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useConfirm } from '../../contexts/ConfirmContext';
import toast from 'react-hot-toast';
import AdminCertificateBuilder from './AdminCertificateBuilder';
import AdminCertificateResults from './AdminCertificateResults';
import AdminSpecialTestResultsModal from './AdminSpecialTestResultsModal';
import AdminSpecialTestShareModal from './AdminSpecialTestShareModal';
import { useAuth } from '../../contexts/AuthContext';
import { computeRaschReport, computeRaschWithReference, dedupeBestAttempts } from '../../lib/rasch';
import { generateSyntheticMatrix, itemDifficultiesFromMatrix, seedFromString } from '../../lib/synthetic';

export default function AdminMilliySertifikat() {
  const { user } = useAuth();
  const { confirm } = useConfirm();

  const [tests, setTests] = useState<(TestData & { id?: string })[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);

  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [viewingResultsFor, setViewingResultsFor] = useState<Exam | null>(null);
  const [editingTest, setEditingTest] = useState<TestData & { id?: string } | null>(null);

  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isCreationModeModalOpen, setIsCreationModeModalOpen] = useState(false);
  const [assigningTest, setAssigningTest] = useState<TestData & { id?: string } | null>(null);
  const [assignForm, setAssignForm] = useState({ title: '', subject: '', date: '', startTime: '', duration: '120', groupIds: [] as string[], syntheticEnabled: false, syntheticCount: '10000' });

  const [activeTab, setActiveTab] = useState<'tests' | 'exams'>('exams');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewingSpecialResults, setViewingSpecialResults] = useState<{ id: string; title: string } | null>(null);
  const [sharingSpecialTest, setSharingSpecialTest] = useState<{ id: string; title: string; questionsCount?: number } | null>(null);

  const handleCopySpecialTestLink = (t: TestData & { id?: string }) => {
    if (!t.id) return;
    const botUsername = 'wissenedu_bot';
    const tgLink = `https://t.me/${botUsername}?start=special_${t.id}`;
    navigator.clipboard.writeText(tgLink);
    toast.success("Telegram test havolasi nusxalandi!");
    setSharingSpecialTest({
      id: t.id,
      title: t.title,
      questionsCount: t.questions?.length || 45
    });
  };

  const handleToggleEndTest = async (t: TestData & { id?: string; isEnded?: boolean; isClosed?: boolean; status?: string }) => {
    if (!t.id) return;
    const isCurrentlyEnded = Boolean(t.isEnded || t.isClosed || t.status === 'completed');

    const confirmed = await confirm({
      title: isCurrentlyEnded ? "Testni qayta ochish" : "Testni yakunlash",
      message: isCurrentlyEnded
        ? `"${t.title}" testini qayta ochmoqchimisiz? O'quvchilar havolalar orqali yana test topshira oladilar.`
        : `Haqiqatan ham "${t.title}" testini yakunlamoqchimisiz? Test yakunlangach havolalar orqali kirgan o'quvchilarga "Ushbu test yakunlangan" deb chiqadi va javoblar qabul qilinmaydi.`
    });

    if (!confirmed) return;

    const newEnded = !isCurrentlyEnded;
    const updateData = {
      isEnded: newEnded,
      isClosed: newEnded,
      status: (newEnded ? 'completed' : 'active') as 'completed' | 'active',
      endedAt: newEnded ? new Date().toISOString() : null
    };

    try {
      // 1. Direct Firestore update
      await updateDoc(doc(db, 'tests', t.id), updateData);

      // 2. Server API sync
      fetch(`/api/special-test-toggle-status/${t.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isEnded: newEnded })
      }).catch(() => {});

      // 3. Update local state
      setTests(prev => prev.map(item => item.id === t.id ? { ...item, ...updateData } : item));

      toast.success(
        newEnded
          ? `"${t.title}" muvaffaqiyatli yakunlandi! Havolalar orqali qabul to'xtatildi.`
          : `"${t.title}" qayta ochildi va faollashtirildi!`
      );
    } catch (err: any) {
      console.error("Test status toggle error:", err);
      toast.error("Holatni o'zgartirishda xatolik yuz berdi");
    }
  };

  const [isEditExamModalOpen, setIsEditExamModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<Exam | null>(null);
  const [editExamForm, setEditExamForm] = useState({ title: '', subject: '', date: '', startTime: '', duration: '120', groupIds: [] as string[], syntheticEnabled: false, syntheticCount: '10000' });

  const handleEditExam = (exam: Exam) => {
    setEditingExam(exam);
    setEditExamForm({
      title: exam.title,
      subject: exam.subject,
      date: exam.date || '',
      startTime: exam.startTime || '',
      duration: exam.duration.toString(),
      groupIds: exam.groupIds || [],
      syntheticEnabled: !!exam.syntheticEnabled,
      syntheticCount: (exam.syntheticCount || 10000).toString(),
    });
    setIsEditExamModalOpen(true);
  };

  const handleSaveExamEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExam) return;
    
    try {
      const updatedExam = {
        ...editingExam,
        title: editExamForm.title,
        subject: editExamForm.subject,
        date: editExamForm.date,
        startTime: editExamForm.startTime,
        duration: parseInt(editExamForm.duration),
        groupIds: editExamForm.groupIds,
        syntheticEnabled: editExamForm.syntheticEnabled,
        syntheticCount: editExamForm.syntheticEnabled ? Math.max(0, parseInt(editExamForm.syntheticCount) || 0) : 0,
      };

      await updateDoc(doc(db, 'exams', editingExam.id), updatedExam);
      
      // Agar imtihon allaqachon yakunlangan bo'lsa va sintetik sozlamalar o'zgargan bo'lsa, Raschni qayta hisoblaymiz.
      if (updatedExam.status === 'ended' && 
          (updatedExam.syntheticEnabled !== editingExam.syntheticEnabled || updatedExam.syntheticCount !== editingExam.syntheticCount)) {
          toast.loading("Natijalar qayta hisoblanmoqda...", { id: 'recalc-exam' });
          await handleFinalizeExam(updatedExam, true); // true for skipConfirm
          toast.success("Imtihon saqlandi va natijalar yangilandi!", { id: 'recalc-exam' });
      } else {
          toast.success("Imtihon ma'lumotlari yangilandi!");
      }
      
      setIsEditExamModalOpen(false);
      setEditingExam(null);
    } catch (err) {
      console.error(err);
      toast.error("Xatolik yuz berdi");
    }
  };

  // Fetch Tests
  useEffect(() => {
    const q = query(collection(db, 'tests'), where('format', '==', 'rasch'));
    const unsub = onSnapshot(q, (snap) => {
      const data: any[] = [];
      snap.forEach(d => data.push({ id: d.id, ...d.data() }));
      setTests(data.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
    });
    return unsub;
  }, []);

  // Fetch Exams
  useEffect(() => {
    const q = query(collection(db, 'exams'), where('examType', '==', 'certificate'));
    const unsub = onSnapshot(q, (snap) => {
      const data: any[] = [];
      snap.forEach(d => data.push({ id: d.id, ...d.data() }));
      setExams(data.sort((a, b) => new Date(b.date + 'T' + b.startTime).getTime() - new Date(a.date + 'T' + a.startTime).getTime()));
    });
    return unsub;
  }, []);

  // Fetch Groups
  useEffect(() => {
    const fetchGroups = async () => {
      try {
        const snap = await getDocs(collection(db, 'groups'));
        const g: Group[] = [];
        snap.forEach(d => g.push({ id: d.id, ...d.data() } as Group));
        setGroups(g);
      } catch (err) {
        console.error('Groups fetch error:', err);
      }
    };
    fetchGroups();
  }, []);

  const handleCreateTest = () => {
    setIsCreationModeModalOpen(true);
  };

  const handleStartCreation = (isFastMode: boolean, isSpecialMode: boolean = false) => {
    setEditingTest({
      title: isSpecialMode ? 'Yangi Maxsus Test' : 'Yangi Sertifikat Testi',
      questionCount: 45,
      variantCount: 0,
      testType: 'Milliy Sertifikat',
      format: 'rasch',
      isFastMode,
      isSpecialMode,
      questions: [],
      createdAt: new Date().toISOString()
    } as any);
    setIsCreationModeModalOpen(false);
    setIsBuilderOpen(true);
  };

  const handleEditTest = (t: TestData & { id?: string }) => {
    setEditingTest(t);
    setIsBuilderOpen(true);
  };

  const handleDeleteTest = async (id?: string) => {
    if (!id) return;
    if (await confirm({ title: "Diqqat", message: "Haqiqatan ham bu testni o.chirmoqchimisiz? Barcha ma.lumotlar yo.qoladi." })) {
      try {
        await deleteDoc(doc(db, 'tests', id));
        toast.success("Test o'chirildi");
      } catch (e) {
        toast.error("Xatolik yuz berdi");
      }
    }
  };

  const handleAssignClick = (t: TestData & { id?: string }) => {
    setAssigningTest(t);
    setAssignForm({ title: t.title + ' Imtihoni', subject: 'Matematika', date: '', startTime: '', duration: '120', groupIds: [], syntheticEnabled: false, syntheticCount: '10000' });
    setIsAssignModalOpen(true);
  };

  const toggleAllGroups = () => {
    setAssignForm(prev => {
      if (prev.groupIds.length === groups.length && groups.length > 0) {
        return { ...prev, groupIds: [] }; // Deselect all
      } else {
        return { ...prev, groupIds: groups.map(g => g.id) }; // Select all
      }
    });
  };

  const toggleGroup = (groupId: string) => {
    setAssignForm(prev => {
      if (prev.groupIds.includes(groupId)) {
        return { ...prev, groupIds: prev.groupIds.filter(id => id !== groupId) };
      } else {
        return { ...prev, groupIds: [...prev.groupIds, groupId] };
      }
    });
  };

  const handleAssignSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningTest || !assigningTest.id || !assignForm.title || !assignForm.subject || !assignForm.date || !assignForm.startTime || !assignForm.duration || assignForm.groupIds.length === 0) {
      toast.error("Barcha maydonlarni to'ldiring");
      return;
    }

    try {
      await addDoc(collection(db, 'exams'), {
        title: assignForm.title,
        subject: assignForm.subject,
        testId: assigningTest.id,
        groupIds: assignForm.groupIds,
        date: assignForm.date,
        startTime: assignForm.startTime,
        duration: parseInt(assignForm.duration),
        examType: 'certificate',
        status: 'active',
        syntheticEnabled: assignForm.syntheticEnabled,
        syntheticCount: assignForm.syntheticEnabled ? Math.max(0, parseInt(assignForm.syntheticCount) || 0) : 0,
        createdAt: new Date().toISOString()
      });
      toast.success("Sertifikat imtihoni yaratildi!");
      setIsAssignModalOpen(false);
    } catch (error) {
      console.error(error);
      toast.error("Xatolik yuz berdi");
    }
  };

  const handleDeleteExam = async (id: string) => {
    if (await confirm({ title: "Diqqat", message: "Haqiqatan ham bu imtihonni o.chirmoqchimisiz?" })) {
      try {
        await deleteDoc(doc(db, 'exams', id));
        toast.success("Imtihon o'chirildi");
      } catch (e) {
        toast.error("Xatolik");
      }
    }
  };

  // Imtihonni yakunlash: barcha natijalar bo'yicha Rasch hisoboti bir marta
  // hisoblanadi va imtihon hujjatiga muzlatiladi (keyin o'zgarmaydi).
  const handleFinalizeExam = async (exam: Exam, skipConfirm = false) => {
    if (!skipConfirm) {
      const ok = await confirm({
        title: "Imtihonni yakunlash",
        message: "Yakunlangach natijalar muzlatiladi va o'quvchilarga ko'rinadi. Davom etilsinmi?",
      });
      if (!ok) return;
    }
    try {
      const snap = await getDocs(query(collection(db, 'exam_results'), where('examId', '==', exam.id)));
      const all = snap.docs.map(d => d.data());
      const best = dedupeBestAttempts(all.filter((r: any) => Array.isArray(r.raschItems) && r.raschItems.length > 0));
      if (best.length === 0) {
        toast.error("Baholanadigan natija yo'q (topshiruv topilmadi).");
        return;
      }
      const numItems = best[0].raschItems.length;
      const validResults = best.filter((r: any) => r.raschItems.length === numItems);

      const matrix = validResults.map((r: any) => ({ studentId: r.studentId, studentName: r.studentName, items: r.raschItems }));

      // Sintetik (tayanch) o'quvchilar yoqilgan bo'lsa — real + sintetikni bitta Rasch hisobiga qo'shamiz
      let report;
      const synCount = exam.syntheticEnabled ? Math.max(0, Math.floor(exam.syntheticCount || 0)) : 0;
      if (synCount > 0) {
        const difficulties = itemDifficultiesFromMatrix(matrix); // real o'quvchilardan savol qiyinliklari
        const synthetic = generateSyntheticMatrix(difficulties, {
          count: synCount,
          seed: seedFromString(exam.id), // barqaror: har qayta hisoblanganda bir xil sintetik guruh
        });
        report = computeRaschWithReference(matrix, synthetic); // DB ga faqat real o'quvchilar saqlanadi
      } else {
        report = computeRaschReport(matrix); // faqat real o'quvchilar (hozirgi holat kabi)
      }


      await updateDoc(doc(db, 'exams', exam.id), {
        status: 'ended',
        finalizedAt: exam.finalizedAt || new Date().toISOString(), // keep original finalizedAt if it exists
        raschReport: report,
      });
      
      try {
        await fetch('/api/tg-finalize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ examId: exam.id })
        });
      } catch (e) {
        console.error("TG finalize trigger failed:", e);
      }

      if (!skipConfirm) {
        toast.success(
          synCount > 0
            ? `Imtihon yakunlandi (${best.length} real + ${synCount.toLocaleString()} tayanch o'quvchi bilan baholandi).`
            : `Imtihon yakunlandi (${best.length} o'quvchi baholandi).`
        );
      }
    } catch (e) {
      console.error(e);
      toast.error("Yakunlashda xatolik");
    }
  };

  // Yakunlangan imtihonni qayta ochish (natijalarni yangilash uchun)
  const handleReopenExam = async (exam: Exam) => {
    const ok = await confirm({ title: "Qayta ochish", message: "Imtihon qayta faollashadi va natijalar yangilanishi mumkin. Davom etilsinmi?" });
    if (!ok) return;
    try {
      await updateDoc(doc(db, 'exams', exam.id), { status: 'active' });
      toast.success("Imtihon qayta ochildi");
    } catch (e) {
      toast.error("Xatolik");
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="inline-flex bg-[#141417] p-1 rounded-xl border border-white/[0.08] w-fit">
          <button
            type="button"
            onClick={() => { setActiveTab('exams'); setSearchQuery(''); }}
            className={`px-5 py-2 rounded-lg text-xs md:text-sm font-bold transition-all whitespace-nowrap ${
              activeTab === 'exams'
                ? 'bg-[#FEC204] text-[#09090b] shadow-[0_2px_10px_rgba(254,194,4,0.2)]'
                : 'text-white/60 hover:text-white'
            }`}
          >
            Faol Imtihonlar
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('tests'); setSearchQuery(''); }}
            className={`px-5 py-2 rounded-lg text-xs md:text-sm font-bold transition-all whitespace-nowrap ${
              activeTab === 'tests'
                ? 'bg-[#FEC204] text-[#09090b] shadow-[0_2px_10px_rgba(254,194,4,0.2)]'
                : 'text-white/60 hover:text-white'
            }`}
          >
            Milliy Sertifikat Testlari
          </button>
        </div>

        {activeTab === 'tests' && (
          <button
            type="button"
            onClick={handleCreateTest}
            className="w-full md:w-auto px-5 py-2.5 rounded-xl bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] font-bold text-sm transition-all shadow-[0_6px_20px_rgba(254,194,4,0.2)] whitespace-nowrap"
          >
            + Yangi Test Yaratish
          </button>
        )}
      </div>

      {activeTab === 'tests' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg md:text-xl font-bold text-white flex items-center gap-2">
                <Award className="text-[#FEC204]" size={20} />
                <span>Milliy Sertifikat Testlari (Rasch)</span>
              </h2>
              <p className="text-xs text-white/45 mt-0.5 tabular-nums">
                Jami {tests.length} ta shablon test mavjud
              </p>
            </div>
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" size={16} />
              <input
                type="text"
                placeholder="Testlarni izlash..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#141417] border border-white/10 rounded-xl pl-10 pr-4 h-11 text-white text-sm placeholder:text-white/35 focus:outline-none focus:border-[#FEC204]/60 transition-colors"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {tests.filter((t) => t.title.toLowerCase().includes(searchQuery.toLowerCase())).length === 0 ? (
              <div className="col-span-full bg-[#141417] border border-white/[0.08] p-10 text-center text-white/45 rounded-2xl text-sm">
                Hozircha testlar yo&apos;q
              </div>
            ) : (
              tests
                .filter((t) => t.title.toLowerCase().includes(searchQuery.toLowerCase()))
                .map((test) => {
                  const isEnded = Boolean(test.isEnded || test.isClosed || test.status === 'completed');
                  return (
                    <div
                      key={test.id}
                      className="bg-[#141417] hover:border-white/[0.16] p-5 rounded-2xl border border-white/[0.08] flex flex-col justify-between transition-colors"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-bold text-white text-base leading-snug">{test.title}</h3>
                          <span
                            className={`text-[11px] font-bold whitespace-nowrap shrink-0 px-2 py-0.5 rounded-lg border ${
                              test.isSpecialMode
                                ? 'bg-[#FEC204]/12 text-[#FEC204] border-[#FEC204]/25'
                                : test.isFastMode
                                ? 'bg-sky-500/12 text-sky-300 border-sky-500/25'
                                : 'bg-emerald-500/12 text-emerald-300 border-emerald-500/25'
                            }`}
                          >
                            {test.isSpecialMode ? 'Maxsus' : test.isFastMode ? 'Tezkor' : "To'liq"}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <div className="text-xs text-white/50 space-y-1 tabular-nums">
                            <p>45 ta savol · 55 birlik</p>
                            <p>Yaratildi: {new Date(test.createdAt).toLocaleDateString('uz-UZ')}</p>
                          </div>

                          <div className="shrink-0">
                            {isEnded ? (
                              <div className="flex flex-col items-end gap-1">
                                <span className="px-2.5 py-1 bg-rose-500/12 text-rose-400 border border-rose-500/25 text-[11px] font-bold rounded-lg inline-flex items-center gap-1">
                                  <Lock size={11} /> Yakunlangan
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleToggleEndTest(test)}
                                  className="text-[11px] text-white/45 hover:text-emerald-400 transition-colors inline-flex items-center gap-1 font-medium cursor-pointer"
                                >
                                  <PlayCircle size={11} /> Qayta ochish
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleToggleEndTest(test)}
                                className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/25 text-[11px] font-bold rounded-xl transition-all inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                                title="Testni yakunlash (havolalar orqali javob qabul qilishni to'xtatish)"
                              >
                                <CheckCircle2 size={12} />
                                <span>Yakunlash</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 pt-3.5 border-t border-white/[0.06] space-y-2">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleAssignClick(test)}
                            className="flex-1 bg-white/[0.06] hover:bg-white/[0.12] text-white py-2 px-3 rounded-xl text-xs font-bold transition-colors whitespace-nowrap"
                          >
                            Imtihon yaratish
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditTest(test)}
                            aria-label="Tahrirlash"
                            className="w-9 h-9 bg-white/[0.04] hover:bg-white/[0.1] text-white/75 hover:text-white rounded-xl transition-colors flex items-center justify-center shrink-0"
                          >
                            <Edit2 size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTest(test.id)}
                            aria-label="O'chirish"
                            className="w-9 h-9 bg-white/[0.04] hover:bg-rose-500/15 text-white/60 hover:text-rose-400 rounded-xl transition-colors flex items-center justify-center shrink-0"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>

                        {test.isSpecialMode && test.id && (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleCopySpecialTestLink(test)}
                              className="flex-1 bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 py-2 px-3 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 border border-sky-500/20 whitespace-nowrap"
                            >
                              <Link2 size={13} /> Havola nusxalash
                            </button>
                            <button
                              type="button"
                              onClick={() => setViewingSpecialResults({ id: test.id!, title: test.title })}
                              className="bg-white/[0.06] hover:bg-white/[0.12] text-white py-2 px-3 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                            >
                              <Award size={13} className="text-[#FEC204]" /> Natijalar
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
            )}
          </div>
        </div>
      )}

      {activeTab === 'exams' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg md:text-xl font-bold text-white flex items-center gap-2">
                <BarChart2 className="text-[#FEC204]" size={20} />
                <span>Faol va Yakunlangan Sertifikat Imtihonlari</span>
              </h2>
              <p className="text-xs text-white/45 mt-0.5 tabular-nums">
                Jami {exams.length} ta sertifikat imtihoni
              </p>
            </div>
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" size={16} />
              <input
                type="text"
                placeholder="Imtihonlarni izlash..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#141417] border border-white/10 rounded-xl pl-10 pr-4 h-11 text-white text-sm placeholder:text-white/35 focus:outline-none focus:border-[#FEC204]/60 transition-colors"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {exams.filter((e) => e.title.toLowerCase().includes(searchQuery.toLowerCase())).length === 0 ? (
              <div className="col-span-full bg-[#141417] border border-white/[0.08] p-10 text-center text-white/45 rounded-2xl text-sm">
                Imtihonlar yo&apos;q
              </div>
            ) : (
              exams
                .filter((e) => e.title.toLowerCase().includes(searchQuery.toLowerCase()))
                .map((exam) => (
                  <div
                    key={exam.id}
                    className="bg-[#141417] hover:border-white/[0.16] p-5 rounded-2xl border border-white/[0.08] flex flex-col justify-between transition-colors"
                  >
                    <div>
                      <div className="flex justify-between items-start gap-3 mb-2">
                        <div className="min-w-0">
                          <h3 className="font-bold text-white text-base md:text-lg leading-snug">
                            {exam.title}
                          </h3>
                          <p className="text-[#FEC204] text-xs font-bold mt-0.5">{exam.subject}</p>
                        </div>
                        {exam.status === 'ended' ? (
                          <span className="px-2.5 py-1 bg-emerald-500/12 text-emerald-400 border border-emerald-500/25 rounded-lg text-[11px] font-bold shrink-0">
                            Yakunlangan
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 bg-[#FEC204]/12 text-[#FEC204] border border-[#FEC204]/25 rounded-lg text-[11px] font-bold shrink-0">
                            Faol
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-white/55 space-y-1.5 my-3 tabular-nums">
                        <p>
                          Guruhlar: <span className="text-white/80 font-medium">{exam.groupIds?.length || 0} ta guruhga biriktirilgan</span>
                        </p>
                        <p>
                          Sana: <span className="text-white/80 font-medium">{exam.date} · {exam.startTime}</span> · Davomiyligi: {exam.duration} daq
                        </p>
                        {exam.syntheticEnabled && (exam.syntheticCount || 0) > 0 && (
                          <p className="text-[#FEC204]/85 font-medium">
                            + {(exam.syntheticCount || 0).toLocaleString()} tayanch o&apos;quvchi
                          </p>
                        )}
                        {exam.status === 'ended' && exam.raschReport?.stats && (
                          <p className="text-emerald-400/90 font-medium">
                            Baholandi: {exam.raschReport.stats.n} real
                            {exam.raschReport.stats.referenceN
                              ? ` + ${exam.raschReport.stats.referenceN.toLocaleString()} tayanch`
                              : ''}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex gap-2 mt-2 pt-3.5 border-t border-white/[0.06]">
                      <button
                        type="button"
                        onClick={() => setViewingResultsFor(exam)}
                        className="flex-1 bg-white/[0.07] hover:bg-white/[0.14] text-white py-2 px-3 rounded-xl text-xs font-bold transition-colors whitespace-nowrap"
                      >
                        Natijalar
                      </button>
                      {exam.status === 'ended' ? (
                        <button
                          type="button"
                          onClick={() => handleReopenExam(exam)}
                          className="px-3.5 bg-white/[0.04] hover:bg-white/[0.1] text-white/75 hover:text-white py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap"
                        >
                          Qayta ochish
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleFinalizeExam(exam)}
                          className="px-3.5 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/25 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap"
                        >
                          Yakunlash
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleEditExam(exam)}
                        className="w-9 h-9 bg-white/[0.04] hover:bg-[#FEC204]/15 text-white/75 hover:text-[#FEC204] rounded-xl transition-colors flex items-center justify-center shrink-0"
                        title="Tahrirlash"
                      >
                        <Edit2 size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteExam(exam.id)}
                        className="w-9 h-9 bg-white/[0.04] hover:bg-rose-500/15 text-white/60 hover:text-rose-400 rounded-xl transition-colors flex items-center justify-center shrink-0"
                        title="O'chirish"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>
      )}

      {isBuilderOpen && editingTest && (
        <AdminCertificateBuilder
          initialData={editingTest}
          onClose={() => { setIsBuilderOpen(false); setEditingTest(null); }}
          onSave={() => { setIsBuilderOpen(false); setEditingTest(null); }}
        />
      )}

      {viewingResultsFor && <AdminCertificateResults exam={viewingResultsFor} onClose={() => setViewingResultsFor(null)} />}

      {isCreationModeModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#141417] border border-white/10 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="p-6">
              <div className="flex justify-between items-center mb-5">
                <h3 className="text-lg font-bold text-white">Test kiritish usuli</h3>
                <button
                  type="button"
                  onClick={() => setIsCreationModeModalOpen(false)}
                  className="w-8 h-8 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-white/60 hover:text-white flex items-center justify-center transition-colors"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => handleStartCreation(false, false)}
                  className="w-full text-left p-4 rounded-xl bg-black/30 border border-white/10 hover:border-[#FEC204]/40 hover:bg-white/[0.03] transition-all group"
                >
                  <div className="font-bold text-white text-sm mb-1 group-hover:text-[#FEC204] transition-colors">
                    To&apos;liq (Savol + Javob)
                  </div>
                  <div className="text-xs text-white/50 leading-relaxed">
                    Testning to&apos;liq savol va javoblarini kiritish orqali haqiqiy onlayn test varaqasini yaratish.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleStartCreation(true, false)}
                  className="w-full text-left p-4 rounded-xl bg-black/30 border border-white/10 hover:border-[#FEC204]/40 hover:bg-white/[0.03] transition-all group"
                >
                  <div className="font-bold text-white text-sm mb-1 group-hover:text-[#FEC204] transition-colors">
                    Faqat javoblar (Tezkor)
                  </div>
                  <div className="text-xs text-white/50 leading-relaxed">
                    Javoblar varaqasi shaklida faqat to&apos;g&apos;ri kalitlar va matnlarni kiritish.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleStartCreation(true, true)}
                  className="w-full text-left p-4 rounded-xl bg-black/30 border border-white/10 hover:border-[#FEC204]/40 hover:bg-white/[0.03] transition-all group"
                >
                  <div className="font-bold text-white text-sm mb-1 group-hover:text-[#FEC204] transition-colors">
                    Maxsus
                  </div>
                  <div className="text-xs text-white/50 leading-relaxed">
                    Telegram havolasi orqali tashqi va ichki o&apos;quvchilar uchun maxsus Rasch testi.
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Exam Modal */}
      {isEditExamModalOpen && editingExam && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#141417] border border-white/10 rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="p-6">
              <div className="flex justify-between items-center mb-5">
                <h3 className="text-lg font-bold text-white">Imtihon sozlamalari</h3>
                <button
                  type="button"
                  onClick={() => setIsEditExamModalOpen(false)}
                  className="w-8 h-8 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-white/60 hover:text-white flex items-center justify-center transition-colors"
                >
                  <X size={16} />
                </button>
              </div>
              <form onSubmit={handleSaveExamEdit} className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-white/60 block mb-1.5">Imtihon nomi</label>
                  <input
                    type="text"
                    value={editExamForm.title}
                    onChange={(e) => setEditExamForm({ ...editExamForm, title: e.target.value })}
                    className="w-full bg-black/40 border border-white/10 px-3.5 h-11 outline-none text-white focus:border-[#FEC204]/60 text-sm rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-white/60 block mb-1.5">Fani (Subject)</label>
                  <input
                    type="text"
                    value={editExamForm.subject}
                    onChange={(e) => setEditExamForm({ ...editExamForm, subject: e.target.value })}
                    className="w-full bg-black/40 border border-white/10 px-3.5 h-11 outline-none text-white focus:border-[#FEC204]/60 text-sm rounded-xl"
                    placeholder="Matematika"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-white/60 block mb-1.5">Sana</label>
                    <input
                      type="date"
                      value={editExamForm.date}
                      onChange={(e) => setEditExamForm({ ...editExamForm, date: e.target.value })}
                      className="w-full bg-black/40 border border-white/10 px-3.5 h-11 outline-none text-white focus:border-[#FEC204]/60 text-sm rounded-xl [color-scheme:dark]"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-white/60 block mb-1.5">Boshlanish vaqti</label>
                    <input
                      type="time"
                      value={editExamForm.startTime}
                      onChange={(e) => setEditExamForm({ ...editExamForm, startTime: e.target.value })}
                      className="w-full bg-black/40 border border-white/10 px-3.5 h-11 outline-none text-white focus:border-[#FEC204]/60 text-sm rounded-xl [color-scheme:dark]"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-white/60 block mb-1.5">Davomiyligi (daqiqa)</label>
                  <input
                    type="number"
                    min="1"
                    value={editExamForm.duration}
                    onChange={(e) => setEditExamForm({ ...editExamForm, duration: e.target.value })}
                    className="w-full bg-black/40 border border-white/10 px-3.5 h-11 outline-none text-white focus:border-[#FEC204]/60 text-sm rounded-xl"
                    required
                  />
                </div>

                <div className="p-4 rounded-xl border border-[#FEC204]/25 bg-[#FEC204]/[0.04]">
                  <label className="flex items-start cursor-pointer">
                    <div className="flex-1">
                      <span className="text-xs font-bold text-white">Qo&apos;shimcha o&apos;quvchi qo&apos;shish (Sintetik)</span>
                      <p className="text-[11px] text-white/45 mt-0.5 leading-relaxed">
                        Agar yoqilsa va saqlansa, Rasch natijalari shunga mos ravishda avtomatik qayta hisoblanadi.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={editExamForm.syntheticEnabled}
                      onChange={(e) => setEditExamForm({ ...editExamForm, syntheticEnabled: e.target.checked })}
                      className="w-4 h-4 accent-[#FEC204] shrink-0 ml-3 mt-0.5"
                    />
                  </label>
                  {editExamForm.syntheticEnabled && (
                    <div className="mt-3">
                      <label className="text-[11px] font-bold text-white/55 block mb-1">Nechta qo&apos;shimcha o&apos;quvchi?</label>
                      <input
                        type="number"
                        min="1"
                        step="1000"
                        value={editExamForm.syntheticCount}
                        onChange={(e) => setEditExamForm({ ...editExamForm, syntheticCount: e.target.value })}
                        placeholder="Masalan: 10000"
                        className="w-full bg-black/40 border border-white/10 px-3.5 h-10 outline-none text-white focus:border-[#FEC204]/60 text-sm rounded-xl"
                      />
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full h-11 bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] font-bold rounded-xl text-sm transition-colors"
                >
                  Saqlash
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Assign Modal */}
      {isAssignModalOpen && assigningTest && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#141417] border border-white/10 rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="p-6">
              <div className="flex justify-between items-center mb-5">
                <h3 className="text-lg font-bold text-white">Sertifikat Imtihonini Yaratish</h3>
                <button
                  type="button"
                  onClick={() => setIsAssignModalOpen(false)}
                  className="w-8 h-8 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-white/60 hover:text-white flex items-center justify-center transition-colors"
                >
                  <X size={16} />
                </button>
              </div>
              <form onSubmit={handleAssignSave} className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-white/60 block mb-1.5">Imtihon nomi</label>
                  <input
                    type="text"
                    value={assignForm.title}
                    onChange={(e) => setAssignForm({ ...assignForm, title: e.target.value })}
                    className="w-full bg-black/40 border border-white/10 px-3.5 h-11 outline-none text-white focus:border-[#FEC204]/60 text-sm rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-white/60 block mb-1.5">Fani (Subject)</label>
                  <input
                    type="text"
                    value={assignForm.subject}
                    onChange={(e) => setAssignForm({ ...assignForm, subject: e.target.value })}
                    className="w-full bg-black/40 border border-white/10 px-3.5 h-11 outline-none text-white focus:border-[#FEC204]/60 text-sm rounded-xl"
                    placeholder="Matematika"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-white/60 block mb-1.5">
                    Guruhlar (Biriktirish)
                  </label>
                  <div className="bg-black/40 p-3 rounded-xl h-36 overflow-y-auto custom-scrollbar flex flex-col gap-2 border border-white/10">
                    <label className="flex items-center gap-2 cursor-pointer pb-2 border-b border-white/[0.08] mb-0.5">
                      <input
                        type="checkbox"
                        checked={groups.length > 0 && assignForm.groupIds.length === groups.length}
                        onChange={toggleAllGroups}
                        className="accent-[#FEC204]"
                      />
                      <span className="text-xs font-bold text-white">Barchasi (Barcha guruhlarni belgilash)</span>
                    </label>
                    {groups.map((g) => (
                      <label key={g.id} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={assignForm.groupIds.includes(g.id)}
                          onChange={() => toggleGroup(g.id)}
                          className="accent-[#FEC204]"
                        />
                        <span className="text-xs text-white/80">
                          {g.name} ({g.subject})
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-white/60 block mb-1.5">Sana</label>
                    <input
                      type="date"
                      value={assignForm.date}
                      onChange={(e) => setAssignForm({ ...assignForm, date: e.target.value })}
                      className="w-full bg-black/40 border border-white/10 px-3.5 h-11 outline-none text-white focus:border-[#FEC204]/60 text-sm rounded-xl [color-scheme:dark]"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-white/60 block mb-1.5">Boshlanish vaqti</label>
                    <input
                      type="time"
                      value={assignForm.startTime}
                      onChange={(e) => setAssignForm({ ...assignForm, startTime: e.target.value })}
                      className="w-full bg-black/40 border border-white/10 px-3.5 h-11 outline-none text-white focus:border-[#FEC204]/60 text-sm rounded-xl [color-scheme:dark]"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-white/60 block mb-1.5">Davomiyligi (daqiqa)</label>
                  <input
                    type="number"
                    min="1"
                    value={assignForm.duration}
                    onChange={(e) => setAssignForm({ ...assignForm, duration: e.target.value })}
                    className="w-full bg-black/40 border border-white/10 px-3.5 h-11 outline-none text-white focus:border-[#FEC204]/60 text-sm rounded-xl"
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="w-full h-11 bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] font-bold rounded-xl text-sm transition-colors"
                >
                  Imtihonni Yaratish
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {viewingSpecialResults && (
        <AdminSpecialTestResultsModal
          testId={viewingSpecialResults.id}
          testTitle={viewingSpecialResults.title}
          onClose={() => setViewingSpecialResults(null)}
        />
      )}

      {sharingSpecialTest && (
        <AdminSpecialTestShareModal
          isOpen={!!sharingSpecialTest}
          onClose={() => setSharingSpecialTest(null)}
          test={sharingSpecialTest}
        />
      )}
    </div>
  );
}