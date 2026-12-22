// Bot Telegram temp-mail @1ml.cxx.my.id (versi JavaScript/Node.js)
// User kirim alamat bebas -> bot pantau 5 menit -> alamat baru menimpa yang lama.
// /acak alamat acak, /stop berhenti. Email diteruskan Forward Email ke Gmail,
// dibaca via IMAP (Inbox + Spam), diteruskan ke chat peminta + link jadi tombol.
// Env: BOT_TOKEN, GMAIL_USER, GMAIL_APP_PASSWORD
// Opsional: TEMP_DOMAINS=domain1.com,domain2.com (default domain pemilik repo)
const fs = require('fs');
const path = require('path');
const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');

const BOT_TOKEN = process.env.BOT_TOKEN;
const GMAIL_USER = process.env.GMAIL_USER;
const GMAIL_APP_PASSWORD = process.env.GMAIL_APP_PASSWORD;
const DOMAINS = (process.env.TEMP_DOMAINS || '1ml.cxx.my.id,y2b.cxx.my.id')
  .split(',').map(d => d.trim().toLowerCase()).filter(Boolean);
const DOMAIN = DOMAINS[0];
const WATCH_SECONDS = 300;
const POLL_MS = 10000;
const STATE_FILE = path.join(__dirname, 'state.json');

const watchers = new Map(); // chatId -> {address, expires}
let seen = new Set();
let updateOffset = 0;

async function tg(method, params = {}) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(15000),
      });
      return await res.json();
    } catch (e) {
      lastError = e;
      if (attempt < 3) await new Promise(r => setTimeout(r, attempt * 2000));
    }
  }
  throw new Error(`Telegram ${method} gagal: ${lastError.cause?.code || lastError.message}`);
}

async function send(chatId, text, links = [], codes = []) {
  if (typeof codes === 'string') codes = [codes];
  const params = { chat_id: chatId, text: text.slice(0, 4000) };
  const keyboard = [];
  for (const code of codes.slice(0, 5)) {
    keyboard.push([{ text: `📋 Salin kode ${code}`, copy_text: { text: code } }]);
  }
  for (const [i, url] of links.slice(0, 10).entries()) {
    keyboard.push([{ text: `🔗 Buka link ${i + 1}`, url }]);
  }
  if (keyboard.length) params.reply_markup = { inline_keyboard: keyboard };
  const result = await tg('sendMessage', params);
  // Klien Telegram lama bisa menolak tombol copy_text; kirim ulang tanpa tombol itu.
  if (!result.ok && codes.length) {
    const retryKeyboard = links.slice(0, 10).map((url, i) => [{ text: `🔗 Buka link ${i + 1}`, url }]);
    const retry = { chat_id: chatId, text: params.text };
    if (retryKeyboard.length) retry.reply_markup = { inline_keyboard: retryKeyboard };
    await tg('sendMessage', retry);
  }
  return result;
}

// Kirim email utuh: header + semua kode + isi lengkap (dipecah bila panjang)
// + semua link sebagai tombol (dipecah per 10 tombol).
async function sendEmail(chatId, header, body, links, codes) {
  const full = `${header}\n${body}`.trim();
  const chunks = [];
  for (let i = 0; i < full.length; i += 3800) chunks.push(full.slice(i, i + 3800));
  if (!chunks.length) chunks.push(header);
  await send(chatId, chunks[0], links.slice(0, 10), codes);
  for (const chunk of chunks.slice(1)) await send(chatId, chunk);
  for (let i = 10; i < links.length; i += 10) {
    const batch = links.slice(i, i + 10);
    const listing = batch.map((url, j) => `${i + j + 1}. ${url}`).join('\n');
    await send(chatId, `🔗 Link lanjutan:\n${listing.slice(0, 3800)}`, batch);
  }
}

function htmlToText(html) {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ');
}

// Ambil semua kode dari subjek, isi teks, dan HTML email:
// kode angka dekat kata kunci (otp/kode/code/verifikasi/dll),
// kode alfanumerik dekat kata kunci, dan kode angka di subjek.
function extractCodes(parsed, body) {
  const sources = [parsed.subject || '', body, htmlToText(parsed.html)];
  const codes = [];
  const add = (code) => { if (code && !codes.includes(code)) codes.push(code); };
  const keywordNum = /(?:otp|kode|code|verification|verifikasi|security|keamanan|pin|passcode|sandi)[^\d]{0,40}(\d{4,8})\b/gi;
  const keywordAlpha = /(?:otp|kode|code|verification|verifikasi|security|keamanan|pin|passcode|sandi)[^A-Za-z0-9]{0,20}([A-Z0-9]{4,10})\b/gi;
  for (const source of sources) {
    for (const match of source.matchAll(keywordNum)) add(match[1]);
  }
  for (const source of sources) {
    for (const match of source.matchAll(keywordAlpha)) {
      if (/\d/.test(match[1]) && /[A-Z]/.test(match[1])) add(match[1]);
    }
  }
  for (const match of (parsed.subject || '').matchAll(/\b\d{4,8}\b/g)) add(match[0]);
  if (!codes.length) {
    for (const source of sources) {
      const match = source.match(/\b\d{4,8}\b/);
      if (match) { add(match[0]); break; }
    }
  }
  return codes.slice(0, 10);
}

function saveState() {
  fs.writeFileSync(STATE_FILE, JSON.stringify({ seen: [...seen].slice(-500), offset: updateOffset }));
}
function loadState() {
  try {
    const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    seen = new Set(s.seen || []);
    updateOffset = s.offset || 0;
  } catch {}
}

async function startWatch(chatId, address) {
  watchers.set(chatId, { address: address.toLowerCase(), expires: Date.now() + WATCH_SECONDS * 1000 });
  await send(chatId, `Siap, memantau ${address.toLowerCase()} selama 5 menit.\nKirim alamat lain buat ganti, atau /stop buat berhenti.`);
}

async function handleMessage(chatId, text) {
  text = text.trim();
  if (text.startsWith('/start')) {
    await send(chatId,
      `Selamat datang di bot temp-mail\n` +
      `Domain yang bisa dipakai:\n• @${DOMAINS.join('\n• @')}\n\n` +
      `Cara pakai:\n` +
      `1. Kirim alamat bebas apa saja, misal:\n${DOMAINS.map(d => `   sjshsh@${d}`).join('\n')}\n   atau ketik /acak buat dibikinkan alamat acak (domainnya dipilih acak juga).\n` +
      `2. Pakai alamat itu buat daftar/login di aplikasi atau website.\n` +
      `3. Email verifikasi/OTP yang masuk akan diteruskan ke sini, termasuk link dan kodenya.\n\n` +
      `Bot memantau alamat itu selama 5 menit. Kirim alamat baru buat ganti pantauan (timer mulai lagi), /stop buat berhenti.`);
  } else if (text.startsWith('/acak')) {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let local = '';
    for (let i = 0; i < 12; i++) local += chars[Math.floor(Math.random() * chars.length)];
    const domain = DOMAINS[Math.floor(Math.random() * DOMAINS.length)];
    await startWatch(chatId, `${local}@${domain}`);
  } else if (text.startsWith('/stop')) {
    watchers.delete(chatId);
    await send(chatId, 'Berhenti memantau.');
  } else {
    const m = text.match(new RegExp(`([A-Za-z0-9._%+-]+@(?:${DOMAINS.map(d => d.replace(/\./g, '\\.')).join('|')}))`, 'i'));
    if (m) await startWatch(chatId, m[1]);
    else await send(chatId, `Kirim alamat berakhiran @${DOMAINS.join(' atau @')}, atau /acak buat dibikinkan.`);
  }
}

async function pollTelegram() {
  const result = await tg('getUpdates', { offset: updateOffset, timeout: 0 });
  for (const update of result.result || []) {
    updateOffset = update.update_id + 1;
    const msg = update.message;
    if (msg && msg.chat && msg.text) await handleMessage(msg.chat.id, msg.text);
  }
  saveState();
}

async function expireWatchers() {
  const now = Date.now();
  for (const [chatId, w] of [...watchers]) {
    if (w.expires <= now) {
      watchers.delete(chatId);
      try { await send(chatId, `Waktu habis, berhenti memantau ${w.address}. Kirim alamat lagi kalau mau lanjut.`); }
      catch (e) { console.log('Gagal kirim notif habis:', e.message); }
    }
  }
}

function extractLinks(parsed, body) {
  let links = body.match(/https?:\/\/[^\s<>"')]+/g) || [];
  if (parsed.html) {
    const hrefs = [...parsed.html.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi)].map(m => m[1]);
    links = links.concat(hrefs);
  }
  return [...new Set(links.map(l => l.replace(/&amp;/gi, '&').replace(/[.,;]+$/, '')))];
}

async function checkMail() {
  if (!watchers.size) return;
  const client = new ImapFlow({
    host: 'imap.gmail.com', port: 993, secure: true,
    auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD }, logger: false,
  });
  await client.connect();
  try {
    for (const folder of ['INBOX', '[Gmail]/Spam']) {
      const lock = await client.getMailboxLock(folder);
      try {
        let uids = [];
        for (const d of DOMAINS) uids = uids.concat(await client.search({ seen: false, to: d }, { uid: true }) || []);
        uids = [...new Set(uids)];
        for (const uid of uids || []) {
          const key = `${folder}:${uid}`;
          if (seen.has(key)) continue;
          const { content } = await client.download(uid, undefined, { uid: true });
          const parsed = await simpleParser(content);
          const toAddr = (parsed.to?.value?.[0]?.address || '').toLowerCase();
          seen.add(key); saveState();
          const targets = [...watchers].filter(([, w]) => w.address === toAddr && w.expires > Date.now()).map(([c]) => c);
          if (!targets.length) continue;
          const body = (parsed.text || htmlToText(parsed.html)).trim();
          const codes = extractCodes(parsed, body);
          const links = extractLinks(parsed, body);
          let header = `📩 Email masuk ke ${toAddr}\nDari: ${parsed.from?.value?.[0]?.address || ''}\nSubjek: ${parsed.subject || '(tanpa subjek)'}\n`;
          if (codes.length) {
            header += `\n🔐 Kode di email ini:\n${codes.map(c => `• ${c}`).join('\n')}\nTekan tombol salin di bawah buat menyalin kodenya.\n`;
          }
          if (links.length) {
            header += `\n🔗 Link di email ini (${links.length}):\n${links.map((url, i) => `${i + 1}. ${url}`).join('\n')}\n`;
          }
          header += `\n— Isi email —`;
          for (const chatId of targets) await sendEmail(chatId, header, body, links, codes);
        }
      } finally { lock.release(); }
    }
  } finally { await client.logout(); }
}

(async () => {
  loadState();
  console.log('Bot temp-mail (JS) jalan.');
  while (true) {
    // Tiap tahap dipisah: satu tahap error tidak menghentikan tahap lain.
    try { await pollTelegram(); } catch (e) { console.log('Gagal poll Telegram:', e.message); }
    try { await expireWatchers(); } catch (e) { console.log('Gagal expire watcher:', e.message); }
    try { await checkMail(); } catch (e) { console.log('Gagal cek email:', e.message); }
    await new Promise(r => setTimeout(r, POLL_MS));
  }
})();
