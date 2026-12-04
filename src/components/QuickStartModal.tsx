import React, { useState } from 'react';
import { 
  X, 
  Sparkles, 
  CheckCircle2, 
  HelpCircle, 
  Award, 
  Smartphone, 
  CalendarDays, 
  FileText, 
  BarChart2, 
  Send, 
  ExternalLink,
  ChevronRight,
  ChevronDown
} from 'lucide-react';

interface QuickStartModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultRole?: string;
}

export default function QuickStartModal({ isOpen, onClose }: QuickStartModalProps) {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);

  if (!isOpen) return null;

  const handleDontShowAgain = () => {
    localStorage.setItem('hasSeenQuickStart_v1', 'true');
    onClose();
  };

  const steps = [
    {
      num: '1',
      title: 'Guruh va Dars Jadvali',
      icon: <CalendarDays className="text-[#FEC204]" size={20} />,
      desc: "O'zingiz biriktirilgan guruh dars vaqtlari, haftaning kunlari va xonalarni «Jadval» bo'limida doimiy kuzatib boring.",
      badge: 'Asosiy'
    },
    {
      num: '2',
      title: 'Uy Vazifalari va Topshirish',
      icon: <FileText className="text-blue-400" size={20} />,
      desc: "O'qituvchingiz yuklagan topshiriqlarni «Vazifalar» sahifasida ko'ring, berilgan muddatga qadar bajaring va fayl yoki javobingizni yuklang.",
      badge: 'Nazorat'
    },
    {
      num: '3',
      title: 'Milliy Sertifikat & Rasch Testlari',
      icon: <Award className="text-emerald-400" size={20} />,
      desc: "Davlat andozasidagi 45 ta savolli Rasch modeli asosidagi sinovlar. 1-42 yopiq testlar va 43-45 A/B qismli ochiq matematik savollar.",
      badge: 'Sertifikat'
    },
    {
      num: '4',
      title: 'Telegram Bot (@wissenedu_bot) orqali ishlash',
      icon: <Smartphone className="text-cyan-400" size={20} />,
      desc: "Testlarni to'g'ridan-to'g'ri Telegram ichida Mini App sifatida qulay topshirishingiz mumkin. Natija chiqqanda bot sizga shaxsiy xabar yuboradi.",
      badge: 'Telegram'
    },
    {
      num: '5',
      title: 'Natijalar, Rasch Balli va Reyting',
      icon: <BarChart2 className="text-purple-400" size={20} />,
      desc: "«Natijalar» menyusida o'z ballingiz (masalan, 65.4 ball, A+ daraja), respublika bo'yicha o'rningiz va har bir savol tahlilini ko'ring.",
      badge: 'Statistika'
    }
  ];

  const faqs = [
    {
      q: "Telegram botni qanday ulayman?",
      a: "Telegramda @wissenedu_bot manziliga o'ting va /start buyrug'ini yuboring. O'qituvchingiz yuborgan test havolasini ochganingizda test avtomatik ochiladi."
    },
    {
      q: "Rasch balli qanday hisoblanadi?",
      a: "Oddiy to'g'ri javoblar foizidan farqli o'laroq, Rasch modelida savollarning murakkablik darajasi (log-odds) hisobga olinadi. Natijada A+, A, B+, B, C+, C milliy sertifikat darajalari aniqlanadi."
    },
    {
      q: "Ochiq savollarga qanday javob yoziladi?",
      a: "43, 44 va 45-savollar 2 qismdan (a va b) iborat. Javoblarni son yoki qisqa formula shaklida (masalan, 12, -4.5, 3/4) kiritishingiz lozim."
    },
    {
      q: "Test yakunlangan bo'lsa nima qilish kerak?",
      a: "Agar o'qituvchi test qabulini to'xtatgan bo'lsa, ekranda «Ushbu test yakunlangan» xabari chiqadi. Natijangizni «Natijalar» sahifasida ko'rishingiz mumkin."
    }
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200">
      <div 
        className="glass-panel w-full max-w-3xl max-h-[90vh] bg-[#141414] border border-white/10 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-white relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="p-5 sm:p-6 border-b border-white/10 flex items-center justify-between shrink-0 bg-white/[0.02]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FEC204]/15 text-[#FEC204] border border-[#FEC204]/30 flex items-center justify-center shadow-lg shadow-[#FEC204]/10">
              <Sparkles size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">Quick Start</h2>
                <span className="px-2.5 py-0.5 rounded-full bg-[#FEC204]/20 text-[#FEC204] border border-[#FEC204]/30 text-[10px] font-black uppercase tracking-wider">
                  Qo'llanma
                </span>
              </div>
              <p className="text-white/50 text-xs sm:text-sm mt-0.5">
                Wissen Edu platformasidan samarali foydalanish bo'yicha tezkor ko'rsatmalar
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 text-white/60 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 custom-scrollbar">
          {/* Steps Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-white/40 flex items-center gap-2">
                <ChevronRight size={14} className="text-[#FEC204]" />
                Asosiy Qadamlar (5 daqiqada o'rganing)
              </h3>
              <span className="text-[11px] text-[#FEC204] font-bold">
                {steps.length} ta bosqich
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {steps.map((step) => (
                <div 
                  key={step.num}
                  className="p-3.5 sm:p-4 rounded-2xl bg-white/[0.03] border border-white/5 hover:border-white/10 hover:bg-white/[0.05] transition-all flex items-start gap-3.5 group"
                >
                  <div className="w-8 h-8 rounded-xl bg-white/5 text-[#FEC204] font-black text-xs flex items-center justify-center shrink-0 border border-white/10 group-hover:scale-105 transition-transform">
                    {step.num}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2">
                        {step.icon}
                        <h4 className="font-bold text-sm text-white group-hover:text-[#FEC204] transition-colors">
                          {step.title}
                        </h4>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-white/5 text-white/50 text-[10px] font-bold shrink-0 border border-white/5">
                        {step.badge}
                      </span>
                    </div>
                    <p className="text-xs text-white/60 leading-relaxed">
                      {step.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Bot Callout */}
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-[#0088cc]/20 to-[#0088cc]/5 border border-[#0088cc]/30 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0088cc] text-white flex items-center justify-center shrink-0 shadow-lg shadow-[#0088cc]/30">
                <Send size={20} />
              </div>
              <div>
                <h4 className="font-bold text-sm text-white">Rasmiy Telegram Bot</h4>
                <p className="text-xs text-white/60">Testlarni Mini App orqali topshiring va natijalarni oling</p>
              </div>
            </div>
            <a
              href="https://t.me/wissenedu_bot"
              target="_blank"
              rel="noreferrer"
              className="w-full sm:w-auto px-4 py-2 bg-[#0088cc] hover:bg-[#0077b5] text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 transition-colors shadow-md shadow-[#0088cc]/20"
            >
              <span>@wissenedu_bot</span>
              <ExternalLink size={13} />
            </a>
          </div>

          {/* FAQ Accordion Section */}
          <div className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-white/40 flex items-center gap-2">
              <HelpCircle size={14} className="text-[#FEC204]" />
              Ko'p beriladigan savollar
            </h3>

            <div className="space-y-2">
              {faqs.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={idx}
                    className="rounded-2xl border border-white/5 bg-white/[0.02] overflow-hidden transition-colors"
                  >
                    <button
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="w-full p-3.5 text-left flex items-center justify-between gap-3 text-xs sm:text-sm font-bold text-white hover:text-[#FEC204] transition-colors cursor-pointer"
                    >
                      <span>{faq.q}</span>
                      <ChevronDown
                        size={16}
                        className={`text-white/40 shrink-0 transition-transform ${isOpen ? 'rotate-180 text-[#FEC204]' : ''}`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-3.5 pb-3.5 text-xs text-white/60 leading-relaxed border-t border-white/5 pt-2.5">
                        {faq.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:px-6 border-t border-white/10 bg-white/[0.02] flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <button
            onClick={handleDontShowAgain}
            className="text-xs text-white/40 hover:text-white/70 transition-colors font-medium cursor-pointer"
          >
            Boshqa ko'rsatilmasin
          </button>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={onClose}
              className="flex-1 sm:flex-initial px-6 py-2.5 bg-[#FEC204] hover:bg-[#FEC204]/90 text-black font-black text-xs sm:text-sm rounded-xl transition-all shadow-lg shadow-[#FEC204]/20 active:scale-95 cursor-pointer"
            >
              Tushundim, rahmat!
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
