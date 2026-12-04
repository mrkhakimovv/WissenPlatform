import { Telegraf, Markup, session, Context } from 'telegraf';
import { adminDb } from './notifications';

interface SessionData {
  state?: string;
  username?: string;
  password?: string;
  userId?: string;
}

interface MyContext extends Context {
  session?: SessionData;
}

export interface BotConfig {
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

export interface BotLogEntry {
  id?: string;
  type: 'login' | 'test_open' | 'exam_open' | 'result_sent' | 'broadcast' | 'config' | 'command' | 'error';
  title: string;
  detail: string;
  telegramUserId?: string;
  telegramUsername?: string;
  createdAt: string;
}

const BOT_TOKEN = process.env.BOT_TOKEN;

const DEFAULT_DOMAIN =
  process.env.APP_URL && !process.env.APP_URL.includes('asia-southeast1.run.app')
    ? process.env.APP_URL
    : process.env.WEB_APP_URL || 'https://wissenedu.onrender.com';

export const DEFAULT_BOT_CONFIG: BotConfig = {
  isPaused: false,
  botUsername: 'wissenedu_bot',
  domain: DEFAULT_DOMAIN,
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

let cachedConfig: BotConfig = { ...DEFAULT_BOT_CONFIG };
let lastConfigFetch = 0;
const CONFIG_TTL_MS = 15_000;

const memoryLogs: BotLogEntry[] = [];

export const bot = BOT_TOKEN ? new Telegraf<MyContext>(BOT_TOKEN) : (null as any);
if (bot) bot.use(session());

export function setBotDomain(domain: string) {
  if (domain && (domain.startsWith('https://') || domain.startsWith('http://'))) {
    cachedConfig.domain = domain.replace(/\/+$/, '');
  }
}

export function getBotDomain() {
  return cachedConfig.domain;
}

export function getMemoryLogs(): BotLogEntry[] {
  return memoryLogs.slice(0, 100);
}

export async function clearMemoryAndDbLogs() {
  memoryLogs.length = 0;
  if (!adminDb) return;
  try {
    const snap = await adminDb.collection('bot_logs').limit(200).get();
    if (!snap.empty) {
      const batch = adminDb.batch();
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (err) {
    console.error('Failed to clear bot_logs:', err);
  }
}

export async function logBotEvent(
  type: BotLogEntry['type'],
  title: string,
  detail: string,
  meta?: { telegramUserId?: string | number; telegramUsername?: string }
) {
  const entry: BotLogEntry = {
    type,
    title,
    detail,
    telegramUserId: meta?.telegramUserId ? String(meta.telegramUserId) : undefined,
    telegramUsername: meta?.telegramUsername || undefined,
    createdAt: new Date().toISOString(),
  };

  memoryLogs.unshift({ ...entry, id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}` });
  if (memoryLogs.length > 100) memoryLogs.length = 100;

  if (adminDb) {
    try {
      await adminDb.collection('bot_logs').add({
        ...entry,
        telegramUserId: entry.telegramUserId || null,
        telegramUsername: entry.telegramUsername || null,
      });
    } catch (err) {
      console.warn('Could not persist bot log:', err);
    }
  }
}

export async function getBotConfig(forceRefresh = false): Promise<BotConfig> {
  const now = Date.now();
  if (!forceRefresh && now - lastConfigFetch < CONFIG_TTL_MS) {
    return cachedConfig;
  }
  if (!adminDb) {
    lastConfigFetch = now;
    return cachedConfig;
  }
  try {
    const doc = await adminDb.collection('bot_settings').doc('config').get();
    if (doc.exists) {
      const data = doc.data() as Partial<BotConfig>;
      cachedConfig = {
        ...DEFAULT_BOT_CONFIG,
        ...data,
        domain:
          data.domain && (data.domain.startsWith('https://') || data.domain.startsWith('http://'))
            ? data.domain.replace(/\/+$/, '')
            : DEFAULT_BOT_CONFIG.domain,
      };
    }
    lastConfigFetch = now;
  } catch (err) {
    console.warn('Failed to fetch bot config from Firestore:', err);
  }
  return cachedConfig;
}

export async function updateBotConfig(partial: Partial<BotConfig>): Promise<BotConfig> {
  const merged: BotConfig = {
    ...cachedConfig,
    ...partial,
    domain:
      partial.domain && (partial.domain.startsWith('https://') || partial.domain.startsWith('http://'))
        ? partial.domain.replace(/\/+$/, '')
        : cachedConfig.domain,
    updatedAt: new Date().toISOString(),
  };
  cachedConfig = merged;
  lastConfigFetch = Date.now();

  if (adminDb) {
    await adminDb.collection('bot_settings').doc('config').set(merged, { merge: true });
  }
  return merged;
}

export async function syncBotCommandsToTelegram() {
  if (!bot) {
    return { synced: false, reason: 'BOT_TOKEN sozlanmagan' };
  }
  await bot.telegram.setMyCommands([
    { command: 'start', description: 'Botni ishga tushirish va tizimga kirish' },
    { command: 'exams', description: 'Faol Milliy sertifikat va SAT imtihonlari' },
    { command: 'profile', description: "Shaxsiy profil va ulanish holati" },
    { command: 'help', description: "Botdan foydalanish bo'yicha yordam" },
  ]);
  await logBotEvent('config', 'Bot buyruqlari sinxronlandi', '/start, /exams, /profile, /help');
  return { synced: true };
}

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function sendSpecialTestCard(ctx: MyContext, testId: string, config: BotConfig) {
  if (!adminDb) return false;
  const testDoc = await adminDb.collection('tests').doc(testId).get();
  if (!testDoc.exists) return false;

  const testData = testDoc.data() || {};
  const title = testData.title || 'Maxsus Sertifikat Testi';
  const count = testData.questions?.length || 45;
  const subject = testData.subject || 'Matematika';
  const webAppUrl = `${config.domain}/maxsus-test/${testId}`;
  const isEnded = Boolean(testData.isEnded || testData.isClosed || testData.status === 'completed');

  await logBotEvent(
    'test_open',
    `Maxsus test ochildi: ${title}`,
    isEnded ? 'Test yakunlangan holatda ochildi' : `Mini App havolasi taqdim etildi (${count} savol)`,
    { telegramUserId: ctx.from?.id, telegramUsername: ctx.from?.username }
  );

  if (isEnded) {
    await ctx.reply(
      `🔒 <b>Ushbu test yakunlangan!</b>\n\n` +
        `🎯 Test: <b>${escapeHtml(title)}</b>\n` +
        `📚 Fan: <b>${escapeHtml(subject)}</b>\n\n` +
        `❌ Test qabuli o'qituvchi / admin tomonidan yakunlangan. Yangi javoblar qabul qilinmaydi.`,
      {
        parse_mode: 'HTML',
        ...Markup.inlineKeyboard([[Markup.button.webApp("ℹ️ Holatni ko'rish", webAppUrl)]]),
      }
    );
    return true;
  }

  await ctx.reply(
    `🎯 <b>${escapeHtml(title)}</b>\n\n` +
      `📚 Fan: <b>${escapeHtml(subject)}</b>\n` +
      `📋 Savollar soni: <b>${count} ta (55 birlik)</b>\n` +
      `📊 Baholash: <b>Rasch modeli (Milliy sertifikat)</b>\n\n` +
      `Testni Telegram ichida Mini App sifatida topshirish uchun quyidagi tugmani bosing:`,
    {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([
        [Markup.button.webApp('🚀 Testni boshlash (Mini App)', webAppUrl)],
        [Markup.button.url('🌐 Brauzerda ochish', webAppUrl)],
      ]),
    }
  );
  return true;
}

async function sendActiveExamsList(ctx: MyContext, config: BotConfig) {
  if (!adminDb) {
    return ctx.reply("Tizimda xatolik (Ma'lumotlar bazasi ulanmagan).");
  }
  if (!config.allowExamAccess) {
    return ctx.reply("Hozircha bot orqali imtihonlar ro'yxati vaqtincha o'chirilgan.");
  }

  try {
    const examsSnap = await adminDb.collection('exams').get();
    const activeExams: Array<{ id: string; title: string; examType?: string }> = [];

    examsSnap.forEach((doc) => {
      const data = doc.data() || {};
      if (
        (data.examType === 'certificate' || (data.examType === 'sat' && data.isOnline)) &&
        data.status !== 'ended'
      ) {
        activeExams.push({
          id: doc.id,
          title: data.title || 'Imtihon',
          examType: data.examType,
        });
      }
    });

    if (activeExams.length === 0) {
      return ctx.reply("Hozirda faol imtihonlar yo'q.");
    }

    const buttons = activeExams.slice(0, 12).map((ex) => {
      const prefix = ex.examType === 'sat' ? 'SAT' : 'Sertifikat';
      return [Markup.button.webApp(`${prefix}: ${ex.title}`, `${config.domain}/tg-exam?examId=${ex.id}`)];
    });

    await logBotEvent('command', "Faol imtihonlar ro'yxati so'raldi", `${activeExams.length} ta imtihon ko'rsatildi`, {
      telegramUserId: ctx.from?.id,
      telegramUsername: ctx.from?.username,
    });

    return ctx.reply('Mavjud faol imtihonlar:', Markup.inlineKeyboard(buttons));
  } catch (error) {
    console.error('Exams fetch error', error);
    return ctx.reply('Imtihonlarni yuklashda xatolik.');
  }
}

async function sendProfileCard(ctx: MyContext, config: BotConfig) {
  if (!adminDb || !ctx.chat) {
    return ctx.reply("Profil ma'lumotlarini olish imkoni bo'lmadi.");
  }
  const snap = await adminDb
    .collection('users')
    .where('telegramChatId', '==', Number(ctx.chat.id))
    .get();

  if (snap.empty) {
    const buttons = config.allowBotLogin ? [[Markup.button.callback('Tizimga kirish', 'login_start')]] : [];
    return ctx.reply(
      "Sizning Telegram hisobingiz hali Wissen Edu platformasiga ulanmagan.",
      buttons.length ? Markup.inlineKeyboard(buttons) : undefined
    );
  }

  const userDoc = snap.docs[0];
  const u = userDoc.data() || {};
  const roleLabel =
    u.role === 'admin' ? 'Administrator' : u.role === 'teacher' ? "O'qituvchi" : "O'quvchi";

  return ctx.reply(
    `👤 <b>Sizning profilingiz</b>\n\n` +
      `Ism: <b>${escapeHtml(u.fullName || u.username || "Noma'lum")}</b>\n` +
      `Login: <code>${escapeHtml(u.username || '-')}</code>\n` +
      `Lavozim: <b>${roleLabel}</b>\n` +
      `Chat ID: <code>${ctx.chat.id}</code>`,
    {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([
        [Markup.button.callback('📋 Faol imtihonlar', 'show_exams')],
        [Markup.button.callback('🔌 Hisobdan chiqish', 'logout_bot')],
      ]),
    }
  );
}

if (bot) {
  // Pause gate middleware
  bot.use(async (ctx, next) => {
    const config = await getBotConfig();
    if (config.isPaused) {
      if (ctx.callbackQuery) {
        await ctx.answerCbQuery().catch(() => {});
      }
      return ctx.reply(config.maintenanceMessage || DEFAULT_BOT_CONFIG.maintenanceMessage);
    }
    return next();
  });

  bot.start(async (ctx) => {
    ctx.session = ctx.session || {};
    ctx.session.state = 'idle';
    const config = await getBotConfig();

    const rawPayload = (ctx.payload || '').trim();
    if (rawPayload && adminDb) {
      let testId = rawPayload;
      const isExam = testId.startsWith('exam_');
      testId = testId.replace(/^(special_|test_|exam_|sp_)/, '');

      try {
        if (!isExam) {
          if (!config.allowSpecialTests) {
            return ctx.reply("Hozircha maxsus test havolalari vaqtincha to'xtatilgan.");
          }
          const handled = await sendSpecialTestCard(ctx, testId, config);
          if (handled) return;
        }

        const examDoc = await adminDb.collection('exams').doc(testId).get();
        if (examDoc.exists) {
          if (!config.allowExamAccess) {
            return ctx.reply("Hozircha bot orqali imtihonlarga kirish vaqtincha to'xtatilgan.");
          }
          const examData = examDoc.data() || {};
          const title = examData.title || 'Imtihon';
          const webAppUrl = `${config.domain}/tg-exam?examId=${testId}`;

          await logBotEvent('exam_open', `Imtihon ochildi: ${title}`, 'Telegram Mini App havolasi yuborildi', {
            telegramUserId: ctx.from?.id,
            telegramUsername: ctx.from?.username,
          });

          return ctx.reply(`🎯 <b>${escapeHtml(title)}</b>\n\nImtihonni topshirish uchun quyidagi tugmani bosing:`, {
            parse_mode: 'HTML',
            ...Markup.inlineKeyboard([[Markup.button.webApp('🚀 Imtihonni boshlash', webAppUrl)]]),
          });
        }
      } catch (err) {
        console.error('Bot start payload error:', err);
        await logBotEvent('error', 'Start payload xatosi', String(err), {
          telegramUserId: ctx.from?.id,
        });
      }
    }

    const inlineButtons: any[] = [];
    if (config.allowBotLogin) {
      inlineButtons.push([Markup.button.callback('🔐 Tizimga kirish', 'login_start')]);
    }
    if (config.allowExamAccess) {
      inlineButtons.push([Markup.button.callback('📋 Faol imtihonlar', 'show_exams')]);
    }
    inlineButtons.push([Markup.button.callback('👤 Profilim', 'my_profile')]);

    return ctx.reply(
      config.welcomeMessage || DEFAULT_BOT_CONFIG.welcomeMessage,
      Markup.inlineKeyboard(inlineButtons)
    );
  });

  bot.command('exams', async (ctx) => {
    const config = await getBotConfig();
    return sendActiveExamsList(ctx, config);
  });

  bot.command('profile', async (ctx) => {
    const config = await getBotConfig();
    return sendProfileCard(ctx, config);
  });

  bot.command('help', async (ctx) => {
    return ctx.reply(
      `ℹ️ <b>Wissen Edu Bot bo'yicha yordam</b>\n\n` +
        `1. /start — Botni qayta ishga tushirish va hisobga kirish\n` +
        `2. /exams — Mavjud Milliy sertifikat va SAT imtihonlarini ochish\n` +
        `3. /profile — Ulangan hisobingiz holatini tekshirish\n\n` +
        `Shuningdek, o'qituvchingiz yuborgan test havolasini ochsangiz yoki botga yuborsangiz, test avtomatik ochiladi.`,
      { parse_mode: 'HTML' }
    );
  });

  bot.action('login_start', async (ctx) => {
    await ctx.answerCbQuery().catch(() => {});
    const config = await getBotConfig();
    if (!config.allowBotLogin) {
      return ctx.reply("Bot orqali tizimga kirish administrator tomonidan vaqtincha o'chirilgan.");
    }
    ctx.session = ctx.session || {};
    ctx.session.state = 'awaiting_username';
    return ctx.reply('Foydalanuvchi nomini (login) kiriting:');
  });

  bot.action('show_exams', async (ctx) => {
    await ctx.answerCbQuery().catch(() => {});
    const config = await getBotConfig();
    return sendActiveExamsList(ctx, config);
  });

  bot.action('my_profile', async (ctx) => {
    await ctx.answerCbQuery().catch(() => {});
    const config = await getBotConfig();
    return sendProfileCard(ctx, config);
  });

  bot.action('logout_bot', async (ctx) => {
    await ctx.answerCbQuery().catch(() => {});
    if (!adminDb || !ctx.chat) return;
    const snap = await adminDb
      .collection('users')
      .where('telegramChatId', '==', Number(ctx.chat.id))
      .get();
    if (!snap.empty) {
      await Promise.all(
        snap.docs.map((d) =>
          d.ref.update({
            telegramChatId: null,
            telegramUsername: null,
          })
        )
      );
      await logBotEvent('login', 'Foydalanuvchi botdan chiqdi', `Chat ID: ${ctx.chat.id}`, {
        telegramUserId: ctx.from?.id,
        telegramUsername: ctx.from?.username,
      });
    }
    ctx.session = { state: 'idle' };
    return ctx.reply("Telegram hisobingiz tizimdan uzildi. Qayta ulash uchun /start buyrug'ini bosing.");
  });

  bot.on('text', async (ctx) => {
    ctx.session = ctx.session || {};
    const config = await getBotConfig();
    const text = ctx.message.text.trim();

    const testMatch = text.match(
      /(?:maxsus-test\/|special_|test_|startapp=special_|start=special_|^)([A-Za-z0-9_-]{16,})/i
    );
    if (testMatch && testMatch[1] && (!ctx.session.state || ctx.session.state === 'idle') && adminDb) {
      const extractedId = testMatch[1];
      if (!config.allowSpecialTests) {
        return ctx.reply("Hozircha maxsus test havolalari vaqtincha to'xtatilgan.");
      }
      try {
        const handled = await sendSpecialTestCard(ctx, extractedId, config);
        if (handled) return;
      } catch (e) {
        console.error('Text test fetch error:', e);
      }
    }

    if (ctx.session.state === 'awaiting_username') {
      if (!config.allowBotLogin) {
        ctx.session.state = 'idle';
        return ctx.reply("Bot orqali tizimga kirish vaqtincha o'chirilgan.");
      }
      ctx.session.username = text;
      ctx.session.state = 'awaiting_password';
      return ctx.reply('Parolni kiriting:');
    }

    if (ctx.session.state === 'awaiting_password') {
      if (!config.allowBotLogin) {
        ctx.session.state = 'idle';
        return ctx.reply("Bot orqali tizimga kirish vaqtincha o'chirilgan.");
      }
      ctx.session.password = text;
      const username = ctx.session.username;
      const password = ctx.session.password;
      ctx.session.state = 'idle';

      if (!adminDb) {
        return ctx.reply('Tizimda xatolik yuz berdi (Baza ulanmagan).');
      }

      try {
        const usersSnap = await adminDb
          .collection('users')
          .where('username', '==', username)
          .where('password', '==', password)
          .get();

        const emailQuery = await adminDb
          .collection('users')
          .where('email', '==', `${username}@wissen.internal`)
          .where('password', '==', password)
          .get();

        const validDoc = !usersSnap.empty
          ? usersSnap.docs[0]
          : !emailQuery.empty
          ? emailQuery.docs[0]
          : null;

        if (validDoc) {
          const tgUsername = ctx.from?.username ? `@${ctx.from.username}` : null;
          await adminDb.collection('users').doc(validDoc.id).update({
            telegramChatId: ctx.chat.id,
            telegramUsername: tgUsername,
            telegramLinkedAt: new Date().toISOString(),
          });

          const uData = validDoc.data();
          ctx.session.userId = validDoc.id;

          await logBotEvent(
            'login',
            `Hisob ulandi: ${uData.fullName || uData.username}`,
            `Chat ID: ${ctx.chat.id}${tgUsername ? ` (${tgUsername})` : ''}`,
            { telegramUserId: ctx.from?.id, telegramUsername: ctx.from?.username }
          );

          return ctx.reply(
            `Muvaffaqiyatli kirdingiz, ${uData.fullName || uData.username}!\n\nImtihonlarni ko'rish uchun quyidagi tugmadan foydalaning.`,
            Markup.inlineKeyboard([
              [Markup.button.callback('📋 Faol imtihonlar', 'show_exams')],
              [Markup.button.callback('👤 Profilim', 'my_profile')],
            ])
          );
        }

        return ctx.reply(
          "Foydalanuvchi nomi yoki parol noto'g'ri. Qaytadan /start bosib urinib ko'ring."
        );
      } catch (error) {
        console.error(error);
        await logBotEvent('error', 'Bot login xatosi', String(error), {
          telegramUserId: ctx.from?.id,
        });
        return ctx.reply("Xatolik yuz berdi. Iltimos qaytadan urinib ko'ring.");
      }
    }

    if (ctx.session.userId) {
      return ctx.reply(
        'Asosiy menyu:',
        Markup.inlineKeyboard([
          [Markup.button.callback('📋 Faol imtihonlar', 'show_exams')],
          [Markup.button.callback('👤 Profilim', 'my_profile')],
        ])
      );
    }

    return ctx.reply("Iltimos, tizimga kirish uchun /start ni bosing.");
  });
}

// Launch bot internally when imported
let retries = 5;
const startBot = async () => {
  if (!bot) {
    console.warn('No BOT_TOKEN provided, skipping telegram bot setup');
    return;
  }
  await getBotConfig(true);
  while (retries > 0) {
    try {
      await bot.launch();
      console.log('Telegram Bot started!');
      return;
    } catch (err: any) {
      if (err?.response?.error_code === 409) {
        console.warn(`Bot launch 409 conflict. Retrying in 2s... (${retries} retries left)`);
        retries--;
        await new Promise((res) => setTimeout(res, 2000));
      } else {
        console.error('Bot launch failed:', err);
        return;
      }
    }
  }
};
startBot();

process.once('SIGINT', () => bot && bot.stop('SIGINT'));
process.once('SIGTERM', () => bot && bot.stop('SIGTERM'));
