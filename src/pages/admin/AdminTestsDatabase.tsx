import React, { useState, useEffect } from 'react';
import { TestData, Group, TestCategory } from '../../types';
import { Trash2, Edit2, Copy, FileText, X } from 'lucide-react';
import { collection, doc, deleteDoc, addDoc, onSnapshot, query, orderBy, getDocs } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useConfirm } from '../../contexts/ConfirmContext';
import toast from 'react-hot-toast';
import AdminTestBuilder from './AdminTestBuilder';
import { useAuth } from '../../contexts/AuthContext';
import { sendAutoNotification } from '../../lib/notificationSender';

export default function AdminTestsDatabase() {
  const { user } = useAuth();
  const { confirm } = useConfirm();
  const [tests, setTests] = useState<TestData[]>([]);
  const [filterType, setFilterType] = useState<string>('Barchasi');
  const [groups, setGroups] = useState<Group[]>([]);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assigningTest, setAssigningTest] = useState<TestData | null>(null);
  const [assignForm, setAssignForm] = useState({ groupId: '', date: '', startTime: '', duration: '60', maxAttempts: 1 });
  const [categories, setCategories] = useState<TestCategory[]>([]);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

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

  const handleAssignClick = (t: TestData) => {
    setAssigningTest(t);
    setAssignForm({ groupId: '', date: '', startTime: '', duration: '60', maxAttempts: t.maxAttempts || 1 });
    setIsAssignModalOpen(true);
  };

  const handleAssignSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningTest || !assignForm.groupId || !assignForm.date || !assignForm.startTime || !assignForm.duration) {
      toast.error("Barcha maydonlarni to'ldiring");
      return;
    }
    
    try {
      await addDoc(collection(db, 'exams'), {
        title: assigningTest.title,
        subject: assigningTest.testType || 'Online Test',
        groupId: assignForm.groupId,
        date: assignForm.date,
        startTime: assignForm.startTime,
        duration: Number(assignForm.duration),
        location: 'Online',
        description: assigningTest.title + ' (Online)',
        testId: assigningTest.id,
        isOnline: true,
        maxAttempts: assignForm.maxAttempts || 1,
        createdAt: new Date().toISOString()
      });
      toast.success("Online test guruhga biriktirildi!");
      setIsAssignModalOpen(false);
      
      // Send auto notification
      const notifRes = await sendAutoNotification({
        title: "Yangi test: " + assigningTest.title,
        body: `${assigningTest.title} ishlashga tayyor!`,
        link: '/student/exams',
        target: 'group',
        targetId: assignForm.groupId
      });
      
      if (notifRes?.success && notifRes.data?.sent !== undefined) {
        toast.success(`Xabarnoma ${notifRes.data.sent} ta kishiga yuborildi. (${notifRes.data.failed} ta xato)`);
      } else {
        toast.error("Xabarnoma yuborilmadi: " + (notifRes?.error || "Xatolik"));
      }
    } catch (err) {
      console.error(err);
      toast.error("Xatolik yuz berdi");
    }
  };

  const [isTestBuilderOpen, setIsTestBuilderOpen] = useState(false);
  const [testConfig, setTestConfig] = useState<TestData>({
    title: '',
    questionCount: 10,
    variantCount: 4,
    testType: 'Mavzulashtirilgan',
    maxAttempts: 1,
    questions: [],
    createdAt: ''
  });
  const [isTestConfigOpen, setIsTestConfigOpen] = useState(false);
  const [existingTests, setExistingTests] = useState<string[]>([]);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'tests'), snap => {
      const testsArr: TestData[] = [];
      const titles = new Set<string>();
      snap.docs.forEach(d => {
        testsArr.push({ id: d.id, ...d.data() } as TestData);
        if (d.data().title) titles.add(d.data().title);
      });
      setExistingTests(Array.from(titles));
      // Sort by createdAt descending locally if not using query orderBy due to missing index
      testsArr.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      setTests(testsArr.filter(t => t.testType !== 'sat' && t.testType !== 'Milliy Sertifikat'));
    }, err => {
      console.error('Error fetching tests:', err);
    });

    const unsubCats = onSnapshot(collection(db, 'testCategories'), snap => {
      const cats: TestCategory[] = [];
      snap.docs.forEach(d => {
        cats.push({ id: d.id, ...d.data() } as TestCategory);
      });
      setCategories(cats);
    }, err => {
      console.error('Error fetching testCategories:', err);
    });

    return () => { unsub(); unsubCats(); };
  }, []);

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    try {
      await addDoc(collection(db, 'testCategories'), { name: newCategoryName.trim() });
      toast.success("Kategoriya qo'shildi");
      setNewCategoryName('');
      setIsCategoryModalOpen(false);
    } catch (err) {
      console.error(err);
      toast.error("Kategoriya qo'shishda xatolik");
    }
  };

  const handleDelete = async (id: string) => {
    if (await confirm({ title: 'Diqqat', message: "Testni o'chirishni tasdiqlaysizmi?" })) {
      try {
        await deleteDoc(doc(db, 'tests', id));
        toast.success("O'chirildi");
      } catch (err) {
        console.error(err);
        toast.error("Xatolik yuz berdi");
      }
    }
  };

  const handleEdit = (t: TestData) => {
    setTestConfig(t);
    setIsTestBuilderOpen(true);
  };

  const dynamicTypes = Array.from(new Set([
    ...categories.map(c => c.name),
    ...tests.map(t => t.testType || "Noma'lum").filter(Boolean)
  ]));
  
  const uniqueTypes = ['Barchasi', ...dynamicTypes];
  const filteredTests = filterType === 'Barchasi' ? tests : tests.filter(t => (t.testType || "Noma'lum") === filterType);

  return (
    <div className="space-y-6 pb-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-extrabold tracking-tight text-white">Testlar bazasi</h1>
          <p className="text-xs font-semibold text-white/45 mt-0.5 tabular-nums">
            Barcha yaratilgan testlar to&apos;plami ({tests.length})
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setIsCategoryModalOpen(true)}
            className="bg-[#141417] hover:bg-[#1a1a1f] border border-white/10 text-white px-4 py-2.5 rounded-xl font-bold transition-colors flex items-center gap-2 text-xs md:text-sm whitespace-nowrap"
          >
            <span>+ Kategoriya</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTestConfig({
                title: '',
                questionCount: 10,
                variantCount: 4,
                testType: dynamicTypes.length > 0 ? dynamicTypes[0] : 'Mavzulashtirilgan',
                maxAttempts: 1,
                questions: [],
                createdAt: ''
              });
              setIsTestConfigOpen(true);
            }}
            className="bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] px-4 py-2.5 rounded-xl font-bold transition-colors shadow-[0_4px_16px_rgba(254,194,4,0.2)] flex items-center gap-2 text-xs md:text-sm whitespace-nowrap"
          >
            <span>+ Test yaratish</span>
          </button>
        </div>
      </div>

      {uniqueTypes.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-1">
          {uniqueTypes.map((type, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setFilterType(type)}
              className={`whitespace-nowrap px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                filterType === type
                  ? 'bg-[#FEC204] text-[#09090b]'
                  : 'bg-[#141417] text-white/60 border border-white/[0.08] hover:text-white'
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      )}

      {filteredTests.length === 0 ? (
        <div className="bg-[#141417] border border-dashed border-white/15 rounded-2xl flex flex-col items-center justify-center px-6 py-14 text-center">
          <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mb-4 text-white/40">
            <FileText size={22} />
          </div>
          <h3 className="text-base font-bold text-white mb-1">Baza bo&apos;sh</h3>
          <p className="text-xs text-white/45 max-w-sm">Hozircha bu kategoriyada test yaratilmagan.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredTests.map((t) => (
            <div
              key={t.id}
              onClick={() => handleEdit(t)}
              className="bg-[#141417] border border-white/[0.08] hover:border-[#FEC204]/40 transition-colors rounded-2xl p-5 flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <h3 className="text-white font-bold text-base leading-snug">{t.title}</h3>
                  <span className="text-[11px] font-bold text-[#FEC204] shrink-0">{t.testType}</span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-white/55 tabular-nums">
                  <span>{t.questions?.length || t.questionCount} ta savol</span>
                  <span className="text-white/20">·</span>
                  <span>{t.createdAt ? new Date(t.createdAt).toLocaleDateString('uz-UZ') : '-'}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3.5 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAssignClick(t);
                  }}
                  className="flex-1 py-2 px-3 rounded-xl bg-[#FEC204]/12 hover:bg-[#FEC204]/22 text-[#FEC204] border border-[#FEC204]/25 flex items-center justify-center transition-colors font-bold text-xs whitespace-nowrap"
                >
                  Online test olish
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleEdit(t);
                  }}
                  className="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] flex items-center justify-center text-white/75 hover:text-white transition-colors shrink-0"
                  title="Tahrirlash"
                >
                  <Edit2 size={15} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(t.id!);
                  }}
                  className="w-9 h-9 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 flex items-center justify-center text-rose-400 transition-colors shrink-0"
                  title="O'chirish"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {isAssignModalOpen && assigningTest && (
        <div
          className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
          onClick={() => setIsAssignModalOpen(false)}
        >
          <div
            className="bg-[#141417] rounded-2xl w-full max-w-md border border-white/10 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Online test biriktirish</h2>
              <button
                type="button"
                onClick={() => setIsAssignModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-white/[0.05] flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleAssignSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-white/60 mb-1.5">Guruhni tanlang *</label>
                <select
                  required
                  value={assignForm.groupId}
                  onChange={(e) => setAssignForm({ ...assignForm, groupId: e.target.value })}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 text-white text-sm outline-none focus:border-[#FEC204]/60 transition-colors appearance-none [color-scheme:dark]"
                >
                  <option value="" className="bg-[#141417]">
                    Tanlang
                  </option>
                  {groups
                    .filter((g) => user?.role !== 'teacher' || g.teacherName === user?.fullName)
                    .map((g) => (
                      <option key={g.id} value={g.id} className="bg-[#141417]">
                        {g.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-white/60 mb-1.5">Sana *</label>
                  <input
                    required
                    type="date"
                    value={assignForm.date}
                    onChange={(e) => setAssignForm({ ...assignForm, date: e.target.value })}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 text-white text-sm outline-none focus:border-[#FEC204]/60 [color-scheme:dark]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-white/60 mb-1.5">Vaqt *</label>
                  <input
                    required
                    type="time"
                    value={assignForm.startTime}
                    onChange={(e) => setAssignForm({ ...assignForm, startTime: e.target.value })}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 text-white text-sm outline-none focus:border-[#FEC204]/60 [color-scheme:dark]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-white/60 mb-1.5">Davomiyligi (daqiqa) *</label>
                  <input
                    required
                    type="number"
                    min="1"
                    value={assignForm.duration}
                    onChange={(e) => setAssignForm({ ...assignForm, duration: e.target.value })}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 text-white text-sm outline-none focus:border-[#FEC204]/60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-white/60 mb-1.5">Urinishlar soni *</label>
                  <input
                    required
                    type="number"
                    min="1"
                    max="10"
                    value={assignForm.maxAttempts || ''}
                    onChange={(e) =>
                      setAssignForm({
                        ...assignForm,
                        maxAttempts: e.target.value === '' ? 0 : Number(e.target.value)
                      })
                    }
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 text-white text-sm outline-none focus:border-[#FEC204]/60"
                  />
                </div>
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsAssignModalOpen(false)}
                  className="flex-1 h-11 rounded-xl font-bold text-white/70 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] text-sm transition-colors"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="flex-1 h-11 rounded-xl font-bold bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] text-sm transition-colors"
                >
                  Biriktirish
                </button>
              </div>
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
                <label className="text-xs font-bold text-white/60 mb-1.5 block">Test nomi</label>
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
                  <label className="text-xs font-bold text-white/60 mb-1.5 block">Savollar soni</label>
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
                  <label className="text-xs font-bold text-white/60 mb-1.5 block">Variantlar soni</label>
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
                <label className="text-xs font-bold text-white/60 mb-1.5 block">Test shakli</label>
                <select
                  value={testConfig.testType}
                  onChange={(e) => setTestConfig({ ...testConfig, testType: e.target.value })}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white appearance-none [color-scheme:dark]"
                >
                  {dynamicTypes.length > 0 ? (
                    dynamicTypes.map((type, idx) => (
                      <option key={idx} value={type} className="bg-[#141417]">
                        {type}
                      </option>
                    ))
                  ) : (
                    <option value="Mavzulashtirilgan" className="bg-[#141417]">
                      Mavzulashtirilgan
                    </option>
                  )}
                </select>
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsTestConfigOpen(false)}
                  className="flex-1 h-11 rounded-xl font-bold text-white/70 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] text-sm transition-colors"
                >
                  Bekor qilish
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!testConfig.title) {
                      toast.error('Test nomini kiriting');
                      return;
                    }
                    setIsTestConfigOpen(false);
                    setIsTestBuilderOpen(true);
                  }}
                  className="flex-1 h-11 rounded-xl font-bold bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] text-sm transition-colors"
                >
                  Davom etish
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isCategoryModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex flex-col items-center justify-center p-4">
          <div className="w-full md:w-[400px] bg-[#141417] border border-white/10 rounded-2xl p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-lg font-bold text-white">Kategoriya qo&apos;shish</h2>
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="w-8 h-8 bg-white/[0.05] rounded-xl text-white/50 hover:bg-white/10 hover:text-white flex items-center justify-center transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleAddCategory} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-white/60 mb-1.5 block">Kategoriya nomi</label>
                <input
                  required
                  type="text"
                  placeholder="Masalan: Olimpiada"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white"
                />
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsCategoryModalOpen(false)}
                  className="flex-1 h-11 rounded-xl font-bold text-white/70 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] text-sm transition-colors"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="flex-1 h-11 rounded-xl font-bold bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] text-sm transition-colors"
                >
                  Saqlash
                </button>
              </div>
            </form>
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
    </div>
  );
}
