import { useConfirm } from '../../contexts/ConfirmContext';
import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, query, orderBy, addDoc, updateDoc, deleteDoc, doc } from '../../lib/firebase';
import { db } from '../../lib/firebase';
import { Plus, X, Trash2, Calendar, FileText, Loader2, Image as ImageIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import { Group } from '../../types';
import { useAuth } from '../../contexts/AuthContext';

export default function AdminHomeworks() {
  const { user } = useAuth();
  const { confirm } = useConfirm();
  const [homeworks, setHomeworks] = useState<any[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    groupId: '',
    deadline: ''
  });
  const [teacherImages, setTeacherImages] = useState<{data: string, mimeType: string}[]>([]);
  const [teacherAnalysis, setTeacherAnalysis] = useState<any>(null);

  useEffect(() => {
    const unsubHW = onSnapshot(query(collection(db, 'homeworks'), orderBy('createdAt', 'desc')), snap => {
      setHomeworks(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    const unsubGroups = onSnapshot(collection(db, 'groups'), snap => {
      setGroups(snap.docs.map(d => ({ id: d.id, ...d.data() } as Group)));
    });
    return () => { unsubHW(); unsubGroups(); };
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    
    const newImages: {data: string, mimeType: string}[] = [];
    let processed = 0;
    
    Array.from(files).forEach(file => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const result = ev.target?.result as string;
        // Data URL format: data:image/png;base64,....
        const [header, base64] = result.split(',');
        const mimeType = header.split(':')[1].split(';')[0];
        
        newImages.push({ data: base64, mimeType });
        processed++;
        if (processed === files.length) {
          setTeacherImages(newImages);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleAnalyze = async () => {
    if (teacherImages.length === 0) return toast.error("Rasmlar tanlanmagan");
    setIsAnalyzing(true);
    try {
      const res = await fetch('/api/analyze-teacher-examples', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ images: teacherImages })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Noma\'lum xatolik');
      
      setTeacherAnalysis(data);
      toast.success("Tahlil muvaffaqiyatli yakunlandi!");
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, 'homeworks'), {
        ...formData,
        teacherAnalysis,
        createdAt: new Date().toISOString()
      });
      toast.success("Vazifa yaratildi");
      setIsModalOpen(false);
      setFormData({ title: '', description: '', groupId: '', deadline: '' });
      setTeacherImages([]);
      setTeacherAnalysis(null);
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleDelete = async (id: string) => {
    if (await confirm({ title: 'Diqqat', message: 'Vazifani o\'chirishni tasdiqlaysizmi?' })) {
      await deleteDoc(doc(db, 'homeworks', id));
      toast.success("O'chirildi");
    }
  };

  const teacherGroups = groups.filter(g => user?.role !== 'teacher' || g.teacherName === user?.fullName);
  const filteredHomeworks = homeworks.filter(hw => user?.role !== 'teacher' || teacherGroups.some(g => g.id === hw.groupId));

  return (
    <div className="space-y-6 flex-1 flex flex-col h-full relative pb-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0">
        <div>
          <h1 className="text-xl md:text-2xl font-extrabold text-white tracking-tight">Uy Vazifalari</h1>
          <p className="text-xs font-semibold text-white/45 mt-0.5">AI orqali tekshirish va topshiriqlar nazorati</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setIsModalOpen(true);
            setFormData({ title: '', description: '', groupId: '', deadline: '' });
            setTeacherImages([]);
            setTeacherAnalysis(null);
          }}
          className="w-full md:w-auto px-5 py-2.5 rounded-xl bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] font-bold text-xs md:text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <Plus size={16} strokeWidth={2.5} />
          <span>Yangi vazifa</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 flex-1 content-start">
        {filteredHomeworks.map((hw) => (
          <div
            key={hw.id}
            className="bg-[#141417] border border-white/[0.08] hover:border-white/[0.16] p-5 flex flex-col rounded-2xl transition-colors"
          >
            <div className="flex items-start justify-between gap-3 mb-2.5">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-white leading-snug">{hw.title}</h3>
                <p className="text-xs font-semibold text-[#FEC204] mt-0.5">
                  {groups.find((g) => g.id === hw.groupId)?.name || 'Barcha'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(hw.id)}
                aria-label="O'chirish"
                className="w-8 h-8 rounded-xl bg-rose-500/10 flex items-center justify-center text-rose-400 hover:bg-rose-500/20 transition-colors shrink-0"
              >
                <Trash2 size={15} />
              </button>
            </div>

            <p className="text-xs text-white/60 mb-4 line-clamp-2 leading-relaxed">{hw.description}</p>

            <div className="mt-auto flex flex-col gap-1.5 border-t border-white/[0.06] pt-3.5 text-xs font-medium text-white/55 tabular-nums">
              <div className="flex items-center gap-2">
                <Calendar size={13} className="text-[#FEC204] shrink-0" />
                <span>Muddat: {hw.deadline ? new Date(hw.deadline).toLocaleString('uz-UZ') : "Noma'lum"}</span>
              </div>
              <div className="flex items-center gap-2">
                <FileText size={13} className={hw.teacherAnalysis ? 'text-emerald-400 shrink-0' : 'text-white/25 shrink-0'} />
                <span>AI namuna: {hw.teacherAnalysis ? 'Mavjud' : "Yo'q"}</span>
              </div>
            </div>
          </div>
        ))}
        {filteredHomeworks.length === 0 && (
          <div className="col-span-full bg-[#141417] border border-dashed border-white/15 rounded-2xl py-12 text-center text-white/45 text-sm">
            Hozircha uy vazifalari yo&apos;q
          </div>
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-[#141417] border border-white/10 p-6 rounded-2xl flex flex-col max-h-[90vh] shadow-2xl">
            <div className="flex items-center justify-between mb-5 shrink-0">
              <h2 className="text-lg font-bold text-white">Yangi vazifa yaratish</h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] flex items-center justify-center text-white/60 hover:text-white transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleAdd} className="space-y-4 overflow-y-auto pr-1 pb-1 custom-scrollbar">
              <div>
                <label className="block text-xs font-bold text-white/60 mb-1.5">Sarlavha</label>
                <input
                  required
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-white/60 mb-1.5">Tavsif</label>
                <textarea
                  required
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full bg-black/40 border border-white/10 rounded-xl p-3.5 outline-none focus:border-[#FEC204]/60 text-sm text-white min-h-[84px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-white/60 mb-1.5">Guruh</label>
                  <select
                    required
                    value={formData.groupId}
                    onChange={(e) => setFormData({ ...formData, groupId: e.target.value })}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white appearance-none [color-scheme:dark]"
                  >
                    <option value="" disabled className="bg-[#141417]">
                      Tanlang
                    </option>
                    {teacherGroups.map((g) => (
                      <option key={g.id} value={g.id} className="bg-[#141417]">
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-white/60 mb-1.5">Muddat</label>
                  <input
                    required
                    type="datetime-local"
                    value={formData.deadline}
                    onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white [color-scheme:dark]"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-white/[0.08]">
                <label className="block text-xs font-bold text-[#FEC204] mb-1">
                  AI Tahlil Uchun Namuna (Ixtiyoriy)
                </label>
                <p className="text-xs text-white/45 mb-3 leading-relaxed">
                  O&apos;z yechimingiz rasmlarini yuklang. AI ularni o&apos;rganib, talabalar ishini tekshirish uchun namuna yaratadi.
                </p>
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={handleFileChange}
                  className="w-full text-xs text-white/55 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border file:border-white/10 file:text-xs file:font-bold file:bg-white/[0.05] file:text-white hover:file:bg-white/[0.1] transition-colors mb-3"
                />

                {teacherImages.length > 0 && !teacherAnalysis && (
                  <button
                    type="button"
                    onClick={handleAnalyze}
                    disabled={isAnalyzing}
                    className="w-full py-2.5 bg-sky-500/15 text-sky-400 font-bold text-xs rounded-xl border border-sky-500/25 hover:bg-sky-500/25 transition-colors flex items-center justify-center"
                  >
                    {isAnalyzing ? <Loader2 size={15} className="animate-spin mr-2" /> : <ImageIcon size={15} className="mr-2" />}
                    {isAnalyzing ? 'Tahlil qilinmoqda...' : 'Tahlil qilish'}
                  </button>
                )}
                {teacherAnalysis && (
                  <div className="p-3 bg-emerald-500/10 border border-emerald-500/25 rounded-xl">
                    <p className="text-emerald-400 font-bold text-xs">AI Tahlil muvaffaqiyatli yakunlandi</p>
                    <p className="text-emerald-400/75 text-[11px] mt-0.5 tabular-nums">
                      Jami savollar: {teacherAnalysis.questionCount}
                    </p>
                  </div>
                )}
              </div>

              <div className="pt-2 flex gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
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
    </div>
  );
}
