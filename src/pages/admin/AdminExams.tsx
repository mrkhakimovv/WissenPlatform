import { useConfirm } from '../../contexts/ConfirmContext';
import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, query, orderBy, addDoc, updateDoc, deleteDoc, doc, setDoc } from '../../lib/firebase';
import { db } from '../../lib/firebase';
import AdminTestBuilder from './AdminTestBuilder';
import ExamStatsModal from '../../components/ExamStatsModal';
import { TestData } from '../../types';
import { Plus, X, Edit2, Trash2, Calendar, Clock, MapPin } from 'lucide-react';
import toast from 'react-hot-toast';
import { Exam, Group } from '../../types';
import { useAuth } from '../../contexts/AuthContext';

export default function AdminExams() {
  const { user } = useAuth();
  const { confirm } = useConfirm();
  const [exams, setExams] = useState<Exam[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | 'all'>('all');
  const [groups, setGroups] = useState<Group[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [existingTests, setExistingTests] = useState<string[]>([]);
  const [allTests, setAllTests] = useState<{id: string, title: string, totalCount: number, testType?: string}[]>([]);

  const [selectedExamForStats, setSelectedExamForStats] = useState<Exam | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isTestConfigOpen, setIsTestConfigOpen] = useState(false);
  const [isTestBuilderOpen, setIsTestBuilderOpen] = useState(false);
  const [isGroupDropdownOpen, setIsGroupDropdownOpen] = useState(false);
  const [testConfig, setTestConfig] = useState<TestData>({
    title: '',
    questionCount: 10,
    variantCount: 4,
    testType: 'Mavzulashtirilgan',
    questions: [],
    createdAt: ''
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  
  const [formData, setFormData] = useState({
    title: '',
    subject: '',
    groupIds: [] as string[],
    date: '',
    startTime: '',
    duration: '',
    location: '',
    description: '',    maxAttempts: 1,
    randomizeQuestions: false
  , testSources: [] as {testId: string, name: string, count: number, randomizeQuestions?: boolean, randomizeOptions?: boolean}[]});

  useEffect(() => {
    const unsubExams = onSnapshot(query(collection(db, 'exams'), orderBy('createdAt', 'desc')), snap => {
      const allExams = snap.docs.map(d => ({ id: d.id, ...d.data() } as Exam));
      setExams(allExams.filter(e => e.examType !== 'sat' && e.examType !== 'certificate'));
    });
    const unsubGroups = onSnapshot(collection(db, 'groups'), snap => {
      setGroups(snap.docs.map(d => ({ id: d.id, ...d.data() } as Group)));
    });
    const unsubSubjects = onSnapshot(collection(db, 'subjects'), snap => {
      setSubjects(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    const unsubTests = onSnapshot(collection(db, 'tests'), snap => {
      const titles = new Set<string>();
      const testsData: any[] = [];
      snap.docs.forEach(d => {
        const data = d.data();
        if (data.title) titles.add(data.title);
        testsData.push({ 
          id: d.id, 
          title: data.title || 'Nomsiz test', 
          totalCount: data.questions?.length || data.questionCount || 0, 
          testType: data.testType,
          createdAt: data.createdAt
        });
      });
      setExistingTests(Array.from(titles));
      testsData.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      setAllTests(testsData.filter(t => t.testType !== 'sat' && t.testType !== 'Milliy Sertifikat'));
    }, err => {
      console.error('Error fetching tests:', err);
    });
    return () => { unsubExams(); unsubGroups(); unsubSubjects(); unsubTests(); };
  }, []);

  const openAdd = () => {
    setEditingId(null);
    setFormData({ title: '', subject: '', groupIds: [], date: '', startTime: '', duration: '', location: '', description: '', testSources: [], maxAttempts: 1,
    randomizeQuestions: false });
    setIsModalOpen(true);
  };

  const openEdit = (exam: Exam) => {
    setEditingId(exam.id);
    setFormData({
      title: exam.title,
      subject: exam.subject,
      groupIds: exam.groupIds || (exam.groupId ? [exam.groupId] : []),
      date: exam.date,
      startTime: exam.startTime,
      duration: exam.duration.toString(),
      location: exam.location,
      description: exam.description || '', testSources: exam.testSources || [], maxAttempts: exam.maxAttempts || 1, randomizeQuestions: exam.randomizeQuestions ?? false});
    setIsModalOpen(true);
  };

  const handleEndExam = async (exam: any) => {
    if (exam.status === 'ended') {
      toast.error('Ushbu imtihon allaqachon yakunlangan!');
      return;
    }
    if (await confirm({ title: 'Diqqat', message: "Imtihonni yakunlashni tasdiqlaysizmi? Yakunlangandan so'ng o'quvchilar bu imtihonni ishlay olmaydi." })) {
      try {
        await updateDoc(doc(db, 'exams', exam.id), { status: 'ended' });
        toast.success('Imtihon yakunlandi');
      } catch (err: any) {
        toast.error(err.message || 'Xatolik yuz berdi');
      }
    }
  };

  const handleDelete = async (id: string) => {
    if (await confirm({ title: 'Diqqat', message: "Imtihonni o'chirishni tasdiqlaysizmi?" })) {
      try {
        await deleteDoc(doc(db, 'exams', id));
        toast.success("O'chirildi");
      } catch (err) {
      console.error('Kontekst:', err);
      const msg = err instanceof Error ? err.message : "Noma'lum xatolik";
      toast.error(msg);
    }
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const dataToSave = {
        ...formData,
        testSources: formData.testSources.filter(ts => ts.testId),
        duration: Number(formData.duration),
      };
      
      if (editingId) {
        await updateDoc(doc(db, 'exams', editingId), dataToSave);
        toast.success("Yangilandi");
      } else {
        const newDocRef = doc(collection(db, 'exams'));
        await setDoc(newDocRef, {
          ...dataToSave,
          id: newDocRef.id,
          createdAt: new Date().toISOString()
        });
        toast.success("Qo'shildi");
      }
      setIsModalOpen(false);
    } catch (err) {
      console.error('Kontekst:', err);
      const msg = err instanceof Error ? err.message : "Noma'lum xatolik";
      toast.error(msg);
    }
  };

  const getGroupsName = (exam: Exam) => {
    if (exam.groupIds && exam.groupIds.length > 0) {
      return exam.groupIds.map(id => groups.find(g => g.id === id)?.name).filter(Boolean).join(', ');
    }
    if (exam.groupId) {
      return groups.find(g => g.id === exam.groupId)?.name || 'Noma\'lum guruh';
    }
    return 'Barcha uchun';
  };

  const teacherGroups = groups.filter(g => user?.role !== 'teacher' || g.teacherName === user?.fullName);
  let filteredExams = exams.filter(ex => {
    if (user?.role !== 'teacher') return true;
    const hasGroup = (ex.groupIds && ex.groupIds.length > 0) || ex.groupId;
    if (!hasGroup) return true;
    if (ex.groupIds && ex.groupIds.length > 0) {
      return ex.groupIds.some(id => teacherGroups.some(g => g.id === id));
    }
    return teacherGroups.some(g => g.id === ex.groupId);
  });
  if (selectedGroupId !== 'all') {
    filteredExams = filteredExams.filter(ex => {
      if (selectedGroupId === 'global') {
        return (!ex.groupIds || ex.groupIds.length === 0) && !ex.groupId;
      }
      return (ex.groupIds && ex.groupIds.includes(selectedGroupId)) || ex.groupId === selectedGroupId;
    });
  }

  return (
    <div className="space-y-6 pb-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-extrabold tracking-tight text-white">Imtihonlar</h1>
          <p className="text-xs font-semibold text-white/45 mt-0.5">Markaz ichki olimpiadalari va testlari</p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setTestConfig({
                title: '',
                questionCount: 10,
                variantCount: 4,
                testType: 'Mavzulashtirilgan',
                questions: [],
                createdAt: ''
              });
              setIsTestConfigOpen(true);
            }}
            className="bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] px-4 py-2.5 rounded-xl font-bold transition-colors shadow-[0_4px_16px_rgba(254,194,4,0.2)] flex items-center gap-2 text-xs md:text-sm whitespace-nowrap"
          >
            <Plus size={16} strokeWidth={2.5} />
            <span>Test yaratish</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="bg-[#141417] hover:bg-[#1a1a1f] border border-[#FEC204]/30 hover:border-[#FEC204]/60 px-4 py-2.5 font-bold text-[#FEC204] transition-colors rounded-xl text-xs md:text-sm whitespace-nowrap"
          >
            Imtihon qo&apos;shish
          </button>
        </div>
      </div>

      {/* Guruhlar filtri */}
      <div className="flex gap-1.5 overflow-x-auto custom-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setSelectedGroupId('all')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
            selectedGroupId === 'all'
              ? 'bg-[#FEC204] text-[#09090b]'
              : 'bg-[#141417] text-white/60 border border-white/[0.08] hover:text-white'
          }`}
        >
          Barchasi
        </button>
        <button
          type="button"
          onClick={() => setSelectedGroupId('global')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
            selectedGroupId === 'global'
              ? 'bg-[#FEC204] text-[#09090b]'
              : 'bg-[#141417] text-white/60 border border-white/[0.08] hover:text-white'
          }`}
        >
          Umumiy (Guruhsiz)
        </button>
        {teacherGroups.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => setSelectedGroupId(g.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
              selectedGroupId === g.id
                ? 'bg-[#FEC204] text-[#09090b]'
                : 'bg-[#141417] text-white/60 border border-white/[0.08] hover:text-white'
            }`}
          >
            {g.name}
          </button>
        ))}
      </div>

      {exams.length === 0 ? (
        <div className="bg-[#141417] border border-dashed border-white/15 rounded-2xl flex flex-col items-center justify-center px-6 py-14 text-center">
          <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mb-4 text-white/40">
            <Calendar size={22} />
          </div>
          <h3 className="text-base font-bold text-white mb-1">Hali imtihonlar yo&apos;q</h3>
          <p className="text-xs text-white/45 max-w-sm">
            Rejalashtirilgan imtihonlar va test sinovlari haqida ma&apos;lumotlar shu yerda ko&apos;rsatiladi.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredExams.map((exam) => (
            <div
              key={exam.id}
              onClick={() => setSelectedExamForStats(exam)}
              className="bg-[#141417] hover:border-[#FEC204]/40 border border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between gap-4 cursor-pointer transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-white leading-snug">{exam.title}</h3>
                    <p className="text-xs font-semibold text-white/55 mt-1">
                      <span className="text-[#FEC204]">{exam.subject}</span> · {getGroupsName(exam)}
                    </p>
                  </div>
                  {exam.status === 'ended' ? (
                    <span className="px-2.5 py-1 rounded-lg bg-white/[0.05] text-white/50 border border-white/[0.08] text-[11px] font-bold shrink-0">
                      Yakunlangan
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/12 text-emerald-400 border border-emerald-500/25 text-[11px] font-bold shrink-0">
                      Faol
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-white/60 mt-3 tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar size={13} className="text-[#FEC204]" />
                    {new Date(exam.date).toLocaleDateString('uz-UZ')}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock size={13} className="text-[#FEC204]" />
                    {exam.startTime} ({exam.duration} daq)
                  </span>
                </div>

                {exam.description && (
                  <p className="text-xs text-white/50 bg-black/30 border border-white/[0.06] px-3 py-2 rounded-xl mt-3">
                    {exam.description}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 pt-3.5 border-t border-white/[0.06]">
                {exam.status !== 'ended' ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleEndExam(exam);
                    }}
                    className="flex-1 py-2 px-3 rounded-xl bg-rose-500/12 text-rose-400 hover:bg-rose-500/20 border border-rose-500/25 transition-colors text-xs font-bold whitespace-nowrap"
                  >
                    Yakunlash
                  </button>
                ) : (
                  <div className="flex-1 py-2 px-3 rounded-xl bg-white/[0.04] text-white/45 text-xs font-semibold text-center">
                    Natijalarni ko&apos;rish
                  </div>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openEdit(exam);
                  }}
                  aria-label="Tahrirlash"
                  className="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] flex items-center justify-center text-white/75 hover:text-white transition-colors shrink-0"
                >
                  <Edit2 size={15} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(exam.id);
                  }}
                  aria-label="O'chirish"
                  className="w-9 h-9 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 flex items-center justify-center text-rose-400 transition-colors shrink-0"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex flex-col items-center justify-end md:justify-center">
          <div className="w-full md:w-[520px] bg-[#141417] border border-white/10 rounded-t-2xl md:rounded-2xl p-6 max-h-[90vh] overflow-y-auto custom-scrollbar shadow-2xl">
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-lg font-bold text-white">{editingId ? 'Imtihonni tahrirlash' : 'Yangi imtihon'}</h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 bg-white/[0.05] hover:bg-white/[0.1] rounded-xl text-white/60 hover:text-white flex items-center justify-center transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <input
                required
                placeholder="Imtihon nomi (Masalan: Oylik test)"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white placeholder:text-white/30"
              />

              <div className="grid grid-cols-2 gap-3">
                <select
                  required
                  value={formData.subject}
                  onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white appearance-none [color-scheme:dark]"
                >
                  <option value="" disabled>
                    Fanni tanlang
                  </option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.name} className="bg-[#141417]">
                      {s.name}
                    </option>
                  ))}
                </select>

                <div className="relative w-full">
                  <div
                    onClick={() => setIsGroupDropdownOpen(!isGroupDropdownOpen)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white cursor-pointer flex justify-between items-center"
                  >
                    <span className="truncate">
                      {formData.groupIds.length === 0
                        ? 'Barcha uchun'
                        : formData.groupIds.map((id) => teacherGroups.find((g) => g.id === id)?.name || id).join(', ')}
                    </span>
                    <span className="text-white/40 text-[10px]">▼</span>
                  </div>

                  {isGroupDropdownOpen && (
                    <div className="absolute z-50 top-full left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-[#18181b] border border-white/10 rounded-xl shadow-xl custom-scrollbar py-1">
                      <div
                        onClick={() => {
                          setFormData({ ...formData, groupIds: [] });
                          setIsGroupDropdownOpen(false);
                        }}
                        className={`px-3.5 py-2 hover:bg-white/5 cursor-pointer text-xs flex items-center gap-2 ${
                          formData.groupIds.length === 0 ? 'text-[#FEC204]' : 'text-white'
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded border flex items-center justify-center ${
                            formData.groupIds.length === 0 ? 'border-[#FEC204] bg-[#FEC204]/20' : 'border-white/20'
                          }`}
                        >
                          {formData.groupIds.length === 0 && <span className="w-2 h-2 rounded-sm bg-[#FEC204]" />}
                        </div>
                        Barcha uchun
                      </div>

                      {teacherGroups.map((g) => {
                        const isSelected = formData.groupIds.includes(g.id);
                        return (
                          <div
                            key={g.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              let newGroupIds = [...formData.groupIds];
                              if (isSelected) {
                                newGroupIds = newGroupIds.filter((id) => id !== g.id);
                              } else {
                                newGroupIds.push(g.id);
                              }
                              setFormData({ ...formData, groupIds: newGroupIds });
                            }}
                            className="px-3.5 py-2 hover:bg-white/5 cursor-pointer text-xs flex items-center gap-2 text-white"
                          >
                            <div
                              className={`w-4 h-4 rounded border flex items-center justify-center ${
                                isSelected ? 'border-[#FEC204] bg-[#FEC204]/20' : 'border-white/20'
                              }`}
                            >
                              {isSelected && <span className="w-2 h-2 rounded-sm bg-[#FEC204]" />}
                            </div>
                            {g.name}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-white/50 ml-0.5 mb-1 block">Sana</label>
                  <input
                    required
                    type="date"
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white [color-scheme:dark]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-white/50 ml-0.5 mb-1 block">Boshlanish vaqti</label>
                  <input
                    required
                    type="time"
                    value={formData.startTime}
                    onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white [color-scheme:dark]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-white/50 ml-0.5 mb-1 block">Daqiqa</label>
                  <input
                    required
                    type="number"
                    placeholder="90"
                    value={formData.duration}
                    onChange={(e) => setFormData({ ...formData, duration: e.target.value })}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white placeholder:text-white/30"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-white/50 ml-0.5 mb-1 block">Urinishlar</label>
                  <input
                    required
                    type="number"
                    min="1"
                    max="100"
                    value={formData.maxAttempts || ''}
                    onChange={(e) =>
                      setFormData({ ...formData, maxAttempts: e.target.value === '' ? 0 : Number(e.target.value) })
                    }
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white"
                  />
                </div>
              </div>

              <div className="bg-black/30 border border-white/[0.08] rounded-xl p-4 mt-2">
                <label className="text-xs font-bold text-[#FEC204] mb-3 block">Test manbalarini sozlash</label>

                {formData.testSources.map((ts, idx) => (
                  <div key={idx} className="bg-[#141417] p-3 mb-3 border border-white/[0.08] rounded-xl relative">
                    <div className="flex gap-2 items-center">
                      <select
                        value={ts.testId}
                        onChange={(e) => {
                          const newSources = [...formData.testSources];
                          newSources[idx].testId = e.target.value;
                          newSources[idx].name = allTests.find((t) => t.id === e.target.value)?.title || '';
                          setFormData({ ...formData, testSources: newSources });
                        }}
                        className="flex-1 bg-black/40 rounded-xl px-3 h-10 outline-none focus:border-[#FEC204]/60 border border-white/10 text-xs text-white appearance-none [color-scheme:dark]"
                      >
                        <option value="" disabled>
                          Testni tanlang
                        </option>
                        {allTests.map((t) => (
                          <option key={t.id} value={t.id} className="bg-[#141417]">
                            {t.title} {t.testType === 'sat' ? '(SAT) ' : ''}({t.totalCount} ta savol)
                          </option>
                        ))}
                      </select>
                    </div>

                    {ts.testId && (
                      <div className="mt-3 space-y-3 border-t border-white/[0.06] pt-3">
                        <div className="flex items-center justify-between">
                          <div className="flex flex-col">
                            <span className="text-xs font-bold text-white">Savollar soni</span>
                            <span className="text-[10px] text-white/40">Nechta savol olinishi</span>
                          </div>
                          <input
                            type="number"
                            min="1"
                            placeholder="Soni"
                            value={ts.count || ''}
                            onChange={(e) => {
                              const newSources = [...formData.testSources];
                              newSources[idx].count = e.target.value === '' ? 0 : parseInt(e.target.value);
                              setFormData({ ...formData, testSources: newSources });
                            }}
                            className="w-20 bg-black/40 rounded-lg p-1.5 border border-white/10 outline-none focus:border-[#FEC204]/60 text-xs text-center text-white"
                          />
                        </div>

                        <div className="flex items-center justify-between">
                          <div className="flex flex-col">
                            <span className="text-xs font-bold text-white">Savollar aralashsin</span>
                            <span className="text-[10px] text-white/40">O&apos;quvchilarga savollar tasodifiy tushadi</span>
                          </div>
                          <label className="relative inline-flex items-center cursor-pointer scale-75">
                            <input
                              type="checkbox"
                              className="sr-only peer"
                              checked={ts.randomizeQuestions || false}
                              onChange={(e) => {
                                const newSources = [...formData.testSources];
                                newSources[idx].randomizeQuestions = e.target.checked;
                                setFormData({ ...formData, testSources: newSources });
                              }}
                            />
                            <div className="w-11 h-6 bg-white/10 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#FEC204]" />
                          </label>
                        </div>

                        <div className="flex items-center justify-between">
                          <div className="flex flex-col">
                            <span className="text-xs font-bold text-white">Variantlar aralashsin</span>
                            <span className="text-[10px] text-white/40">A, B, C javoblar o&apos;rni almashadi</span>
                          </div>
                          <label className="relative inline-flex items-center cursor-pointer scale-75">
                            <input
                              type="checkbox"
                              className="sr-only peer"
                              checked={ts.randomizeOptions || false}
                              onChange={(e) => {
                                const newSources = [...formData.testSources];
                                newSources[idx].randomizeOptions = e.target.checked;
                                setFormData({ ...formData, testSources: newSources });
                              }}
                            />
                            <div className="w-11 h-6 bg-white/10 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#FEC204]" />
                          </label>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const newSources = [...formData.testSources];
                            newSources.splice(idx, 1);
                            setFormData({ ...formData, testSources: newSources });
                          }}
                          className="w-full mt-1 p-2 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                        >
                          <Trash2 size={13} /> Manbani o&apos;chirish
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => {
                    setFormData({
                      ...formData,
                      testSources: [
                        ...formData.testSources,
                        { testId: '', name: '', count: 10, randomizeQuestions: false, randomizeOptions: false }
                      ]
                    });
                  }}
                  className="w-full py-2.5 bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] rounded-xl text-xs font-bold text-white/75 transition-colors mt-1 flex justify-center items-center gap-1.5"
                >
                  <Plus size={14} /> Manba qo&apos;shish
                </button>
              </div>

              <textarea
                placeholder="Qo'shimcha ma'lumot (ixtiyoriy)"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full bg-black/40 border border-white/10 rounded-xl p-3.5 outline-none focus:border-[#FEC204]/60 text-sm text-white placeholder:text-white/30 min-h-[84px] custom-scrollbar"
              />

              <button
                type="submit"
                className="w-full h-11 bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] font-bold rounded-xl text-sm transition-colors"
              >
                Saqlash
              </button>
            </form>
          </div>
        </div>
      )}

      {isTestConfigOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex flex-col items-center justify-center p-4">
          <div className="w-full md:w-[450px] bg-[#141417] border border-white/10 rounded-2xl p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-lg font-bold text-white">Test parametrlarini kiritish</h2>
              <button
                type="button"
                onClick={() => setIsTestConfigOpen(false)}
                className="w-8 h-8 bg-white/[0.05] rounded-xl text-white/50 hover:bg-white/10 hover:text-white flex items-center justify-center transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-[11px] font-bold text-white/55 ml-0.5 mb-1 block">Test nomi</label>
                <input
                  required
                  list="existing-test-names"
                  value={testConfig.title}
                  onChange={(e) => setTestConfig({ ...testConfig, title: e.target.value })}
                  placeholder="Masalan: Matematika oylik test"
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white"
                />
                <datalist id="existing-test-names">
                  {existingTests.map((t, idx) => (
                    <option key={idx} value={t} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-white/55 ml-0.5 mb-1 block">Savollar soni</label>
                  <input
                    required
                    type="number"
                    min="1"
                    max="100"
                    value={testConfig.questionCount}
                    onChange={(e) => setTestConfig({ ...testConfig, questionCount: Number(e.target.value) })}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-white/55 ml-0.5 mb-1 block">Variantlar soni</label>
                  <select
                    value={testConfig.variantCount}
                    onChange={(e) => setTestConfig({ ...testConfig, variantCount: Number(e.target.value) })}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white appearance-none [color-scheme:dark]"
                  >
                    <option value={3} className="bg-[#141417]">
                      3 ta (A, B, C)
                    </option>
                    <option value={4} className="bg-[#141417]">
                      4 ta (A, B, C, D)
                    </option>
                    <option value={5} className="bg-[#141417]">
                      5 ta (A, B, C, D, E)
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-white/55 ml-0.5 mb-1 block">Test shakli</label>
                <select
                  value={testConfig.testType}
                  onChange={(e) => setTestConfig({ ...testConfig, testType: e.target.value })}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white appearance-none [color-scheme:dark]"
                >
                  <option value="Mavzulashtirilgan" className="bg-[#141417]">
                    Mavzulashtirilgan
                  </option>
                  <option value="Nazorat testi" className="bg-[#141417]">
                    Nazorat testi
                  </option>
                  <option value="Olimpiada" className="bg-[#141417]">
                    Olimpiada
                  </option>
                  <option value="Blok test" className="bg-[#141417]">
                    Blok test
                  </option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!testConfig.title) return toast.error('Test nomini kiriting');
                  setIsTestConfigOpen(false);
                  setIsTestBuilderOpen(true);
                }}
                className="w-full h-11 bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] font-bold rounded-xl text-sm mt-2 transition-colors"
              >
                Yaratishni boshlash
              </button>
            </div>
          </div>
        </div>
      )}

      {isTestBuilderOpen && (
        <AdminTestBuilder
          initialData={testConfig}
          onClose={() => setIsTestBuilderOpen(false)}
          onSave={() => {}}
        />
      )}

      {selectedExamForStats && (
        <ExamStatsModal
          exam={selectedExamForStats}
          groupName={getGroupsName(selectedExamForStats)}
          onClose={() => setSelectedExamForStats(null)}
        />
      )}
    </div>
  );
}
