import React from 'react';
import { Group, TestData } from '../../types';
import { X, Trash2, Check, Plus } from 'lucide-react';

interface ExamModalProps {
  isOpen: boolean;
  editingId: string | null;
  formData: {
    title: string;
    subject: string;
    groupId: string;
    date: string;
    startTime: string;
    duration: string;
    location: string;
    description: string;
    testSources: { testId: string; name: string; count: number }[];
  };
  setFormData: React.Dispatch<React.SetStateAction<ExamModalProps['formData']>>;
  subjects: any[];
  groups: Group[];
  tests: TestData[];
  user: any;
  onClose: () => void;
  onSave: (e: React.FormEvent) => void;
}

export function SATExamModal({
  isOpen,
  editingId,
  formData,
  setFormData,
  subjects,
  groups,
  tests,
  user,
  onClose,
  onSave,
}: ExamModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[100] flex flex-col items-center justify-end md:justify-center p-0 md:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full md:w-[540px] bg-[#141417] border border-white/10 rounded-t-2xl md:rounded-2xl p-6 max-h-[90vh] overflow-y-auto custom-scrollbar shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-5 pb-4 border-b border-white/10">
          <div>
            <h2 className="text-lg font-bold text-white">
              {editingId ? 'SAT imtihonni tahrirlash' : 'Yangi SAT imtihon yaratish'}
            </h2>
            <p className="text-xs text-white/45 mt-0.5">
              Imtihon vaqti, guruhi va test manbalarini belgilang
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="w-9 h-9 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={onSave} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-white/60 mb-1.5 block">
              Imtihon nomi *
            </label>
            <input
              required
              placeholder="Masalan: SAT Mock 1"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-3.5 py-2.5 outline-none focus:border-[#FEC204] text-sm text-white placeholder:text-white/30 transition-colors"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-white/60 mb-1.5 block">Fan *</label>
              <select
                required
                value={formData.subject}
                onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-3.5 py-2.5 outline-none focus:border-[#FEC204] text-sm text-white"
                style={{ colorScheme: 'dark' }}
              >
                <option value="" disabled>
                  Fanni tanlang
                </option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.name} className="bg-[#1a1a1f]">
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-white/60 mb-1.5 block">Guruh</label>
              <select
                value={formData.groupId}
                onChange={(e) => setFormData({ ...formData, groupId: e.target.value })}
                className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-3.5 py-2.5 outline-none focus:border-[#FEC204] text-sm text-white"
                style={{ colorScheme: 'dark' }}
              >
                <option value="">Barcha guruhlar uchun</option>
                {groups
                  .filter((g) => user?.role !== 'teacher' || g.teacherName === user?.fullName)
                  .map((g) => (
                    <option key={g.id} value={g.id} className="bg-[#1a1a1f]">
                      {g.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-white/60 mb-1.5 block">Sana *</label>
              <input
                required
                type="date"
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-3.5 py-2.5 outline-none focus:border-[#FEC204] text-sm text-white tabular-nums"
                style={{ colorScheme: 'dark' }}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-white/60 mb-1.5 block">
                Boshlanish vaqti *
              </label>
              <input
                required
                type="time"
                value={formData.startTime}
                onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-3.5 py-2.5 outline-none focus:border-[#FEC204] text-sm text-white tabular-nums"
                style={{ colorScheme: 'dark' }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-white/60 mb-1.5 block">
                Davomiyligi (daqiqa) *
              </label>
              <input
                required
                type="number"
                min="1"
                placeholder="120"
                value={formData.duration}
                onChange={(e) => setFormData({ ...formData, duration: e.target.value })}
                className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-3.5 py-2.5 outline-none focus:border-[#FEC204] text-sm text-white placeholder:text-white/30 tabular-nums"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-white/60 mb-1.5 block">
                Manzil (yoki Online) *
              </label>
              <input
                required
                placeholder="Online"
                value={formData.location}
                onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-3.5 py-2.5 outline-none focus:border-[#FEC204] text-sm text-white placeholder:text-white/30"
              />
            </div>
          </div>

          <div className="bg-[#18181d] border border-white/10 rounded-xl p-4">
            <label className="text-xs font-semibold text-[#FEC204] mb-3 block">
              Test manbalarini sozlash (Faqat SAT testlar)
            </label>

            {formData.testSources.map((ts, idx) => (
              <div key={idx} className="flex gap-2 mb-2 items-center">
                <select
                  value={ts.testId}
                  onChange={(e) => {
                    const newArr = [...formData.testSources];
                    const selTest = tests.find((t) => t.id === e.target.value);
                    newArr[idx].testId = e.target.value;
                    if (selTest) {
                      newArr[idx].name = selTest.title;
                      newArr[idx].count =
                        selTest.questions?.length || selTest.questionCount || 0;
                    }
                    setFormData({ ...formData, testSources: newArr });
                  }}
                  className="flex-1 bg-[#121215] border border-white/10 rounded-lg px-3 py-2 outline-none focus:border-[#FEC204] text-xs text-white"
                  style={{ colorScheme: 'dark' }}
                >
                  <option value="" disabled>
                    Testni tanlang
                  </option>
                  {tests.map((t) => (
                    <option key={t.id} value={t.id} className="bg-[#1a1a1f]">
                      {t.title} ({t.questions?.length || t.questionCount} ta savol)
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  value={ts.count}
                  onChange={(e) => {
                    const newArr = [...formData.testSources];
                    newArr[idx].count = Number(e.target.value);
                    setFormData({ ...formData, testSources: newArr });
                  }}
                  className="w-16 bg-[#121215] border border-white/10 rounded-lg py-2 outline-none focus:border-[#FEC204] text-xs text-white text-center tabular-nums"
                />
                <button
                  type="button"
                  aria-label="Test manbasini olib tashlash"
                  onClick={() => {
                    const newArr = [...formData.testSources];
                    newArr.splice(idx, 1);
                    setFormData({ ...formData, testSources: newArr });
                  }}
                  className="w-9 h-9 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                setFormData({
                  ...formData,
                  testSources: [
                    ...formData.testSources,
                    { testId: '', name: '', count: 10 },
                  ],
                })
              }
              className="w-full py-2.5 bg-[#FEC204]/10 text-[#FEC204] border border-[#FEC204]/20 font-semibold text-xs rounded-lg mt-1 flex items-center justify-center gap-1.5 hover:bg-[#FEC204]/20 transition-colors cursor-pointer"
            >
              <Plus size={14} />
              <span>Test manbasi qo'shish</span>
            </button>
          </div>

          <div>
            <label className="text-xs font-semibold text-white/60 mb-1.5 block">
              Qo'shimcha ma'lumotlar
            </label>
            <textarea
              placeholder="Imtihon qoidalari yoki qisqa izoh..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl p-3.5 outline-none focus:border-[#FEC204] text-sm text-white placeholder:text-white/30 resize-none h-20"
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 bg-white/5 hover:bg-white/10 rounded-xl font-semibold text-sm text-white/75 transition-colors cursor-pointer"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              className="flex-1 h-11 bg-[#FEC204] hover:bg-[#e5ae03] text-black rounded-xl font-bold text-sm transition-colors cursor-pointer"
            >
              Saqlash
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface AssignTestModalProps {
  isOpen: boolean;
  assigningTest: TestData | null;
  assignForm: { groupId: string; date: string; startTime: string; duration: string };
  setAssignForm: React.Dispatch<
    React.SetStateAction<{ groupId: string; date: string; startTime: string; duration: string }>
  >;
  groups: Group[];
  user: any;
  onClose: () => void;
  onSave: (e: React.FormEvent) => void;
}

export function SATAssignTestModal({
  isOpen,
  assigningTest,
  assignForm,
  setAssignForm,
  groups,
  user,
  onClose,
  onSave,
}: AssignTestModalProps) {
  if (!isOpen || !assigningTest) return null;

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-[#141417] rounded-2xl w-full max-w-md border border-white/10 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-white/10 flex items-center justify-between bg-[#18181c]">
          <div>
            <h2 className="text-lg font-bold text-white">Online test biriktirish</h2>
            <p className="text-xs text-[#FEC204] mt-0.5 truncate max-w-[290px]">
              {assigningTest.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={onSave} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-white/60 mb-1.5">
              Guruhni tanlang *
            </label>
            <select
              required
              value={assignForm.groupId}
              onChange={(e) => setAssignForm({ ...assignForm, groupId: e.target.value })}
              className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm outline-none focus:border-[#FEC204] transition-colors"
              style={{ colorScheme: 'dark' }}
            >
              <option value="">Guruhni tanlang</option>
              {groups
                .filter((g) => user?.role !== 'teacher' || g.teacherName === user?.fullName)
                .map((g) => (
                  <option key={g.id} value={g.id} className="bg-[#1a1a1f]">
                    {g.name}
                  </option>
                ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-white/60 mb-1.5">Sana *</label>
              <input
                required
                type="date"
                value={assignForm.date}
                onChange={(e) => setAssignForm({ ...assignForm, date: e.target.value })}
                className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm outline-none focus:border-[#FEC204] transition-colors tabular-nums"
                style={{ colorScheme: 'dark' }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-white/60 mb-1.5">Vaqt *</label>
              <input
                required
                type="time"
                value={assignForm.startTime}
                onChange={(e) => setAssignForm({ ...assignForm, startTime: e.target.value })}
                className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm outline-none focus:border-[#FEC204] transition-colors tabular-nums"
                style={{ colorScheme: 'dark' }}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-white/60 mb-1.5">
              Davomiyligi (daqiqa) *
            </label>
            <input
              required
              type="number"
              min="1"
              value={assignForm.duration}
              onChange={(e) => setAssignForm({ ...assignForm, duration: e.target.value })}
              className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm outline-none focus:border-[#FEC204] transition-colors tabular-nums"
            />
          </div>

          <div className="pt-2 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl font-semibold text-sm text-white/75 bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              className="flex-1 h-11 rounded-xl font-bold text-sm bg-[#FEC204] text-black hover:bg-[#e5ae03] transition-colors cursor-pointer"
            >
              Biriktirish
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface TestConfigModalProps {
  isOpen: boolean;
  testConfig: TestData;
  setTestConfig: React.Dispatch<React.SetStateAction<TestData>>;
  existingTests: string[];
  onClose: () => void;
  onContinue: () => void;
}

export function SATTestConfigModal({
  isOpen,
  testConfig,
  setTestConfig,
  existingTests,
  onClose,
  onContinue,
}: TestConfigModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#141417] border border-white/10 rounded-2xl p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-5 pb-4 border-b border-white/10">
          <div>
            <h2 className="text-lg font-bold text-white">Yangi test sozlamalari</h2>
            <p className="text-xs text-white/45 mt-0.5">
              Test turi, savollar soni va formatini belgilang
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="w-9 h-9 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center text-white/60 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-white/60 mb-1.5 block">Test nomi *</label>
            <input
              required
              list="existing-test-names"
              value={testConfig.title}
              onChange={(e) => setTestConfig({ ...testConfig, title: e.target.value })}
              placeholder="Masalan: Matematika 1-modul"
              className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-3.5 py-2.5 outline-none focus:border-[#FEC204] text-sm text-white placeholder:text-white/30"
            />
            <datalist id="existing-test-names">
              {existingTests.map((t, idx) => (
                <option key={idx} value={t} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="text-xs font-semibold text-white/60 mb-1.5 block">Test turi</label>
            <select
              required
              value={testConfig.satType}
              onChange={(e) => {
                const type = e.target.value;
                if (type === 'SAT real EXAM') {
                  setTestConfig({
                    ...testConfig,
                    satType: type,
                    questionCount: 44,
                    isFastMode: false,
                  });
                } else {
                  setTestConfig({ ...testConfig, satType: type });
                }
              }}
              className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-3.5 py-2.5 outline-none focus:border-[#FEC204] text-sm text-white"
              style={{ colorScheme: 'dark' }}
            >
              <option value="SAT Mavzulashtirilgan" className="bg-[#1a1a1f]">
                SAT Mavzulashtirilgan
              </option>
              <option value="SAT Homework" className="bg-[#1a1a1f]">
                SAT Uyga vazifa
              </option>
              <option value="SAT practice" className="bg-[#1a1a1f]">
                SAT Amaliyot
              </option>
              <option value="SAT real EXAM" className="bg-[#1a1a1f]">
                SAT Real Imtihon (44 ta savol)
              </option>
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-white/60 mb-1.5 block">
              Test formati
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() =>
                  testConfig.satType !== 'SAT real EXAM' &&
                  setTestConfig({ ...testConfig, isFastMode: false })
                }
                className={`py-2.5 px-3 rounded-xl font-semibold text-xs md:text-sm transition-colors border cursor-pointer ${
                  !testConfig.isFastMode
                    ? 'bg-[#FEC204]/15 border-[#FEC204] text-[#FEC204]'
                    : 'bg-[#1a1a1f] border-white/10 text-white/60 hover:text-white'
                }`}
              >
                Savol + Javob
              </button>
              <button
                type="button"
                onClick={() =>
                  testConfig.satType !== 'SAT real EXAM' &&
                  setTestConfig({ ...testConfig, isFastMode: true })
                }
                className={`py-2.5 px-3 rounded-xl font-semibold text-xs md:text-sm transition-colors border cursor-pointer ${
                  testConfig.isFastMode
                    ? 'bg-[#FEC204]/15 border-[#FEC204] text-[#FEC204]'
                    : 'bg-[#1a1a1f] border-white/10 text-white/60 hover:text-white'
                }`}
              >
                Faqat kalitlar
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-white/60 mb-1.5 block">
                Savollar soni
              </label>
              <input
                required
                type="number"
                min="1"
                max="100"
                value={testConfig.questionCount}
                onChange={(e) =>
                  setTestConfig({ ...testConfig, questionCount: Number(e.target.value) })
                }
                disabled={testConfig.satType === 'SAT real EXAM'}
                className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-3.5 py-2.5 outline-none focus:border-[#FEC204] text-sm text-white disabled:opacity-50 tabular-nums"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-white/60 mb-1.5 block">
                Variantlar soni
              </label>
              <select
                value={testConfig.variantCount}
                onChange={(e) =>
                  setTestConfig({ ...testConfig, variantCount: Number(e.target.value) })
                }
                className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-3.5 py-2.5 outline-none focus:border-[#FEC204] text-sm text-white"
                style={{ colorScheme: 'dark' }}
              >
                <option value={3} className="bg-[#1a1a1f]">
                  3 ta (A, B, C)
                </option>
                <option value={4} className="bg-[#1a1a1f]">
                  4 ta (A, B, C, D)
                </option>
                <option value={5} className="bg-[#1a1a1f]">
                  5 ta (A, B, C, D, E)
                </option>
              </select>
            </div>
          </div>

          <div className="pt-3 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl font-semibold text-sm text-white/75 bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
            >
              Bekor qilish
            </button>
            <button
              type="button"
              onClick={onContinue}
              className="flex-1 h-11 rounded-xl font-bold text-sm bg-[#FEC204] text-black hover:bg-[#e5ae03] transition-colors cursor-pointer"
            >
              Davom etish
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface LessonAddModalProps {
  isOpen: boolean;
  title: string;
  onChangeTitle: (val: string) => void;
  onClose: () => void;
  onSave: (e: React.FormEvent) => void;
}

export function SATLessonAddModal({
  isOpen,
  title,
  onChangeTitle,
  onClose,
  onSave,
}: LessonAddModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#141417] border border-white/10 rounded-2xl p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-5 pb-4 border-b border-white/10">
          <h2 className="text-lg font-bold text-white">Yangi SAT dars qo'shish</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="w-9 h-9 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center text-white/60 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={onSave} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-white/60 mb-1.5 block">
              Dars nomi *
            </label>
            <input
              required
              placeholder="Masalan: 1-dars · Reading Strategies"
              value={title}
              onChange={(e) => onChangeTitle(e.target.value)}
              className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-3.5 py-2.5 outline-none focus:border-[#FEC204] text-sm text-white placeholder:text-white/30"
            />
          </div>

          <div className="pt-2 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl font-semibold text-sm text-white/75 bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              className="flex-1 h-11 rounded-xl font-bold text-sm bg-[#FEC204] text-black hover:bg-[#e5ae03] transition-colors cursor-pointer"
            >
              Saqlash
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface VocabModalProps {
  isOpen: boolean;
  vocabForm: { id: string; pairs: { eng: string; uz: string }[] };
  setVocabForm: React.Dispatch<
    React.SetStateAction<{ id: string; pairs: { eng: string; uz: string }[] }>
  >;
  isTemplateMode: boolean;
  setIsTemplateMode: (val: boolean) => void;
  templateText: string;
  setTemplateText: (val: string) => void;
  vocabContainerRef: React.RefObject<HTMLDivElement | null>;
  onParseTemplate: () => void;
  onAddPair: () => void;
  onUpdatePair: (idx: number, field: 'eng' | 'uz', val: string) => void;
  onRemovePair: (idx: number) => void;
  onClose: () => void;
  onSave: (e: React.FormEvent) => void;
}

export function SATVocabModal({
  isOpen,
  vocabForm,
  isTemplateMode,
  setIsTemplateMode,
  templateText,
  setTemplateText,
  vocabContainerRef,
  onParseTemplate,
  onAddPair,
  onUpdatePair,
  onRemovePair,
  onClose,
  onSave,
}: VocabModalProps) {
  if (!isOpen) return null;

  const filledCount = vocabForm.pairs.filter((p) => p.eng.trim() || p.uz.trim()).length;

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#141417] border border-white/10 rounded-2xl p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-5 pb-4 border-b border-white/10">
          <div>
            <h2 className="text-lg font-bold text-white">Dars lug'atlarini boshqarish</h2>
            <p className="text-xs text-white/45 mt-0.5 tabular-nums">
              Kiritilgan so'zlar: {filledCount} ta
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="w-9 h-9 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center text-white/60 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={onSave} className="space-y-4">
          <div className="flex justify-between items-center px-1">
            <span className="text-xs font-semibold text-[#FEC204]">Inglizcha · O'zbekcha</span>
            <button
              type="button"
              onClick={() => setIsTemplateMode(!isTemplateMode)}
              className="text-xs font-semibold text-[#FEC204] hover:text-white transition-colors underline cursor-pointer"
            >
              {isTemplateMode ? 'Jadval orqali kiritish' : 'Shablon orqali tezkor kiritish'}
            </button>
          </div>

          {isTemplateMode ? (
            <div className="space-y-3">
              <textarea
                rows={8}
                placeholder={'[#apple;+olma]\n[#book;+kitob]'}
                value={templateText}
                onChange={(e) => setTemplateText(e.target.value)}
                className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl p-3.5 outline-none focus:border-[#FEC204] text-sm text-white resize-none font-mono"
              />
              <button
                type="button"
                onClick={onParseTemplate}
                className="w-full h-10 rounded-xl font-semibold bg-white/10 text-white hover:bg-white/15 transition-colors text-sm cursor-pointer"
              >
                Shablondan ajratib qo'shish
              </button>
            </div>
          ) : (
            <>
              <div
                ref={vocabContainerRef}
                className="max-h-[300px] overflow-y-auto custom-scrollbar space-y-2 pr-1"
              >
                {vocabForm.pairs.map((pair, idx) => (
                  <div key={idx} className="flex gap-2 items-center">
                    <div className="w-6 text-right text-xs font-semibold text-white/40 tabular-nums font-mono">
                      {idx + 1}.
                    </div>
                    <div className="flex-1 grid grid-cols-2 gap-2">
                      <input
                        placeholder="Inglizcha so'z"
                        value={pair.eng}
                        onChange={(e) => onUpdatePair(idx, 'eng', e.target.value)}
                        className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-3 py-2 outline-none focus:border-[#FEC204] text-sm text-white placeholder:text-white/30"
                      />
                      <input
                        placeholder="Tarjimasi"
                        value={pair.uz}
                        onChange={(e) => onUpdatePair(idx, 'uz', e.target.value)}
                        className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-3 py-2 outline-none focus:border-[#FEC204] text-sm text-white placeholder:text-white/30"
                      />
                    </div>
                    {vocabForm.pairs.length > 1 && (
                      <button
                        type="button"
                        aria-label="Qatorni o'chirish"
                        onClick={() => onRemovePair(idx)}
                        className="w-9 h-9 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={onAddPair}
                className="w-full h-10 rounded-xl border border-white/10 text-white/75 hover:bg-white/5 hover:text-white transition-colors text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus size={15} />
                <span>Yangi qator qo'shish</span>
              </button>
            </>
          )}

          <div className="pt-2 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl font-semibold text-sm text-white/75 bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              className="flex-1 h-11 rounded-xl font-bold text-sm bg-[#FEC204] text-black hover:bg-[#e5ae03] transition-colors cursor-pointer"
            >
              Saqlash
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface GroupChecklistModalProps {
  isOpen: boolean;
  title: string;
  description?: string;
  submitLabel: string;
  groups: Group[];
  selectedIds: string[];
  onToggleId: (id: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  disableEmptySubmit?: boolean;
  emptyText: string;
}

export function SATGroupChecklistModal({
  isOpen,
  title,
  description,
  submitLabel,
  groups,
  selectedIds,
  onToggleId,
  onClose,
  onSubmit,
  disableEmptySubmit,
  emptyText,
}: GroupChecklistModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-[#141417] rounded-2xl w-full max-w-md border border-white/10 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-white/10 flex items-center justify-between bg-[#18181c]">
          <h2 className="text-lg font-bold text-white">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={onSubmit} className="p-5 space-y-4">
          {description && <p className="text-white/60 text-xs leading-relaxed">{description}</p>}

          <div>
            <label className="block text-xs font-semibold text-white/60 mb-2">
              Guruhlarni tanlang ({selectedIds.length} ta tanlangan)
            </label>
            <div className="max-h-[220px] overflow-y-auto custom-scrollbar space-y-1.5 bg-[#1a1a1f] border border-white/10 rounded-xl p-2.5">
              {groups.map((g) => {
                const checked = selectedIds.includes(g.id);
                return (
                  <label
                    key={g.id}
                    className="flex items-center gap-3 cursor-pointer group p-2.5 hover:bg-white/5 rounded-lg transition-colors"
                  >
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors shrink-0 ${
                        checked
                          ? 'bg-[#FEC204] border-[#FEC204] text-black'
                          : 'border-white/25 text-transparent group-hover:border-[#FEC204]/70'
                      }`}
                    >
                      <Check size={13} />
                    </div>
                    <span className="text-sm text-white/85 group-hover:text-white transition-colors truncate">
                      {g.name}
                    </span>
                    <input
                      type="checkbox"
                      className="hidden"
                      checked={checked}
                      onChange={() => onToggleId(g.id)}
                    />
                  </label>
                );
              })}
              {groups.length === 0 && (
                <p className="text-white/45 text-xs text-center py-6">{emptyText}</p>
              )}
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 bg-white/5 hover:bg-white/10 rounded-xl font-semibold text-sm text-white/75 transition-colors cursor-pointer"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              disabled={disableEmptySubmit && selectedIds.length === 0}
              className="flex-1 h-11 bg-[#FEC204] hover:bg-[#e5ae03] text-black rounded-xl font-bold text-sm transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
