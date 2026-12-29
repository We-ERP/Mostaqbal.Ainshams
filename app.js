/* ==================================================================
   مستقبل وطن | منطق النظام - v5
   ================================================================== */

/* ==================================================================
   ⚙️ الإعدادات - عدّل هنا فقط
   ================================================================== */

// 🔐 مفتاح تشفير البيانات
const SECRET_ENCRYPTION_KEY = 'Hakkona_Mattata_Kolo_fI_B@tno';

// 🧂 Salt لهاش كلمات السر - لازم يطابق PASS_SALT في Apps Script
const PASS_SALT = 'MW-2026';

// 🌐 رابط Google Apps Script
const API_URL = 'https://script.google.com/macros/s/AKfycbxfaAF0VJ0PHZj0NfQvKtI7k_U9Sm-wVcQiuYwrD9e6Knli4dRHDlb0uhgo-MW0fEhc/exec';

// 🗄️ مفاتيح التخزين المحلي
const STORE_KEY = 'mw_cache_v5';
const NAV_KEY = 'mw_nav_v5';

// 🏛️ قائمة احتياطية للشياخات (القائمة الفعلية بتيجي من شيت "الإعدادات")
const DEFAULT_SHIAKHAT = ['شياخة الأول', 'شياخة الثاني', 'شياخة الثالث', 'أمانة المركز', 'أمانة الشباب'];

const GOVS = ['القاهرة','الجيزة','الإسكندرية','الدقهلية','البحر الأحمر','البحيرة','الفيوم','الغربية','الإسماعيلية','المنوفية','المنيا','القليوبية','الوادي الجديد','السويس','أسوان','أسيوط','بني سويف','بورسعيد','دمياط','الشرقية','جنوب سيناء','كفر الشيخ','مطروح','الأقصر','قنا','شمال سيناء','سوهاج'];

// كود المحافظة في الرقم القومي (رقمين بعد تاريخ الميلاد)
const GOV_CODES = {
  '01': 'القاهرة', '02': 'الإسكندرية', '03': 'بورسعيد', '04': 'السويس', '11': 'دمياط', '12': 'الدقهلية',
  '13': 'الشرقية', '14': 'القليوبية', '15': 'كفر الشيخ', '16': 'الغربية', '17': 'المنوفية', '18': 'البحيرة',
  '19': 'الإسماعيلية', '21': 'الجيزة', '22': 'بني سويف', '23': 'الفيوم', '24': 'المنيا', '25': 'أسيوط',
  '26': 'سوهاج', '27': 'قنا', '28': 'أسوان', '29': 'الأقصر', '31': 'البحر الأحمر', '32': 'الوادي الجديد',
  '33': 'مطروح', '34': 'شمال سيناء', '35': 'جنوب سيناء'
};

const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

const FIELD_LABELS = {
  membershipNo: 'رقم العضوية', name: 'الاسم', nid: 'الرقم القومي', birth: 'تاريخ الميلاد',
  gov: 'المحافظة', phone: 'الموبايل', qualification: 'المؤهل الدراسي', party: 'الموقع الحزبي',
  shiakha: 'الشياخة / الأمانة', union: 'النقابة', club: 'النادي', address: 'العنوان بالكامل'
};
const FIELDS = [...Object.keys(FIELD_LABELS), 'createdAt', 'updatedAt', 'createdBy', 'updatedBy'];

const ACTION_PERMS = {
  'members.view': 'عرض قائمة الأعضاء',
  'members.add': 'إضافة عضو',
  'members.edit': 'تعديل عضو',
  'members.delete': 'حذف عضو',
  'members.print': 'طباعة البروفايل',
  'members.export': 'تصدير Excel',
  'members.scan': 'قراءة البيانات من صورة البطاقة',
  'docs.view': 'عرض صور المستندات',
  'stats.view': 'كروت الإحصائيات',
  'backup': 'نسخ احتياطي واستيراد',
  'db.docs': 'المستندات',
  'db.users': 'الصلاحيات',
  'db.settings': 'الإعدادات',
  'db.logs': 'سجل المراقبة'
};
const ALL_PERMS = {
  ...ACTION_PERMS,
  ...Object.fromEntries(Object.entries(FIELD_LABELS).map(([k, l]) => ['field.' + k, 'عرض: ' + l]))
};
const DEFAULT_USER_PERMS = Object.fromEntries(Object.keys(ALL_PERMS).map(k =>
  [k, ['members.view', 'members.add', 'docs.view'].includes(k) || k.startsWith('field.')]
));

const DOC_TYPES = ['photo', 'idFront', 'idBack', 'partyCard'];
const DOC_LABELS = { photo: 'الصورة الشخصية', idFront: 'البطاقة - الوجه', idBack: 'البطاقة - الظهر', partyCard: 'كارنيه الحزب - الوجه' };
const DOC_CHUNK = 24000;
const LOG_LIMIT = 300;
const VIEW_TYPES = ['home', 'docs', 'users', 'settings', 'logs'];
const SHEET_COLORS = ['#3A86FF', '#7C3AED', '#0EA5E9', '#F59E0B', '#10B981', '#EF4444', '#EC4899', '#14B8A6'];
const LTR_KEYS = ['membershipNo', 'nid', 'phone', 'birth'];
const TABLE_COLS = ['membershipNo', 'name', 'nid', 'birth', 'gov', 'shiakha', 'phone'];
const PERM_FOR_VIEW = { home: 'members.view', docs: 'db.docs', users: 'db.users', settings: 'db.settings', logs: 'db.logs' };

/* ==================================================================
   🧩 الحالة
   ================================================================== */
let db = { members: [], users: [], shiakhat: DEFAULT_SHIAKHAT, logs: [], pending: [], hashes: {}, auditQ: [], lastSync: 0 };
let session = null;
let view = { type: 'home' };
let filters = { q: '', shk: '', month: '', year: '' };
let editingId = null;
let draft = {};
let draftDocsLoaded = true;
let draftDocsDirty = false;   // في صور اتغيرت في الفورم الحالي
let syncBusy = false;
let memberDocs = {};     // صور الأعضاء (في الذاكرة فقط، بتتحمل عند الحاجة)
let docsIndex = null;    // كل المستندات لشيت المستندات (في الذاكرة)

// بدء تجهيز مفتاح التشفير فوراً (بالتوازي مع تحميل الكاش)
let keyReady = null;

/* ==================================================================
   🛠️ أدوات مساعدة
   ================================================================== */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isAdmin = () => session?.role === 'admin';
const can = k => !!session && (isAdmin() || !!session.perms?.[k]);
const canField = k => can('field.' + k);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const normDigits = s => String(s ?? '')
  .replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 1632))
  .replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 1776));
const toLatin = s => normDigits(s);
const val = v => (v && String(v).trim()) ? String(v).trim() : 'لا';
const emptyDocs = () => ({ photo: '', idFront: '', idBack: '', partyCard: '' });
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

function toast(msg, ok = true) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast on ' + (ok ? '' : 'err');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('on'), 2800);
}

function setSync(s) {
  const el = $('#sync');
  if (!el) return;
  const pend = db.pending.length ? ` · ⏳ ${db.pending.length}` : '';
  el.textContent = '● ' + s + pend;
  el.className = 'sync ' + (s === 'متصل' ? 'ok' : s === 'بدون اتصال' ? 'off' : '');
}

// تاريخ الميلاد من الرقم القومي (2 = 1900s، 3 = 2000s)
function birthFromNid(n) {
  const s = String(n || '');
  if (!/^[23]\d{13}$/.test(s)) return '';
  const y = (s[0] === '2' ? 1900 : 2000) + Number(s.slice(1, 3));
  const mo = Number(s.slice(3, 5)), d = Number(s.slice(5, 7));
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return '';
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
const govFromNid = n => GOV_CODES[String(n || '').slice(7, 9)] || '';
const birthMonth = m => (m.birth ? Number(m.birth.slice(5, 7)) : '');
const birthYear = m => (m.birth ? m.birth.slice(0, 4) : '');

/* ==================================================================
   🔐 التشفير (AES-GCM + PBKDF2) - كل قيمة لها IV عشوائي
   ================================================================== */
const te = new TextEncoder(), td = new TextDecoder();
let cryptoKey = null;

const b64 = u8 => { let s = ''; u8.forEach(x => s += String.fromCharCode(x)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function getKey() {
  if (cryptoKey) return cryptoKey;
  const base = await crypto.subtle.importKey('raw', te.encode(SECRET_ENCRYPTION_KEY), 'PBKDF2', false, ['deriveKey']);
  cryptoKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: te.encode('MostakbalWatan-Salt-2026'), iterations: 150000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
  );
  return cryptoKey;
}

// البادئة M1: بتمنع Google Sheets من تفسير القيمة كمعادلة
async function encText(s) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await getKey(), te.encode(String(s ?? '')));
  return 'M1:' + b64(iv) + '.' + b64(new Uint8Array(ct));
}

async function decText(s) {
  if (!s) return '';
  let t = String(s);
  if (t.startsWith('M1:')) t = t.slice(3);
  const [iv, d] = t.split('.');
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await getKey(), unb64(d));
  return td.decode(pt);
}

async function safeDec(s) {
  try { return await decText(s); } catch (e) { return ''; }
}

async function encrypt(obj) { return encText(JSON.stringify(obj)); }
async function decrypt(str) { return JSON.parse(await decText(str)); }

async function sha256Hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', te.encode(s));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/* ==================================================================
   🖼️ الصور
   ================================================================== */
function compressImage(file, maxW = 800, quality = 0.65) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxW / img.width);
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/* ==================================================================
   🔎 قراءة البطاقة (OCR): الرقم القومي والاسم والعنوان
   ================================================================== */
let ocrPromise = null;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve();
  if (ocrPromise) return ocrPromise;
  ocrPromise = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
    s.onload = res;
    s.onerror = () => { ocrPromise = null; rej(new Error('ocr')); };
    document.head.appendChild(s);
  });
  return ocrPromise;
}

// تجهيز الصورة: تكبير + رمادي + تباين، عشان القراءة تبقى أدق (ومناسبة لصور الموبايل)
async function preprocessImage(file) {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(2, 2200 / bmp.width);
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    const g = c.getContext('2d');
    g.filter = 'grayscale(1) contrast(1.35)';
    g.drawImage(bmp, 0, 0, c.width, c.height);
    return c;
  } catch (e) {
    return file;
  }
}

// بيستخرج الرقم القومي، والاسم (سطر أو سطرين)، والعنوان (الأسطر اللي بعد الاسم)
function parseIdCard(text) {
  const raw = String(text || '');
  const nid = (normDigits(raw).replace(/(?<=\d)[\s\-.]+(?=\d)/g, '').match(/[23]\d{13}/) || [''])[0];
  const TITLE = /(جمهورية|العربية|بطاقة|تحقيق|الشخصية)/;

  const pool = [];
  for (const line of raw.split(/\n+/)) {
    const compact = normDigits(line).replace(/[\s\-.]/g, '');
    if (/[23]\d{13}/.test(compact)) break;            // وصلنا لسطر الرقم القومي
    const t = line.replace(/الاسم\s*[:：]?/g, '')
      .replace(/[^\u0600-\u06FF\s]/g, ' ')
      .replace(/\s+/g, ' ').trim();
    if (t.length < 3 || TITLE.test(t)) continue;
    pool.push(t);
  }

  const words = s => s.split(' ').filter(Boolean);
  let name = pool[0] || '';
  let rest = 1;
  if (words(name).length <= 2 && pool[1] && words(pool[1]).length <= 3) {
    name = name + ' ' + pool[1];
    rest = 2;
  }
  const address = pool.slice(rest).join('، ');
  return { nid, name, address };
}

async function scanIdFile(file) {
  toast('جارٍ قراءة البطاقة...');
  await loadTesseract();
  const img = await preprocessImage(file);
  const r = await window.Tesseract.recognize(img, 'ara+eng');
  return parseIdCard(r.data.text);
}

/* ==================================================================
   🌐 الاتصال بالشيت
   ================================================================== */
async function getJson(query) {
  const res = await fetch(API_URL + query);
  const j = await res.json();
  if (!j.ok) throw new Error(j.error || 'api');
  return j;
}

async function callApi(body) {
  if (session && body.action !== 'login') body.auth = { username: session.username, hash: session.hash };
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body)
  });
  const j = await res.json();
  if (!j.ok) throw new Error(j.error || 'api');
  return j;
}

async function remote(body) {
  try {
    await callApi(body);
    setSync('متصل');
    return true;
  } catch (e) {
    if (e.message === 'unauthorized' && session) {
      // الباسورد اتغير أو الحساب اتعطل: نقفل الجلسة
      setTimeout(() => { toast('انتهت الجلسة - سجل دخول تاني', false); logout(); }, 0);
    }
    setSync('بدون اتصال');
    return false;
  }
}

// الحفظ المؤجل: أي عملية ما وصلتش للشيت بتفضل في الانتظار لحد ما تتأكد
function queue(op, id = '') {
  db.pending = db.pending.filter(p => !(p.op === op && p.id === id));
  db.pending.push({ op, id });
  persistLocal();
  setSync('بدون اتصال');
}
function unqueue(id, op) {
  db.pending = db.pending.filter(p => !(p.id === id && (!op || p.op === op)));
}

async function syncPending() {
  if (!db.pending.length) return true;
  const rest = [];
  for (const p of db.pending) {
    let ok = false;
    if (p.op === 'save') {
      const m = db.members.find(x => x.id === p.id);
      ok = m ? await remote({ action: 'saveMember', id: m.id, sheet: m.shiakha || 'غير محدد', row: await encodeMember(m) }) : true;
    } else if (p.op === 'docs') {
      ok = memberDocs[p.id] ? await saveDocsRemote(p.id, memberDocs[p.id]) : true;
    } else if (p.op === 'delete') {
      ok = await remote({ action: 'deleteMember', id: p.id });
    } else if (p.op === 'users') {
      ok = true;
      for (const u of db.users) ok = (await saveUserRemote(u)) && ok;
    } else if (p.op === 'settings') {
      ok = await remote({ action: 'saveSettings', list: db.shiakhat });
    }
    if (!ok) rest.push(p);
  }
  db.pending = rest;
  await persistLocal();
  setSync(rest.length ? 'بدون اتصال' : 'متصل');
  return rest.length === 0;
}

// الوقت بيتخزن كرقم (بدون تشفير) عشان التحميل التفاضلي يشتغل
const TS_RE = /^\d{10,15}$/;
function fmtTs(v) {
  return TS_RE.test(String(v || '')) ? new Date(Number(v)).toLocaleString('ar-EG') : String(v || '');
}

async function encodeMember(m) {
  const vals = await Promise.all(FIELDS.map(f => f === 'updatedAt' ? Promise.resolve(Number(m.updatedAt) || Date.now()) : encText(m[f])));
  const row = { id: m.id };
  FIELDS.forEach((f, i) => { row[f] = vals[i]; });
  return row;
}

async function decodeMember(r) {
  const vals = await Promise.all(FIELDS.map(f => {
    if (f === 'updatedAt' && TS_RE.test(String(r[f] ?? ''))) return Promise.resolve(Number(r[f]));
    return safeDec(r[f]);
  }));
  const m = { id: String(r.id) };
  FIELDS.forEach((f, i) => { m[f] = vals[i]; });
  return m;
}

async function encodeDocs(memberId, docs) {
  const rows = [];
  for (const t of DOC_TYPES) {
    const s = docs[t] || '';
    for (let i = 0, k = 0; i < s.length; i += DOC_CHUNK, k++) {
      rows.push({ memberId, docType: t, index: k, data: await encText(s.slice(i, i + DOC_CHUNK)) });
    }
  }
  return rows;
}

async function saveMemberRemote(m) {
  return remote({ action: 'saveMember', id: m.id, sheet: m.shiakha || 'غير محدد', row: await encodeMember(m) });
}

async function saveDocsRemote(memberId, docs) {
  const ok = await remote({ action: 'saveDocs', memberId, rows: await encodeDocs(memberId, docs) });
  if (ok) docsIndex = null;
  return ok;
}

async function saveUserRemote(u) {
  const ok = await remote({
    action: 'saveUser',
    user: {
      username: u.username, name: u.name, role: u.role, active: u.active,
      perms: JSON.stringify(u.perms || {}), passwordHash: u.newHash || ''
    }
  });
  if (ok) delete u.newHash;
  return ok;
}

function parsePerms(s) {
  try { return JSON.parse(String(s || '{}')); } catch (e) { return {}; }
}

// الأعضاء والمستخدمين والإعدادات والسجل (من غير الصور)
async function loadRemote(since) {
  const j = await getJson('?action=sync&since=' + (since || 0));
  const changed = await Promise.all((j.members || []).map(decodeMember));
  const logs = await Promise.all((j.audit || []).map(async r => ({
    id: String(r.id),
    at: await safeDec(r.at),
    user: await safeDec(r.user),
    role: await safeDec(r.role),
    action: await safeDec(r.action),
    detail: await safeDec(r.detail)
  })));
  return { j, changed, logs: logs.reverse() };   // الأحدث الأول
}

// تجميع المستندات المقسمة لكل عضو
async function assembleDocs(rows) {
  const groups = {};
  for (const d of rows) {
    const g = groups[d.memberId] || (groups[d.memberId] = {});
    (g[d.docType] || (g[d.docType] = [])).push(d);
  }
  const out = {};
  for (const id of Object.keys(groups)) {
    const o = emptyDocs();
    for (const t of DOC_TYPES) {
      const parts = (groups[id][t] || []).slice().sort((a, b) => Number(a.index) - Number(b.index));
      o[t] = (await Promise.all(parts.map(p => safeDec(p.data)))).join('');
    }
    out[id] = o;
  }
  return out;
}

// صور عضو واحد: بتتحمل عند فتح البطاقة / الطباعة / التعديل
async function loadDocsFor(memberId) {
  if (memberDocs[memberId]) return memberDocs[memberId];
  const j = await getJson('?action=docs&memberId=' + encodeURIComponent(memberId));
  const all = await assembleDocs(j.docs || []);
  memberDocs[memberId] = all[memberId] || emptyDocs();
  return memberDocs[memberId];
}

async function loadAllDocs() {
  const j = await getJson('?action=docs');
  docsIndex = await assembleDocs(j.docs || []);
  return docsIndex;
}

/* ==================================================================
   💾 الكاش المحلي (بيتحمل بسرعة أول ما الصفحة تفتح)
   ================================================================== */
async function persistLocal() {
  try {
    // الصور مش بتتحفظ في الكاش (بتتحمل من الشيت عند الحاجة)
    const slim = { ...db, members: db.members.map(m => {
      const { photo, idFront, idBack, partyCard, ...rest } = m;
      return rest;
    }) };
    localStorage.setItem(STORE_KEY, await encrypt(slim));
  } catch (e) {
    toast('المساحة المحلية ممتلئة - البيانات محفوظة في الشيت', false);
  }
}

async function loadCache() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) db = { ...db, ...(await decrypt(raw)) };
  } catch (e) { /* كاش تالف - نتجاهله */ }
  db.pending = db.pending || [];
  db.members = db.members || [];
  db.users = db.users || [];
  db.logs = db.logs || [];
  db.hashes = db.hashes || {};
  db.auditQ = db.auditQ || [];
  db.lastSync = db.lastSync || 0;
  setSync('محلي');
}

// مزامنة مع الشيت في الخلفية (مش بتوقف الواجهة)
// مزامنة مع الشيت في الخلفية: بتجيب الأعضاء اللي اتغيروا بس
async function syncRemote() {
  if (syncBusy) return;
  syncBusy = true;
  try {
    const since = db.lastSync || 0;
    const { j, changed, logs } = await loadRemote(since);
    const incremental = !!since && Array.isArray(j.ids);
    const delIds = new Set(db.pending.filter(p => p.op === 'delete').map(p => p.id));
    const saveIds = new Set(db.pending.filter(p => p.op === 'save').map(p => p.id));
    const localById = Object.fromEntries(db.members.map(m => [m.id, m]));
    const changedById = Object.fromEntries(changed.map(m => [m.id, m]));

    let members;
    if (!incremental) {
      members = changed.filter(m => !delIds.has(m.id));
    } else {
      const alive = new Set(j.ids);
      members = db.members.filter(m => alive.has(m.id) && !delIds.has(m.id))
        .map(m => changedById[m.id] || m);
      const have = new Set(members.map(m => m.id));
      changed.forEach(c => { if (!have.has(c.id) && !delIds.has(c.id)) members.push(c); });
    }
    // أي تعديل لسه ما اتبعتش للشيت بيفضل هو الأساس
    members = members.map(m => (saveIds.has(m.id) && localById[m.id]) ? localById[m.id] : m);
    for (const id of saveIds) {
      if (localById[id] && !members.some(m => m.id === id)) members.push(localById[id]);
    }

    const users = (j.users || []).map(u => ({
      username: String(u.username),
      hash: '',
      role: String(u.role || 'user'),
      name: String(u.name || ''),
      active: String(u.active).toUpperCase() !== 'FALSE',
      perms: parsePerms(u.perms)
    }));
    const shiakhat = (j.settings || []).map(String).filter(Boolean);
    const unsent = new Set(db.auditQ.map(e => e.id));
    const localUnsent = db.logs.filter(e => unsent.has(e.id));
    const serverLogs = logs.filter(e => !unsent.has(e.id));

    db = {
      ...db,
      members,
      users: db.pending.some(p => p.op === 'users') ? db.users : users,
      shiakhat: db.pending.some(p => p.op === 'settings') ? db.shiakhat : (shiakhat.length ? shiakhat : DEFAULT_SHIAKHAT),
      logs: [...localUnsent, ...serverLogs].slice(0, LOG_LIMIT),
      lastSync: Number(j.serverTime) || Date.now()
    };
    await persistLocal();
    setSync('متصل');
    await syncPending();
    await flushAudit();
    if (session) {
      refreshSession();
      if (session) refreshViews();
    }
  } catch (e) {
    setSync('بدون اتصال');
  } finally {
    syncBusy = false;
  }
}

/* ==================================================================
   📜 سجل المراقبة
   ================================================================== */
let persistTimer = null, auditTimer = null;
function persistSoon() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(persistLocal, 400);
}
function scheduleAudit(delay = 1500) {
  clearTimeout(auditTimer);
  auditTimer = setTimeout(flushAudit, delay);
}

async function log(action, detail = '') {
  const entry = {
    id: uid(),
    at: new Date().toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'medium' }),
    user: session?.username || '-',
    role: session?.role || '-',
    action,
    detail
  };
  db.logs.unshift(entry);
  db.logs = db.logs.slice(0, LOG_LIMIT);
  db.auditQ = db.auditQ.concat(entry).slice(-2000);
  persistSoon();
  scheduleAudit();
}

async function flushAudit() {
  if (!db.auditQ.length || !session) return;
  const batch = db.auditQ.slice(0, 200);
  const rows = [];
  for (const e of batch) {
    const row = { id: e.id };
    for (const k of ['at', 'user', 'role', 'action', 'detail']) row[k] = await encText(e[k]);
    rows.push(row);
  }
  const ok = await remote({ action: 'appendAuditBatch', rows });
  if (ok) {
    const sent = new Set(batch.map(e => e.id));
    db.auditQ = db.auditQ.filter(e => !sent.has(e.id));
    await persistLocal();
    if (db.auditQ.length) scheduleAudit();
  } else {
    scheduleAudit(15000);   // نعيد المحاولة بعد شوية
  }
}

/* ==================================================================
   🔑 الدخول والخروج واستعادة الجلسة بعد التحديث
   ================================================================== */
async function login(uname, pass) {
  const hash = await sha256Hex(PASS_SALT + '|' + pass);
  try {
    const j = await callApi({ action: 'login', username: uname, hash });
    db.hashes = { ...(db.hashes || {}), [j.user.username]: hash };
    return { user: { ...j.user, hash } };
  } catch (e) {
    if (e.message === 'bad credentials') return null;
    if (e.message === 'disabled') return { disabled: true };
    // مفيش نت: نتحقق من الكاش المحلي
    const u = db.users.find(x => x.username === uname);
    if (!u || !db.hashes[uname] || db.hashes[uname] !== hash) return null;
    if (!u.active) return { disabled: true };
    return { user: { ...u, hash } };
  }
}

function saveNav() {
  if (!session) return;
  try {
    sessionStorage.setItem(NAV_KEY, JSON.stringify({
      u: session.username, h: session.hash, view, filters, y: Math.round(window.scrollY)
    }));
  } catch (e) { /* تجاهل */ }
}

function readNav() {
  try { return JSON.parse(sessionStorage.getItem(NAV_KEY) || 'null'); } catch (e) { return null; }
}

// بعد التحديث: نرجع لنفس الحساب ونفس الصفحة ونفس مكان السكرول
function restoreSession() {
  const nav = readNav();
  if (!nav || !nav.h) return false;
  const u = db.users.find(x => x.username === nav.u && x.active);
  if (!u) return false;
  session = { username: u.username, role: u.role, name: u.name, perms: u.perms, hash: nav.h };
  view = (nav.view && VIEW_TYPES.includes(nav.view.type)) ? nav.view : { type: 'home' };
  filters = { ...filters, ...(nav.filters || {}) };
  enterApp();
  if (nav.y) requestAnimationFrame(() => window.scrollTo(0, nav.y));
  return true;
}

function enterApp() {
  $('#login').hidden = true;
  $('#app').hidden = false;
  applyRole();
  renderAll();
}

async function logout() {
  if (session) { await log('تسجيل خروج'); await flushAudit(); }
  session = null;
  view = { type: 'home' };
  filters = { q: '', shk: '', month: '', year: '' };
  sessionStorage.removeItem(NAV_KEY);
  $('#loginForm').reset();
  closeModal();
  toggleSide(false);
  $('#app').hidden = true;
  $('#login').hidden = false;
}

function refreshSession() {
  const u = db.users.find(x => x.username === session.username);
  if (!u || !u.active) {
    toast('تم تعطيل حسابك - تواصل مع الأدمن', false);
    logout();
    return;
  }
  session = { username: u.username, role: u.role, name: u.name, perms: u.perms, hash: session.hash };
}

function applyRole() {
  $('#roleBadge').textContent = (isAdmin() ? '👑 أدمن' : '✍️ مستخدم') + ' · ' + session.name;
}

/* ==================================================================
   🧭 القائمة الجانبية
   ================================================================== */
function navGroups() {
  const groups = [];
  if (can('members.view')) {
    groups.push({ title: 'الرئيسية', items: [
      { key: 'home', icon: '🏠', label: 'كل الأعضاء', color: '#3A86FF', count: db.members.length }
    ] });
  }
  const dbItems = [];
  if (can('db.docs')) dbItems.push({ key: 'docs', icon: '🖼️', label: 'المستندات', color: '#7C3AED' });
  if (can('db.users')) dbItems.push({ key: 'users', icon: '🔐', label: 'الصلاحيات', color: '#F59E0B', count: db.users.length });
  if (can('db.settings')) dbItems.push({ key: 'settings', icon: '⚙️', label: 'الإعدادات', color: '#10B981' });
  if (can('db.logs')) dbItems.push({ key: 'logs', icon: '📜', label: 'سجل المراقبة', color: '#EF4444' });
  if (dbItems.length) groups.push({ title: 'قاعدة البيانات', items: dbItems });

  const tools = [];
  if (can('members.export')) tools.push({ key: 'export', action: true, icon: '📊', label: 'تصدير Excel', color: '#059669' });
  if (isAdmin()) tools.push({ key: 'import', action: true, icon: '📥', label: 'استيراد أعضاء من شيت', color: '#0891B2' });
  if (can('backup')) tools.push({ key: 'backup', action: true, icon: '💾', label: 'نسخ احتياطي / استيراد', color: '#0EA5E9' });
  if (tools.length) groups.push({ title: 'أدوات', items: tools });
  return groups;
}

function renderSide() {
  $('#side').innerHTML = `
    <div class="side-head">
      <div class="logo-chip sm"><img src="logo.png" alt="" onerror="this.parentElement.hidden=true"></div>
      <div><b>مستقبل وطن</b><small>${esc(session?.name || '')}</small></div>
    </div>
    ${navGroups().map(g => `
      <div class="nav-title">${g.title}</div>
      ${g.items.map(it => `
        <button class="nav ${view.type === it.key ? 'on' : ''}" data-act="${it.action ? it.key : 'go'}" data-key="${esc(it.key)}" style="--c:${it.color}">
          <span class="nav-ic">${it.icon}</span>
          <span class="nav-l">${esc(it.label)}</span>
          ${it.count !== undefined ? `<b class="nav-n">${it.count}</b>` : ''}
        </button>`).join('')}`).join('')}
    <button class="nav out" data-act="logout"><span class="nav-ic">🚪</span><span class="nav-l">تسجيل الخروج</span></button>`;
}

function go(key) {
  view = { type: key };
  toggleSide(false);
  renderAll();
}

function toggleSide(open) {
  $('#side').classList.toggle('open', !!open);
  $('#scrim').hidden = !open;
}

/* ==================================================================
   🖥️ العرض
   ================================================================== */
function allowedView() {
  return can(PERM_FOR_VIEW[view.type]);
}

function renderAll() {
  if (!session) return;
  if (!allowedView()) view = { type: 'home' };
  renderSide();
  renderHead();
  renderToolbar();
  renderStats();
  renderMain();
  setSync(db.pending.length ? 'بدون اتصال' : 'متصل');
  saveNav();
}

// تحديث الأقسام من غير ما يتلغي البحث أو الكتابة
function refreshViews() {
  if (!session) return;
  if (!allowedView()) view = { type: 'home' };
  renderSide();
  renderHead();
  renderStats();
  renderMain();
}

function scopeMembers() {
  return filters.shk ? db.members.filter(m => m.shiakha === filters.shk) : db.members;
}

function filtered() {
  const q = filters.q.trim().toLowerCase();
  return scopeMembers().filter(m =>
    (!q || (m.name || '').toLowerCase().includes(q) || String(m.nid).includes(q) || String(m.membershipNo).toLowerCase().includes(q)) &&
    (!filters.month || String(birthMonth(m)) === String(filters.month)) &&
    (!filters.year || birthYear(m) === String(filters.year))
  );
}

function yearsList() {
  return [...new Set(db.members.map(birthYear).filter(Boolean))].sort((a, b) => b - a);
}

function renderHead() {
  const T = { home: 'كل الأعضاء', docs: 'المستندات', users: 'الصلاحيات', settings: 'الإعدادات', logs: 'سجل المراقبة' };
  const sub = view.type === 'home' ? 'جميع الشياخات والأمانات' : 'قاعدة البيانات';
  const count = view.type === 'home' ? filtered().length + ' عضو' : '';
  $('#pageHead').innerHTML = `
    <div class="page-head">
      <button class="btn sec sm menu" data-act="menu" aria-label="القائمة">☰</button>
      <div><h2>${esc(T[view.type] || '')}</h2><small>${esc(sub)}</small></div>
      <span class="count-pill">${count}</span>
    </div>`;
}

function renderToolbar() {
  const tb = $('#toolbar');
  if (view.type === 'home') {
    tb.innerHTML = `
      <div class="search"><input id="q" type="search" placeholder="بحث بالاسم أو الرقم القومي أو رقم العضوية" value="${esc(filters.q)}" autocomplete="off"></div>
      <select id="fMonth" class="sel" aria-label="شهر الميلاد"><option value="">كل الشهور</option>${MONTHS.map((m, i) => `<option value="${i + 1}" ${String(filters.month) === String(i + 1) ? 'selected' : ''}>${m}</option>`).join('')}</select>
      <select id="fYear" class="sel" aria-label="سنة الميلاد"><option value="">كل السنين</option>${yearsList().map(y => `<option ${String(filters.year) === y ? 'selected' : ''}>${y}</option>`).join('')}</select>
      <div class="tools">
        ${can('members.add') ? `<button class="btn" data-act="add">➕ إضافة عضو</button>` : ''}
        ${can('members.export') ? `<button class="btn sec" data-act="export">📊 Excel</button>` : ''}
      </div>`;
  } else if (view.type === 'users') {
    tb.innerHTML = isAdmin() ? `<div class="tools"><button class="btn" data-act="newUser">➕ إضافة مستخدم</button></div>` : '';
  } else {
    tb.innerHTML = '';
  }
}

function renderStats() {
  const el = $('#stats');
  if (!(view.type === 'home' && can('stats.view'))) { el.innerHTML = ''; return; }
  const cnt = {};
  db.members.forEach(m => { cnt[m.shiakha] = (cnt[m.shiakha] || 0) + 1; });
  el.innerHTML = `
    <div class="stat-bar" aria-label="تصفية حسب الشياخة">
      <button class="pill ${filters.shk ? '' : 'on'}" data-act="filter" data-v="">الكل <b>${db.members.length}</b></button>
      ${db.shiakhat.map((s, i) => `
        <button class="pill ${filters.shk === s ? 'on' : ''}" style="--c:${SHEET_COLORS[i % SHEET_COLORS.length]}" data-act="filter" data-v="${esc(s)}">
          ${esc(s)} <b>${cnt[s] || 0}</b>
        </button>`).join('')}
    </div>`;
}

function renderMain() {
  const main = $('#main');
  if (!allowedView()) { main.innerHTML = '<div class="empty-box"><span>🔒</span>لا تملك صلاحية عرض هذا القسم</div>'; return; }
  if (view.type === 'home') return renderMembers(main);
  if (view.type === 'docs') return renderDocs(main);
  if (view.type === 'users') return renderUsers(main);
  if (view.type === 'settings') return renderSettings(main);
  if (view.type === 'logs') return renderLogs(main);
}

function rowActs(m) {
  return `
    ${can('members.view') ? `<button class="ic" title="عرض" data-act="view" data-id="${esc(m.id)}">🔍</button>` : ''}
    ${can('members.edit') ? `<button class="ic" title="تعديل" data-act="edit" data-id="${esc(m.id)}">✏️</button>` : ''}
    ${can('members.print') ? `<button class="ic" title="طباعة" data-act="print" data-id="${esc(m.id)}">🖨️</button>` : ''}
    ${can('members.delete') ? `<button class="ic" title="حذف" data-act="del" data-id="${esc(m.id)}">🗑️</button>` : ''}`;
}

function renderMembers(main) {
  const cols = TABLE_COLS.filter(k => canField(k));
  const showActs = can('members.view') || can('members.edit') || can('members.print') || can('members.delete');
  const list = filtered();
  const colspan = cols.length + (showActs ? 1 : 0);
  main.innerHTML = `
    <div class="panel"><div class="tablewrap"><table>
      <thead><tr>
        ${cols.map(k => `<th>${FIELD_LABELS[k]}</th>`).join('')}
        ${showActs ? '<th>الإجراءات</th>' : ''}
      </tr></thead>
      <tbody>${list.map(m => `
        <tr>
          ${cols.map(k => `<td data-label="${FIELD_LABELS[k]}" ${LTR_KEYS.includes(k) ? 'dir="ltr"' : ''}>${k === 'name' ? `<b>${esc(m.name)}</b>` : esc(m[k])}</td>`).join('')}
          ${showActs ? `<td data-label="الإجراءات" class="acts">${rowActs(m)}</td>` : ''}
        </tr>`).join('') || `<tr><td colspan="${colspan || 1}" class="ph">لا توجد نتائج</td></tr>`}
      </tbody>
    </table></div></div>`;
}

function renderDocs(main) {
  if (!docsIndex) {
    main.innerHTML = '<div class="empty-box"><span>⏳</span>جارٍ تحميل المستندات...</div>';
    loadAllDocs()
      .then(() => { if (view.type === 'docs') renderMain(); })
      .catch(() => { main.innerHTML = '<div class="empty-box"><span>⚠️</span>تعذر تحميل المستندات، تأكد من الاتصال</div>'; });
    return;
  }
  const rows = [];
  db.members.forEach(m => {
    const d = docsIndex[m.id] || emptyDocs();
    DOC_TYPES.forEach(t => { if (d[t]) rows.push({ m, t, src: d[t], kb: Math.round(d[t].length * 0.75 / 1024) }); });
  });
  main.innerHTML = `
    <div class="panel"><div class="tablewrap"><table>
      <thead><tr><th>العضو</th><th>الشياخة</th><th>نوع المستند</th><th>الحجم</th><th>معاينة</th></tr></thead>
      <tbody>${rows.map(r => `
        <tr>
          <td data-label="العضو"><b>${esc(r.m.name)}</b></td>
          <td data-label="الشياخة">${esc(r.m.shiakha)}</td>
          <td data-label="النوع">${DOC_LABELS[r.t]}</td>
          <td data-label="الحجم" dir="ltr">${r.kb} KB</td>
          <td data-label="معاينة" class="acts">${can('docs.view')
            ? `<button class="ic" title="معاينة" data-act="zoom" data-src="${r.src}">🖼️</button>` : '—'}</td>
        </tr>`).join('') || '<tr><td colspan="5" class="ph">لا توجد مستندات</td></tr>'}
      </tbody>
    </table></div></div>`;
}

function renderUsers(main) {
  main.innerHTML = `
    <div class="panel"><div class="tablewrap"><table>
      <thead><tr><th>اسم المستخدم</th><th>الاسم</th><th>الدور</th><th>الحالة</th><th>الإجراءات</th></tr></thead>
      <tbody>${db.users.map(u => `
        <tr>
          <td data-label="المستخدم" dir="ltr">${esc(u.username)}</td>
          <td data-label="الاسم">${esc(u.name)}</td>
          <td data-label="الدور">${u.role === 'admin' ? '👑 أدمن' : 'مستخدم'}</td>
          <td data-label="الحالة"><span class="tag ${u.active ? 'ok' : 'off'}">${u.active ? 'مفعّل' : 'معطّل'}</span></td>
          <td data-label="الإجراءات" class="acts">
            ${isAdmin() ? `<button class="btn sm sec" data-act="editUser" data-u="${esc(u.username)}">✏️ صلاحيات</button>` : ''}
            ${isAdmin() ? `<button class="btn sm ${u.active ? 'danger' : ''}" data-act="toggleUser" data-u="${esc(u.username)}" ${u.username === session.username ? 'disabled' : ''}>${u.active ? 'تعطيل' : 'تفعيل'}</button>` : ''}
          </td>
        </tr>`).join('')}
      </tbody>
    </table></div></div>`;
}

function renderSettings(main) {
  main.innerHTML = `
    <div class="grid2">
      <div class="panel pad">
        <h3>🏛️ الشياخات / الأمانات</h3>
        <div class="chips">${db.shiakhat.map((s, i) => `
          <span class="chip-x" style="--c:${SHEET_COLORS[i % SHEET_COLORS.length]}">${esc(s)}
            ${isAdmin() ? `<button data-act="rmShk" data-i="${i}" title="حذف">✕</button>` : ''}</span>`).join('')}
        </div>
        ${isAdmin() ? `
          <form id="shkForm" class="addrow">
            <input id="newShk" placeholder="اسم شياخة / أمانة جديدة" autocomplete="off">
            <button class="btn sm" type="submit">إضافة</button>
          </form>` : ''}
        <small class="hint">كل شياخة بيتعمل لها مكان تلقائي عند أول عضو يتضاف فيها.</small>
      </div>
      <div class="panel pad">
        <h3>👥 تعطيل المستخدمين</h3>
        ${db.users.map(u => `
          <div class="urow">
            <div><b>${esc(u.name)}</b><small dir="ltr">${esc(u.username)}</small></div>
            ${isAdmin() ? `<button class="btn sm ${u.active ? 'danger' : ''}" data-act="toggleUser" data-u="${esc(u.username)}" ${u.username === session.username ? 'disabled' : ''}>${u.active ? 'تعطيل' : 'تفعيل'}</button>` : `<span class="tag ${u.active ? 'ok' : 'off'}">${u.active ? 'مفعّل' : 'معطّل'}</span>`}
          </div>`).join('')}
      </div>
    </div>`;
}

function renderLogs(main) {
  main.innerHTML = `
    <div class="panel"><div class="tablewrap"><table>
      <thead><tr><th>التوقيت</th><th>المستخدم</th><th>العملية</th><th>التفاصيل</th></tr></thead>
      <tbody>${db.logs.slice(0, 300).map(l => `
        <tr>
          <td data-label="التوقيت">${esc(l.at)}</td>
          <td data-label="المستخدم">${esc(l.user)}</td>
          <td data-label="العملية">${esc(l.action)}</td>
          <td data-label="التفاصيل">${esc(l.detail)}</td>
        </tr>`).join('') || '<tr><td colspan="4" class="ph">لا توجد سجلات</td></tr>'}
      </tbody>
    </table></div></div>`;
}

/* ==================================================================
   🪟 النوافذ
   ================================================================== */
function openModal(html) {
  const m = $('#modal');
  m.innerHTML = html;
  m.hidden = false;
}

function closeModal() {
  $('#modal').hidden = true;
  $('#modal').innerHTML = '';
  draft = {};
  editingId = null;
  draftDocsLoaded = true;
}

async function openForm(id) {
  if (!can(id ? 'members.edit' : 'members.add')) return;
  const m = id ? db.members.find(x => x.id === id) : null;
  if (id && !m) return;

  editingId = id || null;
  draftDocsLoaded = true;
  draftDocsDirty = false;
  draft = emptyDocs();
  if (id) {
    try {
      draft = { ...(await loadDocsFor(id)) };
    } catch (e) {
      draftDocsLoaded = false;
      toast('تعذر تحميل الصور - الصور الحالية هتفضل كما هي', false);
    }
  }

  const v = k => { const x = m?.[k]; return x === 'لا' ? '' : esc(x ?? ''); };
  const sel = (arr, cur) => arr.map(o => `<option ${o === cur ? 'selected' : ''}>${esc(o)}</option>`).join('');
  const up = k => `
    <label class="up">
      <span class="up-t">${DOC_LABELS[k]}</span>
      <input type="file" accept="image/*" data-up="${k}" hidden>
      <div class="prev" id="pv-${k}">${draft[k] ? `<img src="${draft[k]}" alt="">` : '<span>📷 اضغط للرفع</span>'}</div>
    </label>`;

  openModal(`
    <div class="modal-box">
      <button class="x" data-act="close">✕</button>
      <h2>${id ? 'تعديل بيانات العضو' : 'إضافة عضو جديد'}</h2>
      ${can('members.scan') ? `
        <div class="scanbar">
          <button type="button" class="btn sec sm" data-act="scan">📷 قراءة من صورة البطاقة</button>
          <input type="file" id="scanFile" accept="image/*" hidden>
          <small>صوّر البطاقة أو اختر صورة، وراجع البيانات قبل الحفظ</small>
        </div>` : ''}
      <form id="mForm" class="fgrid" novalidate>
        <label>رقم العضوية<input name="membershipNo" value="${v('membershipNo')}" required></label>
        <label class="wide">الاسم رباعي<input name="name" value="${v('name')}" required></label>
        <label>الرقم القومي (14 رقم)<input name="nid" value="${v('nid')}" maxlength="14" inputmode="numeric" dir="ltr" required></label>
        <label>تاريخ الميلاد <small>(تلقائي من الرقم القومي)</small><input type="date" name="birth" value="${v('birth')}" readonly></label>
        <label>المحافظة <small>(تلقائي من الرقم القومي)</small><select name="gov">${sel(GOVS, m?.gov || govFromNid(m?.nid))}</select></label>
        <label>رقم الموبايل (11 رقم)<input name="phone" value="${v('phone')}" maxlength="11" inputmode="numeric" dir="ltr" required></label>
        <label>المؤهل الدراسي<input name="qualification" value="${v('qualification')}"></label>
        <label>الموقع الحزبي<input name="party" value="${v('party')}"></label>
        <label>الشياخة / الأمانة<select name="shiakha" required><option value="">اختر...</option>${sel(db.shiakhat, m?.shiakha)}</select></label>
        <label>النقابة <small>(فارغ = لا)</small><input name="union" value="${v('union')}"></label>
        <label>النادي <small>(فارغ = لا)</small><input name="club" value="${v('club')}"></label>
        <label class="wide">العنوان بالكامل<textarea name="address" rows="2">${v('address')}</textarea></label>
      </form>
      <div class="uploads">${DOC_TYPES.map(up).join('')}</div>
      <div class="foot">
        <button class="btn" form="mForm" type="submit">💾 حفظ</button>
        <button class="btn sec" data-act="close">إلغاء</button>
      </div>
    </div>`);
}

function validate(d, editId) {
  if (!d.membershipNo) return 'رقم العضوية مطلوب';
  if (db.members.some(m => m.membershipNo === d.membershipNo && m.id !== editId)) return 'رقم العضوية مسجل مسبقاً';
  if (d.name.split(' ').length < 4) return 'الاسم يجب أن يكون رباعياً';
  if (!/^\d{14}$/.test(d.nid)) return 'الرقم القومي يجب أن يكون 14 رقماً';
  if (!birthFromNid(d.nid)) return 'الرقم القومي غير صالح (لا يمكن استخراج تاريخ الميلاد)';
  if (db.members.some(m => m.nid === d.nid && m.id !== editId)) return 'الرقم القومي مسجل مسبقاً';
  if (!/^01[0-9]{9}$/.test(d.phone)) return 'رقم الموبايل يجب أن يكون 11 رقماً ويبدأ بـ 01';
  if (!d.shiakha) return 'اختر الشياخة / الأمانة';
  return '';
}

async function saveMember(e) {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target));
  const nid = toLatin(f.nid).trim();
  const data = {
    membershipNo: toLatin(f.membershipNo).trim(),
    name: f.name.trim().replace(/\s+/g, ' '),
    nid,
    birth: birthFromNid(nid),
    gov: f.gov,
    phone: toLatin(f.phone).trim(),
    qualification: f.qualification.trim(),
    party: f.party.trim(),
    shiakha: f.shiakha,
    union: val(f.union),
    club: val(f.club),
    address: f.address.trim()
  };

  const err = validate(data, editingId);
  if (err) return toast(err, false);

  const old = editingId ? db.members.find(x => x.id === editingId) : null;
  const rec = {
    ...(old || { id: uid(), createdAt: new Date().toISOString(), createdBy: session.username }),
    ...data,
    updatedAt: Date.now(),
    updatedBy: session.username
  };
  const i = db.members.findIndex(x => x.id === rec.id);
  if (i >= 0) db.members[i] = rec; else db.members.push(rec);

  // الصور بتتبعت بس لو اتغيرت
  const docs = { photo: draft.photo || '', idFront: draft.idFront || '', idBack: draft.idBack || '', partyCard: draft.partyCard || '' };
  const withDocs = draftDocsLoaded && draftDocsDirty;
  if (withDocs) memberDocs[rec.id] = docs;

  queue('save', rec.id);
  if (withDocs) queue('docs', rec.id);
  persistSoon();
  log(i >= 0 ? 'تعديل بيانات عضو' : 'إضافة عضو', rec.name + ' - ' + rec.membershipNo);
  closeModal();
  renderAll();
  toast('تم الحفظ ✓ - جارٍ المزامنة مع الشيت');

  const ok = await pushMember(rec, withDocs ? docs : null);
  toast(ok ? 'تمت المزامنة مع الشيت ✓' : 'هيتزامن تلقائياً لما النت يرجع', ok);
}

// إرسال عضو (+ صوره لو اتغيرت) في طلب واحد
async function pushMember(rec, docs) {
  const payload = { action: 'saveMember', id: rec.id, sheet: rec.shiakha || 'غير محدد', row: await encodeMember(rec) };
  if (docs) payload.docs = await encodeDocs(rec.id, docs);
  const ok = await remote(payload);
  if (ok) {
    unqueue(rec.id, 'save');
    if (docs) unqueue(rec.id, 'docs');
  }
  return ok;
}

async function openCard(id) {
  const m = db.members.find(x => x.id === id);
  if (!m) return;
  const rows = Object.keys(FIELD_LABELS).filter(k => k !== 'name' && canField(k));

  openModal(`
    <div class="modal-box wide">
      <button class="x" data-act="close">✕</button>
      <div class="split">
        <div class="info">
          <div class="chip">${esc(m.shiakha)}</div>
          <h2>${canField('name') ? esc(m.name) : '—'}</h2>
          <dl>${rows.map(k => `
            <div class="${k === 'address' ? 'wide-dd' : ''}"><dt>${FIELD_LABELS[k]}</dt><dd>${esc(m[k]) || '-'}</dd></div>`).join('')}</dl>
          <div class="foot">
            ${can('members.edit') ? `<button class="btn sec sm" data-act="edit" data-id="${m.id}">✏️ تعديل</button>` : ''}
            ${can('members.print') ? `<button class="btn sm" data-act="print" data-id="${m.id}">🖨️ طباعة</button>` : ''}
            ${can('members.delete') ? `<button class="btn danger sm" data-act="del" data-id="${m.id}">🗑️ حذف</button>` : ''}
          </div>
        </div>
        <div class="docs" id="docsBox">
          ${can('docs.view') ? '<div class="ph">⏳ جارٍ تحميل الصور...</div>' : '<div class="ph">لا تملك صلاحية عرض المستندات</div>'}
        </div>
      </div>
    </div>`);

  if (!can('docs.view')) return;
  try {
    const d = await loadDocsFor(id);
    const box = $('#docsBox');
    if (box) box.innerHTML = docsBlock(d);
  } catch (e) {
    const box = $('#docsBox');
    if (box) box.innerHTML = '<div class="ph">تعذر تحميل الصور، تأكد من الاتصال</div>';
  }
}

function docsBlock(d) {
  const img = (src, t) => `
    <div class="doc">
      ${src ? `<img src="${src}" alt="${esc(t)}" title="اضغط للتكبير" data-act="zoom" data-src="${src}">` : '<div class="ph">لا توجد صورة</div>'}
      <span>${t}</span>
    </div>`;
  return `
    ${img(d.photo, DOC_LABELS.photo)}
    <div class="pair">${img(d.idFront, DOC_LABELS.idFront)}${img(d.idBack, DOC_LABELS.idBack)}</div>
    ${img(d.partyCard, DOC_LABELS.partyCard)}`;
}

/* ==================================================================
   👥 المستخدمين والصلاحيات (أدمن)
   ================================================================== */
function permGroup(title, keys, perms) {
  return `
    <fieldset class="pg">
      <legend>${title}</legend>
      ${keys.map(k => `
        <label class="pchk"><input type="checkbox" form="userForm" name="${k}" ${perms[k] ? 'checked' : ''}><span>${ALL_PERMS[k]}</span></label>`).join('')}
    </fieldset>`;
}

function openUserForm(username) {
  if (!isAdmin()) return;
  const u = username ? db.users.find(x => x.username === username) : null;
  const perms = u ? (u.role === 'admin' ? Object.fromEntries(Object.keys(ALL_PERMS).map(k => [k, true])) : (u.perms || {})) : DEFAULT_USER_PERMS;

  openModal(`
    <div class="modal-box wide">
      <button class="x" data-act="close">✕</button>
      <h2>${u ? 'صلاحيات: ' + esc(u.name) : 'مستخدم جديد'}</h2>
      <form id="userForm" class="fgrid" novalidate>
        <label>اسم المستخدم (إنجليزي)<input name="username" value="${esc(u?.username || '')}" ${u ? 'readonly' : ''} dir="ltr" required></label>
        <label>الاسم الظاهر<input name="name" value="${esc(u?.name || '')}" required></label>
        <label>الدور
          <select name="role">
            <option value="user" ${u?.role !== 'admin' ? 'selected' : ''}>مستخدم (صلاحيات مخصصة)</option>
            <option value="admin" ${u?.role === 'admin' ? 'selected' : ''}>أدمن (كل الصلاحيات)</option>
          </select>
        </label>
        <label>كلمة المرور ${u ? '<small>(فاضية = بدون تغيير)</small>' : ''}
          <input name="password" type="password" autocomplete="new-password" ${u ? '' : 'required'}>
        </label>
        <label class="pchk-row wide"><input type="checkbox" form="userForm" name="__active" ${!u || u.active ? 'checked' : ''}><span>الحساب مفعّل</span></label>
      </form>
      <div class="pgrid">
        ${permGroup('الأعضاء', ['members.view', 'members.add', 'members.edit', 'members.delete', 'members.print', 'members.export', 'members.scan'], perms)}
        ${permGroup('المستندات والإحصائيات والأدوات', ['docs.view', 'stats.view', 'backup'], perms)}
        ${permGroup('قاعدة البيانات', ['db.docs', 'db.users', 'db.settings', 'db.logs'], perms)}
        ${permGroup('ظهور بيانات العضو', Object.keys(FIELD_LABELS).map(f => 'field.' + f), perms)}
      </div>
      <div class="foot">
        <button class="btn" form="userForm" type="submit">💾 حفظ</button>
        <button class="btn sec" data-act="close">إلغاء</button>
      </div>
    </div>`);
}

async function saveUserForm(e) {
  e.preventDefault();
  if (!isAdmin()) return;
  const fd = new FormData(e.target);
  const username = String(fd.get('username') || '').trim();
  const name = String(fd.get('name') || '').trim();
  const role = fd.get('role') === 'admin' ? 'admin' : 'user';
  const pw = String(fd.get('password') || '');
  const existing = db.users.find(x => x.username === username);
  const active = fd.has('__active');

  if (!existing && !/^[A-Za-z0-9_.-]{3,30}$/.test(username)) return toast('اسم المستخدم إنجليزي من 3 إلى 30 حرف', false);
  if (!name) return toast('الاسم الظاهر مطلوب', false);
  if (!existing && pw.length < 6) return toast('كلمة السر 6 أحرف على الأقل', false);
  if (pw && pw.length < 6) return toast('كلمة السر 6 أحرف على الأقل', false);
  if (username === session.username && !active) return toast('ما تقدرش تعطّل حسابك', false);

  const perms = {};
  Object.keys(ALL_PERMS).forEach(k => { perms[k] = fd.has(k); });

  const u = existing || { username, hash: '', perms: {} };
  Object.assign(u, { name, role, active, perms });
  if (pw) {
    u.hash = await sha256Hex(PASS_SALT + '|' + pw);
    u.newHash = u.hash;
    db.hashes = { ...(db.hashes || {}), [username]: u.hash };   // للدخول بدون نت
    if (username === session.username) session.hash = u.hash;  // عشان الكتابات بعد كده متتقفلش
  }
  if (!existing) db.users.push(u);

  await persistLocal();
  const ok = await saveUserRemote(u);
  if (!ok) queue('users', '');
  await log(existing ? 'تعديل صلاحيات مستخدم' : 'إضافة مستخدم', username);
  closeModal();
  renderAll();
  toast(ok ? 'تم حفظ المستخدم ✓' : 'تم الحفظ محلياً - هيتزامن تلقائياً', ok);
}

async function toggleUser(username) {
  if (!isAdmin()) return;
  const u = db.users.find(x => x.username === username);
  if (!u || u.username === session.username) return;
  u.active = !u.active;
  await persistLocal();
  const ok = await saveUserRemote(u);
  if (!ok) queue('users', '');
  await log(u.active ? 'تفعيل مستخدم' : 'تعطيل مستخدم', u.username);
  renderAll();
  toast(u.active ? 'تم تفعيل الحساب' : 'تم تعطيل الحساب', ok);
}

async function saveShiakhat(list) {
  db.shiakhat = list;
  await persistLocal();
  const ok = await remote({ action: 'saveSettings', list });
  if (!ok) queue('settings', '');
  renderAll();
}

async function addShk(e) {
  e.preventDefault();
  const v = $('#newShk').value.trim().replace(/\s+/g, ' ');
  if (!v) return;
  if (db.shiakhat.includes(v)) return toast('الاسم موجود بالفعل', false);
  await saveShiakhat([...db.shiakhat, v]);
  await log('إضافة شياخة', v);
  toast('تمت الإضافة');
}

async function removeShk(i) {
  if (!isAdmin()) return;
  const name = db.shiakhat[i];
  if (!confirm(`حذف "${name}" من القائمة؟ الأعضاء اللي فيها هيفضلوا محفوظين.`)) return;
  await saveShiakhat(db.shiakhat.filter((_, k) => k !== i));
  await log('حذف شياخة من القائمة', name);
  toast('تم الحذف من القائمة');
}

/* ==================================================================
   🗑️ حذف + 🖨️ طباعة + 📊 Excel
   ================================================================== */
async function delMember(id) {
  if (!can('members.delete')) return;
  const m = db.members.find(x => x.id === id);
  if (!m) return;
  if (!confirm(`حذف العضو "${m.name}" نهائياً؟`)) return;
  db.members = db.members.filter(x => x.id !== id);
  delete memberDocs[id];
  docsIndex = null;
  await persistLocal();
  const ok = await remote({ action: 'deleteMember', id });
  if (ok) unqueue(id); else queue('delete', id);
  await log('حذف عضو', m.name + ' - ' + m.membershipNo);
  closeModal();
  renderAll();
  toast('تم الحذف', ok);
}

function printTemplate(m) {
  const fields = Object.keys(FIELD_LABELS).filter(k => k !== 'address' && canField(k));
  const docs = ['idFront', 'idBack', 'partyCard'].filter(k => m[k]);
  return `
    <div class="sheet"><div class="fit">
      <div class="phead">
        <img src="logo.png" alt="" onerror="this.remove()">
        <div><h2>مستقبل وطن</h2><p>بطاقة عضوية رسمية</p></div>
        <span class="pnum">${esc(m.membershipNo)}</span>
      </div>
      <div class="pmain">
        ${m.photo ? `<img class="pphoto" src="${m.photo}" alt="">` : '<div class="pphoto empty"></div>'}
        <table class="pt">
          ${fields.map(k => `<tr><th>${FIELD_LABELS[k]}</th><td dir="${LTR_KEYS.includes(k) ? 'ltr' : 'rtl'}">${esc(m[k])}</td></tr>`).join('')}
        </table>
      </div>
      ${canField('address') ? `<div class="paddr"><b>العنوان:</b> ${esc(m.address)}</div>` : ''}
      ${docs.length ? `<div class="pdocs">${docs.map(k => `
        <figure><img src="${m[k]}" alt=""><figcaption>${DOC_LABELS[k]}</figcaption></figure>`).join('')}</div>` : ''}
      <div class="pfoot">
        <span>طُبعت بواسطة: ${esc(session.name)} · ${new Date().toLocaleDateString('ar-EG')}</span>
        <span class="stamp">مختوم ومعتمد</span>
      </div>
    </div></div>`;
}

async function printMember(id) {
  if (!can('members.print')) return;
  const m = db.members.find(x => x.id === id);
  if (!m) return;
  toast('جارٍ تجهيز البروفايل...');
  let docs = emptyDocs();
  try { docs = await loadDocsFor(id); } catch (e) { /* نطبع من غير الصور */ }
  const area = $('#print-area');
  area.innerHTML = printTemplate({ ...m, ...docs });
  area.classList.add('measure');
  const sheet = area.querySelector('.sheet');
  const fit = area.querySelector('.fit');
  const s = Math.min(1, sheet.clientHeight / fit.scrollHeight, sheet.clientWidth / fit.scrollWidth);
  fit.style.transform = `scale(${s})`;
  area.classList.remove('measure');
  document.body.classList.add('print-ok');
  log('طباعة بروفايل عضو', m.name + ' - ' + m.membershipNo);
  setTimeout(() => window.print(), 80);
}
window.addEventListener('afterprint', () => document.body.classList.remove('print-ok'));

function exportExcel() {
  if (!can('members.export')) return;
  const list = filtered();
  const cols = FIELDS.filter(k => canField(k) || k.startsWith('created') || k.startsWith('updated'));
  const headerOf = k => FIELD_LABELS[k] || ({ createdAt: 'تاريخ الإضافة', updatedAt: 'آخر تعديل', createdBy: 'أضيف بواسطة', updatedBy: 'عُدّل بواسطة' })[k];
  const c = v => `<Cell><Data ss:Type="String">${esc(v)}</Data></Cell>`;
  const rows = [
    `<Row ss:StyleID="h">${cols.map(k => c(headerOf(k))).join('')}</Row>`,
    ...list.map(m => `<Row>${cols.map(k => c(k === 'updatedAt' ? fmtTs(m[k]) : m[k])).join('')}</Row>`)
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Styles><Style ss:ID="h"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#0044CC" ss:Pattern="Solid"/><Alignment ss:Horizontal="Center"/></Style></Styles>
<Worksheet ss:Name="الأعضاء"><Table>${rows.join('')}</Table>
<x:WorksheetOptions><x:DisplayRightToLeft/></x:WorksheetOptions></Worksheet></Workbook>`;
  const blob = new Blob(['\uFEFF' + xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `mostakbal-watan-${new Date().toISOString().slice(0, 10)}.xls`;
  a.click();
  URL.revokeObjectURL(a.href);
  log('تصدير Excel', list.length + ' عضو');
  toast('تم تصدير الملف');
}

/* ==================================================================
   💼 النسخ الاحتياطي المشفر
   ================================================================== */
function openBackup() {
  if (!can('backup')) return;
  openModal(`
    <div class="modal-box">
      <button class="x" data-act="close">✕</button>
      <h2>نسخ احتياطي مشفر</h2>
      <div class="foot">
        <button class="btn" data-act="exportBackup">⬇️ تصدير نسخة</button>
        <label class="btn sec" for="fileImport">⬆️ استيراد نسخة</label>
        <input type="file" id="fileImport" accept=".json" hidden>
      </div>
      <small class="hint">الملف مشفر بمفتاح النظام، ولا يُقرأ إلا من داخل النظام.</small>
    </div>`);
}

async function exportBackup() {
  if (!can('backup')) return;
  try {
    toast('جارٍ تجهيز النسخة...');
    const all = await loadAllDocs();
    const full = db.members.map(m => ({ ...m, ...(all[m.id] || emptyDocs()) }));
    const blob = new Blob([JSON.stringify({ v: 5, app: 'mostakbal-watan', data: await encrypt({ ...db, members: full }) })], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `mostakbal-watan-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    await log('تصدير نسخة احتياطية');
    toast('تم تصدير النسخة المشفرة');
  } catch (e) {
    toast('تعذر تجهيز النسخة، تأكد من الاتصال', false);
  }
}

async function importBackup(file) {
  if (!can('backup')) return;
  try {
    const j = JSON.parse(await file.text());
    const d = await decrypt(j.data);
    if (!confirm('سيتم دمج النسخة مع البيانات الحالية. متابعة؟')) return;
    for (const m of d.members || []) {
      const docs = { photo: m.photo || '', idFront: m.idFront || '', idBack: m.idBack || '', partyCard: m.partyCard || '' };
      const { photo, idFront, idBack, partyCard, ...slim } = m;
      const i = db.members.findIndex(x => x.id === slim.id);
      if (i >= 0) db.members[i] = slim; else db.members.push(slim);
      memberDocs[slim.id] = docs;
      const ok = await saveMemberRemote(slim);
      if (!ok) queue('save', slim.id);
      const okD = await saveDocsRemote(slim.id, docs);
      if (!okD) queue('docs', slim.id);
    }
    await persistLocal();
    await log('استيراد نسخة احتياطية', (d.members || []).length + ' عضو');
    closeModal();
    renderAll();
    toast('تم الاستيراد بنجاح');
  } catch (err) {
    toast('ملف النسخة غير صالح أو تالف', false);
  }
}

/* ==================================================================
   📥 استيراد أعضاء من شيت خارجي (أدمن) - مرة واحدة، ويتضافوا على الموجود
   ================================================================== */
const IMP_FIELDS = [
  ['membershipNo', 'رقم العضوية', ['رقم العضوية', 'عضوية', 'membershipno', 'membership', 'رقم العضويه']],
  ['name', 'الاسم رباعي', ['الاسم', 'اسم', 'name', 'fullname']],
  ['nid', 'الرقم القومي', ['الرقم القومي', 'الرقم القومى', 'القومي', 'nid', 'national', 'رقم قومي']],
  ['gov', 'المحافظة', ['المحافظة', 'محافظة', 'gov', 'governorate']],
  ['phone', 'الموبايل', ['الموبايل', 'موبايل', 'المحمول', 'الهاتف', 'تليفون', 'phone', 'mobile']],
  ['qualification', 'المؤهل الدراسي', ['المؤهل', 'qualification']],
  ['party', 'الموقع الحزبي', ['الموقع الحزبي', 'الحزبي', 'party']],
  ['shiakha', 'الشياخة / الأمانة', ['الشياخة', 'الامانة', 'شياخة', 'shiakha']],
  ['union', 'النقابة', ['النقابة', 'union']],
  ['club', 'النادي', ['النادي', 'club']],
  ['address', 'العنوان', ['العنوان', 'address']]
];
let imp = null;   // { headers, rows, tabs, sheetId, tab, map, defShk, result }

const normH = s => String(s ?? '').toLowerCase().replace(/[\s\-_.]/g, '')
  .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

function guessCol(headers, syns) {
  const H = headers.map(normH);
  for (const s of syns.map(normH)) {
    const i = H.findIndex(h => h && (h === s || h.includes(s)));
    if (i >= 0) return i;
  }
  return -1;
}

let xlsxReady = null;
function loadXlsx() {
  if (window.XLSX) return Promise.resolve();
  if (xlsxReady) return xlsxReady;
  xlsxReady = new Promise((res, rej) => {
    const sc = document.createElement('script');
    sc.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
    sc.onload = res;
    sc.onerror = () => { xlsxReady = null; rej(new Error('xlsx')); };
    document.head.appendChild(sc);
  });
  return xlsxReady;
}

function openImport() {
  if (!isAdmin()) return;
  imp = { headers: [], rows: [], fileName: '', wb: null, sheetNames: [], sheet: '', map: {}, defShk: db.shiakhat[0] || '', result: null };
  renderImport();
}

function renderImport() {
  if (!imp.rows.length) {
    openModal(`
      <div class="modal-box">
        <button class="x" data-act="close">✕</button>
        <h2>📥 استيراد أعضاء من ملف</h2>
        <p class="hint">اختار ملف Excel (.xlsx أو .xls) أو CSV من جهازك. الصور مش بتتستورد، بتضيفها بعدين من بطاقة العضو.</p>
        <label style="margin-top:14px">الملف
          <input type="file" id="impFile" accept=".xlsx,.xls,.csv">
        </label>
        ${imp.sheetNames.length > 1 ? `
          <label style="margin-top:10px">اختار التبويب
            <select id="impSheet">${imp.sheetNames.map(n => `<option ${n === imp.sheet ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
          </label>
          <div class="foot"><button class="btn" data-act="impTake">📖 قراءة التبويب</button></div>` : ''}
        <div class="foot"><button class="btn sec" data-act="close">إلغاء</button></div>
      </div>`);
    return;
  }
  openModal(`
    <div class="modal-box wide">
      <button class="x" data-act="close">✕</button>
      <h2>📥 تحديد الأعمدة</h2>
      <p class="hint">الملف: <b>${esc(imp.fileName)}</b> · التبويب: <b>${esc(imp.sheet)}</b> · عدد الصفوف: <b>${imp.rows.length}</b>. اختار العمود المقابل لكل حقل.</p>
      <div class="fgrid" style="margin-top:12px">
        ${IMP_FIELDS.map(([k, label]) => `
          <label>${label}
            <select data-map="${k}">
              <option value="">— مش موجود —</option>
              ${imp.headers.map((h, i) => `<option value="${i}" ${imp.map[k] === i ? 'selected' : ''}>${esc(h) || 'عمود ' + (i + 1)}</option>`).join('')}
            </select>
          </label>`).join('')}
        <label class="wide">الشياخة الافتراضية <small>(لو الصف فاضي أو اسمه مش متعرف)</small>
          <select id="impDef">${db.shiakhat.map(s => `<option ${s === imp.defShk ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
        </label>
      </div>
      <div class="foot">
        <button class="btn" data-act="impPreview">🔍 فحص البيانات</button>
        <button class="btn sec" data-act="impBack">رجوع</button>
      </div>
      <div id="impResult"></div>
    </div>`);
}

async function impFileChosen(file) {
  if (!file) return;
  toast('جارٍ قراءة الملف...');
  try {
    await loadXlsx();
    let wb;
    if (/\.csv$/i.test(file.name)) {
      wb = XLSX.read(await file.text(), { type: 'string' });
    } else {
      wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    }
    imp = { ...imp, fileName: file.name, wb, sheetNames: wb.SheetNames, sheet: wb.SheetNames[0], map: {}, headers: [], rows: [], result: null };
    if (wb.SheetNames.length === 1) return takeSheet(wb.SheetNames[0]);
    renderImport();
  } catch (e) {
    toast('تعذرت قراءة الملف - تأكد من الملف، ولو أول مرة تأكد من الإنترنت', false);
  }
}

function takeSheet(name) {
  const ws = imp.wb.Sheets[name];
  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '', blankrows: false });
  if (!aoa.length) return toast('التبويب ده فاضي', false);
  const headers = (aoa[0] || []).map(v => String(v).trim());
  imp.sheet = name;
  imp.headers = headers;
  imp.rows = aoa.slice(1);
  imp.map = {};
  IMP_FIELDS.forEach(([k, , syns]) => {
    const i = guessCol(headers, syns);
    if (i >= 0) imp.map[k] = i;
  });
  renderImport();
}

function prepareImport() {
  const get = (r, k) => imp.map[k] === undefined ? '' : String(r[imp.map[k]] ?? '').trim();
  const nidsDb = new Set(db.members.map(m => m.nid));
  const nosDb = new Set(db.members.map(m => String(m.membershipNo)));
  const seenN = new Set(), seenNo = new Set();
  const out = { ok: [], dup: 0, bad: [] };
  const now = new Date().toISOString();

  imp.rows.forEach((r, idx) => {
    const line = idx + 2;
    const nid = toLatin(get(r, 'nid')).replace(/\D/g, '');
    const no = toLatin(get(r, 'membershipNo')).replace(/\s+/g, '');
    const name = get(r, 'name').replace(/\s+/g, ' ');
    let phone = toLatin(get(r, 'phone')).replace(/\D/g, '');
    if (phone.length === 10 && phone[0] === '1') phone = '0' + phone;   // Sheets بيشيل الصفر من الأرقام
    if (!nid && !no && !name) return;                                     // صف فاضي

    const errs = [];
    if (!no) errs.push('رقم العضوية');
    if (name.split(' ').length < 4) errs.push('الاسم (لازم رباعي)');
    if (!birthFromNid(nid)) errs.push('الرقم القومي');
    if (!/^01[0-9]{9}$/.test(phone)) errs.push('الموبايل');
    const shiakha = db.shiakhat.find(s => normH(s) === normH(get(r, 'shiakha'))) || imp.defShk;
    if (!shiakha) errs.push('الشياخة');
    if (errs.length) { out.bad.push({ line, why: 'ناقص أو غلط: ' + errs.join('، ') }); return; }

    if (nidsDb.has(nid) || nosDb.has(no) || seenN.has(nid) || seenNo.has(no)) { out.dup++; return; }
    seenN.add(nid); seenNo.add(no);

    const govSheet = get(r, 'gov');
    out.ok.push({
      id: uid(),
      membershipNo: no,
      name,
      nid,
      birth: birthFromNid(nid),
      gov: GOVS.includes(govSheet) ? govSheet : (govFromNid(nid) || GOVS[0]),
      phone,
      qualification: get(r, 'qualification'),
      party: get(r, 'party'),
      shiakha,
      union: val(get(r, 'union')),
      club: val(get(r, 'club')),
      address: get(r, 'address'),
      createdAt: now,
      updatedAt: now,
      createdBy: session.username,
      updatedBy: session.username
    });
  });
  return out;
}

function impPreview() {
  imp.map = {};
  document.querySelectorAll('[data-map]').forEach(s => { if (s.value !== '') imp.map[s.dataset.map] = Number(s.value); });
  imp.defShk = $('#impDef').value;
  if (imp.map.membershipNo === undefined || imp.map.name === undefined || imp.map.nid === undefined) {
    return toast('لازم تحدد أعمدة: رقم العضوية والاسم والرقم القومي', false);
  }
  imp.result = prepareImport();
  const r = imp.result;
  $('#impResult').innerHTML = `
    <div class="imp-sum">
      <span class="tag ok">✅ جاهز: ${r.ok.length}</span>
      <span class="tag warn">♻️ مكرر (موجود قبل كده): ${r.dup}</span>
      <span class="tag off">❌ غلط أو ناقص: ${r.bad.length}</span>
    </div>
    ${r.bad.length ? `<ul class="imp-bad">${r.bad.slice(0, 15).map(b => `<li>صف ${b.line}: ${esc(b.why)}</li>`).join('')}${r.bad.length > 15 ? `<li>وغيرهم ${r.bad.length - 15}...</li>` : ''}</ul>` : ''}
    <div class="foot">
      <button class="btn" data-act="impRun" ${r.ok.length ? '' : 'disabled'}>📥 استيراد ${r.ok.length} عضو</button>
    </div>`;
}

async function impRun() {
  const list = imp?.result?.ok || [];
  if (!list.length) return;
  if (!confirm(`هيتم إضافة ${list.length} عضو جديد (المكرر مش هيتكرر). متابعة؟`)) return;
  const out = $('#impResult');
  const CH = 100;
  let failed = 0;
  for (let i = 0; i < list.length; i += CH) {
    const part = list.slice(i, i + CH);
    const items = await Promise.all(part.map(async rec => ({
      id: rec.id,
      sheet: rec.shiakha || 'غير محدد',
      row: await encodeMember({ ...rec, updatedAt: Date.now() })
    })));
    const ok = await remote({ action: 'importMembers', items });
    part.forEach(rec => db.members.push(rec));
    if (!ok) { failed += part.length; part.forEach(rec => queue('save', rec.id)); }
    out.innerHTML = `<div class="imp-prog">⏳ ${Math.min(i + CH, list.length)} من ${list.length}${failed ? ` · ${failed} هيتزامنوا لاحقاً` : ''}</div>`;
    await persistLocal();
  }
  await persistLocal();
  await log('استيراد أعضاء من ملف', `${list.length - failed} تمت، ${failed} معلقة، ${imp.result.dup} مكرر اتخطى`);
  imp = null;
  closeModal();
  renderAll();
  toast(failed ? `تم الاستيراد - ${failed} عضو هيتزامنوا تلقائياً` : `تم استيراد ${list.length} عضو ✓`, !failed);
}

/* ==================================================================
   🎛️ الأحداث
   ================================================================== */
const actions = {
  close: closeModal,
  logout,
  go: d => go(d.key),
  menu: () => toggleSide(true),
  closeMenu: () => toggleSide(false),
  add: () => openForm(null),
  edit: d => openForm(d.id),
  view: d => openCard(d.id),
  del: d => delMember(d.id),
  print: d => printMember(d.id),
  export: exportExcel,
  backup: openBackup,
  import: openImport,
  impTake: () => takeSheet($('#impSheet')?.value || imp.sheet),
  impPreview,
  impBack: () => { imp.rows = []; renderImport(); },
  impRun,
  exportBackup,
  sync: async () => { await syncRemote(); refreshViews(); toast('تمت المزامنة'); },
  filter: d => { filters.shk = filters.shk === d.v ? '' : d.v; renderAll(); },
  zoom: d => {
    $('#lightbox').innerHTML = `<img src="${d.src}" alt="">`;
    $('#lightbox').hidden = false;
  },
  scan: () => $('#scanFile').click(),
  newUser: () => openUserForm(null),
  editUser: d => openUserForm(d.u),
  toggleUser: d => toggleUser(d.u),
  rmShk: d => removeShk(Number(d.i))
};

document.addEventListener('click', e => {
  if (e.target.id === 'modal') return closeModal();
  if (e.target.id === 'lightbox') { $('#lightbox').hidden = true; return; }
  const btn = e.target.closest('[data-act]');
  if (!btn || btn.disabled) return;
  const fn = actions[btn.dataset.act];
  if (fn) fn(btn.dataset);
});

function renderMembersOnly() {
  if (view.type !== 'home') return;
  renderMembers($('#main'));
  renderHead();
  saveNav();
}
const saveNavDebounced = debounce(saveNav, 300);

document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { filters.q = t.value; renderMembersOnly(); return; }
  if (t.name === 'nid' && t.form?.id === 'mForm') {
    const n = toLatin(t.value).trim();
    t.form.elements.birth.value = birthFromNid(n);
    const g = govFromNid(n);
    if (g) t.form.elements.gov.value = g;
  }
});

document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'impFile') { const f = t.files[0]; t.value = ''; impFileChosen(f); return; }
  if (t.id === 'fMonth') { filters.month = t.value; renderMembersOnly(); return; }
  if (t.id === 'fYear') { filters.year = t.value; renderMembersOnly(); return; }
  if (t.id === 'fileImport') {
    const f = t.files[0];
    if (f) await importBackup(f);
    t.value = '';
    return;
  }
  if (t.id === 'scanFile') {
    const f = t.files[0];
    t.value = '';
    if (!f) return;
    try {
      const { nid, name, address } = await scanIdFile(f);
      const fm = $('#mForm');
      if (nid) {
        fm.elements.nid.value = nid;
        fm.elements.birth.value = birthFromNid(nid);
        const g = govFromNid(nid);
        if (g) fm.elements.gov.value = g;
      }
      if (name) fm.elements.name.value = name;
      if (address) fm.elements.address.value = address;
      toast(nid ? 'تمت القراءة - راجع البيانات قبل الحفظ' : 'لم يتم العثور على رقم قومي واضح', !!nid);
    } catch (err) {
      toast('تعذر قراءة الصورة، جرّب صورة أوضح', false);
    }
    return;
  }
  if (t.dataset.up) {
    const f = t.files[0];
    if (!f) return;
    try {
      const k = t.dataset.up;
      draft[k] = await compressImage(f);
      draftDocsDirty = true;
      $('#pv-' + k).innerHTML = `<img src="${draft[k]}" alt="">`;
    } catch (err) {
      toast('تعذر قراءة الصورة', false);
    }
  }
});

document.addEventListener('submit', e => {
  const id = e.target.id;
  if (id === 'mForm') saveMember(e);
  else if (id === 'userForm') saveUserForm(e);
  else if (id === 'shkForm') addShk(e);
});

$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const res = await login($('#lu').value.trim(), $('#lp').value).catch(() => null);
  if (!res) return toast('بيانات الدخول غير صحيحة، أو البيانات لسه بتتحمل', false);
  if (res.disabled) return toast('الحساب معطّل - تواصل مع الأدمن', false);
  const u = res.user;
  session = { username: u.username, role: u.role, name: u.name, perms: u.perms, hash: u.hash };
  view = { type: 'home' };
  await log('تسجيل دخول');
  enterApp();
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeModal(); toggleSide(false); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p' && !document.body.classList.contains('print-ok')) {
    e.preventDefault();
    toast('غير مصرح بطباعة هذه الصفحة من المتصفح', false);
  }
});

window.addEventListener('scroll', saveNavDebounced, { passive: true });
window.addEventListener('beforeunload', saveNav);
window.addEventListener('online', () => { syncRemote().then(() => refreshViews()); });
setInterval(() => { if (session) syncRemote().then(() => refreshViews()); }, 45000);

/* ==================================================================
   🚀 التشغيل: الكاش أولاً (سريع)، والشيت في الخلفية
   ================================================================== */
(async () => {
  keyReady = getKey().catch(() => null);
  await loadCache();

  if (!db.users.length) {
    // أول مرة على الجهاز: لازم نستنى البيانات عشان نعرف الحسابات
    $('#loginForm').querySelector('button').textContent = 'جارٍ تحميل البيانات...';
    await syncRemote();
    $('#loginForm').querySelector('button').textContent = 'تسجيل الدخول';
  } else {
    syncRemote();
  }

  $('#boot').hidden = true;
  if (!restoreSession()) $('#login').hidden = false;
})();
