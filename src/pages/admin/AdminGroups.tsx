import { useConfirm } from '../../contexts/ConfirmContext';
import React, { useEffect, useState } from 'react';
import { collection, addDoc, onSnapshot, query, orderBy, where, doc, deleteDoc, updateDoc } from '../../lib/firebase';
import { db } from '../../lib/firebase';
import { Plus, Search, Users, Trash2, Edit2, X, QrCode, Copy, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { QRCodeSVG } from 'qrcode.react';

export default function AdminGroups() {
  const { confirm } = useConfirm();
  const [groups, setGroups] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<any>(null);
  const [formData, setFormData] = useState({ 
    name: '', 
    subject: '', 
    teacherName: '',
    days: [] as string[],
    startTime: '',
    endTime: '',
    schedule: {} as Record<string, {startTime: string, endTime: string}>,
    monthlyFee: ''
  });

  const WEEKDAYS = [
    { id: '1', label: 'Du' },
    { id: '2', label: 'Se' },
    { id: '3', label: 'Ch' },
    { id: '4', label: 'Pa' },
    { id: '5', label: 'Ju' },
    { id: '6', label: 'Sh' },
    { id: '7', label: 'Ya' }
  ];

  useEffect(() => {
    const unsubGroups = onSnapshot(query(collection(db, 'groups'), orderBy('createdAt', 'desc')), snap => {
      setGroups(snap.docs.map(d => ({id: d.id, ...d.data()})));
    });
    const unsubStudents = onSnapshot(query(collection(db, 'users'), where('role', '==', 'student')), snap => {
      setStudents(snap.docs.map(d => ({id: d.id, ...d.data()})).filter((s: any) => s.status !== 'archived'));
    });
    const unsubSubjects = onSnapshot(collection(db, 'subjects'), snap => {
      setSubjects(snap.docs.map(d => ({id: d.id, ...d.data()})));
    });
    const unsubTeachers = onSnapshot(query(collection(db, 'users'), where('role', '==', 'teacher')), snap => {
      setTeachers(snap.docs.map(d => ({id: d.id, ...d.data()})));
    });
    return () => { unsubGroups(); unsubStudents(); unsubSubjects(); unsubTeachers(); }
  }, []);

  const getStudentCount = (groupId: string) => students.filter(s => s.groups?.includes(groupId) || s.groupId === groupId).length;
  
  const filteredGroups = groups.filter(g => g.name?.toLowerCase().includes(searchTerm.toLowerCase()));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingGroup) {
        await updateDoc(doc(db, 'groups', editingGroup.id), formData);
        
        // Update all students in this group
        if (formData.monthlyFee && Number(formData.monthlyFee) > 0) {
          const groupStudents = students.filter(s => s.groups?.includes(editingGroup.id) || s.groupId === editingGroup.id);
          const promises = groupStudents.map(student => 
             updateDoc(doc(db, 'users', student.id), { monthlyFee: Number(formData.monthlyFee) })
          );
          await Promise.all(promises);
        }
        toast.success("Guruh yangilandi");
      } else {
        const newGroupRef = await addDoc(collection(db, 'groups'), {
          ...formData,
          createdAt: new Date().toISOString()
        });
        // (New groups don't have students yet, so no need to update students)
        toast.success("Guruh qo'shildi");
      }
      setIsModalOpen(false);
      setEditingGroup(null);
      setFormData({ name: '', subject: '', teacherName: '', days: [], startTime: '', endTime: '', schedule: {}, monthlyFee: '' });
    } catch (err) {
      console.error('Kontekst:', err);
      const msg = err instanceof Error ? err.message : "Noma'lum xatolik";
      toast.error(msg);
    }
  };

  const openEdit = (group: any) => {
    setEditingGroup(group);
    setFormData({ 
      name: group.name || '', 
      subject: group.subject || '', 
      teacherName: group.teacherName || '',
      days: group.days || [],
      startTime: group.startTime || '',
      endTime: group.endTime || '',
      schedule: group.schedule || {},
      monthlyFee: group.monthlyFee || ''
    });
    setIsModalOpen(true);
  };

  const handleDelete = async (groupId: string) => {
    const count = getStudentCount(groupId);
    if (count > 0) {
      toast.error(`Bu guruhda ${count} ta o'quvchi bor. Avval ularni boshqa guruhga o'tkazing.`);
      return;
    }
    if (await confirm({ title: 'Diqqat', message: "Guruhni o'chirishni tasdiqlaysizmi?" })) {
      try {
        await deleteDoc(doc(db, 'groups', groupId));
        toast.success("O'chirildi");
      } catch (err) {
      console.error('Kontekst:', err);
      const msg = err instanceof Error ? err.message : "Noma'lum xatolik";
      toast.error(msg);
    }
    }
  };

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-extrabold tracking-tight text-white">Guruhlar</h1>
          <p className="text-xs font-semibold text-white/45 mt-0.5 tabular-nums">
            Jami {groups.length} ta faol guruh
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingGroup(null);
            setFormData({
              name: '',
              subject: '',
              teacherName: '',
              days: [],
              startTime: '',
              endTime: '',
              schedule: {},
              monthlyFee: ''
            });
            setIsModalOpen(true);
          }}
          className="h-10 px-4 rounded-xl bg-[#FEC204] hover:bg-[#eab308] flex items-center justify-center gap-2 text-[#09090b] font-bold text-xs md:text-sm transition-colors whitespace-nowrap"
        >
          <Plus size={16} strokeWidth={2.5} />
          <span>Yangi guruh</span>
        </button>
      </div>

      <div className="relative">
        <Search size={16} className="text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          placeholder="Guruh nomini qidirish..."
          value={searchTerm || ''}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full bg-[#141417] border border-white/10 h-11 pl-10 pr-4 rounded-xl outline-none focus:border-[#FEC204]/60 text-sm text-white placeholder:text-white/35 transition-colors"
        />
      </div>

      <div className="flex flex-col gap-3 pb-16">
        {filteredGroups.length === 0 ? (
          <div className="bg-[#141417] border border-dashed border-white/15 rounded-2xl flex flex-col items-center justify-center py-12 text-center">
            <Users size={28} className="text-white/35 mb-3" />
            <p className="text-sm font-bold text-white/55">Guruhlar topilmadi</p>
          </div>
        ) : (
          filteredGroups.map((group) => (
            <div
              key={group.id}
              className="bg-[#141417] border border-white/[0.08] hover:border-white/[0.16] p-4 md:p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 className="text-base font-bold text-white">{group.name || 'Nomsiz guruh'}</h3>
                  {group.monthlyFee && (
                    <span className="text-xs font-semibold text-[#FEC204] tabular-nums">
                      {Number(group.monthlyFee).toLocaleString()} so&apos;m
                    </span>
                  )}
                </div>
                <p className="text-xs text-white/50 mt-1 font-medium flex items-center gap-2 flex-wrap">
                  <span>{group.subject || "Fan ko'rsatilmagan"}</span>
                  <span className="text-white/25">·</span>
                  <span>{group.teacherName || "O'qituvchi tanlanmagan"}</span>
                </p>
                {group.days?.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap mt-2.5 tabular-nums">
                    {WEEKDAYS.filter((w) => group.days.includes(w.id)).map((w) => {
                      const sched = group.schedule?.[w.id] || {
                        startTime: group.startTime || '',
                        endTime: group.endTime || ''
                      };
                      return (
                        <span
                          key={w.id}
                          className="bg-black/40 border border-white/[0.08] text-white/75 px-2.5 py-1 rounded-lg text-[11px] font-medium"
                        >
                          {w.label}
                          {sched.startTime ? ` · ${sched.startTime}${sched.endTime ? `-${sched.endTime}` : ''}` : ''}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3 pt-3 sm:pt-0 border-t sm:border-t-0 border-white/[0.06] shrink-0">
                <div className="text-left sm:text-right sm:mr-2">
                  <span className="text-lg font-extrabold text-[#FEC204] tabular-nums leading-none">
                    {getStudentCount(group.id)}
                  </span>
                  <p className="text-[10px] uppercase tracking-wider font-bold text-white/40 mt-0.5">
                    o&apos;quvchi
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(group)}
                    aria-label="Tahrirlash"
                    className="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] flex items-center justify-center text-white/70 hover:text-white transition-colors"
                  >
                    <Edit2 size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(group.id)}
                    aria-label="O'chirish"
                    className="w-9 h-9 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 flex items-center justify-center text-rose-400 transition-colors"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex flex-col items-center justify-end md:justify-center">
          <div className="w-full md:w-[440px] bg-[#141417] border border-white/10 rounded-t-2xl md:rounded-2xl p-6 max-h-[88vh] overflow-y-auto custom-scrollbar shadow-2xl">
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-lg font-bold text-white">{editingGroup ? 'Guruhni tahrirlash' : 'Yangi guruh'}</h2>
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
                placeholder="Guruh nomi"
                value={formData.name || ''}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white placeholder:text-white/30"
              />

              <input
                type="number"
                onWheel={(e) => (e.target as HTMLInputElement).blur()}
                placeholder="Oylik to'lov summasi (so'm)"
                value={formData.monthlyFee || ''}
                onChange={(e) => setFormData({ ...formData, monthlyFee: e.target.value })}
                className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white placeholder:text-white/30"
              />

              <select
                value={formData.subject || ''}
                onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white appearance-none [color-scheme:dark]"
              >
                <option value="" disabled>
                  Fanni tanlang
                </option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.name || ''} className="bg-[#141417]">
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                value={formData.teacherName || ''}
                onChange={(e) => setFormData({ ...formData, teacherName: e.target.value })}
                className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white appearance-none [color-scheme:dark]"
              >
                <option value="" disabled>
                  O&apos;qituvchini tanlang
                </option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.fullName || ''} className="bg-[#141417]">
                    {t.fullName}
                  </option>
                ))}
              </select>

              <div className="space-y-2">
                <label className="text-xs text-white/60 font-bold block">Dars kunlari</label>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAYS.map((day) => (
                    <button
                      key={day.id}
                      type="button"
                      onClick={() => {
                        const days = formData.days.includes(day.id)
                          ? formData.days.filter((d) => d !== day.id)
                          : [...formData.days, day.id];
                        setFormData({ ...formData, days });
                      }}
                      className={`w-10 h-10 rounded-xl text-xs font-bold transition-colors ${
                        formData.days.includes(day.id)
                          ? 'bg-[#FEC204] text-[#09090b]'
                          : 'bg-black/40 text-white/65 border border-white/10 hover:text-white'
                      }`}
                    >
                      {day.label}
                    </button>
                  ))}
                </div>
              </div>

              {formData.days.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <label className="text-xs text-white/60 font-bold block">Dars vaqtlari</label>
                  {WEEKDAYS.filter((w) => formData.days.includes(w.id)).map((day) => {
                    const sched = formData.schedule[day.id] || {
                      startTime: formData.startTime || '',
                      endTime: formData.endTime || ''
                    };
                    return (
                      <div
                        key={day.id}
                        className="flex items-center gap-2.5 bg-black/35 p-2.5 rounded-xl border border-white/[0.08]"
                      >
                        <span className="text-xs font-bold text-[#FEC204] w-8 text-center">{day.label}</span>
                        <input
                          type="time"
                          value={sched.startTime || ''}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              schedule: { ...formData.schedule, [day.id]: { ...sched, startTime: e.target.value } }
                            })
                          }
                          className="flex-1 bg-[#141417] rounded-lg px-2.5 h-9 outline-none focus:border-[#FEC204]/60 border border-white/10 text-xs text-white [color-scheme:dark]"
                        />
                        <span className="text-white/35">-</span>
                        <input
                          type="time"
                          value={sched.endTime || ''}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              schedule: { ...formData.schedule, [day.id]: { ...sched, endTime: e.target.value } }
                            })
                          }
                          className="flex-1 bg-[#141417] rounded-lg px-2.5 h-9 outline-none focus:border-[#FEC204]/60 border border-white/10 text-xs text-white [color-scheme:dark]"
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="submit"
                className="w-full h-11 bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] font-bold rounded-xl text-sm transition-colors mt-2"
              >
                Saqlash
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
