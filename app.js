/* ==================================================================
   مستقبل وطن | منطق النظام - v3
   ================================================================== */

/* ==================================================================
   ⚙️ الإعدادات - عدّل هنا فقط
   ================================================================== */

// 🔐 مفتاح تشفير البيانات (كل خلية في الشيت بتتشفر بيه)
const SECRET_ENCRYPTION_KEY = 'Hakkona_Mattata_Kolo_fI_B@tno';

// 🧂 Salt لهاش كلمات السر - لازم يطابق PASS_SALT في Apps Script
const PASS_SALT = 'MW-2026';

// 🌐 رابط Google Apps Script
const API_URL = 'https://script.google.com/macros/s/AKfycbxfaAF0VJ0PHZj0NfQvKtI7k_U9Sm-wVcQiuYwrD9e6Knli4dRHDlb0uhgo-MW0fEhc/exec';

// 🗄️ مفتاح الكاش المحلي (للعمل بدون اتصال)
const STORE_KEY = 'mw_cache_v3';

// 🏛️ قائمة احتياطية للشياخات (القائمة الفعلية بتيجي من شيت "الإعدادات")
const DEFAULT_SHIAKHAT = ['شياخة الأول', 'شياخة الثاني', 'شياخة الثالث', 'أمانة المركز', 'أمانة الشباب'];

const GOVS = ['القاهرة','الجيزة','الإسكندرية','الدقهلية','البحر الأحمر','البحيرة','الفيوم','الغربية','الإسماعيلية','المنوفية','المنيا','القليوبية','الوادي الجديد','السويس','أسوان','أسيوط','بني سويف','بورسعيد','دمياط','الشرقية','جنوب سيناء','كفر الشيخ','مطروح','الأقصر','قنا','شمال سيناء','سوهاج'];

// الحقول النصية للعضو (كلها مشفرة ما عدا id)
const FIELDS = ['membershipNo','name','nid','birth','gov','phone','qualification','party','shiakha','union','club','createdAt','updatedAt','createdBy','updatedBy'];
// المستندات المصورة
const DOC_TYPES = ['photo', 'idFront', 'idBack', 'partyCard'];
const DOC_LABELS = { photo: 'الصورة الشخصية', idFront: 'البطاقة - الوجه', idBack: 'البطاقة - الظهر', partyCard: 'كارنيه الحزب - الوجه' };
const DOC_CHUNK = 24000;   // حجم كل قطعة صورة قبل التشفير (حد الخلية 50,000 حرف)
const LOG_LIMIT = 500;

/* ==================================================================
   🧩 الحالة
   ================================================================== */
let db = { members: [], users: [], shiakhat: DEFAULT_SHIAKHAT, logs: [] };
let session = null;
let activeShk = '';
let editingId = null;
let draft = {};

/* ==================================================================
   🛠️ أدوات مساعدة
   ================================================================== */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isAdmin = () => session?.role === 'admin';
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const toLatin = s => String(s ?? '').replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 1632));
const val = v => (v && String(v).trim()) ? String(v).trim() : 'لا';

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
  el.textContent = '● ' + s;
  el.className = 'sync ' + (s === 'متصل' ? 'ok' : s === 'بدون اتصال' ? 'off' : '');
}

/* ==================================================================
   🔐 التشفير (AES-GCM + PBKDF2) - كل قيمة لها IV عشوائي خاص بيها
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

async function encText(s) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await getKey(), te.encode(String(s ?? '')));
  return b64(iv) + '.' + b64(new Uint8Array(ct));
}

async function decText(s) {
  if (!s) return '';
  const [iv, data] = String(s).split('.');
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await getKey(), unb64(data));
  return td.decode(pt);
}

async function safeDec(s) {
  try { return await decText(s); } catch (e) { return ''; }
}

// تشفير كامل للكائن (للكاش المحلي والنسخ الاحتياطي)
async function encrypt(obj) { return encText(JSON.stringify(obj)); }
async function decrypt(str) { return JSON.parse(await decText(str)); }

async function sha256Hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', te.encode(s));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/* ==================================================================
   🖼️ ضغط الصور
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
   🌐 الاتصال بالشيت
   ================================================================== */
async function callApi(body) {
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
    setSync('بدون اتصال');
    return false;
  }
}

// تحويل العضو لصف مشفر (كل خلية مشفرة)
async function encodeMember(m) {
  const row = { id: m.id };
  for (const f of FIELDS) row[f] = await encText(m[f]);
  return row;
}

async function decodeMember(r) {
  const m = { id: String(r.id) };
  for (const f of FIELDS) m[f] = await safeDec(r[f]);
  return m;
}

// تقسيم الصور لقطع مشفرة
async function encodeDocs(m) {
  const rows = [];
  for (const t of DOC_TYPES) {
    const s = m[t] || '';
    for (let i = 0, k = 0; i < s.length; i += DOC_CHUNK, k++) {
      rows.push({ memberId: m.id, docType: t, index: k, data: await encText(s.slice(i, i + DOC_CHUNK)) });
    }
  }
  return rows;
}

async function saveMemberRemote(m) {
  const row = await encodeMember(m);
  const ok = await remote({ action: 'saveMember', id: m.id, sheet: m.shiakha || 'غير محدد', row });
  if (!ok) return false;
  const docs = await encodeDocs(m);
  return remote({ action: 'saveDocs', memberId: m.id, rows: docs });
}

async function deleteMemberRemote(id) {
  return remote({ action: 'deleteMember', id });
}

// تحميل كل البيانات وفك تشفيرها
async function loadRemote() {
  const res = await fetch(API_URL + '?action=all');
  const j = await res.json();
  if (!j.ok) throw new Error(j.error || 'api');

  const groups = {};
  for (const d of j.docs || []) {
    const g = groups[d.memberId] || (groups[d.memberId] = {});
    (g[d.docType] || (g[d.docType] = [])).push(d);
  }

  const members = await Promise.all((j.members || []).map(decodeMember));
  for (const m of members) {
    const g = groups[m.id] || {};
    for (const t of DOC_TYPES) {
      const parts = (g[t] || []).slice().sort((a, b) => Number(a.index) - Number(b.index));
      const chunks = await Promise.all(parts.map(p => safeDec(p.data)));
      m[t] = chunks.join('');
    }
  }

  const users = (j.users || []).map(u => ({
    username: String(u.username),
    hash: String(u.passwordHash),
    role: String(u.role),
    name: String(u.name),
    active: String(u.active).toUpperCase() !== 'FALSE'
  }));

  const shiakhat = (j.settings || []).map(String).filter(Boolean);

  const logs = await Promise.all((j.audit || []).map(async r => ({
    id: String(r.id),
    at: await safeDec(r.at),
    user: await safeDec(r.user),
    role: await safeDec(r.role),
    action: await safeDec(r.action),
    detail: await safeDec(r.detail)
  })));

  return {
    members,
    users,
    shiakhat: shiakhat.length ? shiakhat : DEFAULT_SHIAKHAT,
    logs: logs.reverse().slice(0, LOG_LIMIT)
  };
}

/* ==================================================================
   💾 الكاش المحلي
   ================================================================== */
async function persistLocal() {
  try {
    localStorage.setItem(STORE_KEY, await encrypt(db));
  } catch (e) {
    toast('المساحة المحلية ممتلئة - البيانات محفوظة في الشيت', false);
  }
}

async function loadData() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) db = { ...db, ...(await decrypt(raw)) };
  } catch (e) { /* كاش تالف - نتجاهله */ }

  const localMembers = db.members || [];
  setSync('محلي');
  try {
    db = await loadRemote();
    if (!db.members.length && localMembers.length) {
      for (const m of localMembers) await saveMemberRemote(m);   // أول مرة: نرفع الكاش للشيت
      db.members = localMembers;
    }
    await persistLocal();
    setSync('متصل');
  } catch (e) {
    setSync('بدون اتصال');
  }
}

/* ==================================================================
   📜 سجل المراقبة
   ================================================================== */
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
  await persistLocal();
  const row = { id: entry.id };
  for (const k of ['at', 'user', 'role', 'action', 'detail']) row[k] = await encText(entry[k]);
  remote({ action: 'appendAudit', row });
}

/* ==================================================================
   🔑 الدخول والصلاحيات
   ================================================================== */
async function login(uname, pass) {
  if (!db.users.length) return null;
  const hash = await sha256Hex(PASS_SALT + '|' + pass);
  return db.users.find(u => u.username === uname && u.hash === hash && u.active) || null;
}

function enterApp() {
  $('#login').hidden = true;
  $('#app').hidden = false;
  applyRole();
  render();
}

async function logout() {
  await log('تسجيل خروج');
  session = null;
  activeShk = '';
  $('#q').value = '';
  $('#loginForm').reset();
  closeModal();
  $('#app').hidden = true;
  $('#login').hidden = false;
}

function applyRole() {
  $('#roleBadge').textContent = (isAdmin() ? '👑 مسؤول' : '✍️ مدخل بيانات') + ' · ' + session.name;
  $('#tools').innerHTML = `
    <button class="btn" data-act="add">➕ إضافة عضو</button>
    ${isAdmin() ? `
      <label class="btn sec sm" for="fileImport">⬆️ استيراد</label>
      <input type="file" id="fileImport" accept=".json" hidden>
      <button class="btn sec sm" data-act="export">⬇️ تصدير</button>
      <button class="btn sec sm" data-act="logs">📜 السجل</button>` : ''}
    <button class="btn sec sm" data-act="sync">🔄 مزامنة</button>`;
}

/* ==================================================================
   🖥️ العرض
   ================================================================== */
function render() {
  const q = ($('#q').value || '').trim().toLowerCase();
  const match = m => !q
    || m.name.toLowerCase().includes(q)
    || String(m.nid).includes(q)
    || String(m.membershipNo).toLowerCase().includes(q);

  if (isAdmin()) {
    const icons = ['🏛️', '🏢', '🏬', '🏫', '🏥', '🏦', '🕌', '⛪'];
    $('#stats').innerHTML = `
      <div class="stat total ${activeShk ? '' : 'on'}" data-act="filter" data-v="">
        <span>إجمالي الأعضاء</span><b>${db.members.length}</b>
      </div>
      ${db.shiakhat.map((s, i) => `
        <div class="stat ${activeShk === s ? 'on' : ''}" data-act="filter" data-v="${esc(s)}">
          <span>${icons[i % icons.length]} ${esc(s)}</span>
          <b>${db.members.filter(m => m.shiakha === s).length}</b>
        </div>`).join('')}`;

    const list = db.members.filter(m => match(m) && (!activeShk || m.shiakha === activeShk));
    $('#adminView').innerHTML = `
      <div class="panel"><div class="tablewrap"><table>
        <thead><tr>
          <th>رقم العضوية</th><th>الاسم</th><th>الرقم القومي</th><th>المحافظة</th>
          <th>الشياخة</th><th>الموبايل</th><th>الإجراءات</th>
        </tr></thead>
        <tbody>${list.map(m => `
          <tr>
            <td data-label="رقم العضوية">${esc(m.membershipNo)}</td>
            <td data-label="الاسم"><b>${esc(m.name)}</b></td>
            <td data-label="الرقم القومي" dir="ltr">${esc(m.nid)}</td>
            <td data-label="المحافظة">${esc(m.gov)}</td>
            <td data-label="الشياخة">${esc(m.shiakha)}</td>
            <td data-label="الموبايل" dir="ltr">${esc(m.phone)}</td>
            <td data-label="الإجراءات" class="acts">
              <button class="ic" title="عرض" data-act="view" data-id="${esc(m.id)}">🔍</button>
              <button class="ic" title="تعديل" data-act="edit" data-id="${esc(m.id)}">✏️</button>
              <button class="ic" title="طباعة" data-act="print" data-id="${esc(m.id)}">🖨️</button>
              <button class="ic" title="حذف" data-act="del" data-id="${esc(m.id)}">🗑️</button>
            </td>
          </tr>`).join('') || '<tr><td colspan="7" class="ph">لا توجد نتائج</td></tr>'}
        </tbody>
      </table></div></div>`;
  } else {
    $('#stats').innerHTML = '';
    $('#adminView').innerHTML = '';
    const list = q ? db.members.filter(match) : [];
    $('#userView').innerHTML = !q
      ? `<div class="empty-box"><span>🔎</span>اكتب الاسم أو الرقم القومي للبحث عن عضو</div>`
      : list.length
        ? list.map(m => `
            <div class="row-card">
              <div><b>${esc(m.name)}</b><small>${esc(m.nid)} · ${esc(m.membershipNo)}</small></div>
              <button class="btn sm" data-act="view" data-id="${esc(m.id)}">عرض</button>
            </div>`).join('')
        : `<div class="empty-box"><span>😕</span>لا توجد نتائج مطابقة</div>`;
  }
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
}

function openForm(id) {
  if (id && !isAdmin()) return;
  const m = id ? db.members.find(x => x.id === id) : null;
  if (id && !m) return;

  editingId = id || null;
  draft = { photo: m?.photo || '', idFront: m?.idFront || '', idBack: m?.idBack || '', partyCard: m?.partyCard || '' };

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
      <form id="mForm" class="fgrid" novalidate>
        <label>رقم العضوية<input name="membershipNo" value="${v('membershipNo')}" required></label>
        <label class="wide">الاسم رباعي<input name="name" value="${v('name')}" required></label>
        <label>الرقم القومي (14 رقم)<input name="nid" value="${v('nid')}" maxlength="14" inputmode="numeric" dir="ltr" required></label>
        <label>تاريخ الميلاد<input type="date" name="birth" value="${v('birth')}" required></label>
        <label>المحافظة<select name="gov">${sel(GOVS, m?.gov)}</select></label>
        <label>رقم الموبايل (11 رقم)<input name="phone" value="${v('phone')}" maxlength="11" inputmode="numeric" dir="ltr" required></label>
        <label>المؤهل الدراسي<input name="qualification" value="${v('qualification')}"></label>
        <label>الموقع الحزبي<input name="party" value="${v('party')}"></label>
        <label>الشياخة / الأمانة<select name="shiakha" required><option value="">اختر...</option>${sel(db.shiakhat, m?.shiakha)}</select></label>
        <label>النقابة <small>(فارغ = لا)</small><input name="union" value="${v('union')}"></label>
        <label>النادي <small>(فارغ = لا)</small><input name="club" value="${v('club')}"></label>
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
  if (db.members.some(m => m.nid === d.nid && m.id !== editId)) return 'الرقم القومي مسجل مسبقاً';
  if (!d.birth) return 'تاريخ الميلاد مطلوب';
  if (!/^01[0-9]{9}$/.test(d.phone)) return 'رقم الموبايل يجب أن يكون 11 رقماً ويبدأ بـ 01';
  if (!d.shiakha) return 'اختر الشياخة / الأمانة';
  return '';
}

async function saveMember(e) {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target));
  const data = {
    membershipNo: toLatin(f.membershipNo).trim(),
    name: f.name.trim().replace(/\s+/g, ' '),
    nid: toLatin(f.nid).trim(),
    birth: f.birth,
    gov: f.gov,
    phone: toLatin(f.phone).trim(),
    qualification: f.qualification.trim(),
    party: f.party.trim(),
    shiakha: f.shiakha,
    union: val(f.union),
    club: val(f.club)
  };

  const err = validate(data, editingId);
  if (err) return toast(err, false);

  const now = new Date().toISOString();
  const old = editingId ? db.members.find(x => x.id === editingId) : null;
  const rec = {
    ...(old || { id: uid(), createdAt: now, createdBy: session.username }),
    ...data,
    ...draft,
    updatedAt: now,
    updatedBy: session.username
  };

  const i = db.members.findIndex(x => x.id === rec.id);
  if (i >= 0) db.members[i] = rec; else db.members.push(rec);

  await persistLocal();
  const ok = await saveMemberRemote(rec);
  await log(i >= 0 ? 'تعديل بيانات عضو' : 'إضافة عضو', rec.name + ' - ' + rec.membershipNo);
  closeModal();
  render();
  toast(ok ? 'تم الحفظ في الشيت ✓' : 'تم الحفظ محلياً - بدون اتصال', ok);
}

function openCard(id) {
  const m = db.members.find(x => x.id === id);
  if (!m) return;

  const img = (src, t) => `
    <div class="doc">
      ${src ? `<img src="${src}" alt="${esc(t)}" title="اضغط للتكبير" data-act="zoom" data-src="${src}">` : '<div class="ph">لا توجد صورة</div>'}
      <span>${t}</span>
    </div>`;

  const rows = [
    ['رقم العضوية', m.membershipNo], ['الرقم القومي', m.nid], ['تاريخ الميلاد', m.birth],
    ['المحافظة', m.gov], ['رقم الموبايل', m.phone], ['المؤهل الدراسي', m.qualification],
    ['الموقع الحزبي', m.party], ['الشياخة / الأمانة', m.shiakha], ['النقابة', m.union], ['النادي', m.club]
  ];

  openModal(`
    <div class="modal-box wide">
      <button class="x" data-act="close">✕</button>
      <div class="split">
        <div class="info">
          <div class="chip">${esc(m.shiakha)}</div>
          <h2>${esc(m.name)}</h2>
          <dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v) || '-'}</dd></div>`).join('')}</dl>
          ${isAdmin() ? `
            <div class="foot">
              <button class="btn sec sm" data-act="edit" data-id="${m.id}">✏️ تعديل</button>
              <button class="btn sm" data-act="print" data-id="${m.id}">🖨️ طباعة</button>
              <button class="btn danger sm" data-act="del" data-id="${m.id}">🗑️ حذف</button>
            </div>` : ''}
        </div>
        <div class="docs">
          ${img(m.photo, DOC_LABELS.photo)}
          <div class="pair">${img(m.idFront, DOC_LABELS.idFront)}${img(m.idBack, DOC_LABELS.idBack)}</div>
          ${img(m.partyCard, DOC_LABELS.partyCard)}
        </div>
      </div>
    </div>`);
}

function openLogs() {
  if (!isAdmin()) return;
  openModal(`
    <div class="modal-box wide">
      <button class="x" data-act="close">✕</button>
      <h2>سجل المراقبة</h2>
      <div class="tablewrap"><table>
        <thead><tr><th>التوقيت</th><th>المستخدم</th><th>العملية</th><th>التفاصيل</th></tr></thead>
        <tbody>${db.logs.slice(0, 300).map(l => `
          <tr>
            <td data-label="التوقيت">${esc(l.at)}</td>
            <td data-label="المستخدم">${esc(l.user)}</td>
            <td data-label="العملية">${esc(l.action)}</td>
            <td data-label="التفاصيل">${esc(l.detail)}</td>
          </tr>`).join('') || '<tr><td colspan="4" class="ph">لا توجد سجلات</td></tr>'}
        </tbody>
      </table></div>
      <div class="foot"><button class="btn sec" data-act="close">إغلاق</button></div>
    </div>`);
}

/* ==================================================================
   🗑️ حذف + 🖨️ طباعة (أدمن فقط)
   ================================================================== */
async function delMember(id) {
  if (!isAdmin()) return;
  const m = db.members.find(x => x.id === id);
  if (!m) return;
  if (!confirm(`حذف العضو "${m.name}" نهائياً؟`)) return;
  db.members = db.members.filter(x => x.id !== id);
  await persistLocal();
  const ok = await deleteMemberRemote(id);
  await log('حذف عضو', m.name + ' - ' + m.membershipNo);
  closeModal();
  render();
  toast('تم الحذف', ok);
}

function printTemplate(m) {
  const rows = [
    ['رقم العضوية', m.membershipNo], ['الاسم', m.name], ['الرقم القومي', m.nid],
    ['تاريخ الميلاد', m.birth], ['المحافظة', m.gov], ['الموبايل', m.phone],
    ['المؤهل', m.qualification], ['الموقع الحزبي', m.party],
    ['الشياخة / الأمانة', m.shiakha], ['النقابة', m.union], ['النادي', m.club]
  ];
  return `
    <div class="pcard">
      <div class="phead">
        <img src="logo.png" alt="" onerror="this.remove()">
        <div><h2>مستقبل وطن</h2><p>بطاقة عضوية رسمية</p></div>
      </div>
      <div class="pbody">
        ${m.photo ? `<img class="pphoto" src="${m.photo}" alt="">` : ''}
        <table>${rows.map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join('')}</table>
      </div>
      <div class="stamp">مختوم ومعتمد</div>
    </div>`;
}

function printMember(id) {
  if (!isAdmin()) return;
  const m = db.members.find(x => x.id === id);
  if (!m) return;
  $('#print-area').innerHTML = printTemplate(m);
  document.body.classList.add('print-ok');
  log('طباعة بطاقة عضو', m.name + ' - ' + m.membershipNo);
  setTimeout(() => window.print(), 50);
}
window.addEventListener('afterprint', () => document.body.classList.remove('print-ok'));

/* ==================================================================
   💼 النسخ الاحتياطي المشفر (أدمن فقط)
   ================================================================== */
async function exportBackup() {
  if (!isAdmin()) return;
  const blob = new Blob([JSON.stringify({ v: 3, app: 'mostakbal-watan', data: await encrypt(db) })], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `mostakbal-watan-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  await log('تصدير نسخة احتياطية');
  toast('تم تصدير النسخة المشفرة');
}

async function importBackup(file) {
  if (!isAdmin()) return;
  try {
    const j = JSON.parse(await file.text());
    const d = await decrypt(j.data);
    if (!confirm('سيتم دمج النسخة مع البيانات الحالية. متابعة؟')) return;
    for (const m of d.members || []) {
      const i = db.members.findIndex(x => x.id === m.id);
      if (i >= 0) db.members[i] = m; else db.members.push(m);
      await saveMemberRemote(m);
    }
    await persistLocal();
    await log('استيراد نسخة احتياطية', (d.members || []).length + ' عضو');
    render();
    toast('تم الاستيراد بنجاح');
  } catch (err) {
    toast('ملف النسخة غير صالح أو تالف', false);
  }
}

/* ==================================================================
   🎛️ الأحداث
   ================================================================== */
const actions = {
  close: closeModal,
  logout,
  add: () => openForm(null),
  edit: d => openForm(d.id),
  view: d => openCard(d.id),
  del: d => delMember(d.id),
  print: d => printMember(d.id),
  logs: openLogs,
  export: exportBackup,
  sync: async () => { await loadData(); render(); toast('تمت المزامنة'); },
  filter: d => { activeShk = activeShk === d.v ? '' : d.v; render(); },
  zoom: d => {
    $('#lightbox').innerHTML = `<img src="${d.src}" alt="">`;
    $('#lightbox').hidden = false;
  }
};

document.addEventListener('click', e => {
  if (e.target.id === 'modal') return closeModal();
  if (e.target.id === 'lightbox') { $('#lightbox').hidden = true; return; }
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const fn = actions[btn.dataset.act];
  if (fn) fn(btn.dataset);
});

document.addEventListener('input', e => { if (e.target.id === 'q') render(); });

document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'fileImport') {
    const f = t.files[0];
    if (f) await importBackup(f);
    t.value = '';
  } else if (t.dataset.up) {
    const f = t.files[0];
    if (!f) return;
    try {
      const k = t.dataset.up;
      draft[k] = await compressImage(f);
      $('#pv-' + k).innerHTML = `<img src="${draft[k]}" alt="">`;
    } catch (err) {
      toast('تعذر قراءة الصورة', false);
    }
  }
});

document.addEventListener('submit', e => {
  if (e.target.id === 'mForm') saveMember(e);
});

$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const user = await login($('#lu').value.trim(), $('#lp').value).catch(() => null);
  if (!user) return toast('بيانات الدخول غير صحيحة أو لا يوجد اتصال', false);
  session = { username: user.username, role: user.role, name: user.name };
  await log('تسجيل دخول');
  enterApp();
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeModal();
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p' && !document.body.classList.contains('print-ok')) {
    e.preventDefault();
    toast('غير مصرح بطباعة هذه الصفحة من المتصفح', false);
  }
});

/* ==================================================================
   🚀 التشغيل
   ================================================================== */
(async () => {
  await loadData();
  $('#boot').hidden = true;
  $('#login').hidden = false;
})();
