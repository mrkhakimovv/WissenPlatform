import { useConfirm } from '../../contexts/ConfirmContext';
import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, query, addDoc, deleteDoc, doc, updateDoc } from '../../lib/firebase';
import { db } from '../../lib/firebase';
import {  Trash2 , Edit2, X, Check } from 'lucide-react';
import toast from 'react-hot-toast';

export default function AdminPayments() {
  const { confirm } = useConfirm();
  const [students, setStudents] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  
  const [filterMonth, setFilterMonth] = useState<number>(new Date().getMonth() + 1);
  const [filterYear, setFilterYear] = useState<number>(new Date().getFullYear());
  const [searchTerm, setSearchTerm] = useState('');
  const [filterGroup, setFilterGroup] = useState<string>('all');
  const [editingFeeId, setEditingFeeId] = useState<string | null>(null);
  const [newFee, setNewFee] = useState<string>('');
  const [historyModalStudent, setHistoryModalStudent] = useState<any>(null);
  const [historyModalYear, setHistoryModalYear] = useState<number>(new Date().getFullYear());
  const [payingStudent, setPayingStudent] = useState<{ id: string, debt: number, name: string } | null>(null);
  const [payAmount, setPayAmount] = useState<string>('');

  const getDebtInfo = (student: any) => {
    const fee = Number(student.monthlyFee) || 0;
    if (fee === 0) {
      return { expectedThisMonth: 0, currentMonthDebt: 0, otherMonthsDebt: 0, totalDebt: 0 };
    }
    
    // O'quvchining ro'yxatdan o'tgan sanasi
    let joinedYear = filterYear;
    let joinedMonth = filterMonth;
    
    let jd;
    if (student.joinedDate) {
       jd = new Date(student.joinedDate);
    } else if (student.createdAt) {
       jd = new Date(student.createdAt);
    } else {
       jd = new Date("2026-09-01");
    }
    joinedYear = jd.getFullYear();
    joinedMonth = jd.getMonth() + 1;

    // 1. Agar tanlangan oyni (filter) o'quvchi hali kelmagan oy bo'lsa
    const isBeforeJoined = filterYear < joinedYear || (filterYear === joinedYear && filterMonth < joinedMonth);
    if (isBeforeJoined) {
       return { expectedThisMonth: 0, currentMonthDebt: 0, otherMonthsDebt: 0, totalDebt: 0 };
    }

    // 2. Kutilayotgan pul doim 1 oylik fee bo'ladi
    const expectedThisMonth = fee;

    // 3. O'quvchining barcha to'lovlari
    const allPayments = payments.filter(p => p.studentId === student.id);
    
    // Joriy oy (filter) bo'yicha to'langan summalar
    const currentPayments = allPayments.filter(p => p.month === filterMonth && p.year === filterYear);
    const paidThisMonth = currentPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    
    let currentMonthDebt = expectedThisMonth - paidThisMonth;
    if (currentMonthDebt < 0) currentMonthDebt = 0;

    // 4. Boshqa oylar qarzini hisoblash
    let otherMonthsDebt = 0;
    
    // Kelgan yilidan tortib toki hozirgi (filter) yilgacha tekshiramiz
    for (let y = joinedYear; y <= filterYear; y++) {
       const startM = (y === joinedYear) ? joinedMonth : 1;
       const endM = (y === filterYear) ? (filterMonth - 1) : 12;

       for (let m = startM; m <= endM; m++) {
          const monthPayments = allPayments.filter(p => p.month === m && p.year === y);
          const monthPaid = monthPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
          
          const mDebt = fee - monthPaid;
          if (mDebt > 0) {
             otherMonthsDebt += mDebt;
          }
       }
    }

    const totalDebt = currentMonthDebt + otherMonthsDebt;
    
    return {
      expectedThisMonth,
      currentMonthDebt,
      otherMonthsDebt,
      totalDebt
    };
  };

  const handleUpdateFee = async (studentId: string) => {
    try {
      await updateDoc(doc(db, 'users', studentId), { monthlyFee: Number(newFee) });
      setEditingFeeId(null);
      toast.success("Oylik to'lov yangilandi");
    } catch (err) {
      toast.error("Xatolik yuz berdi");
    }
  };

  const handleForgiveDebt = async (studentId: string, debtAmount: number) => {
    if (await confirm({ title: 'Diqqat', message: "Haqiqatan ham qarzdorlikni bekor qilmoqchimisiz?" })) {
      try {
        const now = new Date();
        await addDoc(collection(db, 'payments'), {
          studentId,
          amount: debtAmount,
          month: filterMonth,
          year: filterYear,
          status: 'forgiven',
          paidAt: now.toISOString()
        });
        toast.success("Qarzdorlik bekor qilindi");
      } catch (err) {
        toast.error("Xatolik");
      }
    }
  };

  useEffect(() => {
    const unsubStudents = onSnapshot(query(collection(db, 'users')), (snap) => {
      setStudents(snap.docs.map(d => ({id: d.id, ...(d.data() as any)})).filter(s => s.role === 'student' && s.status !== 'archived'));
    });
    const unsubPayments = onSnapshot(query(collection(db, 'payments')), (snap) => {
      setPayments(snap.docs.map(d => ({id: d.id, ...d.data()})));
    });
    const unsubGroups = onSnapshot(query(collection(db, 'groups')), (snap) => {
      setGroups(snap.docs.map(d => ({id: d.id, ...d.data()})));
    });
    return () => { unsubStudents(); unsubPayments(); unsubGroups(); }
  }, []);

  const handleConfirmPay = async () => {
    if (!payingStudent) return;
    const amountToPay = Number(payAmount);
    if (amountToPay <= 0 || isNaN(amountToPay)) {
      toast.error("Iltimos, to'g'ri summa kiriting");
      return;
    }
    
    try {
      const now = new Date().toISOString();
      await addDoc(collection(db, 'payments'), {
        studentId: payingStudent.id,
        amount: amountToPay,
        month: filterMonth,
        year: filterYear,
        status: 'paid',
        paidAt: now
      });
      toast.success("To'lov qabul qilindi");
      setPayingStudent(null);
      setPayAmount('');
    } catch (err: any) {
      console.error('Kontekst:', err);
      toast.error(err instanceof Error ? err.message : "Noma'lum xatolik");
    }
  };

  const getPaymentRecord = (studentId: string) => {
    return payments.find(p => p.studentId === studentId && p.month === filterMonth && p.year === filterYear);
  };

  const handleDelete = async (paymentId: string) => {
    if (await confirm({ title: 'Diqqat', message: "Bu to'lovni bekor qilmoqchimisiz?" })) {
      try {
        await deleteDoc(doc(db, 'payments', paymentId));
        toast.success("To'lov bekor qilindi");
      } catch (err) {
      console.error('Kontekst:', err);
      const msg = err instanceof Error ? err.message : "Noma'lum xatolik";
      toast.error(msg);
    }
    }
  };

  const currentMonthPayments = payments.filter(p => p.month === filterMonth && p.year === filterYear);
  
  const activeStudents = students.filter(s => {
    let jd;
    if (s.joinedDate) {
       jd = new Date(s.joinedDate);
    } else if (s.createdAt) {
       jd = new Date(s.createdAt);
    } else {
       jd = new Date("2026-09-01");
    }
    const jy = jd.getFullYear();
    const jm = jd.getMonth() + 1;
    return jy < filterYear || (jy === filterYear && jm <= filterMonth);
  });

  const activeStudentIds = new Set(activeStudents.map(s => s.id));
  const activeCurrentMonthPayments = currentMonthPayments.filter(p => activeStudentIds.has(p.studentId));

  // "YIG'ILDI" - joriy oy filtri uchun qabul qilingan real pullar (active o'quvchilardan)
  const collectedAmount = activeCurrentMonthPayments.filter(p => p.status !== 'forgiven').reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
  
  const forgivenAmount = activeCurrentMonthPayments.filter(p => p.status === 'forgiven').reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
  const totalExpectedRaw = activeStudents.reduce((acc, s) => acc + (Number(s.monthlyFee) || 0), 0);
  const totalExpected = Math.max(0, totalExpectedRaw - forgivenAmount);
  
  // Haqiqiy qarzni hisoblash uchun faqat active o'quvchilarning joriy qarzini qo'shamiz
  const totalDebt = activeStudents.reduce((acc, s) => acc + getDebtInfo(s).currentMonthDebt, 0);
  
  const forgivenStudentsCount = activeStudents.filter(s => {
    return activeCurrentMonthPayments.some(p => p.studentId === s.id && p.status === 'forgiven');
  }).length;

  const paidStudentsCount = activeStudents.filter(s => {
    if (activeCurrentMonthPayments.some(p => p.studentId === s.id && p.status === 'forgiven')) return false;
    const debtInfo = getDebtInfo(s);
    // Agar o'quvchining joriy oy uchun qarzi 0 bo'lsa va oylik to'lovi mavjud bo'lsa
    return debtInfo.currentMonthDebt === 0 && debtInfo.expectedThisMonth > 0;
  }).length;

  const months = ["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"];
  const years = Array.from(new Set(payments.map(p => p.year).concat(new Date().getFullYear()))).sort((a: any, b: any) => b - a);

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col gap-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl md:text-2xl font-extrabold text-white tracking-tight">
              To&apos;lovlar statistikasi
            </h2>
            <p className="text-xs font-semibold text-white/45 mt-0.5">
              Oylik to&apos;lovlar va qarzdorliklar nazorati
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="O'quvchi izlash..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full sm:w-56 bg-[#141417] border border-white/10 rounded-xl px-3.5 h-10 text-white text-sm focus:outline-none focus:border-[#FEC204]/60 transition-colors"
            />
            <select
              value={filterMonth}
              onChange={(e) => setFilterMonth(Number(e.target.value))}
              className="bg-[#141417] h-10 px-3 outline-none text-xs font-semibold text-white rounded-xl border border-white/10 [color-scheme:dark]"
            >
              {months.map((m, i) => (
                <option key={m} value={i + 1} className="bg-[#141417]">
                  {m}
                </option>
              ))}
            </select>
            <select
              value={filterGroup}
              onChange={(e) => setFilterGroup(e.target.value)}
              className="bg-[#141417] h-10 px-3 outline-none text-xs font-semibold text-white rounded-xl border border-white/10 [color-scheme:dark]"
            >
              <option value="all" className="bg-[#141417]">
                Barcha guruhlar
              </option>
              {groups.map((g) => (
                <option key={g.id} value={g.id} className="bg-[#141417]">
                  {g.name}
                </option>
              ))}
            </select>
            <select
              value={filterYear}
              onChange={(e) => setFilterYear(Number(e.target.value))}
              className="bg-[#141417] h-10 px-3 outline-none text-xs font-semibold text-white rounded-xl border border-white/10 [color-scheme:dark] tabular-nums"
            >
              {years.map((y) => (
                <option key={y} value={y} className="bg-[#141417]">
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 md:gap-4">
          <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-4 md:p-5">
            <div className="text-[11px] font-bold text-white/45 uppercase tracking-wider mb-1.5">
              Kutilayotgan
            </div>
            <div className="text-lg md:text-xl font-extrabold text-white tabular-nums">
              {totalExpected.toLocaleString()}{' '}
              <span className="text-xs font-medium text-white/40">so&apos;m</span>
            </div>
            <div className="text-[11px] font-medium text-white/40 mt-2 tabular-nums">
              Jami: {activeStudents.length - forgivenStudentsCount} ta o&apos;quvchi
            </div>
          </div>

          <div className="bg-[#141417] border border-emerald-500/20 rounded-2xl p-4 md:p-5">
            <div className="text-[11px] font-bold text-emerald-400/75 uppercase tracking-wider mb-1.5">
              Yig&apos;ildi
            </div>
            <div className="text-lg md:text-xl font-extrabold text-emerald-400 tabular-nums">
              {collectedAmount.toLocaleString()}{' '}
              <span className="text-xs font-medium text-emerald-400/50">so&apos;m</span>
            </div>
            <div className="text-[11px] font-medium text-emerald-400/60 mt-2 tabular-nums">
              To&apos;laganlar: {paidStudentsCount} ta
            </div>
          </div>

          <div className="bg-[#141417] border border-rose-500/20 rounded-2xl p-4 md:p-5">
            <div className="text-[11px] font-bold text-rose-400/75 uppercase tracking-wider mb-1.5">
              Qarzdorlik
            </div>
            <div className="text-lg md:text-xl font-extrabold text-rose-400 tabular-nums">
              {totalDebt.toLocaleString()}{' '}
              <span className="text-xs font-medium text-rose-400/50">so&apos;m</span>
            </div>
            <div className="text-[11px] font-medium text-rose-400/60 mt-2 tabular-nums">
              Qarzdorlar: {activeStudents.length - forgivenStudentsCount - paidStudentsCount} ta
            </div>
          </div>

          <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-4 md:p-5">
            <div className="text-[11px] font-bold text-white/45 uppercase tracking-wider mb-1.5">
              Bajarildi
            </div>
            <div className="text-lg md:text-xl font-extrabold text-[#FEC204] tabular-nums">
              {activeStudents.length - forgivenStudentsCount > 0
                ? Math.round((paidStudentsCount / (activeStudents.length - forgivenStudentsCount)) * 100)
                : 0}
              %
            </div>
            <div className="w-full bg-white/[0.07] h-1.5 rounded-full mt-3 overflow-hidden">
              <div
                className="h-full bg-[#FEC204] rounded-full transition-all"
                style={{
                  width: `${
                    activeStudents.length - forgivenStudentsCount > 0
                      ? Math.round((paidStudentsCount / (activeStudents.length - forgivenStudentsCount)) * 100)
                      : 0
                  }%`
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Recent payments */}
      <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-4 md:p-5">
        <h3 className="text-white text-sm md:text-base font-bold mb-3.5">
          So&apos;nggi qabul qilingan to&apos;lovlar
        </h3>
        <div className="flex flex-col gap-2 max-h-[240px] overflow-y-auto pr-1 custom-scrollbar">
          {payments
            .filter((p) => p.month === filterMonth && p.year === filterYear)
            .sort((a, b) => new Date(b.paidAt || 0).getTime() - new Date(a.paidAt || 0).getTime())
            .slice(0, 20)
            .map((p) => {
              const st = students.find((s) => s.id === p.studentId);
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between p-3 bg-black/35 rounded-xl border border-white/[0.06] hover:border-white/[0.12] transition-colors"
                >
                  <div className="flex flex-col min-w-0">
                    <span className="text-white font-semibold text-sm truncate">
                      {st ? st.fullName : "Noma'lum o'quvchi"}
                    </span>
                    <div className="flex items-center gap-2 mt-0.5 tabular-nums text-xs">
                      <span className="text-[#FEC204] font-bold">
                        {(Number(p.amount) || 0).toLocaleString()} UZS
                      </span>
                      <span className="text-white/25">·</span>
                      <span className="text-white/40 text-[11px]">
                        {p.paidAt ? new Date(p.paidAt).toLocaleString('uz-UZ') : ''}
                      </span>
                      {p.status === 'forgiven' && (
                        <span className="text-emerald-400 text-[10px] font-bold">· Kechilgan</span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(p.id)}
                    className="w-8 h-8 flex items-center justify-center rounded-xl bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 transition-colors shrink-0"
                    title="To'lovni bekor qilish"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          {payments.filter((p) => p.month === filterMonth && p.year === filterYear).length === 0 && (
            <div className="text-center text-white/40 text-xs py-5">Bu oy uchun to&apos;lovlar yo&apos;q</div>
          )}
        </div>
      </div>

      {/* Students payment cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pb-16">
        {activeStudents
          .filter((s) => {
            if (searchTerm !== '' && !s.fullName?.toLowerCase().includes(searchTerm.toLowerCase())) return false;
            if (filterGroup !== 'all') {
              if (s.groups && Array.isArray(s.groups)) {
                if (!s.groups.includes(filterGroup)) return false;
              } else if (s.groupId) {
                if (s.groupId !== filterGroup) return false;
              } else {
                return false;
              }
            }
            return true;
          })
          .sort((a, b) => {
            const debtA = getDebtInfo(a).totalDebt;
            const debtB = getDebtInfo(b).totalDebt;
            if ((debtA > 0 && debtB > 0) || (debtA === 0 && debtB === 0)) {
              return (a.fullName || '').localeCompare(b.fullName || '');
            }
            return debtA > 0 ? -1 : 1;
          })
          .map((student) => {
            const debtInfo = getDebtInfo(student);
            const isFullyPaid = debtInfo.totalDebt === 0;
            const initials = student.fullName?.substring(0, 2).toUpperCase() || 'ST';

            return (
              <div
                key={student.id}
                className="bg-[#141417] border border-white/[0.08] hover:border-white/[0.15] rounded-2xl p-4 md:p-5 flex flex-col gap-4 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 shrink-0 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-center font-bold text-sm text-white">
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <p className="text-white font-bold text-sm truncate">{student.fullName}</p>
                      {editingFeeId === student.id ? (
                        <div className="flex items-center gap-1.5 mt-1">
                          <input
                            type="number"
                            value={newFee}
                            onChange={(e) => setNewFee(e.target.value)}
                            className="bg-black/50 border border-white/15 text-white text-xs px-2 py-1 rounded-lg w-24 outline-none focus:border-[#FEC204]/60"
                          />
                          <button
                            type="button"
                            onClick={() => handleUpdateFee(student.id)}
                            className="w-6 h-6 bg-emerald-500/20 text-emerald-400 rounded-lg flex items-center justify-center hover:bg-emerald-500/30"
                          >
                            <Check size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingFeeId(null)}
                            className="w-6 h-6 bg-white/10 text-white/60 rounded-lg flex items-center justify-center hover:bg-white/20"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <p className="text-white/45 text-xs tabular-nums truncate">
                            {(Number(student.monthlyFee) || 0).toLocaleString()} so&apos;m/oy
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingFeeId(student.id);
                              setNewFee(student.monthlyFee?.toString() || '');
                            }}
                            className="text-white/30 hover:text-[#FEC204] transition-colors"
                          >
                            <Edit2 size={12} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {isFullyPaid && (
                    <span className="bg-emerald-500/12 border border-emerald-500/25 text-emerald-400 text-[10px] font-bold px-2 py-0.5 rounded-lg shrink-0">
                      To&apos;langan
                    </span>
                  )}
                </div>

                <div
                  onClick={() => {
                    setHistoryModalStudent(student);
                    setHistoryModalYear(filterYear);
                  }}
                  className="grid grid-cols-2 gap-3 bg-black/35 rounded-xl p-3 border border-white/[0.06] cursor-pointer hover:border-white/15 transition-colors tabular-nums"
                >
                  <div>
                    <span className="text-[10px] text-white/40 uppercase tracking-wider font-bold mb-0.5 block">
                      Ushbu oy
                    </span>
                    <p
                      className={`text-xs font-bold ${
                        debtInfo.currentMonthDebt > 0 ? 'text-[#FEC204]' : 'text-emerald-400'
                      }`}
                    >
                      {debtInfo.currentMonthDebt > 0
                        ? `-${debtInfo.currentMonthDebt.toLocaleString()}`
                        : "To'langan"}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] text-white/40 uppercase tracking-wider font-bold mb-0.5 block">
                      Boshqa oylar
                    </span>
                    <p
                      className={`text-xs font-bold ${
                        debtInfo.otherMonthsDebt > 0 ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {debtInfo.otherMonthsDebt > 0 ? `-${debtInfo.otherMonthsDebt.toLocaleString()}` : "Yo'q"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between mt-auto pt-3 border-t border-white/[0.06] tabular-nums">
                  <div>
                    <span className="text-[10px] text-white/40 font-bold uppercase tracking-wider block">
                      Ushbu oy qarzi
                    </span>
                    <p
                      className={`text-base font-extrabold ${
                        debtInfo.currentMonthDebt === 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {debtInfo.currentMonthDebt.toLocaleString()}{' '}
                      <span className="text-[10px] font-medium text-white/40">UZS</span>
                    </p>
                  </div>

                  {!isFullyPaid && (
                    <div className="flex gap-2">
                      {debtInfo.totalDebt > 0 && (
                        <button
                          type="button"
                          onClick={() => handleForgiveDebt(student.id, debtInfo.totalDebt)}
                          title="Qarzdorlikni kechish"
                          className="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] flex items-center justify-center border border-white/[0.08] text-white/50 hover:text-white transition-colors"
                        >
                          <X size={15} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setPayingStudent({ id: student.id, debt: debtInfo.totalDebt, name: student.fullName });
                          setPayAmount(String(debtInfo.totalDebt));
                        }}
                        className="h-9 px-4 rounded-xl bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] font-bold text-xs transition-colors whitespace-nowrap"
                      >
                        To&apos;lash
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        {students.length === 0 && (
          <p className="text-center text-white/45 py-8 text-sm col-span-full">O&apos;quvchilar yo&apos;q</p>
        )}
      </div>

      {payingStudent && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={() => setPayingStudent(null)} />
          <div className="bg-[#141417] border border-white/10 p-6 rounded-2xl w-full max-w-sm relative z-10 shadow-2xl flex flex-col gap-4">
            <div>
              <h3 className="text-lg font-bold text-white mb-0.5">To&apos;lov kiritish</h3>
              <p className="text-white/50 text-xs">{payingStudent.name}</p>
            </div>
            <div>
              <label className="text-white/55 text-xs font-bold mb-1.5 block">To&apos;lanayotgan summa</label>
              <input
                type="number"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 text-white text-sm focus:outline-none focus:border-[#FEC204]/60 tabular-nums"
                placeholder="Summani kiriting"
                autoFocus
              />
              <p className="text-white/40 text-xs mt-2 tabular-nums">
                Jami qarzdorlik: {payingStudent.debt.toLocaleString()} UZS
              </p>
            </div>
            <div className="flex gap-2.5 mt-1">
              <button
                type="button"
                onClick={() => setPayingStudent(null)}
                className="flex-1 bg-white/[0.05] hover:bg-white/[0.1] text-white/75 h-11 rounded-xl font-bold text-sm transition-colors"
              >
                Bekor qilish
              </button>
              <button
                type="button"
                onClick={handleConfirmPay}
                className="flex-1 bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] h-11 rounded-xl font-bold text-sm transition-colors"
              >
                Tasdiqlash
              </button>
            </div>
          </div>
        </div>
      )}

      {historyModalStudent && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={() => setHistoryModalStudent(null)} />
          <div className="bg-[#141417] border border-white/10 p-6 rounded-2xl w-full max-w-3xl relative z-10 flex flex-col gap-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-white text-lg md:text-xl font-bold">{historyModalStudent.fullName}</h3>
                <p className="text-white/45 text-xs mt-0.5">To&apos;lovlar tarixi va qarzdorlik</p>
              </div>
              <div className="flex items-center gap-3">
                <select
                  value={historyModalYear}
                  onChange={(e) => setHistoryModalYear(Number(e.target.value))}
                  className="bg-black/40 border border-white/10 text-white rounded-xl px-3 h-9 text-xs font-bold outline-none focus:border-[#FEC204]/60 [color-scheme:dark] tabular-nums"
                >
                  {years.map((y) => (
                    <option key={y} value={y} className="bg-[#141417]">
                      {y}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setHistoryModalStudent(null)}
                  className="w-8 h-8 rounded-xl bg-white/[0.05] flex items-center justify-center text-white/55 hover:bg-white/10 hover:text-white transition-colors"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 tabular-nums">
              {months.map((m, i) => {
                const monthNumber = i + 1;
                const jd = historyModalStudent.joinedDate ? new Date(historyModalStudent.joinedDate) : new Date();
                const joinedYear = jd.getFullYear();
                const joinedMonth = jd.getMonth() + 1;

                const currentDate = new Date();
                const currentYear = currentDate.getFullYear();
                const currentMonth = currentDate.getMonth() + 1;

                const isBeforeJoined =
                  historyModalYear < joinedYear || (historyModalYear === joinedYear && monthNumber < joinedMonth);
                const isJoinedMonth = historyModalYear === joinedYear && monthNumber === joinedMonth;
                const isFuture =
                  historyModalYear > currentYear || (historyModalYear === currentYear && monthNumber > currentMonth);
                const paymentRecord = payments.find(
                  (p) => p.studentId === historyModalStudent.id && p.month === monthNumber && p.year === historyModalYear
                );

                let cellClass = 'bg-black/30 border border-white/[0.05] text-white/25';
                let label = '';

                if (isBeforeJoined) {
                  label = "Ro'yxatda yo'q";
                } else if (isFuture) {
                  cellClass = 'bg-white/[0.02] border border-dashed border-white/15 text-white/45';
                  label = 'Kutilmoqda';
                } else if (paymentRecord) {
                  cellClass = 'bg-emerald-500/10 border border-emerald-500/25 text-emerald-400';
                  label = paymentRecord.status === 'forgiven' ? 'Kechilgan' : "To'langan";
                } else {
                  cellClass = 'bg-rose-500/10 border border-rose-500/25 text-rose-400';
                  label = 'Qarzdorlik';
                }

                return (
                  <div
                    key={m}
                    className={`relative p-3 rounded-xl flex flex-col items-center justify-center text-center gap-1 ${cellClass}`}
                  >
                    {isJoinedMonth && (
                      <div
                        className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-[#FEC204] rounded-full"
                        title="Kelgan oyi"
                      />
                    )}
                    <span className="text-xs font-bold uppercase tracking-wider">{m}</span>
                    <span className="text-[10px] font-semibold opacity-80">{label}</span>
                    {paymentRecord?.paidAt && (
                      <span className="text-[9px] opacity-55 mt-0.5">
                        {new Date(paymentRecord.paidAt).toLocaleDateString('uz-UZ')}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-3 border-t border-white/[0.06] text-xs text-white/55">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-[#FEC204]" />
                <span>Kelgan oyi</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-rose-500/60" />
                <span>Qarzdorlik</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/60" />
                <span>To&apos;langan</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
