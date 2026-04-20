const express = require('express');
const { google } = require('googleapis');
const TelegramBot = require('node-telegram-bot-api');

const app = express();
app.use(express.json());

// إعدادات البوت
const BOT_TOKEN = '8613185350:AAEBuI7mhXbgPPnTWhD9KX3LhrVw6irGRbs';
const SPREADSHEET_ID = '10nyhKesXbkAlDuxT1o1RlVc7ZwFn7E5SK9rBRTjJVJg';

// إعدادات Google Sheets
const auth = new google.auth.GoogleAuth({
    keyFile: 'credentials.json',
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
});

const bot = new TelegramBot(BOT_TOKEN);
const userSessions = new Map();

// ========== دوال Google Sheets ==========
async function getSheetData(sheetName) {
    const sheets = google.sheets({ version: 'v4', auth });
    const response = await sheets.spreadsheets.values.get({
        spreadsheetId: SPREADSHEET_ID,
        range: `${sheetName}!A:Z`,
    });
    return response.data.values || [];
}

async function checkPassword(userPassword) {
    const passData = await getSheetData('pass');
    if (!passData || passData.length <= 1) return false;
    for (let i = 1; i < passData.length; i++) {
        if (passData[i][0] && passData[i][0].toString() === userPassword) {
            return true;
        }
    }
    return false;
}

async function searchSponsorship(sponsorshipNumber) {
    const orphansData = await getSheetData('orphans');
    if (!orphansData || orphansData.length <= 1) return null;
    for (let i = 1; i < orphansData.length; i++) {
        const row = orphansData[i];
        if (row[0] && row[0].toString() === sponsorshipNumber) {
            return {
                number: row[0],
                name: row[1] || 'غير محدد',
                stopDate: row[2] || 'لا يوجد',
                startDate: row[3] || 'غير محدد'
            };
        }
    }
    return null;
}

// ========== معالجة المحادثة ==========
async function handleMessage(chatId, text) {
    let session = userSessions.get(chatId);
    if (!session) {
        session = { step: 'initial' };
        userSessions.set(chatId, session);
    }
    
    const message = text.toLowerCase();
    
    if (session.step === 'initial') {
        if (message === 'كفالة') {
            await bot.sendMessage(chatId, '🔐 الرجاء إدخال كلمة السر:');
            session.step = 'awaiting_password';
            userSessions.set(chatId, session);
        } else {
            await bot.sendMessage(chatId, '👋 مرحباً! أرسل كلمة "كفالة" للبدء');
        }
        return;
    }
    
    if (session.step === 'awaiting_password') {
        const isValid = await checkPassword(message);
        if (isValid) {
            await bot.sendMessage(chatId, '✅ تم التحقق! الرجاء إدخال رقم الكفالة:');
            session.step = 'awaiting_number';
            userSessions.set(chatId, session);
        } else {
            await bot.sendMessage(chatId, '❌ كلمة السر خطأ. أرسل "كفالة" للمحاولة مرة أخرى');
            session.step = 'initial';
            userSessions.set(chatId, session);
        }
        return;
    }
    
    if (session.step === 'awaiting_number') {
        const result = await searchSponsorship(message);
        if (result) {
            let reply = `📋 نتيجة الكفالة رقم ${result.number}\n\n`;
            reply += `👤 الاسم: ${result.name}\n`;
            reply += `📅 بدأت بتاريخ: ${result.startDate}\n`;
            reply += result.stopDate !== 'لا يوجد' ? `⛔ تم إيقافها بتاريخ: ${result.stopDate}` : `✅ الحالة: نشطة`;
            await bot.sendMessage(chatId, reply);
        } else {
            await bot.sendMessage(chatId, `🔍 لم نجد كفالة برقم ${message}`);
        }
        session.step = 'initial';
        userSessions.set(chatId, session);
    }
}

// ========== Webhook ==========
app.post(`/webhook/${BOT_TOKEN}`, (req, res) => {
    const update = req.body;
    if (update.message) {
        const chatId = update.message.chat.id;
        const text = update.message.text;
        if (text && !text.startsWith('/')) {
            handleMessage(chatId, text);
        }
    }
    res.sendStatus(200);
});

app.get('/', (req, res) => {
    res.send('✅ بوت واتساب شغال!');
});

// تشغيل السيرفر
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`✅ البوت شغال على http://localhost:${PORT}`);
});

// تعيين Webhook تلقائياً
bot.setWebHook(`https://your-render-url.onrender.com/webhook/${BOT_TOKEN}`);