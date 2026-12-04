import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { getAuth, signInWithCustomToken } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Exam } from '../types';
import StudentCertificateTake from './student/StudentCertificateTake';
import { useAuth } from '../contexts/AuthContext';

export default function TelegramExam() {
  const [searchParams] = useSearchParams();
  const examId = searchParams.get('examId');
  const [exam, setExam] = useState<Exam | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    const initTgApp = async () => {
      try {
        const tg = (window as any).Telegram?.WebApp;
        if (tg) {
          tg.ready();
          tg.expand();
        }

        const tgUserId = tg?.initDataUnsafe?.user?.id;
        if (!tgUserId) {
          // Check if we are already logged in to firebase
          const auth = getAuth();
          await new Promise((resolve) => {
            const unsub = auth.onAuthStateChanged((user) => {
              unsub();
              if (user) resolve(true);
              else resolve(false);
            });
          });
          
          if (!auth.currentUser) {
            setError("Telegram orqali kirilmadi.");
            setLoading(false);
            return;
          }
        } else {
          // Call API to get custom token
          const res = await fetch('/api/tg-auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tgUserId })
          });
          
          const data = await res.json();
          if (data.token) {
            const auth = getAuth();
            await signInWithCustomToken(auth, data.token);
          } else {
            setError("Avtorizatsiyadan o'tishda xatolik. Avval bot orqali login va parolingizni kiriting.");
            setLoading(false);
            return;
          }
        }

        if (!examId) {
          setError("Imtihon ID si topilmadi.");
          setLoading(false);
          return;
        }

        // Fetch Exam
        const examDoc = await getDoc(doc(db, 'exams', examId));
        if (!examDoc.exists()) {
          setError("Imtihon topilmadi.");
          setLoading(false);
          return;
        }

        setExam({ id: examDoc.id, ...examDoc.data() } as Exam);
        setLoading(false);

      } catch (err: any) {
        console.error(err);
        setError(err.message || "Xatolik yuz berdi");
        setLoading(false);
      }
    };

    initTgApp();
  }, [examId]);

  if (loading || authLoading || !user) {
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center gap-3 bg-[#09090b] text-white/70 text-sm">
        <div className="w-8 h-8 border-2 border-[#FEC204] border-t-transparent rounded-full animate-spin" />
        <span>Yuklanmoqda...</span>
      </div>
    );
  }

  if (error || !exam) {
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center bg-[#09090b] text-white p-4 text-center">
        <div className="bg-[#141417] border border-white/[0.08] rounded-2xl p-6 max-w-sm w-full space-y-4">
          <div className="text-red-400 text-sm font-medium">{error}</div>
          <button
            onClick={() => {
              const tg = (window as any).Telegram?.WebApp;
              if (tg) tg.close();
            }}
            className="w-full h-10 bg-white/[0.06] border border-white/[0.08] hover:bg-white/10 rounded-xl font-semibold text-sm transition-colors"
          >
            Yopish
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-full bg-[#09090b] overflow-hidden">
      <StudentCertificateTake 
        exam={exam} 
        onClose={() => {
          const tg = (window as any).Telegram?.WebApp;
          if (tg) tg.close();
          else navigate('/');
        }} 
      />
    </div>
  );
}
