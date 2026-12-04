import { useConfirm } from '../../contexts/ConfirmContext';
import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, doc, setDoc, deleteDoc, addDoc, updateDoc, secondaryAuth, createUserWithEmailAndPassword, getDocs, where } from '../../lib/firebase';
import { db, auth } from '../../lib/firebase';
import { formatDateTimeUz } from '../../lib/utils';
import { Plus, Search, Trash2, Edit2, X, ChevronRight, CheckCircle2, Layers, Archive } from 'lucide-react';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'motion/react';
import { Payment, Attendance } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

export default function AdminStudents() {
  const { user } = useAuth();
  const { confirm } = useConfirm();
  const [students, setStudents] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'active' | 'archived'>('active');
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const today = new Date().toISOString().split('T')[0];
  const [formData, setFormData] = useState({ fullName: '', username: '', password: '', groupId: '', monthlyFee: '', joinedDate: today });

  const [editingStudent, setEditingStudent] = useState<any>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editData, setEditData] = useState({ fullName: '', username: '', password: '', groupId: '', monthlyFee: '', joinedDate: '' });

  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [studentPayments, setStudentPayments] = useState<Payment[]>([]);
  const [studentAttendance, setStudentAttendance] = useState<Attendance[]>([]);
  
  const [isGroupAssignModalOpen, setIsGroupAssignModalOpen] = useState(false);
  const [groupAssignStudent, setGroupAssignStudent] = useState<any>(null);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);

  useEffect(() => {
    const q = query(collection(db, 'users'));
    const unsubStudents = onSnapshot(q, (snap) => {
      const studs = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })).filter(s => s.role !== 'admin' && s.role !== 'teacher');
      setStudents(studs);
    });
    
    const unsubGroups = onSnapshot(query(collection(db, 'groups')), (snap) => {
      setGroups(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    
    return () => { unsubStudents(); unsubGroups(); };
  }, []);

  const getProratedInfo = () => {
    if (!formData.joinedDate || !formData.monthlyFee) return null;
    const d = new Date(formData.joinedDate);
    if (isNaN(d.getTime())) return null;
    
    const totalDays = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const remaining = Math.max(0, totalDays - d.getDate() + 1);
    const percent = remaining / totalDays;
    const amount = Math.round(Number(formData.monthlyFee) * percent);
    
    return {
       percent: Math.round(percent * 100),
       amount,
       remaining,
       totalDays
    };
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const email = `${formData.username}@wissen.internal`;
      
      const userCred = await createUserWithEmailAndPassword(secondaryAuth, email, formData.password);
      
      
      // Try to find the group to set the correct monthly fee if it's empty
      let finalFee = Number(formData.monthlyFee) || 0;
      if (!finalFee && formData.groupId) {
         const group = groups.find(g => g.id === formData.groupId);
         if (group && group.monthlyFee) {
             finalFee = Number(group.monthlyFee);
         }
      }

      await setDoc(doc(db, 'users', userCred.user.uid), {
        ...formData,
        uGroups: formData.groupId ? [formData.groupId] : [],
        role: 'student',
        monthlyFee: finalFee,
        createdAt: new Date().toISOString()
      });
      toast.success("O'quvchi qo'shildi!");
      setIsModalOpen(false);
      setFormData({ fullName: '', username: '', password: '', groupId: '', monthlyFee: '', joinedDate: today });
    } catch(err: any) {
      console.error(err);
      if (err.code === 'auth/email-already-in-use') {
        toast.error("Bu login (username) band, boshqasini tanlang!");
      } else {
        toast.error(err instanceof Error ? err.message : "Xatolik yuz berdi");
      }
    }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingStudent) {
        const token = await auth.currentUser?.getIdToken();
        if (!token) throw new Error("Avtorizatsiya xatosi");

        const res = await fetch('/api/update-student', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            uid: editingStudent.id,
            fullName: editData.fullName,
            username: editData.username,
            password: editData.password,
            groupId: editData.groupId,
            monthlyFee: Number(editData.monthlyFee) || (groups.find(g => g.id === editData.groupId)?.monthlyFee ? Number(groups.find(g => g.id === editData.groupId)?.monthlyFee) : 0),
            joinedDate: editData.joinedDate
          })
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Xatolik yuz berdi");

        toast.success("Ma'lumotlar yangilandi!");
        setIsEditModalOpen(false);
        setEditingStudent(null);
      }
    } catch (err) {
      console.error('Kontekst:', err);
      const msg = err instanceof Error ? err.message : "Noma'lum xatolik";
      toast.error(msg);
    }
  };

  const openEdit = (e: React.MouseEvent, student: any) => {
    e.stopPropagation(); // prevent card click
    setEditingStudent(student);
    setEditData({ fullName: student.fullName || '', username: student.username || '', password: student.password || '', groupId: student.groupId || '', monthlyFee: student.monthlyFee?.toString() || '', joinedDate: student.joinedDate || '' });
    setIsEditModalOpen(true);
  };

  const openProfile = async (student: any) => {
    setSelectedStudent(student);
    
    // Fetch payments and attendance
    const qPay = query(collection(db, 'payments'), where('studentId', '==', student.id));
    const paySnap = await getDocs(qPay);
    setStudentPayments(paySnap.docs.map(d => ({id: d.id, ...d.data()} as Payment)));

    const qAtt = query(collection(db, 'attendance'), where('studentId', '==', student.id));
    const attSnap = await getDocs(qAtt);
    setStudentAttendance(attSnap.docs.map(d => ({id: d.id, ...d.data()} as Attendance)));
  };

  const openGroupAssign = (e: React.MouseEvent, student: any) => {
    e.stopPropagation();
    setGroupAssignStudent(student);
    const currentGroups = student.uGroups || student.groups || (student.groupId ? [student.groupId] : []);
    setSelectedGroupIds(currentGroups);
    setIsGroupAssignModalOpen(true);
  };

  const handleGroupAssignSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupAssignStudent) return;
    try {
      await updateDoc(doc(db, 'users', groupAssignStudent.id), {
        groups: selectedGroupIds,
        uGroups: selectedGroupIds,
        groupId: selectedGroupIds.length > 0 ? selectedGroupIds[0] : ''
      });
      toast.success("Guruhlar muvaffaqiyatli biriktirildi!");
      setIsGroupAssignModalOpen(false);
      setGroupAssignStudent(null);
    } catch (err) {
      console.error(err);
      toast.error("Xatolik yuz berdi");
    }
  };

  const handleArchive = async (e: React.MouseEvent, id: string, name: string, isArchived: boolean) => {
    e.stopPropagation();
    if(await confirm({ title: 'Diqqat', message: `${name} ni ${isArchived ? "faollashtirmoqchimisiz" : "arxivlamoqchimisiz"}?` })) {
      try {
        await updateDoc(doc(db, 'users', id), { status: isArchived ? 'active' : 'archived' });
        toast.success(isArchived ? "Faollashtirildi" : "Arxivlandi");
      } catch (err: any) {
        toast.error("Xatolik yuz berdi");
      }
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string, name: string) => {
    e.stopPropagation();
    if(await confirm({ title: 'Diqqat', message: `${name} ni haqiqatan ham o'chirmoqchimisiz?` })) {
      try {
        await deleteDoc(doc(db, 'users', id));
        
        // Delete related payments
        const payQ = query(collection(db, 'payments'), where('studentId', '==', id));
        const paySnap = await getDocs(payQ);
        paySnap.forEach(d => deleteDoc(d.ref));
        
        // Delete related attendance
        const attQ = query(collection(db, 'attendance'), where('studentId', '==', id));
        const attSnap = await getDocs(attQ);
        attSnap.forEach(d => deleteDoc(d.ref));

        toast.success("O'chirildi");
      } catch (err: any) {
        toast.error("O'chirishda xatolik yuz berdi");
      }
    }
  };

  const filtered = students.filter(s => {
    const isArchived = s.status === 'archived';
    if (activeTab === 'active' && isArchived) return false;
    if (activeTab === 'archived' && !isArchived) return false;
    if (user?.role === 'teacher') {
      const sGroupsIds = s.uGroups || s.groups || (s.groupId ? [s.groupId] : []);
      const belongsToTeacher = groups.some(g => sGroupsIds.includes(g.id) && g.teacherName === user.fullName);
      if (!belongsToTeacher) return false;
    }
    return s.fullName?.toLowerCase().includes(search.toLowerCase()) || s.username?.toLowerCase().includes(search.toLowerCase());
  }).sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

  return (
    <div className="space-y-6 flex-1 flex flex-col h-full pb-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
        <div className="inline-flex bg-[#141417] p-1 rounded-xl border border-white/[0.08] w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('active')}
            className={`px-4 py-2 rounded-lg font-bold text-xs md:text-sm transition-colors whitespace-nowrap ${
              activeTab === 'active'
                ? 'bg-[#FEC204] text-[#09090b]'
                : 'text-white/60 hover:text-white'
            }`}
          >
            Faol o&apos;quvchilar
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('archived')}
            className={`px-4 py-2 rounded-lg font-bold text-xs md:text-sm transition-colors whitespace-nowrap ${
              activeTab === 'archived'
                ? 'bg-[#FEC204] text-[#09090b]'
                : 'text-white/60 hover:text-white'
            }`}
          >
            Arxivlanganlar
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormData({ fullName: '', username: '', password: '', groupId: '', monthlyFee: '', joinedDate: today });
            setIsModalOpen(true);
          }}
          className="h-10 px-4 rounded-xl bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] font-bold text-xs md:text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <Plus size={16} strokeWidth={2.5} />
          <span>Yangi o&apos;quvchi</span>
        </button>
      </div>

      <div className="relative shrink-0">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" size={16} />
        <input
          type="text"
          placeholder="O'quvchilarni qidirish..."
          value={search || ''}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full bg-[#141417] border border-white/10 rounded-xl h-11 pl-10 pr-4 focus:outline-none focus:border-[#FEC204]/60 text-white placeholder:text-white/35 text-sm transition-colors"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pb-16">
        {filtered.map((student, i) => {
          const initials = student.fullName?.substring(0, 2).toUpperCase() || 'ST';
          const isUnassigned = !(student.uGroups?.length || student.groups?.length || student.groupId);
          return (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, delay: Math.min(i * 0.03, 0.24) }}
              key={student.id}
              className="bg-[#141417] border border-white/[0.08] hover:border-white/[0.16] rounded-2xl p-5 flex flex-col transition-colors"
            >
              <div className="flex justify-between items-start mb-3.5">
                <div className="w-12 h-12 rounded-xl bg-[#FEC204]/10 border border-[#FEC204]/25 flex items-center justify-center font-bold text-base text-[#FEC204] shrink-0">
                  {initials}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => openGroupAssign(e, student)}
                    className="w-8 h-8 flex items-center justify-center bg-sky-500/10 text-sky-400 rounded-xl hover:bg-sky-500/20 transition-colors"
                    title="Guruhlarga biriktirish"
                  >
                    <Layers size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => openEdit(e, student)}
                    className="w-8 h-8 flex items-center justify-center bg-white/[0.05] text-white/70 rounded-xl hover:text-white hover:bg-white/[0.12] transition-colors"
                    title="Tahrirlash"
                  >
                    <Edit2 size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleArchive(e, student.id, student.fullName, student.status === 'archived')}
                    className="w-8 h-8 flex items-center justify-center bg-amber-500/10 text-amber-400 rounded-xl hover:bg-amber-500/20 transition-colors"
                    title={student.status === 'archived' ? 'Faollashtirish' : 'Arxivlash'}
                  >
                    {student.status === 'archived' ? <CheckCircle2 size={14} /> : <Archive size={14} />}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleDelete(e, student.id, student.fullName)}
                    className="w-8 h-8 flex items-center justify-center bg-rose-500/10 text-rose-400 rounded-xl hover:bg-rose-500/20 transition-colors"
                    title="O'chirish"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              <div className="mb-3.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-bold text-white leading-snug line-clamp-2">{student.fullName}</h3>
                  {isUnassigned && (
                    <span className="px-2 py-0.5 rounded-lg bg-[#FEC204]/12 text-[#FEC204] border border-[#FEC204]/25 text-[10px] font-bold shrink-0">
                      Guruhsiz
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-white/45 font-semibold mt-1 tabular-nums">
                  ID #{student.id.substring(0, 7).toUpperCase()}
                </p>
              </div>

              <div className="w-full h-px bg-white/[0.06] mb-3.5" />

              <div className="space-y-2 mb-4 flex-1 text-xs">
                <div className="flex justify-between items-center gap-2">
                  <span className="text-white/45">Telefon</span>
                  <span className="text-white/85 font-medium tabular-nums">
                    {student.phone || 'Kiritilmagan'}
                  </span>
                </div>
                <div className="flex justify-between items-center gap-2">
                  <span className="text-white/45">Guruh</span>
                  <span
                    className="text-white/90 font-medium truncate max-w-[150px] text-right"
                    title={(() => {
                      const sGroups = groups.filter(
                        (g) =>
                          student.uGroups?.includes(g.id) ||
                          student.groups?.includes(g.id) ||
                          g.id === student.groupId
                      );
                      return sGroups.length > 0 ? sGroups.map((g) => g.name).join(', ') : "Yo'q";
                    })()}
                  >
                    {(() => {
                      const sGroups = groups.filter(
                        (g) =>
                          student.uGroups?.includes(g.id) ||
                          student.groups?.includes(g.id) ||
                          g.id === student.groupId
                      );
                      if (sGroups.length === 0) return "Yo'q";
                      if (sGroups.length > 1) return `${sGroups.length} ta guruh`;
                      return sGroups[0].name || 'Nomsiz guruh';
                    })()}
                  </span>
                </div>
                <div className="flex justify-between items-center gap-2">
                  <span className="text-white/45">Username</span>
                  <span className="text-white/85 font-medium truncate max-w-[150px] text-right">
                    {student.username}
                  </span>
                </div>
                <div className="flex justify-between items-center gap-2">
                  <span className="text-white/45">Parol</span>
                  <span className="text-white/85 font-medium tabular-nums">{student.password || '***'}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => openProfile(student)}
                className="w-full h-10 rounded-xl bg-white/[0.05] hover:bg-[#FEC204]/15 border border-white/[0.08] hover:border-[#FEC204]/30 text-white/85 hover:text-[#FEC204] text-xs font-bold transition-colors mt-auto flex items-center justify-center"
              >
                Batafsil ma&apos;lumot
              </button>
            </motion.div>
          );
        })}
        {filtered.length === 0 && (
          <div className="col-span-full bg-[#141417] border border-dashed border-white/15 rounded-2xl py-12 text-center text-white/45 text-sm">
            O&apos;quvchilar topilmadi
          </div>
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-[#141417] border border-white/10 rounded-2xl w-full max-w-sm p-6 max-h-[88vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white">Yangi o&apos;quvchi</h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-white/60 hover:text-white flex items-center justify-center"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleAdd} className="space-y-3.5">
              <input
                required
                placeholder="F.I.SH."
                value={formData.fullName || ''}
                onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white placeholder:text-white/30"
              />
              <input
                required
                placeholder="Login"
                value={formData.username || ''}
                onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white placeholder:text-white/30"
              />
              <input
                required
                placeholder="Parol"
                type="text"
                value={formData.password || ''}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white placeholder:text-white/30"
              />
              <select
                required
                value={formData.groupId || ''}
                onChange={(e) => setFormData({ ...formData, groupId: e.target.value })}
                className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white appearance-none [color-scheme:dark]"
              >
                <option value="" disabled>
                  Guruhni tanlang
                </option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id || ''} className="bg-[#141417]">
                    {g.name} — {g.subject}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Oylik to'lov (so'm)"
                type="number"
                value={formData.monthlyFee || ''}
                onChange={(e) => setFormData({ ...formData, monthlyFee: e.target.value })}
                className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white placeholder:text-white/30"
              />

              <div className="space-y-1">
                <label className="text-xs text-white/55 font-bold block">Kelgan sanasi</label>
                <input
                  required
                  type="date"
                  value={formData.joinedDate || ''}
                  onChange={(e) => setFormData({ ...formData, joinedDate: e.target.value })}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white [color-scheme:dark]"
                />
              </div>

              {formData.monthlyFee && formData.joinedDate && (
                <div className="bg-black/35 border border-white/[0.08] rounded-xl p-3 text-xs text-white/70 space-y-2 tabular-nums">
                  {(() => {
                    const info = getProratedInfo();
                    if (!info) return null;
                    return (
                      <>
                        <div className="flex justify-between items-center">
                          <span>Shu oy qolgan kunlar:</span>
                          <span className="font-bold text-white">
                            {info.remaining} / {info.totalDays} ({info.percent}%)
                          </span>
                        </div>
                        <div className="flex justify-between items-center bg-[#FEC204]/10 -mx-3 -mb-3 p-3 rounded-b-xl border-t border-[#FEC204]/20">
                          <span className="font-semibold text-[#FEC204]">Ushbu oy uchun to&apos;lov:</span>
                          <span className="font-bold text-[#FEC204]">{info.amount.toLocaleString()} so&apos;m</span>
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 h-11 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-white/75 text-sm font-bold"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="flex-1 h-11 rounded-xl bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] text-sm font-bold"
                >
                  Qo&apos;shish
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {isEditModalOpen && editingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-[#141417] border border-white/10 rounded-2xl w-full max-w-sm p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white truncate pr-2">Tahrirlash: {editingStudent.fullName}</h2>
              <button
                type="button"
                onClick={() => {
                  setIsEditModalOpen(false);
                  setEditingStudent(null);
                }}
                className="w-8 h-8 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-white/60 hover:text-white flex items-center justify-center shrink-0"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleEdit} className="space-y-3.5 max-h-[72vh] overflow-y-auto pr-1 custom-scrollbar">
              <div>
                <label className="text-xs text-white/55 font-bold mb-1 block">F.I.SH.</label>
                <input
                  required
                  placeholder="F.I.SH."
                  value={editData.fullName || ''}
                  onChange={(e) => setEditData({ ...editData, fullName: e.target.value })}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-white/55 font-bold mb-1 block">Login</label>
                <input
                  required
                  placeholder="Login"
                  value={editData.username || ''}
                  onChange={(e) => setEditData({ ...editData, username: e.target.value })}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-white/55 font-bold mb-1 block">Parol</label>
                <input
                  required
                  placeholder="Parol"
                  type="text"
                  value={editData.password || ''}
                  onChange={(e) => setEditData({ ...editData, password: e.target.value })}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-white/55 font-bold mb-1 block">Guruh</label>
                <select
                  required
                  value={editData.groupId || ''}
                  onChange={(e) => setEditData({ ...editData, groupId: e.target.value })}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white appearance-none [color-scheme:dark]"
                >
                  <option value="" disabled>
                    Guruhni tanlang
                  </option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id || ''} className="bg-[#141417]">
                      {g.name} — {g.subject}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-white/55 font-bold mb-1 block">Oylik to&apos;lov</label>
                <input
                  required
                  type="number"
                  placeholder="Oylik to'lov (so'm)"
                  value={editData.monthlyFee || ''}
                  onChange={(e) => setEditData({ ...editData, monthlyFee: e.target.value })}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-white/55 font-bold block">Kelgan sanasi</label>
                <input
                  required
                  type="date"
                  value={editData.joinedDate || ''}
                  onChange={(e) => setEditData({ ...editData, joinedDate: e.target.value })}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-sm text-white [color-scheme:dark]"
                />
              </div>
              <div className="flex gap-3 pt-2 sticky bottom-0 bg-[#141417] pb-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditModalOpen(false);
                    setEditingStudent(null);
                  }}
                  className="flex-1 h-11 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-sm font-bold text-white/75"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="flex-1 h-11 bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] rounded-xl text-sm font-bold"
                >
                  Saqlash
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Profile Modal */}
      <AnimatePresence>
        {selectedStudent && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 240 }}
              className="w-full max-w-md h-full bg-[#111114] border-l border-white/[0.08] p-6 flex flex-col shadow-2xl overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-bold text-white">O&apos;quvchi Profili</h2>
                <button
                  type="button"
                  onClick={() => setSelectedStudent(null)}
                  className="w-8 h-8 bg-white/[0.05] hover:bg-white/[0.1] rounded-xl text-white/60 hover:text-white flex items-center justify-center transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex items-center gap-4 mb-6 p-4 rounded-2xl bg-[#141417] border border-white/[0.08]">
                <div className="w-14 h-14 rounded-xl bg-[#FEC204]/12 border border-[#FEC204]/25 flex items-center justify-center text-lg font-bold text-[#FEC204] shrink-0">
                  {selectedStudent.fullName.substring(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-white truncate">{selectedStudent.fullName}</h3>
                  <p className="text-xs text-white/45">@{selectedStudent.username}</p>
                  <p className="text-xs font-semibold text-[#FEC204] mt-1 truncate">
                    {(() => {
                      const sGroups = groups.filter(
                        (g) =>
                          selectedStudent.uGroups?.includes(g.id) ||
                          selectedStudent.groups?.includes(g.id) ||
                          g.id === selectedStudent.groupId
                      );
                      return sGroups.length > 0 ? sGroups.map((g) => g.name).join(', ') : "Guruhsiz";
                    })()}
                  </p>
                </div>
              </div>

              <div className="space-y-5">
                <div>
                  <h4 className="text-[11px] uppercase tracking-wider font-bold text-white/45 mb-2.5">
                    Tizimdagi faolligi (Daqiqa)
                  </h4>
                  <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-4 h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={Array.from({ length: 7 }).map((_, idx) => {
                          const d = new Date();
                          d.setDate(d.getDate() - 6 + idx);
                          const ds = [
                            d.getFullYear(),
                            String(d.getMonth() + 1).padStart(2, '0'),
                            String(d.getDate()).padStart(2, '0')
                          ].join('-');
                          return { date: ds.slice(-5).replace('-', '.'), mins: selectedStudent?.dailyUsage?.[ds] || 0 };
                        })}
                      >
                        <XAxis dataKey="date" stroke="#ffffff40" fontSize={10} tickLine={false} axisLine={false} />
                        <Tooltip
                          cursor={{ fill: '#ffffff10' }}
                          contentStyle={{
                            backgroundColor: '#141417',
                            border: '1px solid rgba(255,255,255,0.1)',
                            borderRadius: '10px',
                            color: '#fff'
                          }}
                          itemStyle={{ color: '#FEC204' }}
                          labelStyle={{ color: '#888' }}
                        />
                        <Bar dataKey="mins" name="Daqiqa" fill="#FEC204" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div>
                  <h4 className="text-[11px] uppercase tracking-wider font-bold text-white/45 mb-2">
                    Oxirgi Faollik
                  </h4>
                  <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-4">
                    <p className="text-sm font-medium text-white tabular-nums">
                      {selectedStudent.lastActive ? formatDateTimeUz(selectedStudent.lastActive) : 'Tizimga kirmagan'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 tabular-nums">
                  <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-4">
                    <p className="text-[11px] text-white/45 font-bold uppercase">Davomatlar</p>
                    <p className="text-xl font-extrabold text-white mt-1">{studentAttendance.length}</p>
                  </div>
                  <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-4">
                    <p className="text-[11px] text-white/45 font-bold uppercase">To&apos;lovlar</p>
                    <p className="text-xl font-extrabold text-[#FEC204] mt-1">{studentPayments.length}</p>
                  </div>
                </div>
              </div>

              <div className="mt-auto pt-6">
                <button
                  type="button"
                  onClick={(e) => {
                    setSelectedStudent(null);
                    openEdit(e, selectedStudent);
                  }}
                  className="w-full h-11 bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] rounded-xl flex items-center justify-center gap-2 font-bold text-sm text-white transition-colors"
                >
                  <Edit2 size={15} /> Profildan Tahrirlash
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {isGroupAssignModalOpen && groupAssignStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-[#141417] border border-white/10 rounded-2xl w-full max-w-sm p-6 relative overflow-hidden shadow-2xl">
            <h2 className="text-lg font-bold text-white mb-1">Guruhlarga biriktirish</h2>
            <p className="text-xs text-white/50 mb-4">{groupAssignStudent.fullName} uchun guruhlarni tanlang</p>

            <form onSubmit={handleGroupAssignSave}>
              <div className="space-y-2 max-h-[42vh] overflow-y-auto pr-1 custom-scrollbar">
                {groups.length === 0 ? (
                  <p className="text-xs text-white/40 italic">Guruhlar mavjud emas</p>
                ) : (
                  groups.map((g) => {
                    const isSelected = selectedGroupIds.includes(g.id);
                    return (
                      <div
                        key={g.id}
                        onClick={() => {
                          setSelectedGroupIds((prev) =>
                            prev.includes(g.id) ? prev.filter((id) => id !== g.id) : [...prev, g.id]
                          );
                        }}
                        className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between transition-colors ${
                          isSelected
                            ? 'bg-[#FEC204]/10 border-[#FEC204]/35'
                            : 'bg-black/35 border-white/10 hover:bg-white/[0.04]'
                        }`}
                      >
                        <div>
                          <p className={`text-sm font-bold ${isSelected ? 'text-[#FEC204]' : 'text-white'}`}>
                            {g.name || 'Nomsiz guruh'}
                          </p>
                          <p className="text-[11px] text-white/45">{g.subject}</p>
                        </div>
                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                            isSelected ? 'bg-[#FEC204] border-[#FEC204]' : 'border-white/25'
                          }`}
                        >
                          {isSelected && <CheckCircle2 size={12} className="text-[#09090b]" />}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              <div className="flex gap-3 pt-4 mt-4 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => {
                    setIsGroupAssignModalOpen(false);
                    setGroupAssignStudent(null);
                  }}
                  className="flex-1 h-11 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-sm font-bold text-white/75"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="flex-1 h-11 bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] rounded-xl text-sm font-bold"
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
