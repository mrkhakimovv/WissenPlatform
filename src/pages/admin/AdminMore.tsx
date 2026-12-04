import { useConfirm } from '../../contexts/ConfirmContext';
import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { collection, addDoc, onSnapshot, query, deleteDoc, doc, where, secondaryAuth, createUserWithEmailAndPassword } from '../../lib/firebase';
import { QRCodeSVG } from 'qrcode.react';
import { db, auth } from '../../lib/firebase';
import toast from 'react-hot-toast';
import {
  GraduationCap,
  ChevronRight,
  X,
  BookOpen,
  Calendar as CalendarIcon,
  ArrowLeft,
  Trash2,
  QrCode,
  Send,
  Instagram,
  Phone,
  UserCheck,
  Plus,
  Copy,
  Bell,
} from 'lucide-react';
import { ScheduleItem } from '../../types';

function NotificationsTab({ onBack }: { onBack: () => void }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [link, setLink] = useState('');
  const [target, setTarget] = useState('all');
  const [targetId, setTargetId] = useState('');
  const [groups, setGroups] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<any[]>([]);

  useEffect(() => {
    const unsubG = onSnapshot(collection(db, 'groups'), snap => setGroups(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
    const unsubS = onSnapshot(query(collection(db, 'users'), where('role', '==', 'student')), snap => setStudents(snap.docs.map(d => ({ id: d.id, ...d.data() }))));

    const unsubN = onSnapshot(collection(db, 'notifications'), snap => {
      const all = snap.docs.map(d => ({ id: d.id, ...d.data() } as any));
      all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setHistory(all.slice(0, 20));
    });

    return () => { unsubG(); unsubS(); unsubN(); };
  }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;

    try {
      setLoading(true);
      const idToken = await auth.currentUser.getIdToken(true);

      const res = await fetch('/api/send-notification', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`
        },
        body: JSON.stringify({
          title, body, link, target, targetId: target === 'all' ? undefined : targetId
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      toast.success(`Yuborildi! (Muvaffaqiyatli: ${data.sent || 0} ta)`);
      setTitle(''); setBody(''); setLink('');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} className="space-y-6 h-full flex flex-col">
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-white hover:bg-white/10 transition-colors">
          <ArrowLeft size={18} />
        </button>
        <div>
          <h2 className="text-lg font-bold text-white leading-tight">Xabarnomalar (Push)</h2>
          <p className="text-xs text-white/45">O'quvchilarga bildirishnoma yuborish</p>
        </div>
      </div>

      <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-5">
        <form onSubmit={handleSend} className="space-y-4">
          <div>
            <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider block mb-1.5">Sarlavha *</label>
            <input required value={title} onChange={e => setTitle(e.target.value)} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 text-sm text-white placeholder:text-white/30 outline-none focus:border-[#FEC204] transition-colors" placeholder="Masalan: Yangi test qo'shildi!" />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider block mb-1.5">Matn *</label>
            <textarea required value={body} onChange={e => setBody(e.target.value)} className="w-full bg-black/40 border border-white/10 rounded-xl p-3.5 text-sm text-white placeholder:text-white/30 outline-none focus:border-[#FEC204] h-24 resize-none transition-colors" placeholder="Xabar matni..." />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider block mb-1.5">Havola (link) — Ixtiyoriy</label>
            <input value={link} onChange={e => setLink(e.target.value)} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 text-sm text-white placeholder:text-white/30 outline-none focus:border-[#FEC204] transition-colors" placeholder="Masalan: /student/exams" />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider block mb-1.5">Qabul qiluvchi</label>
            <select value={target} onChange={e => { setTarget(e.target.value); setTargetId(''); }} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 text-sm text-white outline-none focus:border-[#FEC204] appearance-none transition-colors" style={{ colorScheme: "dark" }}>
              <option value="all" className="bg-[#141417]">Barcha o'quvchilar</option>
              <option value="group" className="bg-[#141417]">Guruh bo'yicha</option>
              <option value="user" className="bg-[#141417]">Shaxsiy (Bitta o'quvchi)</option>
            </select>
          </div>
          {target === 'group' && (
            <div>
              <select required value={targetId} onChange={e => setTargetId(e.target.value)} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 text-sm text-white outline-none focus:border-[#FEC204] appearance-none transition-colors" style={{ colorScheme: "dark" }}>
                <option value="" disabled className="bg-[#141417]">Guruhni tanlang</option>
                {groups.map(g => <option key={g.id} value={g.id} className="bg-[#141417]">{g.name}</option>)}
              </select>
            </div>
          )}
          {target === 'user' && (
            <div>
              <select required value={targetId} onChange={e => setTargetId(e.target.value)} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 text-sm text-white outline-none focus:border-[#FEC204] appearance-none transition-colors" style={{ colorScheme: "dark" }}>
                <option value="" disabled className="bg-[#141417]">O'quvchini tanlang</option>
                {students.map(s => <option key={s.id} value={s.id} className="bg-[#141417]">{s.fullName}</option>)}
              </select>
            </div>
          )}

          <button disabled={loading} type="submit" className="w-full h-11 bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors mt-2 disabled:opacity-50">
            <Send size={16} /> {loading ? 'Yuborilmoqda...' : 'Yuborish'}
          </button>
        </form>
      </div>

      <div>
        <h3 className="text-sm font-bold text-white mb-3">Oxirgi yuborilganlar</h3>
        <div className="space-y-2.5">
          {history.length === 0 ? (
            <p className="text-xs text-white/40 py-4 text-center bg-[#141417] border border-white/[0.08] rounded-xl">Tarix bo'sh</p>
          ) : history.map(h => (
            <div key={h.id} className="bg-[#141417] border border-white/[0.08] rounded-xl p-3.5">
              <h4 className="text-sm font-semibold text-white">{h.title}</h4>
              <p className="text-xs text-white/60 mt-1">{h.body}</p>
              <div className="text-[11px] text-white/40 mt-2 flex justify-between tabular-nums">
                <span>{new Date(h.createdAt).toLocaleString('uz-UZ')}</span>
                <span className="uppercase">{h.target}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

const ActionRow = ({ icon, iconBg, label, sub, onClick, href }: {
  icon: React.ReactNode;
  iconBg: string;
  label: string;
  sub: string;
  onClick?: () => void;
  href?: string;
}) => {
  const content = (
    <>
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-white/[0.06] ${iconBg}`}>
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-white truncate">{label}</div>
        <div className="text-xs text-white/45 mt-0.5 truncate">{sub}</div>
      </div>
      <ChevronRight size={16} className="text-white/30 shrink-0" />
    </>
  );

  if (href) {
    const isExternal = href.startsWith('http');
    return (
      <a
        href={href}
        target={isExternal ? '_blank' : undefined}
        rel={isExternal ? 'noopener noreferrer' : undefined}
        className="flex items-center gap-3.5 px-4 py-3.5 border-b border-white/[0.06] hover:bg-white/[0.03] active:bg-white/[0.06] transition-colors last:border-b-0"
      >
        {content}
      </a>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left flex items-center gap-3.5 px-4 py-3.5 border-b border-white/[0.06] hover:bg-white/[0.03] active:bg-white/[0.06] transition-colors last:border-b-0"
    >
      {content}
    </button>
  );
};

export default function AdminMore() {
  const [activeTab, setActiveTab] = useState<'menu' | 'teachers' | 'subjects' | 'schedules' | 'notifications'>('menu');

  return (
    <div className="space-y-6 pb-6 h-full flex flex-col">
      {activeTab === 'menu' && <MenuTab onTab={setActiveTab} />}
      {activeTab === 'teachers' && <TeachersTab onBack={() => setActiveTab('menu')} />}
      {activeTab === 'subjects' && <SubjectsTab onBack={() => setActiveTab('menu')} />}
      {activeTab === 'schedules' && <SchedulesTab onBack={() => setActiveTab('menu')} />}
      {activeTab === 'notifications' && <NotificationsTab onBack={() => setActiveTab('menu')} />}
    </div>
  );
}

function MenuTab({ onTab }: { onTab: (tab: any) => void }) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-white">Boshqa bo'limlar</h1>
        <p className="text-xs font-medium text-white/45">O'qituvchilar, fanlar, dars jadvali va bog'lanish ma'lumotlari</p>
      </div>

      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <h3 className="text-[11px] font-semibold text-white/45 uppercase tracking-wider mb-2.5 ml-1">Boshqaruv</h3>
        <div className="bg-[#141417] border border-white/[0.08] rounded-2xl overflow-hidden">
          <ActionRow
            onClick={() => onTab('teachers')}
            icon={<GraduationCap size={18} className="text-[#FEC204]" />}
            iconBg="bg-[#FEC204]/10"
            label="O'qituvchilar"
            sub="Barcha o'qituvchilarni boshqarish"
          />
          <ActionRow
            onClick={() => onTab('subjects')}
            icon={<BookOpen size={18} className="text-emerald-400" />}
            iconBg="bg-emerald-500/10"
            label="Fanlar"
            sub="Markaz fanlarini boshqarish"
          />
          <ActionRow
            onClick={() => onTab('schedules')}
            icon={<CalendarIcon size={18} className="text-sky-400" />}
            iconBg="bg-sky-500/10"
            label="Dars jadvali"
            sub="Guruhlarning dars jadvallarini boshqarish"
          />
          <ActionRow
            onClick={() => onTab('notifications')}
            icon={<Bell size={18} className="text-amber-400" />}
            iconBg="bg-amber-500/10"
            label="Push xabarnomalar"
            sub="O'quvchilarga tezkor xabar yuborish"
          />
        </div>
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
        <h3 className="text-[11px] font-semibold text-white/45 uppercase tracking-wider mb-2.5 ml-1">Markaz bilan bog'lanish</h3>
        <div className="bg-[#141417] border border-white/[0.08] rounded-2xl overflow-hidden">
          <ActionRow
            href="https://instagram.com/wissen_oquv_markazi"
            icon={<Instagram size={18} className="text-pink-400" />}
            iconBg="bg-pink-500/10"
            label="Instagram"
            sub="@wissen_oquv_markazi"
          />
          <ActionRow
            href="https://t.me/wissen_edu"
            icon={<Send size={18} className="text-sky-400" />}
            iconBg="bg-sky-500/10"
            label="Telegram kanal"
            sub="@wissen_edu"
          />
          <ActionRow
            href="https://t.me/wissen_admin"
            icon={<UserCheck size={18} className="text-blue-400" />}
            iconBg="bg-blue-500/10"
            label="Telegram admin"
            sub="@wissen_admin"
          />
          <ActionRow
            href="tel:+998886444400"
            icon={<Phone size={18} className="text-emerald-400" />}
            iconBg="bg-emerald-500/10"
            label="Telefon"
            sub="+998 88 644 44 00"
          />
          <ActionRow
            href="tel:+998882444481"
            icon={<Phone size={18} className="text-emerald-400" />}
            iconBg="bg-emerald-500/10"
            label="Telefon (Qo'shimcha)"
            sub="+998 88 244 44 81"
          />
        </div>
      </motion.div>
    </div>
  );
}

function TeachersTab({ onBack }: { onBack: () => void }) {
  const { confirm } = useConfirm();
  const [teachers, setTeachers] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [teacherForm, setTeacherForm] = useState({ fullName: '', username: '', password: '', phone: '', subject: '', certificates: '' });

  useEffect(() => {
    const unsub = onSnapshot(query(collection(db, 'users'), where('role', '==', 'teacher')), snap => {
      setTeachers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const email = `${teacherForm.username}@wissen.internal`;
      await createUserWithEmailAndPassword(secondaryAuth, email, teacherForm.password);

      const { password, ...dataToSave } = teacherForm;

      await addDoc(collection(db, 'users'), {
        ...dataToSave,
        role: 'teacher',
        createdAt: new Date().toISOString()
      });
      toast.success("O'qituvchi qo'shildi!");
      setIsModalOpen(false);
      setTeacherForm({ fullName: '', username: '', password: '', phone: '', subject: '', certificates: '' });
    } catch (err: any) {
      console.error('Kontekst:', err);
      if (err.code === 'auth/email-already-in-use') {
        toast.error("Bu login (username) band, boshqasini tanlang!");
      } else {
        const msg = err instanceof Error ? err.message : "Noma'lum xatolik";
        toast.error(msg);
      }
    }
    setLoading(false);
  };

  const handleDelete = async (id: string) => {
    if (await confirm({ title: 'Diqqat', message: "O'chirishni tasdiqlaysizmi?" })) {
      await deleteDoc(doc(db, 'users', id));
      toast.success("O'chirildi");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={onBack} className="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-white hover:bg-white/10 transition-colors">
          <ArrowLeft size={18} />
        </button>
        <div>
          <h2 className="text-xl font-bold text-white">O'qituvchilar</h2>
          <p className="text-xs text-white/45 tabular-nums">Jami {teachers.length} nafar</p>
        </div>
        <div className="flex-1" />
        <button
          onClick={() => setIsInviteModalOpen(true)}
          className="h-10 px-3.5 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center gap-2 text-[#FEC204] hover:bg-white/[0.08] transition-colors font-semibold text-sm"
          title="O'qituvchi qabul qilish"
        >
          <QrCode size={16} />
          <span className="hidden sm:inline">QR taklif</span>
        </button>
        <button onClick={() => setIsModalOpen(true)} className="h-10 px-4 bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] font-semibold rounded-xl text-sm flex items-center gap-1.5 transition-colors">
          <Plus size={16} /> Qo'shish
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {teachers.map(t => (
          <div key={t.id} className="bg-[#141417] border border-white/[0.08] rounded-2xl p-4 flex items-center justify-between gap-3 hover:border-white/15 transition-colors">
            <div className="min-w-0">
              <p className="font-semibold text-white text-sm truncate">{t.fullName}</p>
              <p className="text-xs text-white/45 mt-0.5 truncate tabular-nums">{t.subject} · {t.phone}</p>
            </div>
            <button onClick={() => handleDelete(t.id)} className="w-9 h-9 rounded-xl text-red-400 bg-red-500/10 border border-red-500/20 flex items-center justify-center hover:bg-red-500/20 transition-colors shrink-0">
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        {teachers.length === 0 && (
          <div className="col-span-full bg-[#141417] border border-dashed border-white/10 rounded-2xl py-12 text-center text-white/45 text-sm">
            Hali o'qituvchilar qo'shilmagan
          </div>
        )}
      </div>

      {isInviteModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4" onClick={() => setIsInviteModalOpen(false)}>
          <div className="w-full max-w-[380px] bg-[#141417] border border-white/[0.08] rounded-2xl p-6 flex flex-col items-center text-center shadow-2xl relative" onClick={e => e.stopPropagation()}>
            <button onClick={() => setIsInviteModalOpen(false)} className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center bg-white/[0.04] border border-white/[0.08] rounded-lg hover:bg-white/10 text-white/60 transition-colors">
              <X size={16} />
            </button>
            <h2 className="text-lg font-bold text-white mb-1.5">O'qituvchi qabul qilish</h2>
            <p className="text-xs text-white/50 mb-5 leading-relaxed">
              Ushbu QR kodni o'qituvchilarga ko'rsating. Ular kodni skanerlab platformadan ro'yxatdan o'tishlari mumkin.
            </p>

            <div className="bg-white p-4 rounded-2xl mb-6">
              <QRCodeSVG
                value={`${window.location.origin}/oqituvchi-qoshil`}
                size={190}
                level="H"
                includeMargin={false}
              />
            </div>

            <button
              onClick={() => {
                navigator.clipboard.writeText(`${window.location.origin}/oqituvchi-qoshil`);
                toast.success("Havola nusxalandi!");
              }}
              className="w-full h-11 rounded-xl bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] font-semibold text-sm transition-colors flex items-center justify-center gap-2"
            >
              <Copy size={15} /> Havolani nusxalash
            </button>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-[#141417] border border-white/[0.08] rounded-2xl w-full max-w-sm p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white">Yangi o'qituvchi</h2>
              <button onClick={() => setIsModalOpen(false)} className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-white/60 hover:text-white">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleAdd} className="space-y-3">
              <input required placeholder="F.I.SH." value={teacherForm.fullName} onChange={e => setTeacherForm({ ...teacherForm, fullName: e.target.value })} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 text-sm text-white placeholder:text-white/30 outline-none focus:border-[#FEC204]" />
              <input required placeholder="Login" value={teacherForm.username} onChange={e => setTeacherForm({ ...teacherForm, username: e.target.value })} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 text-sm text-white placeholder:text-white/30 outline-none focus:border-[#FEC204]" />
              <input required placeholder="Parol" type="text" value={teacherForm.password} onChange={e => setTeacherForm({ ...teacherForm, password: e.target.value })} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 text-sm text-white placeholder:text-white/30 outline-none focus:border-[#FEC204]" />
              <input required placeholder="Telefon raqami" value={teacherForm.phone} onChange={e => setTeacherForm({ ...teacherForm, phone: e.target.value })} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 text-sm text-white placeholder:text-white/30 outline-none focus:border-[#FEC204]" />
              <input required placeholder="Fani" value={teacherForm.subject} onChange={e => setTeacherForm({ ...teacherForm, subject: e.target.value })} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 text-sm text-white placeholder:text-white/30 outline-none focus:border-[#FEC204]" />
              <input required placeholder="Sertifikatlari" value={teacherForm.certificates} onChange={e => setTeacherForm({ ...teacherForm, certificates: e.target.value })} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 text-sm text-white placeholder:text-white/30 outline-none focus:border-[#FEC204]" />
              <div className="flex gap-2.5 pt-2">
                <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 h-11 text-sm border border-white/10 rounded-xl text-white/70 hover:bg-white/5 font-medium">Bekor qilish</button>
                <button type="submit" disabled={loading} className="flex-1 h-11 text-sm bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] rounded-xl font-semibold">Qo'shish</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function SubjectsTab({ onBack }: { onBack: () => void }) {
  const { confirm } = useConfirm();
  const [subjects, setSubjects] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form, setForm] = useState({ name: '' });

  useEffect(() => {
    const unsub = onSnapshot(query(collection(db, 'subjects')), snap => {
      setSubjects(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, 'subjects'), {
        ...form,
        createdAt: new Date().toISOString()
      });
      toast.success("Fan qo'shildi");
      setIsModalOpen(false);
      setForm({ name: '' });
    } catch (err) {
      console.error('Kontekst:', err);
      const msg = err instanceof Error ? err.message : "Noma'lum xatolik";
      toast.error(msg);
    }
  };

  const handleDelete = async (id: string) => {
    if (await confirm({ title: 'Diqqat', message: "O'chirishni tasdiqlaysizmi?" })) {
      await deleteDoc(doc(db, 'subjects', id));
      toast.success("O'chirildi");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-white hover:bg-white/10 transition-colors">
          <ArrowLeft size={18} />
        </button>
        <div>
          <h2 className="text-xl font-bold text-white">Fanlar</h2>
          <p className="text-xs text-white/45 tabular-nums">Jami {subjects.length} ta fan</p>
        </div>
        <div className="flex-1" />
        <button onClick={() => setIsModalOpen(true)} className="h-10 px-4 bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] font-semibold rounded-xl text-sm flex items-center gap-1.5 transition-colors">
          <Plus size={16} /> Qo'shish
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {subjects.map(s => (
          <div key={s.id} className="bg-[#141417] border border-white/[0.08] rounded-2xl p-4 flex items-center justify-between gap-3 hover:border-white/15 transition-colors">
            <p className="font-semibold text-white text-sm truncate">{s.name}</p>
            <button onClick={() => handleDelete(s.id)} className="w-9 h-9 rounded-xl text-red-400 bg-red-500/10 border border-red-500/20 flex items-center justify-center hover:bg-red-500/20 transition-colors shrink-0">
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        {subjects.length === 0 && (
          <div className="col-span-full bg-[#141417] border border-dashed border-white/10 rounded-2xl py-12 text-center text-white/45 text-sm">
            Hali fanlar qo'shilmagan
          </div>
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-[#141417] border border-white/[0.08] rounded-2xl w-full max-w-sm p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white">Yangi fan</h2>
              <button onClick={() => setIsModalOpen(false)} className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-white/60 hover:text-white">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleAdd} className="space-y-4">
              <input required placeholder="Fan nomi" value={form.name} onChange={e => setForm({ name: e.target.value })} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 text-sm text-white placeholder:text-white/30 outline-none focus:border-[#FEC204]" />
              <div className="flex gap-2.5">
                <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 h-11 text-sm border border-white/10 rounded-xl text-white/70 hover:bg-white/5 font-medium">Bekor qilish</button>
                <button type="submit" className="flex-1 h-11 text-sm bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] rounded-xl font-semibold">Qo'shish</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function SchedulesTab({ onBack }: { onBack: () => void }) {
  const { confirm } = useConfirm();
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form, setForm] = useState({ groupId: '', dayOfWeek: 1, startTime: '14:00', endTime: '16:00', location: 'Xona 1' });

  useEffect(() => {
    const unsub = onSnapshot(query(collection(db, 'schedules')), snap => {
      setSchedules(snap.docs.map(d => ({ id: d.id, ...d.data() } as ScheduleItem)));
    });
    const unsubG = onSnapshot(query(collection(db, 'groups')), snap => {
      setGroups(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    return () => { unsub(); unsubG(); };
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const g = groups.find(x => x.id === form.groupId);
      if (!g) return;
      await addDoc(collection(db, 'schedules'), {
        groupId: form.groupId,
        subject: g.subject,
        dayOfWeek: Number(form.dayOfWeek),
        startTime: form.startTime,
        endTime: form.endTime,
        location: form.location
      });
      toast.success("Dars qo'shildi");
      setIsModalOpen(false);
    } catch (err) {
      console.error('Kontekst:', err);
      const msg = err instanceof Error ? err.message : "Noma'lum xatolik";
      toast.error(msg);
    }
  };

  const handleDelete = async (id: string) => {
    if (await confirm({ title: 'Diqqat', message: "O'chirishni tasdiqlaysizmi?" })) {
      await deleteDoc(doc(db, 'schedules', id));
      toast.success("O'chirildi");
    }
  };

  const daysMap = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-white hover:bg-white/10 transition-colors">
          <ArrowLeft size={18} />
        </button>
        <div>
          <h2 className="text-xl font-bold text-white">Dars jadvali</h2>
          <p className="text-xs text-white/45 tabular-nums">Jami {schedules.length} ta dars</p>
        </div>
        <div className="flex-1" />
        <button onClick={() => setIsModalOpen(true)} className="h-10 px-4 bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] font-semibold rounded-xl text-sm flex items-center gap-1.5 transition-colors">
          <Plus size={16} /> Qo'shish
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {schedules.map(s => (
          <div key={s.id} className="bg-[#141417] border border-white/[0.08] rounded-2xl p-4 flex items-center justify-between gap-3 hover:border-white/15 transition-colors">
            <div className="min-w-0">
              <p className="font-semibold text-white text-sm truncate">
                {groups.find(g => g.id === s.groupId)?.name || "Guruh"} — {s.subject}
              </p>
              <p className="text-xs text-white/45 mt-0.5 tabular-nums">
                {daysMap[s.dayOfWeek % 7]} · {s.startTime}–{s.endTime} · {s.location}
              </p>
            </div>
            <button onClick={() => handleDelete(s.id)} className="w-9 h-9 rounded-xl text-red-400 bg-red-500/10 border border-red-500/20 flex items-center justify-center hover:bg-red-500/20 transition-colors shrink-0">
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        {schedules.length === 0 && (
          <div className="col-span-full bg-[#141417] border border-dashed border-white/10 rounded-2xl py-12 text-center text-white/45 text-sm">
            Hali dars jadvali kiritilmagan
          </div>
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-[#141417] border border-white/[0.08] rounded-2xl w-full max-w-sm p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white">Yangi dars</h2>
              <button onClick={() => setIsModalOpen(false)} className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-white/60 hover:text-white">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleAdd} className="space-y-3">
              <select required value={form.groupId} onChange={e => setForm({ ...form, groupId: e.target.value })} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 outline-none focus:border-[#FEC204] text-sm text-white appearance-none" style={{ colorScheme: "dark" }}>
                <option value="" disabled className="bg-[#141417]">Guruhni tanlang</option>
                {groups.map(g => <option key={g.id} value={g.id} className="bg-[#141417]">{g.name}</option>)}
              </select>
              <select required value={form.dayOfWeek} onChange={e => setForm({ ...form, dayOfWeek: Number(e.target.value) })} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 outline-none focus:border-[#FEC204] text-sm text-white appearance-none" style={{ colorScheme: "dark" }}>
                <option value={1} className="bg-[#141417]">Dushanba</option>
                <option value={2} className="bg-[#141417]">Seshanba</option>
                <option value={3} className="bg-[#141417]">Chorshanba</option>
                <option value={4} className="bg-[#141417]">Payshanba</option>
                <option value={5} className="bg-[#141417]">Juma</option>
                <option value={6} className="bg-[#141417]">Shanba</option>
                <option value={7} className="bg-[#141417]">Yakshanba</option>
              </select>
              <div className="grid grid-cols-2 gap-2.5">
                <input required type="time" value={form.startTime} onChange={e => setForm({ ...form, startTime: e.target.value })} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3 outline-none focus:border-[#FEC204] text-sm text-white tabular-nums" style={{ colorScheme: "dark" }} />
                <input required type="time" value={form.endTime} onChange={e => setForm({ ...form, endTime: e.target.value })} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3 outline-none focus:border-[#FEC204] text-sm text-white tabular-nums" style={{ colorScheme: "dark" }} />
              </div>
              <input required placeholder="Xona (lokatsiya)" value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 outline-none focus:border-[#FEC204] text-sm text-white placeholder:text-white/30" />

              <div className="flex gap-2.5 pt-2">
                <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 h-11 text-sm border border-white/10 rounded-xl text-white/70 hover:bg-white/5 font-medium">Bekor qilish</button>
                <button type="submit" className="flex-1 h-11 text-sm bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] rounded-xl font-semibold">Qo'shish</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
