import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from '../../lib/firebase';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { Payment } from '../../types';
import { Wallet } from 'lucide-react';

export default function StudentPayments() {
  const { user } = useAuth();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [yearFilter, setYearFilter] = useState<number>(new Date().getFullYear());

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'payments'),
      where('studentId', '==', user.id)
    );
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() } as Payment));
      data.sort((a, b) => b.month - a.month);
      setPayments(data);
    });
    return () => unsub();
  }, [user]);

  const filteredPayments = payments.filter(p => p.year === yearFilter);
  const years = Array.from(new Set(payments.map(p => p.year).concat(new Date().getFullYear()))).sort((a: any, b: any) => b - a);
  const months = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr'];

  return (
    <div className="space-y-6 pb-6">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-white tracking-tight">To'lovlar</h1>
          <p className="text-xs font-medium text-white/45">Oylik to'lovlar va tarix</p>
        </div>
        <select
          value={yearFilter}
          onChange={e => setYearFilter(Number(e.target.value))}
          className="px-3.5 h-10 bg-[#141417] border border-white/10 text-white text-xs font-semibold rounded-xl outline-none focus:border-[#FEC204] tabular-nums"
          style={{ colorScheme: 'dark' }}
        >
          {years.map(y => <option key={y} value={y} className="bg-[#141417] text-white">{y}-yil</option>)}
        </select>
      </div>

      <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-5 flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-white/45 mb-1">Oylik to'lov miqdori</p>
          <p className="text-2xl font-bold tracking-tight text-white tabular-nums">
            {(user?.monthlyFee || 0).toLocaleString('uz-UZ')} <span className="text-sm font-medium text-white/50">so'm</span>
          </p>
        </div>
        <div className="w-11 h-11 rounded-xl bg-[#FEC204]/10 border border-[#FEC204]/25 flex items-center justify-center shrink-0">
          <Wallet size={20} className="text-[#FEC204]" />
        </div>
      </div>

      <div>
        <h2 className="text-xs text-white/50 font-semibold uppercase tracking-wider mb-3">To'lov tarixi</h2>

        {filteredPayments.length === 0 ? (
          <div className="bg-[#141417] border border-dashed border-white/10 rounded-2xl p-10 text-center text-white/45 font-medium text-sm">
            Ushbu yil uchun hozircha to'lovlar yo'q
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredPayments.map((item) => (
              <div key={item.id} className="bg-[#141417] border border-white/[0.08] rounded-2xl p-4 flex items-center gap-3.5 hover:border-white/15 transition-colors">
                <div className="w-10 h-10 rounded-xl bg-black/40 border border-white/[0.08] flex items-center justify-center font-bold text-white text-xs tabular-nums shrink-0">
                  {String(item.month).padStart(2, '0')}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-white text-sm font-semibold tabular-nums">
                    {item.year}-yil · {months[item.month - 1]}
                  </p>
                </div>
                <div className="text-right flex flex-col items-end gap-1 shrink-0 tabular-nums">
                  <p className="text-white text-sm font-bold">{(item.amount || user?.monthlyFee || 0).toLocaleString('uz-UZ')} so'm</p>
                  {item.status === 'paid' ? (
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px] font-semibold">To'landi</span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-[11px] font-semibold">To'lanmagan</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
