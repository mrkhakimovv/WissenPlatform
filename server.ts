import {
  bot,
  getBotConfig,
  updateBotConfig,
  logBotEvent,
  getMemoryLogs,
  clearMemoryAndDbLogs,
  syncBotCommandsToTelegram,
} from "./src/server/bot";
import express from "express";
import fs from "fs";
import path from "path";
import cors from "cors";
import { createServer as createViteServer } from "vite";
import rateLimit from "express-rate-limit";
import { initializeApp as initializeVerifierApp, getApps as getAdminApps } from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";
import { analyzeTeacherExamples, evaluateHomework } from "./src/server/evaluator";
import { adminAuth, adminDb, adminMessaging, FieldValue } from "./src/server/notifications";
import { computeRaschWithReference } from "./src/lib/rasch";
import { itemDifficultiesFromMatrix, generateSyntheticMatrix, seedFromString } from "./src/lib/synthetic";

function getTokenVerifierAuth() {
  if (adminAuth) return adminAuth;
  try {
    const existing = getAdminApps().find((a) => a.name === "token-verifier");
    if (existing) return getAdminAuth(existing);
    let projectId = process.env.VITE_FIREBASE_PROJECT_ID || "";
    const cfgPath = path.join(process.cwd(), "firebase-applet-config.json");
    if (!projectId && fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
      projectId = parsed.projectId || "";
    }
    if (!projectId) return null;
    const app = initializeVerifierApp({ projectId }, "token-verifier");
    return getAdminAuth(app);
  } catch {
    return null;
  }
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function escapeTelegramHtml(text: string): string {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Render (va boshqa hostinglar) ilovani reverse-proxy orqasida ishlatadi.
  // Proxy 'X-Forwarded-For' sarlavhasini qo'yadi. 'trust proxy' yoqilmasa,
  // express-rate-limit ERR_ERL_UNEXPECTED_X_FORWARDED_FOR xatosini beradi.
  // 1 = bitta proxy hopga ishonamiz (Render uchun to'g'ri).
  app.set('trust proxy', 1);

  app.use(cors());
  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10, // Limit each IP to 10 requests per `window`
    message: { error: "Juda ko'p so'rov yuborildi. Iltimos 15 daqiqadan keyin qayta urinib ko'ring." },
    standardHeaders: true,
    legacyHeaders: false,
  });

  // Xabarnoma yuborish uchun alohida (kengroq) limit.
  // AI endpointlari qimmat, shuning uchun ular 10 ta bilan cheklangan.
  // Ammo admin yangilik/test qo'shganda har safar avtomatik xabarnoma yuboriladi —
  // 10 ta limit tez tugab, xabarnomalar jimgina yuborilmay qolardi.
  const notifLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 daqiqa
    max: 100, // har IP uchun 15 daqiqada 100 ta xabarnoma so'rovi
    message: { error: "Juda ko'p xabarnoma so'rovi. Iltimos birozdan keyin qayta urinib ko'ring." },
    standardHeaders: true,
    legacyHeaders: false,
  });

  // API Routes
  app.post("/api/analyze-teacher-examples", apiLimiter, async (req, res) => {
    try {
      const { images } = req.body;
      if (!images || !Array.isArray(images) || images.length === 0) {
        return res.status(400).json({ error: "Rasmlar taqdim etilmadi." });
      }

      const result = await analyzeTeacherExamples(images);
      res.json(result);
    } catch (error: any) {
      console.error("Tahlil xatosi:", error);
      const status = error.message.includes('API kalit') ? 401 : 500;
      res.status(status).json({ error: error.message || "Tahlil jarayonida xatolik yuz berdi" });
    }
  });

  app.post("/api/vazifa-baholash", apiLimiter, async (req, res) => {
    try {
      const { images, taskReference } = req.body;
      if (!images || !Array.isArray(images) || images.length === 0) {
        return res.status(400).json({ error: "Rasmlar taqdim etilmadi." });
      }

      const result = await evaluateHomework(images, taskReference);
      res.json(result);
    } catch (error: any) {
      console.error("Baholash xatosi:", error);
      const status = error.message.includes('API kalit') ? 401 : 500;
      res.status(status).json({ error: error.message || "Baholash jarayonida xatolik yuz berdi" });
    }
  });


  // TASHXIS (debug) — bazada nechta FCM token borligini ko'rsatadi.
  // Brauzerда https://<sayt>/api/notification-debug ni ochib tekshiring.
  // Faqat sonlarni qaytaradi (shaxsiy ma'lumot yo'q). Sinovdan keyin o'chirsa bo'ladi.
  
  app.post("/api/tg-auth", async (req, res) => {
    try {
      const { tgUserId } = req.body;
      if (!tgUserId) return res.status(400).json({ error: "Missing tgUserId" });
      
      if (!adminDb || !adminAuth) {
        return res.status(500).json({ error: "Firebase admin not initialized" });
      }

      const usersSnap = await adminDb.collection('users').where('telegramChatId', '==', Number(tgUserId)).get();
      if (usersSnap.empty) {
        return res.status(404).json({ error: "User not found for this Telegram ID" });
      }

      const uid = usersSnap.docs[0].id;
      const customToken = await adminAuth.createCustomToken(uid);
      res.json({ token: customToken });
    } catch (error) {
      console.error("TG Auth Error:", error);
      res.status(500).json({ error: "Internal error" });
    }
  });


  app.post("/api/tg-result", async (req, res) => {
    try {
      const { studentId, examId, score, total } = req.body;
      if (!studentId || !examId) return res.status(400).json({ error: "Missing data" });

      const botConfig = await getBotConfig();
      if (!botConfig.autoSendExamResults || botConfig.isPaused) {
        return res.json({ success: true, skipped: true });
      }
      if (!adminDb) return res.status(500).json({ error: "Database not initialized" });

      const userDoc = await adminDb.collection('users').doc(studentId).get();
      if (!userDoc.exists) return res.status(404).json({ error: "User not found" });

      const examDoc = await adminDb.collection('exams').doc(examId).get();
      const examTitle = examDoc.exists ? examDoc.data()?.title || "Imtihon" : "Imtihon";

      const tgChatId = userDoc.data()?.telegramChatId;
      if (tgChatId && bot) {
        await bot.telegram
          .sendMessage(
            tgChatId,
            `Tugallandi! ✅\n\nSiz "${examTitle}" imtihonini muvaffaqiyatli topshirdingiz.\nNatija: ${score} / ${total} ta to'g'ri.\n\nImtihon to'liq yakunlangach (barcha topshirib bo'lgach), Rasch modeli asosida hisoblangan yakuniy balingiz e'lon qilinadi.`
          )
          .catch((e: any) => console.error("TG send error:", e));

        await logBotEvent(
          'result_sent',
          `Imtihon natijasi yuborildi: ${userDoc.data()?.fullName || studentId}`,
          `"${examTitle}" (${score}/${total})`,
          { telegramUserId: tgChatId }
        );
      }

      res.json({ success: true });
    } catch (error) {
      console.error("TG Result Error:", error);
      res.status(500).json({ error: "Internal error" });
    }
  });


  app.post("/api/tg-finalize", async (req, res) => {
    try {
      const { examId } = req.body;
      if (!examId) return res.status(400).json({ error: "Missing examId" });
      if (!adminDb) return res.status(500).json({ error: "Database not initialized" });

      const botConfig = await getBotConfig();
      if (!botConfig.autoSendExamResults || botConfig.isPaused) {
        return res.json({ success: true, skipped: true, sent: 0 });
      }

      const examDoc = await adminDb.collection('exams').doc(examId).get();
      if (!examDoc.exists) return res.status(404).json({ error: "Exam not found" });

      const examData = examDoc.data() || {};
      const examTitle = examData.title || "Imtihon";
      const raschReport = examData.raschReport;

      if (!raschReport || !raschReport.results) {
        return res.status(400).json({ error: "No Rasch report available" });
      }

      const results = raschReport.results.filter((r: any) => !r.synthetic);
      let sentCount = 0;

      if (bot) {
        for (const r of results) {
          const userDoc = await adminDb.collection('users').doc(r.studentId).get();
          if (userDoc.exists) {
            const tgChatId = userDoc.data()?.telegramChatId;
            if (tgChatId) {
              const msg = `Natijalar e'lon qilindi! 📊\n\n"${examTitle}" imtihoni yakunlandi.\n\nSizning natijangiz:\nTo'g'ri javoblar: ${r.correct} ta\nTo'plagan balingiz: ${r.ball} ball\nDaraja: ${r.grade}\nO'rningiz: ${r.rank}-o'rin (Top ${100 - (r.percentile || 0)}%)\n\nTabriklaymiz!`;
              try {
                await bot.telegram.sendMessage(tgChatId, msg);
                sentCount++;
              } catch (e) {
                console.error("TG Finalize send error:", e);
              }
            }
          }
        }
        await logBotEvent(
          'result_sent',
          `Rasch yakuniy hisobotlari yuborildi: ${examTitle}`,
          `${sentCount} ta o'quvchiga Telegramdan yuborildi`
        );
      }

      res.json({ success: true, sent: sentCount });
    } catch (error) {
      console.error("TG Finalize Error:", error);
      res.status(500).json({ error: "Internal error" });
    }
  });

  // Special Test API Endpoints
  app.get("/api/special-test-full/:id", async (req, res) => {
    try {
      if (!adminDb) return res.status(500).json({ error: "Database not available" });
      const { id } = req.params;
      const snap = await adminDb.collection("tests").doc(id).get();
      if (!snap.exists) return res.status(404).json({ error: "Test topilmadi" });
      res.json({ id: snap.id, ...snap.data() });
    } catch (err: any) {
      console.error("Special test fetch error:", err);
      res.status(500).json({ error: "Testni yuklashda xatolik" });
    }
  });

  app.post("/api/special-test-toggle-status/:id", async (req, res) => {
    try {
      if (!adminDb) return res.status(500).json({ error: "Database not available" });
      const { id } = req.params;
      const testRef = adminDb.collection("tests").doc(id);
      const snap = await testRef.get();
      if (!snap.exists) return res.status(404).json({ error: "Test topilmadi" });

      const current = snap.data() || {};
      let isEnded = req.body.isEnded;
      if (typeof isEnded !== 'boolean') {
        const isCurrentlyEnded = Boolean(current.isEnded || current.isClosed || current.status === 'completed');
        isEnded = !isCurrentlyEnded;
      }

      const updateData = {
        isEnded,
        isClosed: isEnded,
        status: isEnded ? 'completed' : 'active',
        endedAt: isEnded ? new Date().toISOString() : null
      };

      await testRef.update(updateData);
      res.json({ success: true, isEnded, ...updateData });
    } catch (err: any) {
      console.error("Special test toggle status error:", err);
      res.status(500).json({ error: err.message || "Xatolik" });
    }
  });

  app.post("/api/submit-special-test", async (req, res) => {
    try {
      if (!adminDb) return res.status(500).json({ error: "Database not available" });
      const payload = req.body;
      if (!payload || !payload.testId || !payload.studentName) {
        return res.status(400).json({ error: "Noto'g'ri ma'lumotlar" });
      }

      // Agar test yakunlangan bo'lsa, yangi javob qabul qilmaymiz
      const testSnap = await adminDb.collection("tests").doc(payload.testId).get();
      if (testSnap.exists) {
        const tData = testSnap.data() || {};
        if (tData.isEnded || tData.isClosed || tData.status === 'completed') {
          return res.status(403).json({ error: "Ushbu test yakunlangan! Yangi natijalar qabul qilinmaydi." });
        }
      }

      const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || '';
      const userAgent = req.headers['user-agent'] || '';
      const tgChatId = payload.telegramUserId || payload.tgChatId;
      const platform = payload.platform || (tgChatId ? 'tg_bot' : 'web');

      let tgAccountName = payload.tgAccountName || '';
      let tgUsername = payload.tgUsername || null;
      let tgUser = payload.tgUser || null;

      // Agar Telegram ID bo'lsa va username/akkaunt nomi to'liq bo'lmasa, bot orqali Telegram profilini aniqlaymiz
      if (tgChatId && (!tgAccountName || !tgUsername) && bot) {
        try {
          const chat: any = await bot.telegram.getChat(tgChatId).catch(() => null);
          if (chat) {
            tgAccountName = [chat.first_name, chat.last_name].filter(Boolean).join(' ') || chat.username || tgAccountName;
            tgUsername = chat.username ? `@${chat.username}` : tgUsername;
            tgUser = {
              id: tgChatId,
              first_name: chat.first_name || '',
              last_name: chat.last_name || '',
              username: chat.username || ''
            };
          }
        } catch (e) {
          console.warn("Could not lookup Telegram chat:", e);
        }
      }

      const docData = {
        ...payload,
        platform,
        ip: clientIp,
        userAgent,
        telegramUserId: tgChatId ? String(tgChatId) : null,
        tgChatId: tgChatId ? String(tgChatId) : null,
        tgAccountName: tgAccountName || null,
        tgUsername: tgUsername || null,
        tgUser: tgUser || null,
        createdAt: FieldValue.serverTimestamp()
      };

      const docRef = await adminDb.collection("special_test_results").add(docData);

      // Telegram orqali topshirgan bo'lsa, o'quvchiga natijasini xabar qilib yuboramiz
      const botConfig = await getBotConfig();
      if (tgChatId && bot && botConfig.autoSendSpecialResults && !botConfig.isPaused) {
        try {
          const ball = payload.ball ?? 0;
          const grade = payload.grade ?? 'NC';
          const score = payload.score ?? 0;
          const total = payload.total ?? 55;
          const testTitle = payload.testTitle || "Maxsus Test";
          bot.telegram.sendMessage(
            tgChatId,
            `🎉 <b>${escapeTelegramHtml(payload.studentName)}</b>, siz <b>"${escapeTelegramHtml(testTitle)}"</b> testini muvaffaqiyatli topshirdingiz!\n\n` +
            `📊 <b>Natijangiz:</b>\n` +
            `✅ To'g'ri javoblar: <b>${score} / ${total} ta</b>\n` +
            `📈 Rasch balli: <b>${ball} ball</b>\n` +
            `🎖 Daraja: <b>${escapeTelegramHtml(String(grade))}</b>\n\n` +
            `Wissen Edu orqali bilimingizni yuksaltirishda davom eting!`,
            { parse_mode: 'HTML' }
          ).catch((e: any) => console.error("TG Special Test student send error:", e));

          await logBotEvent(
            'result_sent',
            `Maxsus test natijasi yuborildi: ${payload.studentName}`,
            `"${testTitle}" · ${ball} ball (${grade})`,
            { telegramUserId: tgChatId, telegramUsername: tgUsername || undefined }
          );
        } catch (tgErr) {
          console.warn("TG special test notify failed:", tgErr);
        }
      }

      res.json({ success: true, id: docRef.id });
    } catch (err: any) {
      console.error("Special test submit error:", err);
      res.status(500).json({ error: "Natijani saqlashda xatolik" });
    }
  });

  app.get("/api/special-test-results/:testId", async (req, res) => {
    try {
      if (!adminDb) return res.status(500).json({ error: "Database not available" });
      const { testId } = req.params;
      const snap = await adminDb.collection("special_test_results")
        .where("testId", "==", testId)
        .get();
      const results: any[] = [];
      snap.forEach(doc => {
        results.push({ id: doc.id, ...doc.data() });
      });
      results.sort((a, b) => (b.ball ?? 0) - (a.ball ?? 0));
      res.json({ results });
    } catch (err: any) {
      console.error("Special test results fetch error:", err);
      res.status(500).json({ error: "Natijalarni yuklashda xatolik" });
    }
  });

  app.delete("/api/special-test-results/:id", async (req, res) => {
    try {
      if (!adminDb) return res.status(500).json({ error: "Database not available" });
      const { id } = req.params;
      await adminDb.collection("special_test_results").doc(id).delete();
      res.json({ success: true });
    } catch (err: any) {
      console.error("Special test result delete error:", err);
      res.status(500).json({ error: "O'chirishda xatolik" });
    }
  });

  app.post("/api/recalculate-special-test/:testId", async (req, res) => {
    try {
      if (!adminDb) return res.status(500).json({ error: "Database not available" });
      const { testId } = req.params;
      const snap = await adminDb.collection("special_test_results")
        .where("testId", "==", testId)
        .get();

      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      const totalItems = docs.length > 0 && Array.isArray((docs[0] as any).items) ? (docs[0] as any).items.length : 55;

      const matrix = docs
        .filter((d: any) => Array.isArray(d.items) && d.items.length === totalItems)
        .map((d: any) => ({
          studentId: d.id,
          studentName: d.studentName || "O'quvchi",
          items: d.items
        }));

      if (matrix.length > 0) {
        const difficulties = itemDifficultiesFromMatrix(matrix);
        const synthetic = generateSyntheticMatrix(difficulties, {
          count: 10000,
          seed: seedFromString(testId)
        });

        const report = computeRaschWithReference(matrix, synthetic);
        const batch = adminDb.batch();
        for (const r of report.results) {
          const ref = adminDb.collection("special_test_results").doc(r.studentId);
          batch.update(ref, {
            ball: r.ball,
            grade: r.grade,
            theta: r.theta,
            score: r.correct,
            rank: r.rank || 0,
            percentile: r.percentile || 0
          });
        }
        await batch.commit();
      }

      // Return updated results
      const updatedSnap = await adminDb.collection("special_test_results")
        .where("testId", "==", testId)
        .get();
      const results: any[] = [];
      updatedSnap.forEach(doc => {
        results.push({ id: doc.id, ...doc.data() });
      });
      results.sort((a, b) => (b.ball ?? 0) - (a.ball ?? 0));
      res.json({ success: true, results });
    } catch (err: any) {
      console.error("Special test recalculate error:", err);
      res.status(500).json({ error: "Rasch hisoblashda xatolik: " + err.message });
    }
  });

app.get("/api/notification-debug", async (_req, res) => {
    try {
      if (!adminDb) {
        return res.status(500).json({ error: "Firebase admin not initialized", databaseId: process.env.FIREBASE_DATABASE_ID || process.env.VITE_FIREBASE_DATABASE_ID || '(default)' });
      }
      const usersSnap = await adminDb.collection('users').get();
      let totalUsers = 0, students = 0, studentsWithTokens = 0, totalTokens = 0;
      const roleCounts: Record<string, number> = {};
      usersSnap.forEach(doc => {
        totalUsers++;
        const data = doc.data();
        const role = data.role || 'unknown';
        roleCounts[role] = (roleCounts[role] || 0) + 1;
        if (role === 'student') students++;
        const toks = Array.isArray(data.fcmTokens) ? data.fcmTokens.filter(Boolean) : [];
        if (toks.length > 0) {
          if (role === 'student') studentsWithTokens++;
          totalTokens += toks.length;
        }
      });
      res.json({
        databaseId: process.env.FIREBASE_DATABASE_ID || process.env.VITE_FIREBASE_DATABASE_ID || '(default)',
        totalUsers,
        students,
        studentsWithTokens,
        totalTokens,
        roleCounts,
        hint: studentsWithTokens === 0
          ? "Hech bir talabada token yo'q. Talabalar ilovaga kirib bildirishnomani yoqishi kerak."
          : "Tokenlar bor — xabarnoma yuborilishi kerak."
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message, code: error.code });
    }
  });

  
  app.post("/api/update-student", apiLimiter, async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: "Auth required" });
      }
      const token = authHeader.split('Bearer ')[1];
      if (!adminAuth || !adminDb) {
        return res.status(500).json({ error: "Firebase admin not initialized" });
      }
      const decoded = await adminAuth.verifyIdToken(token);
      const adminDoc = await adminDb.collection('users').doc(decoded.uid).get();
      if (!adminDoc.exists || (adminDoc.data()?.role !== 'admin' && adminDoc.data()?.role !== 'teacher')) {
         return res.status(403).json({ error: "Faqat admin o'zgartira oladi" });
      }

      const { uid, fullName, username, password, groupId, monthlyFee, joinedDate } = req.body;
      
      const updateAuthPayload: Record<string, any> = {};
      if (username) updateAuthPayload.email = `${username}@wissen.internal`;
      if (password) updateAuthPayload.password = password;

      if (Object.keys(updateAuthPayload).length > 0) {
        await adminAuth.updateUser(uid, updateAuthPayload);
      }

      const updateDbPayload: Record<string, any> = {};
      if (fullName !== undefined) updateDbPayload.fullName = fullName;
      if (username !== undefined) updateDbPayload.username = username;
      if (password !== undefined) updateDbPayload.password = password;
      if (groupId !== undefined) {
        updateDbPayload.groupId = groupId;
        updateDbPayload.uGroups = groupId ? [groupId] : [];
        updateDbPayload.groups = groupId ? [groupId] : [];
      }
      if (monthlyFee !== undefined) updateDbPayload.monthlyFee = Number(monthlyFee);
      if (joinedDate !== undefined) updateDbPayload.joinedDate = joinedDate;

      await adminDb.collection('users').doc(uid).update(updateDbPayload);

      res.json({ success: true });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/send-notification", notifLimiter, async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: "Auth required" });
      }

      const token = authHeader.split('Bearer ')[1];
      if (!adminAuth || !adminDb || !adminMessaging) {
        return res.status(500).json({ error: "Firebase admin not initialized" });
      }

      const decoded = await adminAuth.verifyIdToken(token);
      const userDoc = await adminDb.collection('users').doc(decoded.uid).get();
      
      if (!userDoc.exists || (userDoc.data()?.role !== 'admin' && userDoc.data()?.role !== 'teacher')) {
        return res.status(403).json({ error: "Faqat admin yoki o'qituvchi yubora oladi" });
      }

      const { title, body, link, target, targetId } = req.body;
      
      // Save to Firestore notifications collection
      const newNotif = {
        title,
        body,
        link: link || null,
        target,
        targetId: targetId || null,
        createdBy: decoded.uid,
        createdAt: new Date().toISOString(),
        readBy: []
      };
      
      const notifRef = await adminDb.collection('notifications').add(newNotif);

      // Qabul qiluvchilarni yig'amiz (target bo'yicha), takrorlanmasligi uchun Map ishlatamiz
      const userDocsMap = new Map<string, any>();

      if (target === 'user' && targetId) {
        // Bitta foydalanuvchi — to'g'ridan-to'g'ri hujjatni olamiz
        const singleDoc = await adminDb.collection('users').doc(targetId).get();
        if (singleDoc.exists) userDocsMap.set(singleDoc.id, singleDoc.data());
      } else if (target === 'group' && targetId) {
        // MUHIM: talaba guruhi 'groups' (massiv) YOKI 'groupId' (bitta qiymat) da
        // saqlanishi mumkin (oddiy qo'shish formasi faqat 'groupId' ni yozadi).
        // Faqat 'groups array-contains' bilan qidirsak — 'groupId' li talabalar
        // xabarnomani umuman olmaydi. Shuning uchun ikkala maydonni ham tekshiramiz.
        const [byArray, bySingle] = await Promise.all([
          adminDb.collection('users').where('groups', 'array-contains', targetId).get(),
          adminDb.collection('users').where('groupId', '==', targetId).get(),
        ]);
        byArray.forEach(d => userDocsMap.set(d.id, d.data()));
        bySingle.forEach(d => userDocsMap.set(d.id, d.data()));
      } else {
        // 'all' — barcha talabalar
        const usersSnap = await adminDb.collection('users').where('role', '==', 'student').get();
        usersSnap.forEach(d => userDocsMap.set(d.id, d.data()));
      }

      // Tokenlarni yig'amiz (takrorlanmas)
      const tokenSet = new Set<string>();
      userDocsMap.forEach(data => {
        if (data?.fcmTokens && Array.isArray(data.fcmTokens)) {
          data.fcmTokens.forEach((t: string) => { if (t) tokenSet.add(t); });
        }
      });
      const tokens: string[] = Array.from(tokenSet);

      if (tokens.length === 0) {
        return res.json({ success: true, message: "Tokenlar topilmadi, faqat bazaga saqlandi", id: notifRef.id, sent: 0, failed: 0 });
      }

      // Data-only xabar: 'notification' kaliti bo'lsa, orqa fonda brauzer uni
      // avtomatik ko'rsatadi VA service worker ham ko'rsatadi = 2 ta dublikat.
      // Buni oldini olish uchun faqat 'data' yuboramiz; ko'rsatishni SW bajaradi.
      // (FCM 'data' qiymatlari faqat string bo'lishi kerak.)
      const dataPayload = {
        title: String(title || ''),
        body: String(body || ''),
        link: String(link || '/'),
        notifId: notifRef.id,
      };

      // sendEachForMulticast bir chaqiruvda maksimal 500 ta token qabul qiladi.
      // Talabalar ko'p bo'lsa 500 dan oshib xatolik bermasligi uchun bo'laklaymiz.
      let successCount = 0;
      let failureCount = 0;
      const failedTokens: string[] = [];

      for (let i = 0; i < tokens.length; i += 500) {
        const batch = tokens.slice(i, i + 500);
        const response = await adminMessaging.sendEachForMulticast({
          tokens: batch,
          data: dataPayload,
          webpush: {
            fcmOptions: { link: link || '/' }
          }
        });
        successCount += response.successCount;
        failureCount += response.failureCount;
        response.responses.forEach((resp, idx) => {
          if (!resp.success) failedTokens.push(batch[idx]);
        });
      }

      // Yaroqsiz (eskirgan) tokenlarni bazadan tozalaymiz
      for (const fToken of failedTokens) {
        const snapshot = await adminDb.collection('users').where('fcmTokens', 'array-contains', fToken).get();
        snapshot.forEach(doc => {
          doc.ref.update({ fcmTokens: FieldValue.arrayRemove(fToken) });
        });
      }

      res.json({ success: true, sent: successCount, failed: failureCount, id: notifRef.id });
    } catch (error: any) {
      console.error("Xabarnoma xatosi:", error);
      res.status(500).json({ error: error.message || "Xabarnoma yuborishda xatolik yuz berdi" });
    }
  });

  // --- Admin Telegram Bot Management Endpoints ---
  const verifyBotAdmin = async (req: express.Request, res: express.Response): Promise<{ uid: string; fullName?: string } | null> => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        res.status(401).json({ error: "Autentifikatsiya talab qilinadi" });
        return null;
      }

      const token = authHeader.split("Bearer ")[1];
      const verifier = getTokenVerifierAuth();
      if (!verifier) {
        res.status(500).json({ error: "Server auth tekshiruvchisi sozlanmagan" });
        return null;
      }

      const decoded = await verifier.verifyIdToken(token);
      if (!decoded?.uid) {
        res.status(401).json({ error: "Yaroqsiz token" });
        return null;
      }

      if (adminDb) {
        const userDoc = await adminDb.collection("users").doc(decoded.uid).get();
        if (!userDoc.exists || userDoc.data()?.role !== "admin") {
          res.status(403).json({ error: "Faqat administrator ruxsatiga ega" });
          return null;
        }
        return { uid: decoded.uid, fullName: userDoc.data()?.fullName };
      }

      // Fallback role verification via Firestore REST API when FIREBASE_SERVICE_ACCOUNT is not configured
      let projectId = process.env.VITE_FIREBASE_PROJECT_ID || "";
      const cfgPath = path.join(process.cwd(), "firebase-applet-config.json");
      let databaseId = process.env.FIREBASE_DATABASE_ID || process.env.VITE_FIREBASE_DATABASE_ID || "(default)";
      if (fs.existsSync(cfgPath)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
          if (!projectId && parsed.projectId) projectId = parsed.projectId;
          if (parsed.databaseId) databaseId = parsed.databaseId;
        } catch {}
      }

      if (!projectId) {
        res.status(403).json({ error: "Admin huquqini tekshirib bo'lmadi" });
        return null;
      }

      const restUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/users/${encodeURIComponent(decoded.uid)}`;
      const restResp = await fetch(restUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!restResp.ok) {
        res.status(403).json({ error: "Foydalanuvchi rolini tasdiqlab bo'lmadi" });
        return null;
      }

      const restData: any = await restResp.json();
      const role = restData?.fields?.role?.stringValue;
      const fullName = restData?.fields?.fullName?.stringValue;
      if (role !== "admin") {
        res.status(403).json({ error: "Faqat administrator ruxsatiga ega" });
        return null;
      }

      return { uid: decoded.uid, fullName };
    } catch (err: any) {
      console.error("verifyBotAdmin error:", err);
      res.status(401).json({ error: "Token muddati tugagan yoki noto'g'ri" });
      return null;
    }
  };

  app.get("/api/tg-bot/status", async (req, res) => {
    const admin = await verifyBotAdmin(req, res);
    if (!admin) return;

    try {
      const config = await getBotConfig(true);
      const tokenConfigured = Boolean(process.env.BOT_TOKEN);
      const adminSdkConfigured = Boolean(adminDb && adminAuth);
      let botProfile: any = null;
      let webhookUrl = "";
      let pendingUpdates = 0;

      if (bot) {
        try {
          const me = await Promise.race([
            bot.telegram.getMe(),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
          ]);
          if (me) {
            botProfile = {
              id: me.id,
              username: me.username,
              first_name: me.first_name,
              can_join_groups: me.can_join_groups,
              can_read_all_group_messages: me.can_read_all_group_messages,
              supports_inline_queries: me.supports_inline_queries,
            };
          }
          const wh = await Promise.race([
            bot.telegram.getWebhookInfo().catch(() => null),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
          ]);
          if (wh) {
            webhookUrl = wh.url || "";
            pendingUpdates = wh.pending_update_count || 0;
          }
        } catch (err) {
          console.warn("Telegram getMe/getWebhookInfo failed:", err);
        }
      }

      res.json({
        tokenConfigured,
        adminSdkConfigured,
        isConnected: Boolean(botProfile),
        botProfile,
        webhookUrl,
        pendingUpdates,
        config,
        recentMemoryLogs: getMemoryLogs(),
      });
    } catch (error: any) {
      console.error("TG Bot status error:", error);
      res.status(500).json({ error: error.message || "Bot holatini olishda xatolik" });
    }
  });

  app.post("/api/tg-bot/config", async (req, res) => {
    const admin = await verifyBotAdmin(req, res);
    if (!admin) return;

    try {
      const body = req.body || {};
      const nextPatch: Record<string, any> = {};

      if (typeof body.isPaused === "boolean") nextPatch.isPaused = body.isPaused;
      if (typeof body.allowBotLogin === "boolean") nextPatch.allowBotLogin = body.allowBotLogin;
      if (typeof body.allowSpecialTests === "boolean") nextPatch.allowSpecialTests = body.allowSpecialTests;
      if (typeof body.allowExamAccess === "boolean") nextPatch.allowExamAccess = body.allowExamAccess;
      if (typeof body.autoSendSpecialResults === "boolean") nextPatch.autoSendSpecialResults = body.autoSendSpecialResults;
      if (typeof body.autoSendExamResults === "boolean") nextPatch.autoSendExamResults = body.autoSendExamResults;
      if (typeof body.notifyOnPaymentDeadline === "boolean") nextPatch.notifyOnPaymentDeadline = body.notifyOnPaymentDeadline;

      if (typeof body.botUsername === "string" && body.botUsername.trim()) {
        nextPatch.botUsername = body.botUsername.trim().replace(/^@+/, "").replace(/[^A-Za-z0-9_]/g, "");
      }
      if (typeof body.domain === "string" && body.domain.trim()) {
        const cleanedDomain = body.domain.trim().replace(/\/+$/, "");
        if (!isSafeHttpUrl(cleanedDomain)) {
          return res.status(400).json({ error: "Noto'g'ri Mini App domen manzili (https://... bo'lishi kerak)" });
        }
        nextPatch.domain = cleanedDomain;
      }
      if (typeof body.welcomeMessage === "string") {
        nextPatch.welcomeMessage = body.welcomeMessage.trim().slice(0, 2000);
      }
      if (typeof body.maintenanceMessage === "string") {
        nextPatch.maintenanceMessage = body.maintenanceMessage.trim().slice(0, 1000);
      }

      const updated = await updateBotConfig(nextPatch);
      await logBotEvent(
        "config",
        "Bot sozlamalari yangilandi",
        `Holat: ${updated.isPaused ? "To'xtatilgan" : "Faol"} · Domen: ${updated.domain}`,
        { telegramUsername: admin.fullName || "Admin" }
      );

      res.json({ success: true, config: updated });
    } catch (error: any) {
      console.error("TG Bot config update error:", error);
      res.status(500).json({ error: error.message || "Sozlamalarni saqlashda xatolik" });
    }
  });

  app.post("/api/tg-bot/sync-commands", async (req, res) => {
    const admin = await verifyBotAdmin(req, res);
    if (!admin) return;

    try {
      const result = await syncBotCommandsToTelegram();
      if (!result.synced) {
        return res.status(400).json({ error: result.reason || "Buyruqlarni sinxronlab bo'lmadi" });
      }
      res.json({ success: true });
    } catch (error: any) {
      console.error("TG sync commands error:", error);
      res.status(500).json({ error: error.message || "Buyruqlarni sinxronlashda xatolik" });
    }
  });

  app.post("/api/tg-bot/broadcast", notifLimiter, async (req, res) => {
    const admin = await verifyBotAdmin(req, res);
    if (!admin) return;

    try {
      const { message, target = "all", targetId = null, buttonText = "", buttonUrl = "", useWebApp = false, recipientChatIds = [] } = req.body || {};
      const cleanMessage = typeof message === "string" ? message.trim() : "";

      if (!cleanMessage || cleanMessage.length > 4000) {
        return res.status(400).json({ error: "Xabar matni bo'sh yoki 4000 belgidan oshmasligi kerak" });
      }

      const cleanBtnText = typeof buttonText === "string" ? buttonText.trim().slice(0, 64) : "";
      const cleanBtnUrl = typeof buttonUrl === "string" ? buttonUrl.trim() : "";
      if (cleanBtnUrl && !isSafeHttpUrl(cleanBtnUrl)) {
        return res.status(400).json({ error: "Tugma havolasi yaroqli https:// URL bo'lishi kerak" });
      }

      if (!bot) {
        return res.status(400).json({ error: "BOT_TOKEN serverda sozlanmagan. Xabar yuborish uchun BOT_TOKEN muhit o'zgaruvchisini kiriting." });
      }

      const chatIdSet = new Set<string>();

      if (adminDb) {
        if (target === "user" && targetId) {
          const uDoc = await adminDb.collection("users").doc(String(targetId)).get();
          const cid = uDoc.data()?.telegramChatId;
          if (cid) chatIdSet.add(String(cid));
        } else if (target === "group" && targetId) {
          const [byArray, bySingle] = await Promise.all([
            adminDb.collection("users").where("groups", "array-contains", String(targetId)).get(),
            adminDb.collection("users").where("groupId", "==", String(targetId)).get(),
          ]);
          byArray.forEach((d) => {
            const cid = d.data()?.telegramChatId;
            if (cid) chatIdSet.add(String(cid));
          });
          bySingle.forEach((d) => {
            const cid = d.data()?.telegramChatId;
            if (cid) chatIdSet.add(String(cid));
          });
        } else if (target === "special_test" && targetId) {
          const resSnap = await adminDb.collection("special_test_results").where("testId", "==", String(targetId)).get();
          resSnap.forEach((d) => {
            const cid = d.data()?.telegramUserId || d.data()?.tgChatId;
            if (cid) chatIdSet.add(String(cid));
          });
        } else {
          const allUsers = await adminDb.collection("users").get();
          allUsers.forEach((d) => {
            const cid = d.data()?.telegramChatId;
            if (cid) chatIdSet.add(String(cid));
          });
        }
      } else if (Array.isArray(recipientChatIds)) {
        recipientChatIds.slice(0, 1000).forEach((id: unknown) => {
          const s = String(id || "").trim();
          if (/^-?\d{4,20}$/.test(s)) chatIdSet.add(s);
        });
      }

      const targetIds = Array.from(chatIdSet);
      if (targetIds.length === 0) {
        return res.status(400).json({ error: "Tanlangan auditoriyada Telegram ulangan foydalanuvchilar topilmadi" });
      }

      const sendOptions: Record<string, any> = {};
      if (cleanBtnText && cleanBtnUrl) {
        sendOptions.reply_markup = {
          inline_keyboard: [[useWebApp ? { text: cleanBtnText, web_app: { url: cleanBtnUrl } } : { text: cleanBtnText, url: cleanBtnUrl }]],
        };
      }

      let sent = 0;
      let failed = 0;
      for (const chatId of targetIds) {
        try {
          await bot.telegram.sendMessage(chatId, cleanMessage, sendOptions);
          sent++;
        } catch (err) {
          failed++;
        }
        if (targetIds.length > 10) {
          await new Promise((r) => setTimeout(r, 35));
        }
      }

      let broadcastId: string | null = null;
      if (adminDb) {
        const bRef = await adminDb.collection("bot_broadcasts").add({
          message: cleanMessage,
          target,
          targetId: targetId || null,
          buttonText: cleanBtnText || null,
          buttonUrl: cleanBtnUrl || null,
          sentCount: sent,
          failedCount: failed,
          totalCount: targetIds.length,
          createdBy: admin.uid,
          createdByName: admin.fullName || "Admin",
          createdAt: new Date().toISOString(),
        });
        broadcastId = bRef.id;
      }

      await logBotEvent(
        "broadcast",
        `Ommaviy xabar yuborildi (${target})`,
        `${sent}/${targetIds.length} ta yetkazildi${failed > 0 ? ` · ${failed} ta xato` : ""}`,
        { telegramUsername: admin.fullName || "Admin" }
      );

      res.json({ success: true, sent, failed, total: targetIds.length, broadcastId });
    } catch (error: any) {
      console.error("TG Broadcast error:", error);
      res.status(500).json({ error: error.message || "Xabar yuborishda xatolik yuz berdi" });
    }
  });

  app.post("/api/tg-bot/unlink-user", async (req, res) => {
    const admin = await verifyBotAdmin(req, res);
    if (!admin) return;

    try {
      const { userId, fullName } = req.body || {};
      if (!userId || typeof userId !== "string") {
        return res.status(400).json({ error: "Foydalanuvchi ID si ko'rsatilmadi" });
      }

      if (adminDb) {
        await adminDb.collection("users").doc(userId).update({
          telegramChatId: null,
          telegramUsername: null,
          telegramLinkedAt: null,
        });
      }

      await logBotEvent(
        "login",
        `Admin Telegram ulanishini uzdi: ${fullName || userId}`,
        `Admin: ${admin.fullName || admin.uid}`
      );

      res.json({ success: true });
    } catch (error: any) {
      console.error("TG Unlink error:", error);
      res.status(500).json({ error: error.message || "Telegram hisobini uzishda xatolik" });
    }
  });

  app.delete("/api/tg-bot/logs", async (req, res) => {
    const admin = await verifyBotAdmin(req, res);
    if (!admin) return;

    try {
      await clearMemoryAndDbLogs();
      res.json({ success: true });
    } catch (error: any) {
      console.error("TG clear logs error:", error);
      res.status(500).json({ error: error.message || "Jurnalni tozalashda xatolik" });
    }
  });


  // Payment deadline checking loop
  const checkPaymentDeadlines = async () => {
    if (!adminDb || !adminMessaging) return;
    try {
      const usersSnap = await adminDb.collection('users').where('role', '==', 'student').get();
      const today = new Date();
      const currentMonth = today.getMonth() + 1;
      const currentYear = today.getFullYear();
      const todayStr = today.toISOString().split('T')[0];

      for (const userDoc of usersSnap.docs) {
        const student = { id: userDoc.id, ...userDoc.data() } as any;
        if (!student.joinedDate) continue;
        
        const fee = Number(student.monthlyFee) || 0;
        if (fee === 0) continue;

        const jd = new Date(student.joinedDate);
        const dayOfDeadline = jd.getDate();

        // Calculate days until deadline this month
        const deadlineDate = new Date(currentYear, currentMonth - 1, dayOfDeadline);
        
        // Difference in days (ignoring hours)
        const diffTime = deadlineDate.getTime() - today.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        if (diffDays >= 0 && diffDays <= 3) {
           const paymentsSnap = await adminDb.collection('payments')
               .where('studentId', '==', student.id)
               .where('month', '==', currentMonth)
               .where('year', '==', currentYear)
               .get();
           
           let paidAmount = 0;
           let forgiven = false;
           paymentsSnap.forEach(p => {
               if (p.data().status === 'forgiven') forgiven = true;
               paidAmount += Number(p.data().amount) || 0;
           });

           if (!forgiven && paidAmount < fee) {
              const lastWarning = student.lastPaymentWarning;
              if (lastWarning !== todayStr) {
                  let bodyText = diffDays === 0 
                     ? `Hurmatli ${student.fullName || 'o\'quvchi'}, bugun to'lovning oxirgi kuni. Iltimos to'lovni amalga oshiring.` 
                     : `Hurmatli ${student.fullName || 'o\'quvchi'}, o'quv markazi uchun to'lov muddati tugashiga ${diffDays} kun qoldi. Iltimos to'lovni o'z vaqtida amalga oshiring.`;

                  const newNotif = {
                    title: "To'lov muddati yaqinlashmoqda",
                    body: bodyText,
                    link: '/student/payments',
                    target: 'user',
                    targetId: student.id,
                    createdBy: 'system',
                    createdAt: new Date().toISOString(),
                    readBy: []
                  };
                  const notifRef = await adminDb.collection('notifications').add(newNotif);

                  const tokens = Array.isArray(student.fcmTokens) ? student.fcmTokens.filter(Boolean) : [];
                  if (tokens.length > 0) {
                     const dataPayload = {
                        title: String(newNotif.title),
                        body: String(newNotif.body),
                        link: String(newNotif.link),
                        notifId: notifRef.id,
                     };
                     
                     // We ignore failures here so it doesn't block other users
                     try {
                       await adminMessaging.sendEachForMulticast({
                          tokens: tokens,
                          data: dataPayload,
                          webpush: { fcmOptions: { link: newNotif.link } }
                       });
                     } catch(e) {}
                  }
                  
                  // Also send payment deadline reminder via Telegram bot if configured
                  const botConfig = await getBotConfig();
                  if (bot && botConfig.notifyOnPaymentDeadline && !botConfig.isPaused && student.telegramChatId) {
                    try {
                      await bot.telegram.sendMessage(
                        student.telegramChatId,
                        `💳 <b>To'lov eslatmasi</b>\n\n${escapeTelegramHtml(bodyText)}`,
                        { parse_mode: 'HTML' }
                      );
                    } catch {}
                  }

                  await adminDb.collection('users').doc(student.id).update({
                     lastPaymentWarning: todayStr
                  });
              }
           }
        }
      }
    } catch (err) {
      console.error("Error in checkPaymentDeadlines:", err);
    }
  };

  checkPaymentDeadlines();
  setInterval(checkPaymentDeadlines, 6 * 60 * 60 * 1000); // Check every 6 hours

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    // Express 5 (path-to-regexp v8) yalang'och '*' ni qabul qilmaydi.
    // SPA fallback uchun RegExp ishlatamiz (barcha GET yo'llar → index.html).
    app.get(/.*/, (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();