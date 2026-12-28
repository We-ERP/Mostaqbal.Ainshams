/* ==================================================================
   مستقبل وطن | Google Apps Script (الباك إند) - v6
   ------------------------------------------------------------------
   - الشيتات اللي بتتعمل أوتوماتيك:
     * شيت لكل شياخة/أمانة : بيانات الأعضاء (كل خلية مشفرة)
     * المستندات            : صور البطاقات والصور الشخصية (مشفرة ومقسمة)
     * الصلاحيات            : المستخدمين + صلاحيات كل عنصر (كلمات السر مهشّرة)
     * الإعدادات            : قائمة الشياخات
     * سجل المراقبة         : كل العمليات (مشفرة)
   - الدخول بيتحقق على السيرفر، والكتابة محتاجة تسجيل دخول صح.
   - الهاشات مش بتطلع للمتصفح في القراءة.
   - الاستيراد من شيت خارجي للأدمن بس.
   ================================================================== */

const PASS_SALT = 'MW-2026';   // ⚠️ لازم يكون نفس PASS_SALT في app.js
const SETUP_VERSION = 'v6';

const SHEETS = {
  USERS: 'الصلاحيات',
  SETTINGS: 'الإعدادات',
  DOCS: 'المستندات',
  AUDIT: 'سجل المراقبة'
};
const SYSTEM_SHEETS = Object.values(SHEETS);

const USER_HEADERS = ['username', 'passwordHash', 'role', 'name', 'active', 'perms'];
const SETTINGS_HEADERS = ['shiakhat'];
const DOC_HEADERS = ['memberId', 'docType', 'index', 'data'];
const AUDIT_HEADERS = ['id', 'at', 'user', 'role', 'action', 'detail'];
const MEMBER_HEADERS = ['id', 'membershipNo', 'name', 'nid', 'birth', 'gov', 'phone',
  'qualification', 'party', 'shiakha', 'union', 'club', 'address',
  'createdAt', 'updatedAt', 'createdBy', 'updatedBy'];

const DEFAULT_SHIAKHAT = ['شياخة الأول', 'شياخة الثاني', 'شياخة الثالث', 'أمانة المركز', 'أمانة الشباب'];

const FIELD_KEYS = ['membershipNo', 'name', 'nid', 'birth', 'gov', 'phone', 'qualification', 'party', 'shiakha', 'union', 'club', 'address'];
const DEFAULT_USER_PERMS = Object.assign(
  { 'members.view': true, 'members.add': true, 'docs.view': true },
  ...FIELD_KEYS.map(f => ({ ['field.' + f]: true }))
);

// username, password (أول مرة بس - بعدها بيتخزن هاش), role, name, perms
const DEFAULT_USERS = [
  ['admin', 'Admin@2026', 'admin', 'المسؤول', '{}'],
  ['user', 'User@2026', 'user', 'مدخل البيانات', JSON.stringify(DEFAULT_USER_PERMS)]
];

/* ---------- أدوات عامة ---------- */
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function cleanName_(name) {
  const n = String(name || 'غير محدد').replace(/[\[\]\*\?:\/\\]/g, ' ').trim().slice(0, 90);
  return n || 'غير محدد';
}

function hashPassword_(p) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, PASS_SALT + '|' + p, Utilities.Charset.UTF_8)
    .map(b => (b < 0 ? b + 256 : b).toString(16).padStart(2, '0'))
    .join('');
}

// 🛠️ عدّل الكلمة جوه الدالة واضغط Run، وانسخ الهاش من Logs لو هتضيفه يدوياً
function makeHash() {
  Logger.log(hashPassword_('كلمة_السر_الجديدة_هنا'));
}

function parsePerms_(s) {
  try { return JSON.parse(String(s || '{}')); } catch (e) { return {}; }
}

/* ---------- الشيتات ---------- */
function ensureSheet_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  ensureHeaders_(sh, headers);
  return sh;
}

function ensureHeaders_(sh, headers) {
  const cols = Math.max(sh.getLastColumn(), 1);
  const current = sh.getLastRow() === 0 ? [] : sh.getRange(1, 1, 1, cols).getValues()[0].map(String);
  const missing = headers.filter(h => !current.includes(h));
  if (!missing.length && current.length) return;
  const all = current.concat(missing);
  sh.getRange(1, 1, 1, all.length).setValues([all])
    .setFontWeight('bold').setBackground('#0044CC').setFontColor('#FFFFFF').setHorizontalAlignment('center');
  sh.setFrozenRows(1);
}

function setupSystem_() {
  const users = ensureSheet_(SHEETS.USERS, USER_HEADERS);
  if (users.getLastRow() < 2) {
    users.getRange(2, 1, DEFAULT_USERS.length, USER_HEADERS.length).setValues(
      DEFAULT_USERS.map(u => [u[0], hashPassword_(u[1]), u[2], u[3], true, u[4]])
    );
  }
  const st = ensureSheet_(SHEETS.SETTINGS, SETTINGS_HEADERS);
  if (st.getLastRow() < 2) {
    st.getRange(2, 1, DEFAULT_SHIAKHAT.length, 1).setValues(DEFAULT_SHIAKHAT.map(s => [s]));
  }
  ensureSheet_(SHEETS.DOCS, DOC_HEADERS);
  ensureSheet_(SHEETS.AUDIT, AUDIT_HEADERS);
}

function ensureSetup_(force) {
  const props = PropertiesService.getScriptProperties();
  if (!force && props.getProperty('setup') === SETUP_VERSION) return;
  setupSystem_();
  props.setProperty('setup', SETUP_VERSION);
}

function readObjects_(sh) {
  if (!sh || sh.getLastRow() < 2) return [];
  const v = sh.getDataRange().getValues();
  const h = v[0].map(String);
  return v.slice(1)
    .filter(r => String(r[0]) !== '')
    .map(r => {
      const o = {};
      h.forEach((k, i) => { if (k) o[k] = r[i]; });
      return o;
    });
}

function rowToObj_(sh, row) {
  const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  const v = sh.getRange(row, 1, 1, h.length).getValues()[0];
  const o = {};
  h.forEach((k, i) => { o[k] = v[i]; });
  return o;
}

function readSettings_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.SETTINGS);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues()
    .map(r => String(r[0]).trim()).filter(Boolean);
}

function isMemberSheet_(sh) {
  if (SYSTEM_SHEETS.includes(sh.getName()) || sh.getLastColumn() < 1) return false;
  const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  return h.includes('id') && h.includes('nid') && h.includes('name');
}

function rowFromObj_(sh, obj) {
  const hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  return hdr.map(h => (obj[h] === undefined || obj[h] === null) ? '' : obj[h]);
}

function findMemberRow_(id) {
  for (const sh of SpreadsheetApp.getActiveSpreadsheet().getSheets()) {
    if (!isMemberSheet_(sh) || sh.getLastRow() < 2) continue;
    const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(id)) return { sh: sh, row: i + 2 };
    }
  }
  return null;
}

/* ---------- المستخدمين والتحقق ---------- */
function findUser_(username) {
  const sh = ensureSheet_(SHEETS.USERS, USER_HEADERS);
  return readObjects_(sh).find(x => String(x.username) === String(username)) || null;
}

function isActive_(u) {
  return String(u.active).toUpperCase() !== 'FALSE';
}

// أي كتابة لازم تيجي من حساب مسجل وفعال والهاش بتاعه صح
function checkUser_(auth) {
  if (!auth || !auth.username || !auth.hash) throw new Error('unauthorized');
  const u = findUser_(auth.username);
  if (!u || !isActive_(u) || String(u.passwordHash) !== String(auth.hash)) throw new Error('unauthorized');
  return u;
}

function checkAdmin_(auth) {
  const u = checkUser_(auth);
  if (String(u.role) !== 'admin') throw new Error('forbidden');
  return u;
}

function loginUser_(b) {
  const u = findUser_(b.username);
  if (!u || String(u.passwordHash) !== String(b.hash)) {
    Utilities.sleep(600);   // تأخير بسيط ضد التخمين
    throw new Error('bad credentials');
  }
  if (!isActive_(u)) throw new Error('disabled');
  return {
    username: String(u.username),
    role: String(u.role),
    name: String(u.name),
    perms: parsePerms_(u.perms)
  };
}

/* ---------- القراءة (GET) ---------- */
// ?action=all              → الأعضاء (من غير الصور) + المستخدمين (من غير الهاشات) + الإعدادات + السجل
// ?action=docs             → كل المستندات
// ?action=docs&memberId=x  → مستندات عضو واحد
function doGet(e) {
  try {
    ensureSetup_(false);
    const action = e && e.parameter ? e.parameter.action : '';
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'all') {
      const members = [];
      ss.getSheets().forEach(sh => {
        if (isMemberSheet_(sh)) readObjects_(sh).forEach(o => members.push(o));
      });
      const users = readObjects_(ss.getSheetByName(SHEETS.USERS)).map(u => {
        const o = Object.assign({}, u);
        delete o.passwordHash;
        return o;
      });
      return json_({
        ok: true,
        members: members,
        users: users,
        settings: readSettings_(),
        audit: readObjects_(ss.getSheetByName(SHEETS.AUDIT))
      });
    }

    if (action === 'docs') {
      let docs = readObjects_(ss.getSheetByName(SHEETS.DOCS));
      const memberId = e.parameter.memberId;
      if (memberId) docs = docs.filter(d => String(d.memberId) === String(memberId));
      return json_({ ok: true, docs: docs });
    }

    return json_({ ok: true, message: 'Mostakbal Watan API ready' });
  } catch (err) {
    return json_({ ok: false, error: err.message || String(err) });
  }
}

/* ---------- الكتابة (POST) ---------- */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const b = JSON.parse(e.postData.contents);
    ensureSetup_(false);

    if (b.action === 'login') {
      return json_({ ok: true, user: loginUser_(b) });
    }

    lock.waitLock(20000);
    switch (b.action) {
      case 'readSource':
        checkAdmin_(b.auth);
        return json_(readSource_(b));
      case 'saveMember':
        checkUser_(b.auth); saveMember_(b); break;
      case 'deleteMember':
        checkUser_(b.auth); deleteMember_(b.id); break;
      case 'saveDocs':
        checkUser_(b.auth); saveDocs_(b.memberId, b.rows || []); break;
      case 'appendAudit':
        checkUser_(b.auth); appendAudit_(b.row); break;
      case 'saveUser':
        checkAdmin_(b.auth); saveUser_(b.user || {}); break;
      case 'saveSettings':
        checkAdmin_(b.auth); saveSettings_(b.list || []); break;
      default:
        return json_({ ok: false, error: 'unknown action' });
    }
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: err.message || String(err) });
  } finally {
    try { lock.releaseLock(); } catch (e) { /* مش محجوز */ }
  }
}

/* ---------- الاستيراد من شيت خارجي (أدمن) ---------- */
// بيقرأ الهيدرات والصفوف كما هي، والتحقق والتشفير بيتعملوا في المتصفح
function readSource_(b) {
  const m = String(b.sheetId || '').match(/[-\w]{20,}/);
  if (!m) throw new Error('رابط الشيت غير صحيح');
  const ss = SpreadsheetApp.openById(m[0]);
  const sheets = ss.getSheets();
  const sh = b.tab ? ss.getSheetByName(String(b.tab)) : sheets[0];
  if (!sh) throw new Error('التبويب غير موجود');
  const values = sh.getDataRange().getValues();
  const headers = (values[0] || []).map(v => String(v).trim());
  const tz = Session.getScriptTimeZone();
  const rows = values.slice(1, 5001)
    .filter(r => r.some(c => String(c).trim() !== ''))
    .map(r => r.map(c => c instanceof Date ? Utilities.formatDate(c, tz, 'yyyy-MM-dd') : String(c)));
  return { ok: true, headers: headers, rows: rows, tabs: sheets.map(s => s.getName()) };
}

/* ---------- العمليات ---------- */
function saveMember_(b) {
  const name = cleanName_(b.sheet);
  const target = ensureSheet_(name, MEMBER_HEADERS);
  const obj = Object.assign({}, b.row, { id: String(b.id) });
  const found = findMemberRow_(b.id);

  if (found && found.sh.getName() === name) {
    found.sh.getRange(found.row, 1, 1, found.sh.getLastColumn()).setValues([rowFromObj_(found.sh, obj)]);
    return;
  }
  if (found) found.sh.deleteRow(found.row);
  target.appendRow(rowFromObj_(target, obj));
}

function deleteMember_(id) {
  const found = findMemberRow_(id);
  if (found) found.sh.deleteRow(found.row);
  deleteDocs_(id);
}

function deleteDocs_(memberId) {
  const sh = ensureSheet_(SHEETS.DOCS, DOC_HEADERS);
  if (sh.getLastRow() < 2) return;
  const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
  for (let i = ids.length - 1; i >= 0; i--) {
    if (String(ids[i][0]) === String(memberId)) sh.deleteRow(i + 2);
  }
}

function saveDocs_(memberId, rows) {
  deleteDocs_(memberId);
  if (!rows.length) return;
  const sh = ensureSheet_(SHEETS.DOCS, DOC_HEADERS);
  const data = rows.map(r => rowFromObj_(sh, r));
  sh.getRange(sh.getLastRow() + 1, 1, data.length, data[0].length).setValues(data);
}

function appendAudit_(row) {
  const sh = ensureSheet_(SHEETS.AUDIT, AUDIT_HEADERS);
  sh.appendRow(rowFromObj_(sh, row));
}

function saveUser_(u) {
  const name = String(u.username || '').trim();
  if (!name) throw new Error('username required');
  const sh = ensureSheet_(SHEETS.USERS, USER_HEADERS);
  const last = sh.getLastRow();
  let row = -1;
  if (last > 1) {
    const ids = sh.getRange(2, 1, last - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === name) { row = i + 2; break; }
    }
  }
  const cur = row > 0 ? rowToObj_(sh, row) : {};
  const obj = {
    username: name,
    passwordHash: u.passwordHash || cur.passwordHash || '',
    role: u.role || cur.role || 'user',
    name: (u.name !== undefined) ? u.name : (cur.name || ''),
    active: u.active !== false,
    perms: u.perms || cur.perms || '{}'
  };
  if (row > 0) sh.getRange(row, 1, 1, sh.getLastColumn()).setValues([rowFromObj_(sh, obj)]);
  else sh.appendRow(rowFromObj_(sh, obj));
}

function saveSettings_(list) {
  const sh = ensureSheet_(SHEETS.SETTINGS, SETTINGS_HEADERS);
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 1).clearContent();
  if (list.length) sh.getRange(2, 1, list.length, 1).setValues(list.map(x => [String(x)]));
}

// 🛠️ شغّل الدالة دي من المحرر لو عايز تعمل الشيتات من أول وجديد
function initSheets() {
  ensureSetup_(true);
  Logger.log('System sheets are ready');
}
