import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Send,
  Power,
  RefreshCw,
  Copy,
  Check,
  Search,
  Users,
  MessageSquare,
  Sliders,
  Link2,
  Activity,
  ExternalLink,
  Unlink,
  Trash2,
  Terminal,
  Lock,
  Unlock,
  AlertCircle,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Globe,
  Megaphone,
  Award,
  Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  auth,
  db,
  collection,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  limit,
} from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useConfirm } from '../../contexts/ConfirmContext';
import { Group, Exam, TestData } from '../../types';

interface BotConfig {
  isPaused: boolean;
  botUsername: string;
  domain: string;
  welcomeMessage: string;
  maintenanceMessage: string;
  allowBotLogin: boolean;
  allowSpecialTests: boolean;
  allowExamAccess: boolean;
  autoSendSpecialResults: boolean;
  autoSendExamResults: boolean;
  notifyOnPaymentDeadline: boolean;
  updatedAt?: string;
}

interface BotStatusResponse {
  tokenConfigured: boolean;
  adminSdkConfigured: boolean;
  isConnected: boolean;
  botProfile?: {
    id: number;
    username: string;
    first_name: string;
    can_join_groups?: boolean;
    supports_inline_queries?: boolean;
  } | null;
  webhookUrl?: string;
  pendingUpdates?: number;
  config: BotConfig;
  recentMemoryLogs: BotLogItem[];
}

interface BotLogItem {
  id: string;
  type: 'login' | 'test_open' | 'exam_open' | 'result_sent' | 'broadcast' | 'config' | 'command' | 'error';
  title: string;
  detail: string;
  telegramUserId?: string | null;
  telegramUsername?: string | null;
  createdAt: string;
}

interface BroadcastRecord {
  id: string;
  message: string;
  target: string;
  targetId?: string | null;
  buttonText?: string | null;
  buttonUrl?: string | null;
  sentCount: number;
  failedCount: number;
  totalCount: number;
  createdByName?: string;
  createdAt: string;
}

interface LinkedUser {
  id: string;
  fullName: string;
  username: string;
  role: string;
  groupId?: string;
  groups?: string[];
  telegramChatId: string | number;
  telegramUsername?: string | null;
  telegramLinkedAt?: string | null;
}

interface SpecialTestResultMeta {
  id: string;
  testId?: string;
  platform?: string;
  telegramUserId?: string | null;
  tgChatId?: string | null;
}

type ActiveTab = 'settings' | 'broadcast' | 'users' | 'links' | 'logs';

const DEFAULT_CONFIG: BotConfig = {
  isPaused: false,
  botUsername: 'wissenedu_bot',
  domain: typeof window !== 'undefined' ? window.location.origin : 'https://wissenedu.onrender.com',
  welcomeMessage:
    "Assalomu alaykum! Wissen Edu tizimining rasmiy botiga xush kelibsiz.\n\nTizimga kirish va imtihonlarni ko'rish uchun quyidagi tugmalardan foydalaning.",
  maintenanceMessage:
    "🛠 Botda texnik yangilanish ishlari olib borilmoqda. Iltimos, birozdan so'ng qayta urinib ko'ring.",
  allowBotLogin: true,
  allowSpecialTests: true,
  allowExamAccess: true,
  autoSendSpecialResults: true,
  autoSendExamResults: true,
  notifyOnPaymentDeadline: true,
};

const LOG_TYPE_META: Record<BotLogItem['type'], { label: string; colorClass: string }> = {
  login: { label: 'Kirish', colorClass: 'text-emerald-400 border-emerald-500/25 bg-emerald-500/10' },
  test_open: { label: 'Maxsus test', colorClass: 'text-[#FEC204] border-[#FEC204]/25 bg-[#FEC204]/10' },
  exam_open: { label: 'Imtihon', colorClass: 'text-sky-400 border-sky-500/25 bg-sky-500/10' },
  result_sent: { label: 'Natija', colorClass: 'text-purple-400 border-purple-500/25 bg-purple-500/10' },
  broadcast: { label: 'Xabar', colorClass: 'text-amber-300 border-amber-400/25 bg-amber-400/10' },
  config: { label: 'Sozlama', colorClass: 'text-white/80 border-white/15 bg-white/5' },
  command: { label: 'Buyruq', colorClass: 'text-cyan-400 border-cyan-500/25 bg-cyan-500/10' },
  error: { label: 'Xatolik', colorClass: 'text-rose-400 border-rose-500/25 bg-rose-500/10' },
};

const PROCESS_SWITCHES: Array<{
  key: keyof Pick<
    BotConfig,
    | 'isPaused'
    | 'allowBotLogin'
    | 'allowSpecialTests'
    | 'allowExamAccess'
    | 'autoSendSpecialResults'
    | 'autoSendExamResults'
    | 'notifyOnPaymentDeadline'
  >;
  title: string;
  description: string;
  invert?: boolean;
}> = [
  {
    key: 'isPaused',
    title: 'Texnik tanaffus rejimi',
    description: "Yoqilganda bot barcha buyruqlarga texnik ta'mirlash xabarini qaytaradi",
    invert: true,
  },
  {
    key: 'allowBotLogin',
    title: 'Bot orqali tizimga kirish',
    description: "O'quvchi va o'qituvchilar Telegram orqali login/parol kiritib hisobni ulay oladi",
  },
  {
    key: 'allowSpecialTests',
    title: 'Maxsus test havolalari (Rasch)',
    description: "Milliy Sertifikat va maxsus test deep-linklarini Mini App karta sifatida ochish",
  },
  {
    key: 'allowExamAccess',
    title: 'Faol imtihonlarga kirish (/exams)',
    description: "Bot menyusida faol Milliy Sertifikat va SAT imtihonlari ro'yxatini ko'rsatish",
  },
  {
    key: 'autoSendSpecialResults',
    title: 'Maxsus test natijasini avtomatik yuborish',
    description: "Mini App orqali test topshirilganda Rasch balli va darajani Telegramga yuborish",
  },
  {
    key: 'autoSendExamResults',
    title: 'Yakuniy imtihon hisobotlarini yuborish',
    description: "Imtihon topshirilganda va yakunlanganda natijalarni avtomatik botdan jo'natish",
  },
  {
    key: 'notifyOnPaymentDeadline',
    title: "To'lov muddati eslatmalari",
    description: "Oylik to'lov muddatiga 3 kun qolganda ulangan o'quvchilarga botdan eslatma yuborish",
  },
];

function formatDateTime(iso?: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('uz-UZ', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AdminTelegramBot() {
  const { user } = useAuth();
  const { confirm } = useConfirm();

  const [activeTab, setActiveTab] = useState<ActiveTab>('settings');
  const [status, setStatus] = useState<BotStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [syncingCommands, setSyncingCommands] = useState(false);
  const [togglingPause, setTogglingPause] = useState(false);

  const [configForm, setConfigForm] = useState<BotConfig>(DEFAULT_CONFIG);

  // Firestore collections
  const [allUsers, setAllUsers] = useState<LinkedUser[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [tests, setTests] = useState<TestData[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [specialResults, setSpecialResults] = useState<SpecialTestResultMeta[]>([]);
  const [dbLogs, setDbLogs] = useState<BotLogItem[]>([]);
  const [broadcastHistory, setBroadcastHistory] = useState<BroadcastRecord[]>([]);

  // Broadcast form state
  const [broadcastTarget, setBroadcastTarget] = useState<'all' | 'group' | 'user' | 'special_test'>('all');
  const [broadcastTargetId, setBroadcastTargetId] = useState<string>('');
  const [broadcastMessage, setBroadcastMessage] = useState<string>('');
  const [attachMode, setAttachMode] = useState<'none' | 'special' | 'exam' | 'custom'>('none');
  const [buttonText, setButtonText] = useState<string>('');
  const [buttonUrl, setButtonUrl] = useState<string>('');
  const [useWebApp, setUseWebApp] = useState<boolean>(true);
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  // Filters
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'student' | 'staff'>('all');
  const [userGroupFilter, setUserGroupFilter] = useState<string>('all');

  const [linkSearch, setLinkSearch] = useState('');
  const [linkTypeFilter, setLinkTypeFilter] = useState<'all' | 'special' | 'exam'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [finalizingExamId, setFinalizingExamId] = useState<string | null>(null);

  const [logSearch, setLogSearch] = useState('');
  const [logTypeFilter, setLogTypeFilter] = useState<string>('all');
  const [clearingLogs, setClearingLogs] = useState(false);

  const getAuthHeaders = useCallback(async () => {
    const token = await auth.currentUser?.getIdToken();
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }, []);

  const fetchServerStatus = useCallback(async () => {
    try {
      setStatusLoading(true);
      const headers = await getAuthHeaders();
      const resp = await fetch('/api/tg-bot/status', { headers });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        console.warn('Status load note:', err?.error);
        return;
      }
      const data: BotStatusResponse = await resp.json();
      setStatus(data);
      if (data.config) {
        setConfigForm((prev) => ({
          ...DEFAULT_CONFIG,
          ...prev,
          ...data.config,
        }));
      }
    } catch (err) {
      console.warn('Failed to load bot status:', err);
    } finally {
      setStatusLoading(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    fetchServerStatus();
  }, [fetchServerStatus]);

  // Listen to Firestore settings, users, groups, tests, exams, logs, broadcasts
  useEffect(() => {
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'bot_settings', 'config'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as Partial<BotConfig>;
            setConfigForm((prev) => ({ ...DEFAULT_CONFIG, ...prev, ...data }));
          }
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'users'),
        (snap) => {
          const list: LinkedUser[] = [];
          snap.forEach((d) => {
            const data = d.data();
            if (data.telegramChatId) {
              list.push({
                id: d.id,
                fullName: data.fullName || data.username || "Noma'lum",
                username: data.username || '',
                role: data.role || 'student',
                groupId: data.groupId,
                groups: Array.isArray(data.groups) ? data.groups : undefined,
                telegramChatId: data.telegramChatId,
                telegramUsername: data.telegramUsername || null,
                telegramLinkedAt: data.telegramLinkedAt || null,
              });
            }
          });
          list.sort((a, b) => (b.telegramLinkedAt || '').localeCompare(a.telegramLinkedAt || ''));
          setAllUsers(list);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'groups'),
        (snap) => {
          const g: Group[] = [];
          snap.forEach((d) => g.push({ id: d.id, ...(d.data() as Omit<Group, 'id'>) }));
          setGroups(g);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'tests'),
        (snap) => {
          const t: TestData[] = [];
          snap.forEach((d) => t.push({ id: d.id, ...(d.data() as Omit<TestData, 'id'>) }));
          t.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          setTests(t);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'exams'),
        (snap) => {
          const e: Exam[] = [];
          snap.forEach((d) => e.push({ id: d.id, ...(d.data() as Omit<Exam, 'id'>) }));
          e.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          setExams(e);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'special_test_results'), limit(400)),
        (snap) => {
          const r: SpecialTestResultMeta[] = [];
          snap.forEach((d) => {
            const data = d.data();
            r.push({
              id: d.id,
              testId: data.testId,
              platform: data.platform,
              telegramUserId: data.telegramUserId || null,
              tgChatId: data.tgChatId || null,
            });
          });
          setSpecialResults(r);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'bot_logs'), orderBy('createdAt', 'desc'), limit(120)),
        (snap) => {
          const l: BotLogItem[] = [];
          snap.forEach((d) => l.push({ id: d.id, ...(d.data() as Omit<BotLogItem, 'id'>) }));
          setDbLogs(l);
        },
        () => {}
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'bot_broadcasts'), orderBy('createdAt', 'desc'), limit(40)),
        (snap) => {
          const b: BroadcastRecord[] = [];
          snap.forEach((d) => b.push({ id: d.id, ...(d.data() as Omit<BroadcastRecord, 'id'>) }));
          setBroadcastHistory(b);
        },
        () => {}
      )
    );

    return () => unsubs.forEach((u) => u());
  }, []);

  const groupNameMap = useMemo(() => {
    const map = new Map<string, string>();
    groups.forEach((g) => map.set(g.id, g.name));
    return map;
  }, [groups]);

  const specialTests = useMemo(() => {
    return tests.filter((t) => t.isSpecialMode || t.format === 'rasch');
  }, [tests]);

  const botExams = useMemo(() => {
    return exams.filter((ex) => ex.examType === 'certificate' || ex.isOnline);
  }, [exams]);

  const combinedLogs = useMemo(() => {
    const mem = status?.recentMemoryLogs || [];
    const seen = new Set<string>();
    const merged: BotLogItem[] = [];
    for (const item of [...dbLogs, ...mem]) {
      const key = `${item.type}|${item.title}|${item.createdAt?.slice(0, 19)}`;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
    }
    merged.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    return merged;
  }, [dbLogs, status?.recentMemoryLogs]);

  const filteredLogs = useMemo(() => {
    return combinedLogs.filter((l) => {
      if (logTypeFilter !== 'all' && l.type !== logTypeFilter) return false;
      if (logSearch.trim()) {
        const q = logSearch.toLowerCase();
        const hay = `${l.title} ${l.detail} ${l.telegramUsername || ''} ${l.telegramUserId || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [combinedLogs, logTypeFilter, logSearch]);

  const filteredUsers = useMemo(() => {
    return allUsers.filter((u) => {
      if (userRoleFilter === 'student' && u.role !== 'student') return false;
      if (userRoleFilter === 'staff' && u.role === 'student') return false;
      if (userGroupFilter !== 'all') {
        const matchesSingle = u.groupId === userGroupFilter;
        const matchesArr = Array.isArray(u.groups) && u.groups.includes(userGroupFilter);
        if (!matchesSingle && !matchesArr) return false;
      }
      if (userSearch.trim()) {
        const q = userSearch.toLowerCase();
        const hay = `${u.fullName} ${u.username} ${u.telegramUsername || ''} ${u.telegramChatId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allUsers, userRoleFilter, userGroupFilter, userSearch]);

  const telegramSubmittedCount = useMemo(() => {
    return specialResults.filter((r) => r.platform === 'tg_bot' || r.telegramUserId || r.tgChatId).length;
  }, [specialResults]);

  const totalDeliveredBroadcasts = useMemo(() => {
    return broadcastHistory.reduce((acc, b) => acc + (b.sentCount || 0), 0);
  }, [broadcastHistory]);

  const targetRecipientChatIds = useMemo(() => {
    const ids = new Set<string>();
    if (broadcastTarget === 'all') {
      allUsers.forEach((u) => u.telegramChatId && ids.add(String(u.telegramChatId)));
    } else if (broadcastTarget === 'group' && broadcastTargetId) {
      allUsers.forEach((u) => {
        const inGroup = u.groupId === broadcastTargetId || (u.groups || []).includes(broadcastTargetId);
        if (inGroup && u.telegramChatId) ids.add(String(u.telegramChatId));
      });
    } else if (broadcastTarget === 'user' && broadcastTargetId) {
      const targetUser = allUsers.find((u) => u.id === broadcastTargetId);
      if (targetUser?.telegramChatId) ids.add(String(targetUser.telegramChatId));
    } else if (broadcastTarget === 'special_test' && broadcastTargetId) {
      specialResults.forEach((r) => {
        if (r.testId === broadcastTargetId) {
          const cid = r.telegramUserId || r.tgChatId;
          if (cid) ids.add(String(cid));
        }
      });
    }
    return Array.from(ids);
  }, [broadcastTarget, broadcastTargetId, allUsers, specialResults]);

  const persistConfig = async (nextConfig: BotConfig, successMsg = 'Bot sozlamalari saqlandi') => {
    const cleanedDomain = nextConfig.domain.trim().replace(/\/+$/, '');
    if (!cleanedDomain.startsWith('https://') && !cleanedDomain.startsWith('http://')) {
      toast.error("Domen manzili https:// yoki http:// bilan boshlanishi kerak");
      return false;
    }

    const payload: BotConfig = {
      ...nextConfig,
      botUsername: nextConfig.botUsername.trim().replace(/^@+/, '').replace(/[^A-Za-z0-9_]/g, '') || 'wissenedu_bot',
      domain: cleanedDomain,
      updatedAt: new Date().toISOString(),
    };

    try {
      // Save to Firestore directly (if rules allow) AND sync to Express runtime
      await setDoc(doc(db, 'bot_settings', 'config'), payload, { merge: true }).catch(() => {});
      const headers = await getAuthHeaders();
      const resp = await fetch('/api/tg-bot/config', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err?.error || 'Serverga saqlashda xatolik');
      }
      const resData = await resp.json();
      if (resData.config) {
        setConfigForm(resData.config);
      }
      toast.success(successMsg);
      fetchServerStatus();
      return true;
    } catch (err: any) {
      toast.error(err.message || "Sozlamalarni saqlab bo'lmadi");
      return false;
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    await persistConfig(configForm);
    setSavingConfig(false);
  };

  const handleToggleSwitch = async (key: (typeof PROCESS_SWITCHES)[number]['key']) => {
    const nextConfig = { ...configForm, [key]: !configForm[key] };
    setConfigForm(nextConfig);
    await persistConfig(nextConfig, 'Jarayon holati yangilandi');
  };

  const handleQuickPauseToggle = async () => {
    const nextPaused = !configForm.isPaused;
    if (nextPaused) {
      const ok = await confirm({
        title: "Botni vaqtincha to'xtatish",
        message: "Texnik tanaffus yoqilsa, foydalanuvchilar botdan foydalana olmaydi. Davom etasizmi?",
        confirmText: "To'xtatish",
      });
      if (!ok) return;
    }
    setTogglingPause(true);
    const nextConfig = { ...configForm, isPaused: nextPaused };
    setConfigForm(nextConfig);
    await persistConfig(nextConfig, nextPaused ? "Bot texnik tanaffusga o'tkazildi" : 'Bot qayta ishga tushirildi');
    setTogglingPause(false);
  };

  const handleSyncCommands = async () => {
    setSyncingCommands(true);
    try {
      const headers = await getAuthHeaders();
      const resp = await fetch('/api/tg-bot/sync-commands', { method: 'POST', headers });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data.error || "Buyruqlarni sinxronlab bo'lmadi");
      }
      toast.success('Bot buyruqlari (/start, /exams, /profile, /help) Telegramga sinxronlandi');
      fetchServerStatus();
    } catch (err: any) {
      toast.error(err.message || 'Sinxronlash xatosi');
    } finally {
      setSyncingCommands(false);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastMessage.trim()) {
      toast.error('Xabar matnini kiriting');
      return;
    }
    if (targetRecipientChatIds.length === 0) {
      toast.error("Tanlangan auditoriyada Telegram ulangan foydalanuvchi yo'q");
      return;
    }
    if (targetRecipientChatIds.length > 5) {
      const ok = await confirm({
        title: 'Ommaviy xabar yuborish',
        message: `Xabar ${targetRecipientChatIds.length} ta Telegram foydalanuvchiga yuboriladi. Tasdiqlaysizmi?`,
        confirmText: 'Yuborish',
      });
      if (!ok) return;
    }

    setSendingBroadcast(true);
    try {
      const headers = await getAuthHeaders();
      const resp = await fetch('/api/tg-bot/broadcast', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: broadcastMessage.trim(),
          target: broadcastTarget,
          targetId: broadcastTargetId || null,
          buttonText: attachMode === 'none' ? '' : buttonText.trim(),
          buttonUrl: attachMode === 'none' ? '' : buttonUrl.trim(),
          useWebApp: attachMode === 'none' ? false : useWebApp,
          recipientChatIds: targetRecipientChatIds,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data.error || "Xabarni yuborib bo'lmadi");
      }

      if (!data.broadcastId) {
        await addDoc(collection(db, 'bot_broadcasts'), {
          message: broadcastMessage.trim(),
          target: broadcastTarget,
          targetId: broadcastTargetId || null,
          buttonText: attachMode === 'none' ? null : buttonText.trim() || null,
          buttonUrl: attachMode === 'none' ? null : buttonUrl.trim() || null,
          sentCount: data.sent || 0,
          failedCount: data.failed || 0,
          totalCount: data.total || targetRecipientChatIds.length,
          createdByName: user?.fullName || 'Admin',
          createdAt: new Date().toISOString(),
        }).catch(() => {});
      }

      toast.success(`${data.sent} ta foydalanuvchiga xabar yetkazildi!`);
      setBroadcastMessage('');
      setButtonText('');
      setButtonUrl('');
      setAttachMode('none');
      fetchServerStatus();
    } catch (err: any) {
      toast.error(err.message || 'Xabar yuborishda xatolik');
    } finally {
      setSendingBroadcast(false);
    }
  };

  const handleUnlinkUser = async (targetUser: LinkedUser) => {
    const ok = await confirm({
      title: 'Telegram ulanishini uzish',
      message: `${targetUser.fullName} ning Telegram hisobi (@${targetUser.telegramUsername?.replace(/^@/, '') || targetUser.telegramChatId}) platformadan uziladi. Davom etasizmi?`,
      confirmText: 'Uzish',
    });
    if (!ok) return;

    try {
      await updateDoc(doc(db, 'users', targetUser.id), {
        telegramChatId: null,
        telegramUsername: null,
        telegramLinkedAt: null,
      }).catch(() => {});
      const headers = await getAuthHeaders();
      await fetch('/api/tg-bot/unlink-user', {
        method: 'POST',
        headers,
        body: JSON.stringify({ userId: targetUser.id, fullName: targetUser.fullName }),
      });
      toast.success(`${targetUser.fullName} Telegramdan uzildi`);
      fetchServerStatus();
    } catch {
      toast.error("Hisobni uzishda xatolik yuz berdi");
    }
  };

  const handleCopyDeepLink = (id: string, url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    toast.success('Telegram havolasi nusxalandi');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleAnnounceLink = (title: string, webAppLink: string, buttonLabel: string) => {
    setBroadcastTarget('all');
    setBroadcastTargetId('');
    setBroadcastMessage(`📢 Yangi imtihon / test e'lon qilindi!\n\n🎯 ${title}\n\nIshtirok etish uchun quyidagi tugmani bosing:`);
    setAttachMode('custom');
    setButtonText(buttonLabel);
    setButtonUrl(webAppLink);
    setUseWebApp(true);
    setActiveTab('broadcast');
  };

  const handleToggleSpecialTestStatus = async (test: TestData) => {
    if (!test.id) return;
    const currentlyEnded = Boolean(test.isEnded || test.isClosed || test.status === 'completed');
    const nextEnded = !currentlyEnded;
    try {
      await updateDoc(doc(db, 'tests', test.id), {
        isEnded: nextEnded,
        isClosed: nextEnded,
        status: nextEnded ? 'completed' : 'active',
        endedAt: nextEnded ? new Date().toISOString() : null,
      });
      toast.success(nextEnded ? 'Test yakunlandi' : 'Test qayta ochildi');
    } catch {
      toast.error("Test holatini o'zgartirishda xatolik");
    }
  };

  const handleFinalizeSendResults = async (examId: string) => {
    setFinalizingExamId(examId);
    try {
      const resp = await fetch('/api/tg-finalize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ examId }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data.error || "Natijalarni yuborib bo'lmadi");
      }
      if (data.skipped) {
        toast.error("Avtomatik natija yuborish o'chirilgan yoki bot texnik tanaffusda");
      } else {
        toast.success(`${data.sent || 0} ta o'quvchiga Rasch natijalari yuborildi`);
      }
      fetchServerStatus();
    } catch (err: any) {
      toast.error(err.message || 'Xatolik yuz berdi');
    } finally {
      setFinalizingExamId(null);
    }
  };

  const handleClearLogs = async () => {
    const ok = await confirm({
      title: 'Jurnalni tozalash',
      message: "Barcha Telegram bot jarayonlar jurnali o'chiriladi. Davom etasizmi?",
      confirmText: 'Tozalash',
    });
    if (!ok) return;

    setClearingLogs(true);
    try {
      const headers = await getAuthHeaders();
      await fetch('/api/tg-bot/logs', { method: 'DELETE', headers });
      const snap = await getDocs(query(collection(db, 'bot_logs'), limit(150))).catch(() => null);
      if (snap && !snap.empty) {
        await Promise.all(snap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
      }
      setDbLogs([]);
      await fetchServerStatus();
      toast.success('Jurnal tozalandi');
    } catch {
      toast.error('Jurnalni tozalashda xatolik');
    } finally {
      setClearingLogs(false);
    }
  };

  const botUsernameClean = (status?.botProfile?.username || configForm.botUsername || 'wissenedu_bot').replace(/^@+/, '');
  const cleanDomain = (configForm.domain || DEFAULT_CONFIG.domain).replace(/\/+$/, '');

  const filteredLinks = useMemo(() => {
    const items: Array<{
      kind: 'special' | 'exam';
      id: string;
      title: string;
      subtitle: string;
      isEnded: boolean;
      hasReport?: boolean;
      deepLink: string;
      webAppUrl: string;
      createdAt: string;
    }> = [];

    if (linkTypeFilter === 'all' || linkTypeFilter === 'special') {
      specialTests.forEach((t) => {
        if (!t.id) return;
        const isEnded = Boolean(t.isEnded || t.isClosed || t.status === 'completed');
        items.push({
          kind: 'special',
          id: t.id,
          title: t.title,
          subtitle: `Maxsus Sertifikat · ${t.questionCount || t.questions?.length || 45} savol`,
          isEnded,
          deepLink: `https://t.me/${botUsernameClean}?start=special_${t.id}`,
          webAppUrl: `${cleanDomain}/maxsus-test/${t.id}`,
          createdAt: t.createdAt || '',
        });
      });
    }

    if (linkTypeFilter === 'all' || linkTypeFilter === 'exam') {
      botExams.forEach((ex) => {
        const isEnded = ex.status === 'ended';
        items.push({
          kind: 'exam',
          id: ex.id,
          title: ex.title,
          subtitle: `${ex.examType === 'sat' ? 'SAT Online' : 'Sertifikat'} · ${ex.subject || 'Fan'} · ${ex.date || ''}`,
          isEnded,
          hasReport: Boolean(ex.raschReport?.results?.length),
          deepLink: `https://t.me/${botUsernameClean}?start=exam_${ex.id}`,
          webAppUrl: `${cleanDomain}/tg-exam?examId=${ex.id}`,
          createdAt: ex.createdAt || '',
        });
      });
    }

    return items.filter((it) => {
      if (!linkSearch.trim()) return true;
      const q = linkSearch.toLowerCase();
      return `${it.title} ${it.subtitle}`.toLowerCase().includes(q);
    });
  }, [specialTests, botExams, linkTypeFilter, linkSearch, botUsernameClean, cleanDomain]);

  return (
    <div className="flex flex-col gap-6 pb-10">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-[28px] font-black text-white tracking-tight">Telegram Bot</h1>
            {statusLoading ? (
              <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/5 text-white/50 border border-white/10">
                Tekshirilmoqda...
              </span>
            ) : configForm.isPaused ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-500/10 text-amber-300 border border-amber-500/25">
                <PauseCircle size={13} /> Texnik tanaffus
              </span>
            ) : status?.isConnected ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                <CheckCircle2 size={13} /> Faol · @{botUsernameClean}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/5 text-white/60 border border-white/10">
                <AlertCircle size={13} /> {status?.tokenConfigured ? 'Ulanish kutilmoqda' : 'Token ulanmagan'}
              </span>
            )}
          </div>
          <p className="text-[13px] text-white/45 mt-1">
            Bot jarayonlari, xabar tarqatish, ulangan o'quvchilar va Mini App havolalarini markazlashgan boshqarish
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={handleQuickPauseToggle}
            disabled={togglingPause}
            className={`h-10 px-4 rounded-xl text-[13px] font-bold inline-flex items-center gap-2 border transition-all active:scale-95 ${
              configForm.isPaused
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                : 'bg-rose-500/10 text-rose-300 border-rose-500/25 hover:bg-rose-500/20'
            }`}
          >
            {configForm.isPaused ? <PlayCircle size={16} /> : <Power size={16} />}
            <span>{configForm.isPaused ? 'Botni yoqish' : "Botni to'xtatish"}</span>
          </button>

          <button
            onClick={handleSyncCommands}
            disabled={syncingCommands}
            className="h-10 px-4 rounded-xl text-[13px] font-bold inline-flex items-center gap-2 bg-[#141417] text-white/80 hover:text-white border border-white/10 hover:border-white/20 transition-all active:scale-95"
          >
            <RefreshCw size={15} className={syncingCommands ? 'animate-spin text-[#FEC204]' : ''} />
            <span>Buyruqlarni sinxronlash</span>
          </button>

          <a
            href={`https://t.me/${botUsernameClean}`}
            target="_blank"
            rel="noopener noreferrer"
            className="h-10 px-4 rounded-xl text-[13px] font-bold inline-flex items-center gap-2 bg-[#FEC204] text-black hover:brightness-105 shadow-[0_0_20px_rgba(254,194,4,0.2)] transition-all active:scale-95"
          >
            <Send size={15} />
            <span>@{botUsernameClean}</span>
            <ExternalLink size={14} />
          </a>
        </div>
      </div>

      {/* Token Notice Banner when server doesn't have BOT_TOKEN */}
      {!statusLoading && status && !status.tokenConfigured && (
        <div className="rounded-2xl bg-[#141417] border border-amber-500/25 px-5 py-3.5 flex items-start gap-3">
          <AlertCircle size={18} className="text-amber-400 shrink-0 mt-0.5" />
          <div className="text-[13px] text-white/75 leading-relaxed">
            Server muhitida <code className="text-[#FEC204] font-semibold">BOT_TOKEN</code> o'zgaruvchisi aniqlanmadi.
            Sozlamalar va havolalarni tahrirlashingiz mumkin, ammo jonli Telegram xabarlari va buyruq sinxronizatsiyasi ishlashi uchun server muhitida{' '}
            <code className="text-white/90 font-semibold">BOT_TOKEN</code> sozlanishi kerak.
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-[#141417]/90 border border-white/10 p-4 flex items-center justify-between">
          <div>
            <p className="text-[12px] font-semibold text-white/45">Ulangan hisoblar</p>
            <p className="text-[24px] font-black text-white tabular-nums mt-1">{allUsers.length}</p>
            <p className="text-[11px] text-white/40 mt-0.5 tabular-nums">
              {allUsers.filter((u) => u.role === 'student').length} o'quvchi ·{' '}
              {allUsers.filter((u) => u.role !== 'student').length} xodim
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#FEC204]/10 border border-[#FEC204]/20 flex items-center justify-center text-[#FEC204]">
            <Users size={20} />
          </div>
        </div>

        <div className="rounded-2xl bg-[#141417]/90 border border-white/10 p-4 flex items-center justify-between">
          <div>
            <p className="text-[12px] font-semibold text-white/45">Bot orqali testlar</p>
            <p className="text-[24px] font-black text-white tabular-nums mt-1">{telegramSubmittedCount}</p>
            <p className="text-[11px] text-white/40 mt-0.5 tabular-nums">
              {specialTests.length} maxsus · {botExams.length} imtihon
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
            <Award size={20} />
          </div>
        </div>

        <div className="rounded-2xl bg-[#141417]/90 border border-white/10 p-4 flex items-center justify-between">
          <div>
            <p className="text-[12px] font-semibold text-white/45">Yuborilgan xabarlar</p>
            <p className="text-[24px] font-black text-white tabular-nums mt-1">{totalDeliveredBroadcasts}</p>
            <p className="text-[11px] text-white/40 mt-0.5 tabular-nums">
              {broadcastHistory.length} ta ommaviy jo'natma
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            <Megaphone size={20} />
          </div>
        </div>

        <div className="rounded-2xl bg-[#141417]/90 border border-white/10 p-4 flex items-center justify-between">
          <div>
            <p className="text-[12px] font-semibold text-white/45">Jarayonlar jurnali</p>
            <p className="text-[24px] font-black text-white tabular-nums mt-1">{combinedLogs.length}</p>
            <p className="text-[11px] text-white/40 mt-0.5">So'nggi qayd etilgan amallar</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
            <Activity size={20} />
          </div>
        </div>
      </div>

      {/* Segmented Tab Navigation */}
      <div className="inline-flex items-center p-1.5 rounded-2xl bg-[#141417] border border-white/10 overflow-x-auto max-w-full gap-1">
        {(
          [
            { id: 'settings', label: 'Jarayonlar va sozlamalar', icon: <Sliders size={15} /> },
            { id: 'broadcast', label: 'Xabar yuborish', icon: <MessageSquare size={15} /> },
            { id: 'users', label: `Ulanganlar (${allUsers.length})`, icon: <Users size={15} /> },
            { id: 'links', label: 'Test va imtihonlar', icon: <Link2 size={15} /> },
            { id: 'logs', label: 'Jarayonlar jurnali', icon: <Terminal size={15} /> },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 rounded-xl text-[13px] font-bold inline-flex items-center gap-2 whitespace-nowrap transition-all ${
                active
                  ? 'bg-[#FEC204] text-black shadow-[0_0_15px_rgba(254,194,4,0.25)]'
                  : 'text-white/55 hover:text-white hover:bg-white/5'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: SETTINGS & PROCESSES */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Feature & Process Switches */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            <div className="rounded-2xl bg-[#141417]/90 border border-white/10 p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-[17px] font-bold text-white">Bot jarayonlarini boshqarish</h2>
                  <p className="text-[12px] text-white/45 mt-0.5">
                    Har bir o'zgarish Telegram botning ishlashiga darhol ta'sir qiladi
                  </p>
                </div>
              </div>

              <div className="flex flex-col divide-y divide-white/[0.06]">
                {PROCESS_SWITCHES.map((item) => {
                  const checked = Boolean(configForm[item.key]);
                  return (
                    <div key={item.key} className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-[14px] font-bold text-white">{item.title}</p>
                        <p className="text-[12px] text-white/45 mt-0.5 leading-relaxed">{item.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleSwitch(item.key)}
                        aria-pressed={checked}
                        className={`relative w-12 h-7 rounded-full transition-colors shrink-0 border ${
                          checked
                            ? item.invert
                              ? 'bg-rose-500/80 border-rose-400'
                              : 'bg-[#FEC204] border-[#FEC204]'
                            : 'bg-white/10 border-white/15'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full transition-transform ${
                            checked ? 'translate-x-6 bg-black' : 'translate-x-1 bg-white/70'
                          } ${checked && item.invert ? 'bg-white' : ''}`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Technical Info Card */}
            <div className="rounded-2xl bg-[#141417]/90 border border-white/10 p-5">
              <h3 className="text-[15px] font-bold text-white mb-3">Bot texnik holati va buyruqlar</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                <div className="rounded-xl bg-black/30 border border-white/[0.07] p-3">
                  <p className="text-[11px] text-white/40 font-semibold">Bot ID</p>
                  <p className="text-[14px] font-bold text-white tabular-nums mt-1">
                    {status?.botProfile?.id || '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-black/30 border border-white/[0.07] p-3">
                  <p className="text-[11px] text-white/40 font-semibold">Rejim</p>
                  <p className="text-[14px] font-bold text-white mt-1">
                    {status?.webhookUrl ? 'Webhook' : 'Long Polling'}
                  </p>
                </div>
                <div className="rounded-xl bg-black/30 border border-white/[0.07] p-3">
                  <p className="text-[11px] text-white/40 font-semibold">Navbat</p>
                  <p className="text-[14px] font-bold text-white tabular-nums mt-1">
                    {status?.pendingUpdates ?? 0} ta
                  </p>
                </div>
                <div className="rounded-xl bg-black/30 border border-white/[0.07] p-3">
                  <p className="text-[11px] text-white/40 font-semibold">Admin SDK</p>
                  <p className="text-[14px] font-bold text-white mt-1">
                    {status?.adminSdkConfigured ? 'Ulangan' : 'Cheklangan'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 text-[12px] text-white/60">
                <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10">
                  <strong className="text-[#FEC204]">/start</strong> · Kirish & Deep-link
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10">
                  <strong className="text-[#FEC204]">/exams</strong> · Faol imtihonlar
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10">
                  <strong className="text-[#FEC204]">/profile</strong> · Hisob holati
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10">
                  <strong className="text-[#FEC204]">/help</strong> · Qo'llanma
                </span>
              </div>
            </div>
          </div>

          {/* Right: Domain & Message Templates */}
          <form onSubmit={handleSaveSettings} className="lg:col-span-5 rounded-2xl bg-[#141417]/90 border border-white/10 p-5 flex flex-col gap-4 h-fit">
            <div>
              <h2 className="text-[17px] font-bold text-white">Asosiy sozlamalar va matnlar</h2>
              <p className="text-[12px] text-white/45 mt-0.5">
                Mini App havolalari va bot javob matnlarini moslashtiring
              </p>
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-white/70 mb-1.5">Bot username</label>
              <div className="flex items-center rounded-xl bg-black/40 border border-white/10 focus-within:border-[#FEC204]/60 px-3">
                <span className="text-white/40 font-bold text-[14px] mr-1">@</span>
                <input
                  type="text"
                  value={configForm.botUsername}
                  onChange={(e) => setConfigForm({ ...configForm, botUsername: e.target.value })}
                  placeholder="wissenedu_bot"
                  className="w-full h-11 bg-transparent text-[14px] text-white outline-none"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[12px] font-semibold text-white/70">Mini App domen manzili</label>
                <button
                  type="button"
                  onClick={() => setConfigForm({ ...configForm, domain: window.location.origin })}
                  className="text-[11px] font-bold text-[#FEC204] hover:underline inline-flex items-center gap-1"
                >
                  <Globe size={12} /> Joriy domenni qo'yish
                </button>
              </div>
              <input
                type="url"
                value={configForm.domain}
                onChange={(e) => setConfigForm({ ...configForm, domain: e.target.value })}
                placeholder="https://wissenedu.onrender.com"
                className="w-full h-11 px-3.5 rounded-xl bg-black/40 border border-white/10 focus:border-[#FEC204]/60 text-[14px] text-white outline-none"
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-white/70 mb-1.5">
                Salomlashish xabari (/start)
              </label>
              <textarea
                rows={4}
                value={configForm.welcomeMessage}
                onChange={(e) => setConfigForm({ ...configForm, welcomeMessage: e.target.value })}
                className="w-full p-3.5 rounded-xl bg-black/40 border border-white/10 focus:border-[#FEC204]/60 text-[13px] text-white outline-none resize-none leading-relaxed"
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-white/70 mb-1.5">
                Texnik tanaffus xabari
              </label>
              <textarea
                rows={3}
                value={configForm.maintenanceMessage}
                onChange={(e) => setConfigForm({ ...configForm, maintenanceMessage: e.target.value })}
                className="w-full p-3.5 rounded-xl bg-black/40 border border-white/10 focus:border-[#FEC204]/60 text-[13px] text-white outline-none resize-none leading-relaxed"
              />
            </div>

            <button
              type="submit"
              disabled={savingConfig}
              className="h-11 rounded-xl bg-[#FEC204] text-black font-black text-[14px] hover:brightness-105 transition-all active:scale-95 disabled:opacity-50 mt-1"
            >
              {savingConfig ? 'Saqlanmoqda...' : 'Sozlamalarni saqlash'}
            </button>
          </form>
        </div>
      )}

      {/* TAB 2: BROADCAST & DIRECT MESSAGING */}
      {activeTab === 'broadcast' && (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={handleSendBroadcast}
              className="lg:col-span-7 rounded-2xl bg-[#141417]/90 border border-white/10 p-5 flex flex-col gap-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[17px] font-bold text-white">Telegram orqali xabar yuborish</h2>
                  <p className="text-[12px] text-white/45 mt-0.5">
                    Ulangan o'quvchilar va guruhlarga tezkor xabar yoki test havolasini jo'nating
                  </p>
                </div>
                <span className="px-3 py-1.5 rounded-xl bg-[#FEC204]/10 border border-[#FEC204]/25 text-[#FEC204] text-[12px] font-bold tabular-nums">
                  {targetRecipientChatIds.length} ta qabul qiluvchi
                </span>
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-white/70 mb-2">Auditoriya</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'all', label: 'Barcha ulanganlar' },
                      { id: 'group', label: 'Guruh' },
                      { id: 'user', label: 'Bitta hisob' },
                      { id: 'special_test', label: 'Test qatnashchilari' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setBroadcastTarget(opt.id);
                        setBroadcastTargetId('');
                      }}
                      className={`h-10 px-3 rounded-xl text-[12px] font-bold border transition-all ${
                        broadcastTarget === opt.id
                          ? 'bg-[#FEC204] text-black border-[#FEC204]'
                          : 'bg-black/30 text-white/70 border-white/10 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {broadcastTarget === 'group' && (
                <div>
                  <label className="block text-[12px] font-semibold text-white/70 mb-1.5">Guruhni tanlang</label>
                  <select
                    value={broadcastTargetId}
                    onChange={(e) => setBroadcastTargetId(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-black/40 border border-white/10 text-[13px] text-white outline-none focus:border-[#FEC204]/60"
                  >
                    <option value="">— Guruhni tanlang —</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.subject})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {broadcastTarget === 'user' && (
                <div>
                  <label className="block text-[12px] font-semibold text-white/70 mb-1.5">Foydalanuvchini tanlang</label>
                  <select
                    value={broadcastTargetId}
                    onChange={(e) => setBroadcastTargetId(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-black/40 border border-white/10 text-[13px] text-white outline-none focus:border-[#FEC204]/60"
                  >
                    <option value="">— Foydalanuvchini tanlang —</option>
                    {allUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} ({u.telegramUsername || u.telegramChatId})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {broadcastTarget === 'special_test' && (
                <div>
                  <label className="block text-[12px] font-semibold text-white/70 mb-1.5">Maxsus testni tanlang</label>
                  <select
                    value={broadcastTargetId}
                    onChange={(e) => setBroadcastTargetId(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-black/40 border border-white/10 text-[13px] text-white outline-none focus:border-[#FEC204]/60"
                  >
                    <option value="">— Maxsus testni tanlang —</option>
                    {specialTests.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[12px] font-semibold text-white/70">Xabar matni</label>
                  <span className="text-[11px] text-white/40 tabular-nums">{broadcastMessage.length} / 4000</span>
                </div>
                <textarea
                  rows={5}
                  maxLength={4000}
                  value={broadcastMessage}
                  onChange={(e) => setBroadcastMessage(e.target.value)}
                  placeholder="Hurmatli o'quvchilar, bugun soat 19:00 da Milliy Sertifikat sinov testi boshlanadi..."
                  className="w-full p-3.5 rounded-xl bg-black/40 border border-white/10 focus:border-[#FEC204]/60 text-[14px] text-white outline-none resize-none leading-relaxed"
                />
              </div>

              {/* Inline Button Attachment */}
              <div className="rounded-xl bg-black/30 border border-white/[0.07] p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-[12px] font-bold text-white/80">Ilova / Havola tugmasi (ixtiyoriy)</span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(
                      [
                        { id: 'none', label: 'Tugmasiz' },
                        { id: 'special', label: 'Maxsus test' },
                        { id: 'exam', label: 'Imtihon' },
                        { id: 'custom', label: 'Maxsus URL' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setAttachMode(m.id);
                          if (m.id === 'none') {
                            setButtonText('');
                            setButtonUrl('');
                          }
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all ${
                          attachMode === m.id
                            ? 'bg-[#FEC204]/20 text-[#FEC204] border-[#FEC204]/40'
                            : 'bg-white/5 text-white/55 border-white/10 hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {attachMode === 'special' && (
                  <select
                    onChange={(e) => {
                      const t = specialTests.find((x) => x.id === e.target.value);
                      if (t?.id) {
                        setButtonText(`🚀 ${t.title}`);
                        setButtonUrl(`${cleanDomain}/maxsus-test/${t.id}`);
                        setUseWebApp(true);
                      }
                    }}
                    className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-[12px] text-white outline-none"
                    defaultValue=""
                  >
                    <option value="">— Maxsus testdan birini tanlang —</option>
                    {specialTests.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                )}

                {attachMode === 'exam' && (
                  <select
                    onChange={(e) => {
                      const ex = botExams.find((x) => x.id === e.target.value);
                      if (ex) {
                        setButtonText(`🎯 ${ex.title}`);
                        setButtonUrl(`${cleanDomain}/tg-exam?examId=${ex.id}`);
                        setUseWebApp(true);
                      }
                    }}
                    className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-[12px] text-white outline-none"
                    defaultValue=""
                  >
                    <option value="">— Online imtihondan birini tanlang —</option>
                    {botExams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.title}
                      </option>
                    ))}
                  </select>
                )}

                {attachMode !== 'none' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={buttonText}
                      onChange={(e) => setButtonText(e.target.value)}
                      placeholder="Tugma matni (masalan: Testni ochish)"
                      className="h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-[13px] text-white outline-none"
                    />
                    <input
                      type="url"
                      value={buttonUrl}
                      onChange={(e) => setButtonUrl(e.target.value)}
                      placeholder="https://..."
                      className="h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-[13px] text-white outline-none"
                    />
                    <label className="sm:col-span-2 flex items-center gap-2 text-[12px] text-white/70 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useWebApp}
                        onChange={(e) => setUseWebApp(e.target.checked)}
                        className="rounded border-white/20 accent-[#FEC204]"
                      />
                      <span>Telegram ichida Mini App (WebApp) oynasi sifatida ochish</span>
                    </label>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={sendingBroadcast || !broadcastMessage.trim() || targetRecipientChatIds.length === 0}
                className="h-11 rounded-xl bg-[#FEC204] text-black font-black text-[14px] inline-flex items-center justify-center gap-2 hover:brightness-105 transition-all active:scale-95 disabled:opacity-50"
              >
                <Send size={16} />
                <span>
                  {sendingBroadcast
                    ? 'Yuborilmoqda...'
                    : `Telegram orqali yuborish (${targetRecipientChatIds.length})`}
                </span>
              </button>
            </form>

            {/* Right: Live Telegram Preview */}
            <div className="lg:col-span-5 rounded-2xl bg-[#141417]/90 border border-white/10 p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-bold text-white">Telegram ko'rinishi</h3>
                <span className="text-[11px] text-white/40">Jonli namuna</span>
              </div>

              <div className="flex-1 rounded-2xl bg-[#0b1017] border border-white/[0.07] p-4 flex flex-col justify-end min-h-[260px]">
                <div className="max-w-[90%] flex flex-col gap-1.5">
                  <div className="rounded-2xl rounded-bl-md bg-[#1a222d] border border-white/[0.06] px-4 py-3 text-[13px] text-white/90 whitespace-pre-wrap leading-relaxed break-words">
                    {broadcastMessage.trim() || (
                      <span className="text-white/35 italic">
                        Xabar matningiz shu yerda Telegram xabari shaklida ko'rinadi...
                      </span>
                    )}
                    <div className="text-[10px] text-white/35 text-right mt-2 tabular-nums">
                      {new Date().toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                  {attachMode !== 'none' && buttonText.trim() && (
                    <div className="rounded-xl bg-[#242f3d] border border-white/10 py-2.5 px-4 text-center text-[13px] font-semibold text-sky-300">
                      {buttonText}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Broadcast History */}
          <div className="rounded-2xl bg-[#141417]/90 border border-white/10 p-5">
            <h3 className="text-[16px] font-bold text-white mb-4">Yuborilgan xabarlar tarixi</h3>
            {broadcastHistory.length === 0 ? (
              <div className="py-10 text-center text-[13px] text-white/40">
                Hali bot orqali ommaviy xabar yuborilmagan
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-white/[0.06]">
                {broadcastHistory.map((item) => (
                  <div key={item.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[13px] text-white/90 line-clamp-2">{item.message}</p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/45 mt-1.5">
                        <span className="font-semibold text-[#FEC204] uppercase">{item.target}</span>
                        <span>·</span>
                        <span>{item.createdByName || 'Admin'}</span>
                        <span>·</span>
                        <span className="tabular-nums">{formatDateTime(item.createdAt)}</span>
                        {item.buttonText && (
                          <>
                            <span>·</span>
                            <span className="text-sky-400">Tugma: {item.buttonText}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <span className="text-[13px] font-bold text-emerald-400">
                        {item.sentCount}/{item.totalCount}
                      </span>
                      {item.failedCount > 0 && (
                        <p className="text-[11px] text-rose-400">{item.failedCount} ta xato</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: LINKED USERS */}
      {activeTab === 'users' && (
        <div className="rounded-2xl bg-[#141417]/90 border border-white/10 p-5 flex flex-col gap-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Ism, login, @username yoki Chat ID bo'yicha qidirish..."
                className="w-full h-10 pl-10 pr-4 rounded-xl bg-black/40 border border-white/10 focus:border-[#FEC204]/60 text-[13px] text-white outline-none"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value as any)}
                className="h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-[12px] font-semibold text-white outline-none"
              >
                <option value="all">Barcha rollar</option>
                <option value="student">O'quvchilar</option>
                <option value="staff">O'qituvchi / Admin</option>
              </select>

              <select
                value={userGroupFilter}
                onChange={(e) => setUserGroupFilter(e.target.value)}
                className="h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-[12px] font-semibold text-white outline-none"
              >
                <option value="all">Barcha guruhlar</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <div className="py-14 text-center text-[13px] text-white/45">
              Telegramga ulangan foydalanuvchilar topilmadi
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-white/[0.06]">
              {filteredUsers.map((u) => {
                const groupLabel =
                  (u.groups && u.groups.length > 0
                    ? u.groups.map((gid) => groupNameMap.get(gid) || gid).join(', ')
                    : u.groupId
                    ? groupNameMap.get(u.groupId) || ''
                    : '') || 'Guruhsiz';
                const roleLabel =
                  u.role === 'admin' ? 'Administrator' : u.role === 'teacher' ? "O'qituvchi" : "O'quvchi";

                return (
                  <div key={u.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#FEC204]/10 border border-[#FEC204]/25 text-[#FEC204] font-black text-[13px] flex items-center justify-center shrink-0 uppercase">
                        {u.fullName.slice(0, 2)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[14px] font-bold text-white truncate">{u.fullName}</p>
                        <p className="text-[12px] text-white/45 truncate">
                          {roleLabel} · {groupLabel}
                          {u.telegramUsername ? ` · ${u.telegramUsername}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap sm:justify-end">
                      <div className="text-left sm:text-right mr-1">
                        <p className="text-[12px] font-bold text-white/80 tabular-nums">
                          ID: {u.telegramChatId}
                        </p>
                        <p className="text-[11px] text-white/40 tabular-nums">
                          {formatDateTime(u.telegramLinkedAt)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setBroadcastTarget('user');
                          setBroadcastTargetId(u.id);
                          setActiveTab('broadcast');
                        }}
                        className="h-9 px-3 rounded-xl bg-white/5 hover:bg-[#FEC204]/15 text-white/80 hover:text-[#FEC204] border border-white/10 text-[12px] font-bold inline-flex items-center gap-1.5 transition-all"
                      >
                        <Send size={13} />
                        <span>Xabar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleUnlinkUser(u)}
                        className="h-9 px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/20 text-[12px] font-bold inline-flex items-center gap-1.5 transition-all"
                      >
                        <Unlink size={13} />
                        <span>Uzish</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: TESTS & EXAMS DEEP-LINKS */}
      {activeTab === 'links' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
              <input
                type="text"
                value={linkSearch}
                onChange={(e) => setLinkSearch(e.target.value)}
                placeholder="Test yoki imtihon nomi bo'yicha qidirish..."
                className="w-full h-10 pl-10 pr-4 rounded-xl bg-[#141417] border border-white/10 focus:border-[#FEC204]/60 text-[13px] text-white outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5 bg-[#141417] border border-white/10 p-1 rounded-xl w-fit">
              {(
                [
                  { id: 'all', label: 'Barchasi' },
                  { id: 'special', label: 'Milliy Sertifikat' },
                  { id: 'exam', label: 'Online Imtihon' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setLinkTypeFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-bold transition-all ${
                    linkTypeFilter === f.id ? 'bg-[#FEC204] text-black' : 'text-white/60 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredLinks.length === 0 ? (
            <div className="rounded-2xl bg-[#141417]/90 border border-white/10 py-14 text-center text-[13px] text-white/45">
              Mos keladigan test yoki imtihon topilmadi
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredLinks.map((item) => {
                const rawTest = item.kind === 'special' ? tests.find((t) => t.id === item.id) : undefined;
                return (
                  <div
                    key={`${item.kind}-${item.id}`}
                    className="rounded-2xl bg-[#141417]/90 border border-white/10 p-5 flex flex-col justify-between gap-4 hover:border-white/20 transition-all"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-[16px] font-bold text-white truncate">{item.title}</h3>
                          <p className="text-[12px] text-white/45 mt-0.5">{item.subtitle}</p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 border ${
                            item.isEnded
                              ? 'bg-rose-500/10 text-rose-300 border-rose-500/20'
                              : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                          }`}
                        >
                          {item.isEnded ? 'Yakunlangan' : 'Faol'}
                        </span>
                      </div>

                      <div className="mt-3 rounded-xl bg-black/40 border border-white/[0.06] px-3 py-2 flex items-center justify-between gap-2">
                        <code className="text-[11px] text-white/65 truncate">{item.deepLink}</code>
                        <button
                          type="button"
                          onClick={() => handleCopyDeepLink(item.id, item.deepLink)}
                          className="text-[#FEC204] hover:text-white shrink-0 p-1"
                          title="Havolani nusxalash"
                        >
                          {copiedId === item.id ? <Check size={15} /> : <Copy size={15} />}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          handleAnnounceLink(
                            item.title,
                            item.webAppUrl,
                            item.kind === 'special' ? '🚀 Testni boshlash' : '🎯 Imtihonni boshlash'
                          )
                        }
                        className="h-9 px-3.5 rounded-xl bg-[#FEC204]/15 hover:bg-[#FEC204]/25 text-[#FEC204] border border-[#FEC204]/30 text-[12px] font-bold inline-flex items-center gap-1.5 transition-all"
                      >
                        <Megaphone size={13} />
                        <span>Botda e'lon qilish</span>
                      </button>

                      {item.kind === 'special' && rawTest && (
                        <button
                          type="button"
                          onClick={() => handleToggleSpecialTestStatus(rawTest)}
                          className="h-9 px-3.5 rounded-xl bg-white/5 hover:bg-white/10 text-white/80 border border-white/10 text-[12px] font-bold inline-flex items-center gap-1.5 transition-all"
                        >
                          {item.isEnded ? <Unlock size={13} /> : <Lock size={13} />}
                          <span>{item.isEnded ? 'Qayta ochish' : 'Yakunlash'}</span>
                        </button>
                      )}

                      {item.kind === 'exam' && item.hasReport && (
                        <button
                          type="button"
                          disabled={finalizingExamId === item.id}
                          onClick={() => handleFinalizeSendResults(item.id)}
                          className="h-9 px-3.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/25 text-[12px] font-bold inline-flex items-center gap-1.5 transition-all disabled:opacity-50"
                        >
                          <Sparkles size={13} />
                          <span>
                            {finalizingExamId === item.id ? 'Yuborilmoqda...' : 'Natijalarni botga yuborish'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: ACTIVITY LOGS */}
      {activeTab === 'logs' && (
        <div className="rounded-2xl bg-[#141417]/90 border border-white/10 p-5 flex flex-col gap-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Jurnaldan qidirish..."
                className="w-full h-10 pl-10 pr-4 rounded-xl bg-black/40 border border-white/10 focus:border-[#FEC204]/60 text-[13px] text-white outline-none"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={logTypeFilter}
                onChange={(e) => setLogTypeFilter(e.target.value)}
                className="h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-[12px] font-semibold text-white outline-none"
              >
                <option value="all">Barcha jarayonlar</option>
                <option value="login">Kirish / Chiqish</option>
                <option value="test_open">Maxsus testlar</option>
                <option value="exam_open">Imtihonlar</option>
                <option value="result_sent">Yuborilgan natijalar</option>
                <option value="broadcast">Xabar tarqatish</option>
                <option value="config">Sozlamalar</option>
                <option value="command">Buyruqlar</option>
                <option value="error">Xatoliklar</option>
              </select>

              <button
                type="button"
                onClick={fetchServerStatus}
                className="h-10 px-3.5 rounded-xl bg-white/5 hover:bg-white/10 text-white/80 border border-white/10 text-[12px] font-bold inline-flex items-center gap-1.5"
              >
                <RefreshCw size={14} />
                <span>Yangilash</span>
              </button>

              <button
                type="button"
                disabled={clearingLogs || combinedLogs.length === 0}
                onClick={handleClearLogs}
                className="h-10 px-3.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/20 text-[12px] font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                <Trash2 size={14} />
                <span>Tozalash</span>
              </button>
            </div>
          </div>

          {filteredLogs.length === 0 ? (
            <div className="py-14 text-center text-[13px] text-white/45">
              Hozircha qayd etilgan bot jarayonlari mavjud emas
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-white/[0.06]">
              {filteredLogs.map((log, idx) => {
                const meta = LOG_TYPE_META[log.type] || LOG_TYPE_META.config;
                return (
                  <div
                    key={log.id || `${log.createdAt}-${idx}`}
                    className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border shrink-0 mt-0.5 ${meta.colorClass}`}
                      >
                        {meta.label}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13px] font-bold text-white">{log.title}</p>
                        <p className="text-[12px] text-white/50 mt-0.5 break-words">{log.detail}</p>
                      </div>
                    </div>

                    <div className="sm:text-right shrink-0 text-[11px] text-white/45 tabular-nums">
                      {(log.telegramUsername || log.telegramUserId) && (
                        <p className="text-white/65 font-medium">
                          {log.telegramUsername ? `@${log.telegramUsername.replace(/^@/, '')}` : `ID: ${log.telegramUserId}`}
                        </p>
                      )}
                      <p>{formatDateTime(log.createdAt)}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
