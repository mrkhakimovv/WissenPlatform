import { useConfirm } from '../../contexts/ConfirmContext';
import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, query, addDoc, updateDoc, deleteDoc, doc } from '../../lib/firebase';
import { db } from '../../lib/firebase';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { ChevronLeft, Users, Archive } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../contexts/AuthContext';

export default function AdminAttendance() {
  const { user } = useAuth();
  const { confirm } = useConfirm();
  const [students, setStudents] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));

  useEffect(() => {
    const unsubStudents = onSnapshot(query(collection(db, 'users')), (snap) => {
      setStudents(snap.docs.map(d => ({id: d.id, ...(d.data() as any)})).filter(s => s.role !== 'admin' && s.role !== 'teacher' && s.status !== 'archived'));
    });
    const unsubAtt = onSnapshot(query(collection(db, 'attendance')), (snap) => {
      setAttendance(snap.docs.map(d => ({id: d.id, ...d.data()})));
    });
    const unsubGroups = onSnapshot(query(collection(db, 'groups')), (snap) => {
      setGroups(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    const unsubPay = onSnapshot(query(collection(db, 'payments')), (snap) => {
      setPayments(snap.docs.map(d => ({id: d.id, ...d.data()})));
    });
    return () => { unsubStudents(); unsubAtt(); unsubGroups(); unsubPay(); }
  }, []);

  const [year, month] = selectedMonth.split('-').map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  
  const groupStudents = selectedGroupId === 'unassigned' 
    ? students.filter(s => !s.groups?.length && !s.groupId).sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''))
    : students.filter(s => s.groups?.includes(selectedGroupId) || s.groupId === selectedGroupId).sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''));
  const selectedGroup = groups.find(g => g.id === selectedGroupId);

  const allowedDaysOfWeek = (selectedGroup?.days || []).map(Number); // e.g. [1, 3, 5]

  const validDates: number[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(year, month - 1, d);
      const dayOfWeek = dateObj.getDay() || 7;
      if (allowedDaysOfWeek.includes(dayOfWeek)) {
          validDates.push(d);
      }
  }

  const getStudentDebt = (studentId: string) => {
     const student = students.find(s => s.id === studentId);
     const fee = student?.monthlyFee || 0;
     if (fee === 0) return 0;
     
     const currentMonthPayments = payments.filter(p => p.studentId === studentId && p.year === year && p.month === month);
     const totalPaid = currentMonthPayments.reduce((acc, p) => acc + p.amount, 0);
     return Math.max(0, fee - totalPaid);
  };

  const getStatus = (studentId: string, day: number) => {
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const a = attendance.find(a => a.studentId === studentId && a.date === dateStr);
    return a ? a.status : null;
  };

  const handleArchive = async (e: React.MouseEvent, id: string, name: string) => {
    e.stopPropagation();
    if(await confirm({ title: 'Diqqat', message: `${name} ni arxivlamoqchimisiz?` })) {
      try {
        await updateDoc(doc(db, 'users', id), { status: 'archived' });
        toast.success("Arxivlandi");
      } catch (err: any) {
        toast.error("Xatolik yuz berdi");
      }
    }
  };

  const toggleAttendance = async (studentId: string, day: number) => {
     const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
     const existing = attendance.find(a => a.studentId === studentId && a.date === dateStr);
     
     let newStatus = 'present';
     if (existing) {
        if (existing.status === 'present') newStatus = 'absent';
        else newStatus = 'delete';
     }
     
     try {
         if (newStatus === 'delete') {
            if (existing) await deleteDoc(doc(db, 'attendance', existing.id));
         } else if (existing) {
            await updateDoc(doc(db, 'attendance', existing.id), { status: newStatus });
         } else {
            await addDoc(collection(db, 'attendance'), {
               studentId,
               date: dateStr,
               status: newStatus,
               groupId: selectedGroupId
            });
         }
     } catch (err) {
         toast.error("Xatolik yuz berdi");
     }
  };

  // Stats calculation
  const qarzdorlarCount = groupStudents.filter(s => getStudentDebt(s.id) > 0).length;
  
  let totalPresents = 0;
  let totalRecords = 0;
  groupStudents.forEach(s => {
      validDates.forEach(d => {
          const st = getStatus(s.id, d);
          if (st) totalRecords++;
          if (st === 'present') totalPresents++;
      });
  });
  const davomatPercent = totalRecords > 0 ? Math.round((totalPresents / totalRecords) * 100) : 0;
  const darslarSoni = validDates.length;

  return (
    <div className="space-y-6 pb-8">
      {!selectedGroupId ? (
        <>
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-xl md:text-2xl font-extrabold text-white tracking-tight">Davomat</h2>
              <p className="text-xs font-semibold text-white/45 mt-0.5">
                Guruhni tanlab oylik davomatni belgilang
              </p>
            </div>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-[#141417] text-white text-xs font-semibold border border-white/10 px-3 h-10 rounded-xl shrink-0 outline-none focus:border-[#FEC204]/60 [color-scheme:dark] tabular-nums"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {groups
              .filter((g) => user?.role !== 'teacher' || g.teacherName === user?.fullName)
              .map((group) => {
                const groupStudentCount = students.filter(
                  (s) => s.groups?.includes(group.id) || s.groupId === group.id
                ).length;
                return (
                  <motion.div
                    key={group.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    onClick={() => setSelectedGroupId(group.id)}
                    className="bg-[#141417] border border-white/[0.08] hover:border-[#FEC204]/40 rounded-2xl p-4 md:p-5 flex items-center justify-between cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <h3 className="text-white font-bold text-base mb-1 truncate">{group.name}</h3>
                      <p className="text-white/50 text-xs truncate">
                        {group.subject} · {group.teacherName || "O'qituvchisiz"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 text-white/75 bg-black/40 px-3 py-1.5 rounded-xl border border-white/[0.08] text-xs font-bold tabular-nums shrink-0">
                      <Users size={14} className="text-[#FEC204]" />
                      <span>{groupStudentCount}</span>
                    </div>
                  </motion.div>
                );
              })}
            {groups.length === 0 && (
              <div className="col-span-full bg-[#141417] border border-dashed border-white/15 rounded-2xl py-10 text-center text-white/45 text-sm">
                Guruhlar yo&apos;q
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#141417] border border-white/[0.08] rounded-2xl p-4">
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={() => setSelectedGroupId(null)}
                aria-label="Orqaga"
                className="w-10 h-10 flex items-center justify-center bg-black/40 border border-white/10 hover:border-[#FEC204]/40 rounded-xl transition-colors text-white shrink-0"
              >
                <ChevronLeft size={18} />
              </button>
              <div className="min-w-0">
                <h2 className="text-lg md:text-xl font-bold text-white flex items-center gap-2.5 flex-wrap">
                  <span>{selectedGroupId === 'unassigned' ? "Guruhsiz o'quvchilar" : selectedGroup?.name}</span>
                  {selectedGroup?.startTime && (
                    <span className="text-white/45 text-xs font-semibold tabular-nums">
                      {selectedGroup.startTime}
                      {selectedGroup.endTime ? ` - ${selectedGroup.endTime}` : ''}
                    </span>
                  )}
                </h2>
                <p className="text-xs font-medium text-white/45 mt-0.5 tabular-nums">
                  {darslarSoni} ta dars · {groupStudents.length} ta o&apos;quvchi
                </p>
              </div>
            </div>

            <div className="flex items-center gap-6 sm:text-right pl-14 sm:pl-0 tabular-nums">
              <div>
                <p className="text-emerald-400 text-lg font-extrabold leading-none">{davomatPercent}%</p>
                <p className="text-[10px] text-white/45 font-bold uppercase tracking-wider mt-1">Davomat</p>
              </div>
              <div>
                <p className="text-rose-400 text-lg font-extrabold leading-none">{qarzdorlarCount}</p>
                <p className="text-[10px] text-white/45 font-bold uppercase tracking-wider mt-1">Qarzdor</p>
              </div>
            </div>
          </div>

          {validDates.length === 0 ? (
            <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-10 text-center">
              <p className="text-white/50 text-sm font-medium">
                Ushbu guruh uchun dars jadvali (kunlari) belgilanmagan.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#141417]">
              <div className="w-full overflow-x-auto custom-scrollbar">
                <table className="w-full text-left border-collapse whitespace-nowrap tabular-nums">
                  <thead>
                    <tr className="bg-[#111114] border-b border-white/[0.08]">
                      <th className="sticky left-0 z-20 bg-[#111114] p-4 text-[11px] font-bold text-white/50 uppercase tracking-wider min-w-[230px] border-r border-white/[0.08]">
                        O&apos;quvchi
                      </th>
                      {validDates.map((d) => (
                        <th key={d} className="p-3 text-center text-xs font-bold text-white/80 w-[50px] min-w-[50px]">
                          {d}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {groupStudents.map((student) => {
                      const debt = getStudentDebt(student.id);
                      return (
                        <tr key={student.id} className="hover:bg-white/[0.02] transition-colors group">
                          <td className="sticky left-0 z-10 bg-[#141417] group-hover:bg-[#18181c] transition-colors px-4 py-3 border-r border-white/[0.08]">
                            <div className="flex justify-between items-center gap-2">
                              <div className="min-w-0">
                                <h4 className="text-sm font-bold text-white truncate">{student.fullName}</h4>
                                {debt > 0 ? (
                                  <p className="text-[11px] font-semibold text-rose-400">
                                    {debt.toLocaleString()} so&apos;m qarz
                                  </p>
                                ) : (
                                  <p className="text-[11px] font-semibold text-emerald-400">To&apos;langan</p>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={(e) => handleArchive(e, student.id, student.fullName)}
                                className="w-7 h-7 rounded-lg flex items-center justify-center text-white/25 hover:bg-amber-500/15 hover:text-amber-400 transition-colors shrink-0"
                                title="Arxivlash"
                              >
                                <Archive size={13} />
                              </button>
                            </div>
                          </td>
                          {validDates.map((d) => {
                            const status = getStatus(student.id, d);
                            let cellStyle = 'bg-black/35 text-transparent border border-white/[0.08]';
                            let label = '';
                            if (status === 'present') {
                              cellStyle = 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40';
                              label = '+';
                            } else if (status === 'absent') {
                              cellStyle = 'bg-rose-500/20 text-rose-400 border border-rose-500/40';
                              label = '-';
                            }
                            return (
                              <td key={d} className="p-2 text-center">
                                <button
                                  type="button"
                                  onClick={() => toggleAttendance(student.id, d)}
                                  className={`w-9 h-7 rounded-lg mx-auto flex items-center justify-center text-sm font-extrabold transition-transform active:scale-95 ${cellStyle}`}
                                >
                                  {label}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                    {groupStudents.length === 0 && (
                      <tr>
                        <td
                          colSpan={validDates.length + 1}
                          className="p-8 text-center text-white/45 text-sm font-medium"
                        >
                          O&apos;quvchilar yo&apos;q
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
