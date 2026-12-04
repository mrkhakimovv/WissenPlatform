import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Plus, Image as ImageIcon, Trash2, CheckCircle2 } from 'lucide-react';
import { TestData, TestQuestion } from '../../types';
import toast from 'react-hot-toast';
import 'katex/dist/katex.min.css';
import Latex from 'react-latex-next';
import MathAnswerField from '../../components/MathAnswerField';
import { Type } from 'lucide-react';
import { collection, addDoc, updateDoc, doc, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { recalculateStandardExams } from '../../lib/recalculate';

interface Props {
  initialData: TestData;
  onClose: () => void;
  onSave: () => void;
}

export default function AdminTestBuilder({ initialData, onClose, onSave }: Props) {
  const [testData, setTestData] = useState<TestData>(() => {
    if (initialData.questions.length === 0) {
      const initialQuestions = Array.from({ length: initialData.questionCount }).map((_, i) => ({
        id: Math.random().toString(),
        text: '',
        options: Array(initialData.variantCount).fill(''),
        correctOptionIndex: 0
      }));
      return { ...initialData, questions: initialQuestions };
    }
    return initialData;
  });
  const [activeQuestion, setActiveQuestion] = useState<number>(0);
  const [isSaving, setIsSaving] = useState(false);
  const [isFastAnswerModeOpen, setIsFastAnswerModeOpen] = useState(false);
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');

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
      if (testData.id) {
         await updateDoc(doc(db, 'tests', testData.id), {
            ...testData
         });
         toast.loading("Natijalar qayta hisoblanmoqda...", { id: 'recalc' });
         await recalculateStandardExams(testData);
         toast.success("Test saqlandi va mos imtihon natijalari yangilandi!", { id: 'recalc' });
      } else {
         const newDocRef = doc(collection(db, 'tests'));
         await setDoc(newDocRef, {
            ...testData,
            id: newDocRef.id,
            createdAt: new Date().toISOString()
         });
         toast.success("Test saqlandi!");
      }
      onSave();
      onClose();
    } catch (err) {
      console.error(err);
      toast.error("Xatolik yuz berdi", { id: 'recalc' });
    } finally {
      setIsSaving(false);
    }
  };

  const currentQ = testData.questions[activeQuestion];
  if (!currentQ) return null;

  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  return createPortal(
    <div className="fixed inset-0 bg-[#09090b] z-[9999] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-white/[0.08] shrink-0 bg-[#111114]">
        <div>
          <h2 className="text-lg font-bold text-white">{testData.title}</h2>
          <p className="text-xs text-white/50 tabular-nums">{testData.testType} · {testData.questionCount} ta savol</p>
        </div>
        <div className="flex items-center gap-2.5">
          <button onClick={onClose} className="px-4 h-9 rounded-xl bg-white/[0.04] border border-white/[0.08] text-white/75 hover:bg-white/10 hover:text-white transition-colors text-sm font-medium">
            Yopish
          </button>
          <button onClick={handleSave} disabled={isSaving} className="px-4 h-9 rounded-xl bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] transition-colors text-sm font-semibold flex items-center gap-2 disabled:opacity-50">
            {isSaving ? 'Saqlanmoqda...' : 'Saqlash'}
          </button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden min-w-0">
        {/* Sidebar */}
        <div className="w-64 border-r border-white/[0.08] bg-[#111114] flex flex-col p-2.5 gap-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto custom-scrollbar flex flex-col gap-1">
            {testData.questions.map((q, i) => (
              <button
                key={q.id}
                onClick={() => { setActiveQuestion(i); setIsFastAnswerModeOpen(false); }}
                className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between transition-colors shrink-0 ${activeQuestion === i && !isFastAnswerModeOpen ? 'bg-[#FEC204]/15 text-[#FEC204] border border-[#FEC204]/25' : 'text-white/55 hover:bg-white/[0.04] hover:text-white border border-transparent'}`}
              >
                <span className="font-semibold text-sm tabular-nums">Savol {i + 1}</span>
                {q.text.trim() && <CheckCircle2 size={14} className="text-[#FEC204]" />}
              </button>
            ))}
          </div>
          <div className="mt-2 pt-2 border-t border-white/[0.08] shrink-0">
            <button
               onClick={() => setIsFastAnswerModeOpen(true)}
               className="w-full h-10 px-4 bg-[#FEC204]/10 border border-[#FEC204]/20 text-[#FEC204] hover:bg-[#FEC204]/20 rounded-xl font-semibold text-sm transition-colors flex items-center justify-center gap-2"
            >
               <CheckCircle2 size={16} /> To'g'ri javoblar
            </button>
          </div>
        </div>

        {/* Main Editor */}
        {isFastAnswerModeOpen ? (
          <div className="flex-1 overflow-y-auto p-6 md:p-8 bg-[#09090b] custom-scrollbar">
              <div className="flex items-center justify-between mb-6">
                 <h2 className="text-xl font-bold text-white">To'g'ri javoblarni tez kiritish</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {testData.questions.map((q, i) => (
                  <div key={q.id} className="bg-[#141417] rounded-2xl p-4 flex flex-col items-center gap-3 border border-white/[0.08] relative">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white/80 text-base tabular-nums">{i + 1}-savol</span>
                      <button 
                        onClick={() => updateQuestion(i, 'isOpenEnded', !q.isOpenEnded)}
                        className={`p-1.5 rounded-lg transition-colors ${q.isOpenEnded ? 'bg-[#FEC204] text-[#09090b]' : 'bg-white/[0.06] text-white/50 hover:bg-white/10 hover:text-white'}`}
                        title={q.isOpenEnded ? "Test turiga o'tkazish" : "Ochiq savol (matnli) ga o'tkazish"}
                      >
                        <Type size={14} />
                      </button>
                    </div>
                    <div className="flex gap-2 w-full justify-center flex-wrap">
                      {q.isOpenEnded ? (
                        <MathAnswerField
                          value={q.correctAnswerText || ''}
                          onChange={(latex) => updateQuestion(i, 'correctAnswerText', latex)}
                          placeholder="Javob"
                        />
                      ) : (
                        Array.from({length: testData.variantCount}).map((_, optIdx) => (
                          <button 
                            key={optIdx}
                            onClick={() => updateQuestion(i, 'correctOptionIndex', optIdx)}
                            className={`w-9 h-9 rounded-xl border flex items-center justify-center font-bold text-sm transition-colors ${q.correctOptionIndex === optIdx ? 'border-[#FEC204] bg-[#FEC204] text-[#09090b]' : 'border-white/10 bg-black/30 text-white/55 hover:border-white/30 hover:text-white'}`}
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
        <div className="flex-1 min-w-0 flex flex-col lg:flex-row overflow-hidden bg-[#09090b]">
           {/* Editor panel */}
           <div className="flex-1 min-w-0 flex flex-col border-r border-white/[0.08] overflow-y-auto custom-scrollbar p-6">
              
              <div className="mb-6">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-white/55">Savol matni (LaTeX formatida)</label>
                  <button type="button" className="flex items-center gap-1.5 text-[#FEC204] text-xs font-semibold hover:underline" onClick={() => {
                     setImageUrlInput(currentQ.imageUrl || '');
                     setIsImageModalOpen(true);
                  }}>
                    <ImageIcon size={14} /> Rasm qo'shish
                  </button>
                </div>
                <textarea 
                  value={currentQ.text}
                  onChange={(e) => updateQuestion(activeQuestion, 'text', e.target.value)}
                  className="w-full h-32 bg-black/40 border border-white/10 rounded-xl p-4 outline-none focus:border-[#FEC204] text-sm text-white placeholder:text-white/30 custom-scrollbar"
                  placeholder="Misol: $\int_0^1 x^2 dx$ qanchaga teng?"
                />
                {currentQ.imageUrl && (
                   <div className="mt-3 relative inline-block group">
                      <img src={currentQ.imageUrl} alt="Savol rasmi" className="max-h-32 rounded-xl border border-white/10" />
                      <button onClick={() => updateQuestion(activeQuestion, 'imageUrl', '')} className="absolute top-1.5 right-1.5 bg-black/70 p-1.5 rounded-lg text-red-400 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Trash2 size={14} />
                      </button>
                   </div>
                )}
              </div>

              <div className="space-y-4">
                 <div className="flex items-center justify-between">
                   <label className="text-xs font-semibold uppercase tracking-wider text-white/55">
                     {currentQ.isOpenEnded ? "To'g'ri javob (Ochiq savol)" : "Variantlar"}
                   </label>
                   <button 
                     onClick={() => updateQuestion(activeQuestion, 'isOpenEnded', !currentQ.isOpenEnded)}
                     className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${currentQ.isOpenEnded ? 'bg-[#FEC204] text-[#09090b]' : 'bg-white/[0.06] border border-white/[0.08] text-white/80 hover:bg-white/10'}`}
                   >
                     <Type size={14} /> {currentQ.isOpenEnded ? "Test (Yopiq) qilish" : "Ochiq savol qilish"}
                   </button>
                 </div>
                 {currentQ.isOpenEnded ? (
                   <div className="bg-[#141417] p-4 rounded-xl border border-white/[0.08]">
                      <MathAnswerField
                        value={currentQ.correctAnswerText || ''}
                        onChange={(latex) => updateQuestion(activeQuestion, 'correctAnswerText', latex)}
                        placeholder="To'g'ri javobni kiriting..."
                      />
                   </div>
                 ) : (
                 <div className="space-y-3">
                   {currentQ.options.map((opt, optIndex) => (
                    <div key={optIndex} className={`flex items-start gap-3 p-4 rounded-xl border transition-colors ${currentQ.correctOptionIndex === optIndex ? 'border-[#FEC204]/50 bg-[#FEC204]/[0.06]' : 'border-white/[0.08] bg-[#141417]'}`}>
                       <button 
                         onClick={() => updateQuestion(activeQuestion, 'correctOptionIndex', optIndex)}
                         className={`mt-1.5 w-6 h-6 rounded-lg shrink-0 flex items-center justify-center border transition-colors ${currentQ.correctOptionIndex === optIndex ? 'border-[#FEC204] bg-[#FEC204] text-[#09090b]' : 'border-white/20 text-transparent hover:border-white/40'}`}
                       >
                         {currentQ.correctOptionIndex === optIndex && <CheckCircle2 size={14} />}
                       </button>
                       <div className="flex-1 relative">
                          <span className="absolute left-3 top-3 text-xs font-bold text-white/40">{ALPHABET[optIndex]}</span>
                          <textarea
                              value={opt}
                             onChange={(e) => updateOption(activeQuestion, optIndex, e.target.value)}
                             className="w-full bg-black/40 border border-white/10 rounded-xl pl-8 p-3 outline-none focus:border-[#FEC204] text-sm text-white placeholder:text-white/30 min-h-[50px] custom-scrollbar"
                             placeholder="Variant matni..."
                          />
                       </div>
                    </div>
                 ))}
                 </div>
                 )}
              </div>
           </div>

           {/* Preview panel */}
           <div className="flex-1 min-w-0 bg-[#111114] overflow-y-auto custom-scrollbar p-6">
              <h3 className="text-xs font-semibold text-white/45 mb-4 uppercase tracking-wider">Ko'rinish (Preview)</h3>
              
              <div className="bg-white text-black p-6 rounded-xl shadow-lg min-h-[300px] w-full overflow-hidden">
                 <div className="mb-4 max-w-none whitespace-pre-wrap overflow-x-auto custom-scrollbar" style={{ wordBreak: "break-word", overflowWrap: "anywhere" }}>
                    <Latex>{currentQ.text || 'Savol matni kiritilmagan...'}</Latex>
                 </div>
                 
                 {currentQ.imageUrl && (
                    <div className="mb-6">
                      <img src={currentQ.imageUrl} alt="Savol rasmi" className="max-w-full rounded" />
                    </div>
                 )}
                 
                 <div className="space-y-3 mt-6">
                    {currentQ.isOpenEnded ? (
                       <div className="w-full text-left p-3 md:p-4 rounded-[14px] md:rounded-xl border transition-all border-gray-300 bg-gray-50">
                          <p className="text-gray-500 text-sm mb-3">O'z javobingizni kiriting:</p>
                          <div className="w-full bg-white p-4 rounded-lg border border-gray-300 text-gray-400 font-bold">
                             Javobingizni shu yerga yozing...
                          </div>
                       </div>
                    ) : (
                    currentQ.options.map((opt, optIndex) => (
                       <div key={optIndex} className={`flex items-start gap-3 p-3 rounded-lg border ${currentQ.correctOptionIndex === optIndex ? 'border-green-500 bg-green-50' : 'border-gray-200'}`}>
                          <span className="font-bold text-gray-500">{ALPHABET[optIndex]})</span>
                          <div className="flex-1 whitespace-pre-wrap overflow-x-auto custom-scrollbar" style={{ wordBreak: "break-word", overflowWrap: "anywhere" }}>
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
      {isImageModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[10000] flex items-center justify-center p-4" onClick={() => setIsImageModalOpen(false)}>
          <div className="bg-[#141417] border border-white/[0.08] rounded-2xl w-full max-w-sm p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-bold text-white mb-3">Rasm URL manzili</h3>
            <input
              type="url"
              autoFocus
              value={imageUrlInput}
              onChange={(e) => setImageUrlInput(e.target.value)}
              placeholder="https://..."
              className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 text-sm text-white placeholder:text-white/30 outline-none focus:border-[#FEC204] mb-4"
            />
            <div className="flex gap-2.5">
              <button type="button" onClick={() => setIsImageModalOpen(false)} className="flex-1 h-10 rounded-xl border border-white/10 text-white/70 text-sm font-medium hover:bg-white/5">Bekor qilish</button>
              <button type="button" onClick={() => {
                if (imageUrlInput.trim()) updateQuestion(activeQuestion, 'imageUrl', imageUrlInput.trim());
                setIsImageModalOpen(false);
              }} className="flex-1 h-10 rounded-xl bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] text-sm font-semibold">Qo'shish</button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}
