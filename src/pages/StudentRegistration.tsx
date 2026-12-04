import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { db, collection, query, where, getDocs, doc, setDoc, auth, createUserWithEmailAndPassword, signInWithEmailAndPassword } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { Loader2, CheckCircle2, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';

export default function StudentRegistration() {
  const navigate = useNavigate();
  const { user, login, logout } = useAuth();
  
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('+998 ');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value;
    if (!val.startsWith('+998')) {
      val = '+998 ' + val.replace(/\D/g, '');
    }
    if (val.length > 4 && val[4] !== ' ') {
      val = '+998 ' + val.substring(4).trimStart();
    }
    setPhone(val);
  };
  
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [suggestedUsernames, setSuggestedUsernames] = useState<string[]>([]);
  
  const [submitting, setSubmitting] = useState(false);

  // Username validation and debouncing
  useEffect(() => {
    if (!username.trim()) {
      setUsernameStatus('idle');
      setSuggestedUsernames([]);
      return;
    }
    
    // Only allow a-z, 0-9, ., _
    const sanitized = username.toLowerCase().replace(/[^a-z0-9._]/g, '');
    if (username !== sanitized) {
      setUsername(sanitized);
      return;
    }

    setUsernameStatus('checking');
    
    const timeoutId = setTimeout(async () => {
      try {
        const q = query(collection(db, 'users'), where('username', '==', sanitized));
        const snap = await getDocs(q);
        
        const reservedWords = ['admin', 'wissen', 'teacher', 'support', 'root', 'system'];
        
        if (!snap.empty || reservedWords.includes(sanitized)) {
          setUsernameStatus('taken');
          // Generate suggestions
          setSuggestedUsernames([
            `${sanitized}123`,
            `${sanitized}_2026`,
            `${sanitized}${Math.floor(Math.random()*1000)}`
          ]);
        } else {
          setUsernameStatus('available');
          setSuggestedUsernames([]);
        }
      } catch (e) {
        console.error('Error checking username', e);
        setUsernameStatus('idle');
      }
    }, 500);
    
    return () => clearTimeout(timeoutId);
  }, [username]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (usernameStatus === 'checking') {
      toast.error("Iltimos, username tekshirilishini kuting");
      return;
    }
    
    setSubmitting(true);
    
    try {
      const email = `${username}@wissen.internal`;
      
      if (usernameStatus === 'taken') {
        // Attempt login to see if this is an existing account
        try {
          await signInWithEmailAndPassword(auth, email, password);
          toast.success("Sizning eski akkauntingiz topildi va tizimga kirdingiz!");
          await login(email, password);
          navigate('/student', { replace: true });
          return;
        } catch (loginErr: any) {
          if (loginErr.message.includes('arxivlangan')) {
            toast.error(loginErr.message);
          } else {
            toast.error("Ushbu username band yoki parol noto'g'ri. Agar bu sizning akkauntingiz bo'lsa, to'g'ri parolni kiritib kiring.");
          }
          setSubmitting(false);
          return;
        }
      }

      // If available, create new account
      try {
        const userCred = await createUserWithEmailAndPassword(auth, email, password);
        
        await setDoc(doc(db, 'users', userCred.user.uid), {
          fullName: `${firstName} ${lastName}`.trim(),
          username: username,
          phone: phone,
          role: 'student',
          groupId: '',
          createdAt: new Date().toISOString()
        });
        
        toast.success("Muvaffaqiyatli ro'yxatdan o'tdingiz!");
        await login(email, password);
        navigate('/student', { replace: true });
      } catch (createErr: any) {
        if (createErr.code === 'auth/email-already-in-use') {
          try {
            const userCred = await signInWithEmailAndPassword(auth, email, password);
            
            await setDoc(doc(db, 'users', userCred.user.uid), {
              fullName: `${firstName} ${lastName}`.trim(),
              username: username,
              phone: phone,
              role: 'student',
              groupId: '',
              createdAt: new Date().toISOString()
            });
            
            toast.success("Muvaffaqiyatli ro'yxatdan o'tdingiz (eski profil tiklandi)!");
            await login(email, password);
            navigate('/student', { replace: true });
            return;
          } catch (loginErr: any) {
            if (loginErr.message && loginErr.message.includes('arxivlangan')) {
              toast.error(loginErr.message);
            } else {
              setUsernameStatus('taken');
              toast.error(`Bu username band. Iltimos: ${username}1 yoki ${username}_2026 deb kiritib ko'ring.`);
            }
            setSubmitting(false);
            return;
          }
        }
        throw createErr;
      }
    } catch (err: any) {
      console.error(err);
      if (err.code === 'auth/email-already-in-use') {
        setUsernameStatus('taken');
        toast.error("Bu username allaqachon band. Iltimos boshqasini tanlang.");
      } else {
        toast.error(err.message || "Xatolik yuz berdi");
      }
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (user && user.role === 'student') {
      navigate('/student', { replace: true });
    }
  }, [user, navigate]);

  if (user) {
    if (user.role === 'student') {
      return null;
    }
    if (user.role === 'admin' || user.role === 'teacher') {
      return (
        <div className="min-h-screen bg-[#09090b] flex flex-col items-center justify-center p-6">
          <div className="w-full max-w-[400px] bg-[#141417] border border-white/[0.08] p-8 rounded-2xl text-center shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-[#FEC204]/10 border border-[#FEC204]/25 text-[#FEC204] flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 size={28} />
            </div>
            <h2 className="text-xl font-bold text-white mb-1.5">Siz tizimga kiritilgansiz</h2>
            <p className="text-sm font-semibold text-[#FEC204] mb-7">{user.fullName}</p>
            
            <div className="flex flex-col gap-2.5">
              <Link 
                to="/admin"
                className="w-full h-11 bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] font-semibold rounded-xl transition-colors flex justify-center items-center text-sm"
              >
                Asosiy sahifaga o'tish
              </Link>
              <button 
                onClick={() => logout?.()}
                className="w-full h-11 bg-white/[0.04] border border-white/[0.08] text-white/70 font-semibold rounded-xl hover:bg-white/[0.08] transition-colors text-sm"
              >
                Boshqa akkaunt yaratish
              </button>
            </div>
          </div>
        </div>
      );
    }
  }

  return (
    <div className="min-h-screen bg-[#09090b] flex items-center justify-center p-4 py-12">
      <div className="w-full max-w-[440px] bg-[#141417] border border-white/[0.08] p-6 md:p-8 rounded-2xl shadow-2xl">
        <div className="text-center mb-7">
          <div className="w-14 h-14 rounded-2xl bg-[#FEC204]/10 flex items-center justify-center mx-auto mb-4 border border-[#FEC204]/25 overflow-hidden">
            <img src="/logo.png" alt="Logo" className="w-full h-full object-cover" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white mb-1">Ro'yxatdan o'tish</h1>
          <p className="text-white/50 text-xs font-medium">Platformaga o'quvchi sifatida qo'shilish</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-[11px] uppercase tracking-wider font-semibold text-white/50 ml-1">Ism</label>
              <input required value={firstName} onChange={e=>setFirstName(e.target.value)} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 outline-none focus:border-[#FEC204] text-sm text-white placeholder:text-white/30" placeholder="Ali" />
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] uppercase tracking-wider font-semibold text-white/50 ml-1">Familiya</label>
              <input required value={lastName} onChange={e=>setLastName(e.target.value)} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 outline-none focus:border-[#FEC204] text-sm text-white placeholder:text-white/30" placeholder="Valiyev" />
            </div>
          </div>
          
          <div className="space-y-1.5">
            <label className="text-[11px] uppercase tracking-wider font-semibold text-white/50 ml-1">Telefon raqam</label>
            <input required type="tel" value={phone} onChange={handlePhoneChange} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 outline-none focus:border-[#FEC204] text-sm text-white placeholder:text-white/30 tabular-nums" placeholder="+998 90 123 45 67" />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] uppercase tracking-wider font-semibold text-white/50 ml-1 flex items-center justify-between">
              <span>Username (Tahallus)</span>
              {usernameStatus === 'checking' && <span className="text-[#FEC204]">Tekshirilmoqda...</span>}
              {usernameStatus === 'available' && <span className="text-emerald-400">Bo'sh</span>}
              {usernameStatus === 'taken' && <span className="text-red-400">Band</span>}
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/35 font-medium text-sm">@</span>
              <input 
                required 
                value={username} 
                onChange={e=>setUsername(e.target.value)} 
                className={`w-full bg-black/40 border rounded-xl h-11 pl-8 pr-10 outline-none text-sm text-white placeholder:text-white/30 transition-colors ${
                  usernameStatus === 'available' ? 'border-emerald-500/50' : 
                  usernameStatus === 'taken' ? 'border-red-500/50' : 
                  'border-white/10 focus:border-[#FEC204]'
                }`}
                placeholder="ali_2026" 
              />
              <div className="absolute right-3.5 top-1/2 -translate-y-1/2">
                {usernameStatus === 'checking' && <Loader2 size={16} className="text-[#FEC204] animate-spin" />}
                {usernameStatus === 'available' && <CheckCircle2 size={16} className="text-emerald-400" />}
                {usernameStatus === 'taken' && <XCircle size={16} className="text-red-400" />}
              </div>
            </div>
            
            {suggestedUsernames.length > 0 && (
              <div className="mt-2 p-3 bg-red-500/10 border border-red-500/20 rounded-xl">
                <p className="text-xs text-red-300 font-medium mb-2">
                  Ushbu username band yoki bu sizning eski profilingiz. Agar sizniki bo'lsa, parolingizni kiritib kirishingiz mumkin. Yoki boshqa tanlang:
                </p>
                <div className="flex flex-wrap gap-2">
                  {suggestedUsernames.map(sug => (
                    <button 
                      key={sug} 
                      type="button"
                      onClick={() => { setUsername(sug); setSuggestedUsernames([]); setUsernameStatus('idle'); }}
                      className="px-2.5 py-1 bg-white/[0.06] hover:bg-white/10 rounded-lg text-xs font-semibold text-white/85 transition-colors"
                    >
                      @{sug}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] uppercase tracking-wider font-semibold text-white/50 ml-1">Parol</label>
            <input required type="password" value={password} onChange={e=>setPassword(e.target.value)} className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 outline-none focus:border-[#FEC204] text-sm text-white placeholder:text-white/30" placeholder="••••••••" minLength={6} />
          </div>
          
          <div className="pt-2">
            <button 
              type="submit" 
              disabled={submitting}
              className="w-full h-11 bg-[#FEC204] hover:bg-[#eab308] text-[#09090b] font-semibold text-sm rounded-xl flex items-center justify-center transition-colors disabled:opacity-60"
            >
              {submitting ? <Loader2 size={18} className="animate-spin" /> : "Ro'yxatdan o'tish"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
