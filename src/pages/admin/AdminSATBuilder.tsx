import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Image as ImageIcon, Trash2, CheckCircle2, Type, Link as LinkIcon } from 'lucide-react';
import { TestData, TestQuestion } from '../../types';
import toast from 'react-hot-toast';
import 'katex/dist/katex.min.css';
import Latex from 'react-latex-next';
import MathAnswerField from '../../components/MathAnswerField';
import { collection, updateDoc, doc, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { recalculateStandardExams } from '../../lib/recalculate';

interface Props {
  initialData: TestData;
  onClose: () => void;
  onSave: (savedTest?: TestData) => void;
}

export default function AdminSATBuilder({ initialData, onClose, onSave }: Props) {
  const [testData, setTestData] = useState<TestData>(() => {
    if (initialData.questions.length === 0) {
      const initialQuestions = Array.from({ length: initialData.questionCount }).map(() => ({
        id: Math.random().toString(),
        text: '',
        options: Array(initialData.variantCount).fill(''),
        correctOptionIndex: -1,
      }));
      return { ...initialData, questions: initialQuestions };
    }
    return initialData;
  });
  const [activeQuestion, setActiveQuestion] = useState<number>(0);
  const [isSaving, setIsSaving] = useState(false);
  const [isFastAnswerModeOpen, setIsFastAnswerModeOpen] = useState(false);
  const [isImageInputOpen, setIsImageInputOpen] = useState(false);
  const [imageUrlDraft, setImageUrlDraft] = useState('');

  const handleSettingsChange = (field: 'questionCount' | 'variantCount', value: number) => {
    let newQuestions = [...testData.questions];

    if (field === 'questionCount') {
      const clamped = Math.max(1, Math.min(100, value));
      if (clamped > newQuestions.length) {
        const toAdd = clamped - newQuestions.length;
        for (let i = 0; i < toAdd; i++) {
          newQuestions.push({
            id: Math.random().toString(),
            text: '',
            options: Array(testData.variantCount).fill(''),
            correctOptionIndex: -1,
          });
        }
      } else if (clamped < newQuestions.length) {
        newQuestions = newQuestions.slice(0, clamped);
        if (activeQuestion >= clamped) {
          setActiveQuestion(Math.max(0, clamped - 1));
        }
      }
      setTestData({ ...testData, questionCount: clamped, questions: newQuestions });
    } else if (field === 'variantCount') {
      const clamped = Math.max(2, Math.min(10, value));
      newQuestions = newQuestions.map((q) => {
        let newOptions = [...q.options];
        if (clamped > newOptions.length) {
          const toAdd = clamped - newOptions.length;
          newOptions = [...newOptions, ...Array(toAdd).fill('')];
        } else if (clamped < newOptions.length) {
          newOptions = newOptions.slice(0, clamped);
        }

        return {
          ...q,
          options: newOptions,
          correctOptionIndex: q.correctOptionIndex >= clamped ? -1 : q.correctOptionIndex,
        };
      });
      setTestData({ ...testData, variantCount: clamped, questions: newQuestions });
    }
  };

  const updateQuestion = (index: number, field: keyof TestQuestion, value: any) => {
    const newQuestions = [...testData.questions];
    newQuestions[index] = { ...newQuestions[index], [field]: value };
    setTestData({ ...testData, questions: newQuestions });
  };

  const updateOption = (qIndex: number, optIndex: number, value: string) => {
    const newQuestions = [...testData.questions];
    const newOptions = [...newQuestions[qIndex].options];
    newOptions[optIndex] = value;
    newQuestions[qIndex] = { ...newQuestions[qIndex], options: newOptions };
    setTestData({ ...testData, questions: newQuestions });
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);
      let finalData = { ...testData };
      if (testData.id) {
        await updateDoc(doc(db, 'tests', testData.id), {
          ...testData,
        });
        toast.loading('Natijalar qayta hisoblanmoqda...', { id: 'recalc' });
        await recalculateStandardExams(testData);
        toast.success('Test saqlandi va mos imtihon natijalari yangilandi!', { id: 'recalc' });
      } else {
        const newDocRef = doc(collection(db, 'tests'));
        finalData = {
          ...testData,
          id: newDocRef.id,
          createdAt: new Date().toISOString(),
        };
        await setDoc(newDocRef, finalData);
        toast.success('Test saqlandi!');
      }
      onSave(finalData);
      onClose();
    } catch (err) {
      console.error(err);
      toast.error('Xatolik yuz berdi', { id: 'recalc' });
    } finally {
      setIsSaving(false);
    }
  };

  const currentQ = testData.questions[activeQuestion];
  if (!currentQ) return null;

  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const isBubbleMode =
    testData.isFastMode ||
    testData.satType === 'SAT Homework' ||
    testData.satType === 'SAT practice';

  const completedCount = useMemo(() => {
    return testData.questions.filter(
      (q) => q.correctOptionIndex >= 0 || (q.isOpenEnded && Boolean(q.correctAnswerText?.trim()))
    ).length;
  }, [testData.questions]);

  const progressPercent =
    testData.questions.length > 0
      ? Math.round((completedCount / testData.questions.length) * 100)
      : 0;

  return createPortal(
    <div className="fixed inset-0 bg-[#0d0d0d] z-[9999] flex flex-col animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex items-center justify-between px-4 md:px-6 py-3.5 border-b border-white/10 shrink-0 bg-[#141417]">
        <div className="min-w-0 pr-4">
          <h2 className="text-base md:text-lg font-bold text-white truncate">
            {testData.title || 'Yangi SAT testi'}
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs text-white/50 mt-0.5">
            <span>{testData.satType || testData.testType}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums font-mono">
              {testData.questions.length} ta savol
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[#FEC204] font-semibold tabular-nums font-mono">
              Tayyor: {completedCount}/{testData.questions.length} ({progressPercent}%)
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl bg-white/5 border border-white/10 text-white/75 hover:bg-white/10 hover:text-white transition-colors text-sm font-semibold cursor-pointer"
          >
            Yopish
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="h-10 px-5 rounded-xl bg-[#FEC204] text-black hover:bg-[#e5ae03] transition-colors text-sm font-bold flex items-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {isSaving ? 'Saqlanmoqda...' : 'Saqlash'}
          </button>
        </div>
      </div>

      {/* Thin progress bar */}
      <div className="h-1 w-full bg-white/5 shrink-0">
        <div
          className="h-full bg-[#FEC204] transition-all duration-200"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {isBubbleMode ? (
        <div className="flex-1 overflow-y-auto p-5 md:p-10 custom-scrollbar bg-[#0d0d0d]">
          <div className="max-w-5xl mx-auto">
            <div className="mb-8 grid grid-cols-1 md:grid-cols-12 gap-4 bg-[#141417] border border-white/10 rounded-2xl p-5">
              <div className="md:col-span-6 lg:col-span-8">
                <label className="block text-xs font-semibold text-white/60 mb-1.5">
                  Test nomi
                </label>
                <input
                  type="text"
                  value={testData.title}
                  onChange={(e) => setTestData({ ...testData, title: e.target.value })}
                  className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#FEC204]"
                  placeholder="Test nomini kiriting (Masalan: SAT Matematika 1-variant)"
                />
              </div>
              <div className="md:col-span-3 lg:col-span-2">
                <label className="block text-xs font-semibold text-white/60 mb-1.5">
                  Savollar soni
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={testData.questionCount || 0}
                  onChange={(e) =>
                    handleSettingsChange('questionCount', parseInt(e.target.value, 10) || 1)
                  }
                  className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#FEC204] tabular-nums font-mono"
                />
              </div>
              <div className="md:col-span-3 lg:col-span-2">
                <label className="block text-xs font-semibold text-white/60 mb-1.5">
                  Variantlar soni
                </label>
                <input
                  type="number"
                  min="2"
                  max="10"
                  value={testData.variantCount || 4}
                  onChange={(e) =>
                    handleSettingsChange('variantCount', parseInt(e.target.value, 10) || 2)
                  }
                  className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#FEC204] tabular-nums font-mono"
                />
              </div>
            </div>

            <div className="mb-6">
              <h3 className="text-lg font-bold text-white">
                Javoblar varaqasi (Kalitlarni belgilash)
              </h3>
              <p className="text-white/50 mt-1 text-sm max-w-2xl">
                Ushbu test faqat kalitlar rejimida bo'lgani uchun to'g'ri javob variantlarini
                belgilang yoki ochiq savolga o'tkazing.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {testData.questions.map((q, i) => (
                <div
                  key={q.id}
                  className="bg-[#141417] rounded-2xl p-4 flex flex-col items-center gap-3 border border-white/10"
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="font-bold text-white/85 text-sm tabular-nums font-mono">
                      {i + 1}-savol
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQuestion(i, 'isOpenEnded', !q.isOpenEnded)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                        q.isOpenEnded
                          ? 'bg-[#FEC204] text-black'
                          : 'bg-white/5 text-white/55 hover:bg-white/10 hover:text-white'
                      }`}
                      title={
                        q.isOpenEnded
                          ? "Test turiga o'tkazish"
                          : "Ochiq savol (matnli) ga o'tkazish"
                      }
                    >
                      <Type size={13} />
                      <span>{q.isOpenEnded ? 'Ochiq' : 'Variant'}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2 w-full justify-center">
                    {q.isOpenEnded ? (
                      <MathAnswerField
                        value={q.correctAnswerText || ''}
                        onChange={(latex) => updateQuestion(i, 'correctAnswerText', latex)}
                        placeholder="Javob"
                      />
                    ) : (
                      Array.from({ length: testData.variantCount }).map((_, optIdx) => (
                        <button
                          type="button"
                          key={optIdx}
                          onClick={() => updateQuestion(i, 'correctOptionIndex', optIdx)}
                          className={`w-10 h-10 rounded-full border flex items-center justify-center font-bold text-sm transition-all duration-150 cursor-pointer ${
                            q.correctOptionIndex === optIdx
                              ? 'border-[#FEC204] bg-[#FEC204] text-black shadow-[0_0_15px_rgba(254,194,4,0.35)]'
                              : 'border-white/15 bg-white/5 text-white/55 hover:border-white/40 hover:text-white'
                          }`}
                        >
                          {ALPHABET[optIdx]}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-hidden flex flex-col lg:flex-row">
          {/* Sidebar Navigator */}
          <div className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-white/10 bg-[#111114] flex flex-col p-3 gap-2 overflow-hidden shrink-0 max-h-48 lg:max-h-none">
            <div className="flex-1 overflow-y-auto custom-scrollbar flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-x-hidden">
              {testData.questions.map((q, i) => {
                const isRealExam = testData.satType === 'SAT real EXAM';
                const showModule1 = isRealExam && i === 0;
                const showModule2 = isRealExam && i === 22;
                const hasKey =
                  q.correctOptionIndex >= 0 ||
                  (q.isOpenEnded && Boolean(q.correctAnswerText?.trim()));

                return (
                  <React.Fragment key={q.id}>
                    {showModule1 && (
                      <div className="hidden lg:block text-xs font-bold text-[#FEC204] px-3 pt-2 pb-1">
                        1-Modul (1–22)
                      </div>
                    )}
                    {showModule2 && (
                      <div className="hidden lg:block text-xs font-bold text-[#FEC204] px-3 pt-3 pb-1">
                        2-Modul (23–44)
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveQuestion(i);
                        setIsFastAnswerModeOpen(false);
                        setIsImageInputOpen(false);
                      }}
                      className={`px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 transition-colors shrink-0 cursor-pointer ${
                        activeQuestion === i && !isFastAnswerModeOpen
                          ? 'bg-[#FEC204]/15 border border-[#FEC204]/40 text-white'
                          : 'text-white/55 hover:bg-white/5 hover:text-white border border-transparent'
                      }`}
                    >
                      <span className="font-semibold text-xs md:text-sm tabular-nums whitespace-nowrap">
                        Savol {i + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        {hasKey && <CheckCircle2 size={14} className="text-emerald-400" />}
                      </div>
                    </button>
                  </React.Fragment>
                );
              })}
            </div>

            <div className="pt-2 border-t border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => setIsFastAnswerModeOpen(!isFastAnswerModeOpen)}
                className={`w-full h-10 px-3 rounded-xl font-semibold text-xs md:text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                  isFastAnswerModeOpen
                    ? 'bg-[#FEC204] text-black font-bold'
                    : 'bg-[#FEC204]/10 text-[#FEC204] hover:bg-[#FEC204]/20 border border-[#FEC204]/25'
                }`}
              >
                <CheckCircle2 size={16} />
                <span>
                  {isFastAnswerModeOpen ? "Savol tahririga qaytish" : "To'g'ri javoblar"}
                </span>
              </button>
            </div>
          </div>

          {/* Main Editor */}
          {isFastAnswerModeOpen ? (
            <div className="flex-1 overflow-y-auto p-5 md:p-8 bg-[#0d0d0d] custom-scrollbar">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-lg md:text-xl font-bold text-white">
                    To'g'ri javoblarni tezkor kiritish
                  </h2>
                  <p className="text-xs text-white/50 mt-0.5">
                    Barcha savollarning kalitlarini bitta ekrandan belgilang
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {testData.questions.map((q, i) => (
                  <div
                    key={q.id}
                    className="bg-[#141417] rounded-2xl p-4 flex flex-col items-center gap-3 border border-white/10"
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-bold text-white/80 text-sm tabular-nums font-mono">
                        {i + 1}-savol
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuestion(i, 'isOpenEnded', !q.isOpenEnded)}
                        className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                          q.isOpenEnded
                            ? 'bg-[#FEC204] text-black'
                            : 'bg-white/5 text-white/45 hover:bg-white/10 hover:text-white'
                        }`}
                        title={
                          q.isOpenEnded
                            ? "Test turiga o'tkazish"
                            : "Ochiq savol (matnli) ga o'tkazish"
                        }
                      >
                        <Type size={13} />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2 w-full justify-center">
                      {q.isOpenEnded ? (
                        <MathAnswerField
                          value={q.correctAnswerText || ''}
                          onChange={(latex) => updateQuestion(i, 'correctAnswerText', latex)}
                          placeholder="Javob"
                        />
                      ) : (
                        Array.from({ length: testData.variantCount }).map((_, optIdx) => (
                          <button
                            type="button"
                            key={optIdx}
                            onClick={() => updateQuestion(i, 'correctOptionIndex', optIdx)}
                            className={`w-10 h-10 rounded-full border flex items-center justify-center font-bold text-sm transition-all duration-150 cursor-pointer ${
                              q.correctOptionIndex === optIdx
                                ? 'border-[#FEC204] bg-[#FEC204] text-black shadow-[0_0_15px_rgba(254,194,4,0.35)]'
                                : 'border-white/15 bg-white/5 text-white/50 hover:border-white/40 hover:text-white'
                            }`}
                          >
                            {ALPHABET[optIdx]}
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex-1 min-w-0 flex flex-col lg:flex-row overflow-hidden bg-[#0d0d0d]">
              {/* Editor panel */}
              <div className="flex-1 min-w-0 flex flex-col border-b lg:border-b-0 lg:border-r border-white/10 overflow-y-auto custom-scrollbar p-5 md:p-6">
                <div className="mb-6">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-semibold text-white/70">
                      {activeQuestion + 1}-savol matni (LaTeX qo'llab-quvvatlanadi)
                    </label>
                    <button
                      type="button"
                      className="flex items-center gap-1.5 text-[#FEC204] text-xs font-semibold hover:underline cursor-pointer"
                      onClick={() => {
                        setImageUrlDraft(currentQ.imageUrl || '');
                        setIsImageInputOpen(!isImageInputOpen);
                      }}
                    >
                      <ImageIcon size={14} />
                      <span>{currentQ.imageUrl ? 'Rasmni almashtirish' : "Rasm qo'shish"}</span>
                    </button>
                  </div>

                  {isImageInputOpen && (
                    <div className="mb-3 flex gap-2 items-center bg-[#141417] border border-white/10 rounded-xl p-2.5">
                      <LinkIcon size={14} className="text-white/40 ml-1 shrink-0" />
                      <input
                        type="url"
                        value={imageUrlDraft}
                        onChange={(e) => setImageUrlDraft(e.target.value)}
                        placeholder="Rasm URL manzilini kiriting (https://...)"
                        className="flex-1 bg-transparent text-xs text-white outline-none placeholder:text-white/30"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          updateQuestion(activeQuestion, 'imageUrl', imageUrlDraft.trim());
                          setIsImageInputOpen(false);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#FEC204] text-black text-xs font-bold cursor-pointer"
                      >
                        Qo'shish
                      </button>
                    </div>
                  )}

                  <textarea
                    value={currentQ.text}
                    onChange={(e) => updateQuestion(activeQuestion, 'text', e.target.value)}
                    className="w-full h-32 bg-[#141417] border border-white/10 rounded-xl p-4 outline-none focus:border-[#FEC204] text-sm text-white placeholder:text-white/30 custom-scrollbar"
                    placeholder="Misol: $\int_0^1 x^2 dx$ qanchaga teng?"
                  />

                  {currentQ.imageUrl && (
                    <div className="mt-3 relative inline-block">
                      <img
                        src={currentQ.imageUrl}
                        alt="Savol rasmi"
                        referrerPolicy="no-referrer"
                        className="max-h-32 rounded-xl border border-white/10"
                      />
                      <button
                        type="button"
                        aria-label="Rasmni o'chirish"
                        onClick={() => updateQuestion(activeQuestion, 'imageUrl', '')}
                        className="absolute top-1.5 right-1.5 bg-black/75 p-1.5 rounded-lg text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-white/70">
                      {currentQ.isOpenEnded ? "To'g'ri javob (Ochiq savol)" : 'Variantlar'}
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        updateQuestion(activeQuestion, 'isOpenEnded', !currentQ.isOpenEnded)
                      }
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        currentQ.isOpenEnded
                          ? 'bg-[#FEC204] text-black font-bold'
                          : 'bg-white/5 border border-white/10 text-white/80 hover:bg-white/10'
                      }`}
                    >
                      <Type size={14} />
                      <span>
                        {currentQ.isOpenEnded ? 'Variantli savol qilish' : 'Ochiq savol qilish'}
                      </span>
                    </button>
                  </div>

                  {currentQ.isOpenEnded ? (
                    <div className="bg-[#141417] p-4 rounded-xl border border-white/10">
                      <MathAnswerField
                        value={currentQ.correctAnswerText || ''}
                        onChange={(latex) =>
                          updateQuestion(activeQuestion, 'correctAnswerText', latex)
                        }
                        placeholder="To'g'ri javobni kiriting..."
                      />
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {currentQ.options.map((opt, optIndex) => {
                        const isSelected = currentQ.correctOptionIndex === optIndex;
                        return (
                          <div
                            key={optIndex}
                            className={`flex items-start gap-3 p-3.5 rounded-xl border transition-colors ${
                              isSelected
                                ? 'border-[#FEC204] bg-[#FEC204]/10'
                                : 'border-white/10 bg-[#141417]'
                            }`}
                          >
                            <button
                              type="button"
                              aria-label={`${ALPHABET[optIndex]} variantini to'g'ri deb belgilash`}
                              onClick={() =>
                                updateQuestion(activeQuestion, 'correctOptionIndex', optIndex)
                              }
                              className={`mt-1.5 w-6 h-6 rounded-full shrink-0 flex items-center justify-center border-2 transition-colors cursor-pointer ${
                                isSelected
                                  ? 'border-[#FEC204] bg-[#FEC204] text-black'
                                  : 'border-white/25 text-transparent hover:border-white/50'
                              }`}
                            >
                              {isSelected && <CheckCircle2 size={14} />}
                            </button>
                            <div className="flex-1 relative">
                              <span className="absolute left-3 top-2.5 text-xs font-bold text-white/45 font-mono">
                                {ALPHABET[optIndex]}
                              </span>
                              <textarea
                                value={opt}
                                onChange={(e) =>
                                  updateOption(activeQuestion, optIndex, e.target.value)
                                }
                                className="w-full bg-[#1a1a1f] border border-white/10 rounded-xl pl-8 p-2.5 outline-none focus:border-[#FEC204] text-sm text-white min-h-[46px] custom-scrollbar placeholder:text-white/30"
                                placeholder="Variant matni..."
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Preview panel */}
              <div className="flex-1 min-w-0 bg-[#111114] overflow-y-auto custom-scrollbar p-5 md:p-6">
                <h3 className="text-xs font-semibold text-white/45 mb-3">
                  O'quvchi ko'rinishi (Oldindan ko'rish)
                </h3>

                <div className="bg-white text-slate-900 p-6 rounded-2xl shadow-lg min-h-[300px] w-full overflow-hidden">
                  <div
                    className="mb-4 max-w-none whitespace-pre-wrap overflow-x-auto custom-scrollbar text-sm md:text-base leading-relaxed"
                    style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}
                  >
                    <Latex>{currentQ.text || 'Savol matni hali kiritilmagan...'}</Latex>
                  </div>

                  {currentQ.imageUrl && (
                    <div className="mb-6">
                      <img
                        src={currentQ.imageUrl}
                        alt="Savol rasmi"
                        referrerPolicy="no-referrer"
                        className="max-w-full rounded-xl"
                      />
                    </div>
                  )}

                  <div className="space-y-2.5 mt-6">
                    {currentQ.isOpenEnded ? (
                      <div className="w-full text-left p-4 rounded-xl border border-slate-200 bg-slate-50">
                        <p className="text-slate-500 text-xs mb-2">Javobingizni kiriting:</p>
                        <div className="w-full bg-white p-3.5 rounded-lg border border-slate-300 text-slate-400 text-sm font-medium">
                          Matnli yoki matematik javob maydoni...
                        </div>
                      </div>
                    ) : (
                      currentQ.options.map((opt, optIndex) => (
                        <div
                          key={optIndex}
                          className={`flex items-start gap-3 p-3 rounded-xl border ${
                            currentQ.correctOptionIndex === optIndex
                              ? 'border-emerald-500 bg-emerald-50'
                              : 'border-slate-200'
                          }`}
                        >
                          <span className="font-bold text-slate-500 font-mono text-sm">
                            {ALPHABET[optIndex]})
                          </span>
                          <div
                            className="flex-1 whitespace-pre-wrap overflow-x-auto custom-scrollbar text-sm"
                            style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}
                          >
                            <Latex>{opt || '...'}</Latex>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>,
    document.body
  );
}
