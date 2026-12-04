import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, query, addDoc, doc, where, getDoc } from '../../lib/firebase';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { Group } from '../../types';
import { FileText, Loader2, Image as ImageIcon, CheckCircle, XCircle, ChevronLeft } from 'lucide-react';
import toast from 'react-hot-toast';

export default function StudentHomeworks() {
  const { user } = useAuth();
  const [homeworks, setHomeworks] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [selectedHW, setSelectedHW] = useState<any | null>(null);

  const [studentImages, setStudentImages] = useState<{ data: string, mimeType: string }[]>([]);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [groups, setGroups] = useState<Group[]>([]);

  useEffect(() => {
    const userGroups = user?.groups?.length ? user.groups : (user?.groupId ? [user.groupId] : []);
    if (userGroups.length === 0) return;
    const queryGroups = userGroups.slice(0, 10);

    const fetchGroups = async () => {
      try {
        const groupDocs = await Promise.all(userGroups.map(id => getDoc(doc(db, 'groups', id))));
        const fetchedGroups = groupDocs.filter(d => d.exists()).map(d => ({ id: d.id, ...d.data() } as Group));
        setGroups(fetchedGroups);
      } catch (err) {
        console.error("Error fetching groups", err);
      }
    };
    fetchGroups();

    const unsubHW = onSnapshot(query(collection(db, 'homeworks'), where('groupId', 'in', queryGroups)), snap => {
      setHomeworks(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    const unsubSub = onSnapshot(query(collection(db, 'submissions'), where('studentId', '==', user.id)), snap => {
      setSubmissions(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    return () => { unsubHW(); unsubSub(); };
  }, [user]);

  const getGroupName = (groupId: string) => {
    const g = groups.find(x => x.id === groupId);
    return g ? g.name : '';
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    const newImages: { data: string, mimeType: string }[] = [];
    let processed = 0;

    Array.from(files).forEach(file => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const result = ev.target?.result as string;
        const [header, base64] = result.split(',');
        const mimeType = header.split(':')[1].split(';')[0];

        newImages.push({ data: base64, mimeType });
        processed++;
        if (processed === files.length) {
          setStudentImages(newImages);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleEvaluate = async () => {
    if (studentImages.length === 0) return toast.error("Rasmlar tanlanmagan");
    setIsEvaluating(true);
    try {
      const res = await fetch('/api/vazifa-baholash', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          images: studentImages,
          taskReference: selectedHW.teacherAnalysis
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Noma\'lum xatolik');

      await addDoc(collection(db, 'submissions'), {
        studentId: user?.id,
        homeworkId: selectedHW.id,
        result: data,
        createdAt: new Date().toISOString()
      });

      toast.success("Vazifa muvaffaqiyatli baholandi!");
      setSelectedHW(null);
      setStudentImages([]);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsEvaluating(false);
    }
  };

  if (selectedHW) {
    const existingSubmission = submissions.find(s => s.homeworkId === selectedHW.id);
    return (
      <div className="space-y-6 pb-6 relative h-full">
        <button onClick={() => { setSelectedHW(null); setStudentImages([]); }} className="inline-flex items-center gap-1.5 text-sm font-medium text-white/60 hover:text-white transition-colors">
          <ChevronLeft size={18} /> Orqaga
        </button>

        <div className="bg-[#141417] border border-white/[0.08] p-6 rounded-2xl">
          <h2 className="text-xl font-bold text-white mb-2">{selectedHW.title}</h2>
          <p className="text-sm text-white/60 mb-6 leading-relaxed">{selectedHW.description}</p>

          {existingSubmission ? (
            <div className="space-y-6">
              <div className="p-4 bg-black/30 rounded-xl border border-white/[0.06] flex items-center justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-white/45 font-semibold mb-1">Natija</p>
                  <p className="text-2xl font-bold text-[#FEC204] tabular-nums">{existingSubmission.result.score} / 100</p>
                </div>
                {existingSubmission.result.isCorrect ? (
                  <CheckCircle size={28} className="text-emerald-400" />
                ) : (
                  <XCircle size={28} className="text-red-400" />
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-white/55 mb-2 uppercase tracking-wider">Fikr-mulohaza (Feedback)</h3>
                <p className="text-sm text-white/75 p-4 bg-black/30 border border-white/[0.06] rounded-xl leading-relaxed">{existingSubmission.result.feedback}</p>
              </div>

              {existingSubmission.result.errorSteps && existingSubmission.result.errorSteps.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-red-400 mb-2 uppercase tracking-wider">Xatolar va To'g'ri yechimlar</h3>
                  <div className="space-y-2.5">
                    {existingSubmission.result.errorSteps.map((errStep: string, i: number) => (
                      <div key={i} className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-sm text-red-100 whitespace-pre-wrap">
                        {errStep}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4 pt-5 border-t border-white/[0.08]">
              <div>
                <label className="block text-[11px] uppercase tracking-wider font-semibold text-[#FEC204] mb-2">Vazifa yechimi rasmlari</label>
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={handleFileChange}
                  className="w-full text-sm text-white/60 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border file:border-white/10 file:text-xs file:font-semibold file:bg-white/[0.04] file:text-white hover:file:bg-white/10 transition-colors"
                />
              </div>

              <button
                onClick={handleEvaluate}
                disabled={isEvaluating || studentImages.length === 0}
                className="w-full h-11 bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isEvaluating ? <Loader2 size={17} className="animate-spin" /> : <ImageIcon size={17} />}
                {isEvaluating ? 'Tekshirilmoqda (15–30 soniya)...' : 'Topshirish va tekshirish'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-6 relative">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-white tracking-tight">Vazifalar</h1>
        <p className="text-xs font-medium text-white/45">Sizning uy vazifalaringiz</p>
      </div>

      <div className="space-y-3">
        {homeworks.map(hw => {
          const submission = submissions.find(s => s.homeworkId === hw.id);
          return (
            <div key={hw.id} onClick={() => setSelectedHW(hw)} className="bg-[#141417] p-4 rounded-2xl border border-white/[0.08] cursor-pointer hover:border-white/15 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <h3 className="text-base font-bold text-white">{hw.title}</h3>
                  {getGroupName(hw.groupId) && (
                    <span className="text-[11px] bg-white/[0.05] border border-white/[0.08] px-2 py-0.5 rounded-lg text-[#FEC204] font-semibold">
                      {getGroupName(hw.groupId)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-white/45 tabular-nums">
                  Muddati: {hw.deadline ? new Date(hw.deadline).toLocaleString('uz-UZ') : "Noma'lum"}
                </p>
              </div>
              <div className="shrink-0">
                {submission ? (
                  <span className="inline-block px-3 py-1 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-xl text-xs font-semibold tabular-nums">
                    Tekshirilgan: {submission.result.score} ball
                  </span>
                ) : (
                  <span className="inline-block px-3 py-1 bg-[#FEC204]/10 text-[#FEC204] border border-[#FEC204]/25 rounded-xl text-xs font-semibold">
                    Yangi
                  </span>
                )}
              </div>
            </div>
          );
        })}
        {homeworks.length === 0 && (
          <div className="bg-[#141417] border border-dashed border-white/10 rounded-2xl px-6 py-16 flex flex-col items-center justify-center">
            <div className="w-14 h-14 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mb-4">
              <FileText size={24} className="text-white/35" />
            </div>
            <h3 className="text-base font-bold text-white mb-1">Vazifalar yo'q</h3>
            <p className="text-xs text-white/45">Yangi uy vazifalari yuklanganda shu yerda ko'rinadi.</p>
          </div>
        )}
      </div>
    </div>
  );
}
