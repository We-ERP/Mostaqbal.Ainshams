/* ==================================================================
   مستقبل وطن | منطق النظام
   ================================================================== */

/* ==================================================================
   ⚙️ إعدادات عامة - عدّل هنا فقط
   ================================================================== */

// 🔐 مفتاح التشفير (يُستخدم لتشفير كل البيانات قبل حفظها محلياً أو إرسالها للشيت)
// ⚠️ ملاحظة: أي مفتاح داخل ملفات الموقع يكون ظاهراً لمن يفتح الكود المصدري.
const SECRET_ENCRYPTION_KEY = 'Hakkona_Mattata_Kolo_fI_B@tno';

// 🌐 رابط Google Apps Script (الـ API)
const API_URL = 'https://script.google.com/macros/s/AKfycbxfaAF0VJ0PHZj0NfQvKtI7k_U9Sm-wVcQiuYwrD9e6Knli4dRHDlb0uhgo-MW0fEhc/exec';

// 🗄️ مفتاح الكاش المحلي في المتصفح
const STORE_KEY = 'mv_members_v1';

// 🏛️ قائمة الشياخات / الأمانات - عدّل الأسماء هنا حسب الواقع
const SHIAKHAT = ['شياخة الأول', 'شياخة الثاني', 'شياخة الثالث', 'أمانة المركز', 'أمانة الشباب'];

// 👥 حسابات الدخول الافتراضية - غيّر كلمات المرور قبل النشر
const USERS = [
  { username: 'admin', password: 'Admin@2026', role: 'admin', name: 'المسؤول' },
  { username: 'user',  password: 'User@2026',  role: 'user',  name: 'مدخل البيانات' }
];

const GOVS = ['القاهرة','الجيزة','الإسكندرية','الدقهلية','البحر الأحمر','البحيرة','الفيوم','الغربية','الإسماعيلية','المنوفية','المنيا','القليوبية','الوادي الجديد','السويس','أسوان','أسيوط','بني سويف','بورسعيد','دمياط','الشرقية','جنوب سيناء','كفر الشيخ','مطروح','الأقصر','قنا','شمال سيناء','سوهاج'];

/* ==================================================================
   🧩 حالة التطبيق
   ================================================================== */
let db = { members: [], logs: [] };
let session = null;
let activeShk = '';
let editingId = null;
let draft = {};

/* ==================================================================
   🛠️ أدوات مساعدة
   ================================================================== */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isAdmin = () => session?.role === 'admin';
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + Math.random().toString(16).slice(2));
const toLatin = s => String(s ?? '').replace(/[\u0660-\u0669]/g, d => d.charCodeAt(0) - 1632);
const val = v => (v && String(v).trim()) ? String(v).trim() : 'لا';

function toast(msg, ok = true) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast on ' + (ok ? '' : 'err');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('on'), 2600);
}

function setSync(s) {
  const el = $('#sync');
  if (!el) return;
  el.textContent = '● ' + s;
  el.className = 'sync ' + (s === 'متصل' ? 'ok' : s === 'بدون اتصال' ? 'off' : '');
}

/* ==================================================================
   🔐 التشفير (AES-GCM عبر Web Crypto API)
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

async function encrypt(obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await getKey(), te.encode(JSON.stringify(obj)));
  return b64(iv) + '.' + b64(new Uint8Array(ct));
}

async function decrypt(str) {
  const [iv, data] = String(str).split('.');
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await getKey(), unb64(data));
  return JSON.parse(td.decode(pt));
}

/* ==================================================================
   🖼️ ضغط الصور وتحويلها إلى Base64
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
   💾 التخزين والمزامنة مع الـ API
   ------------------------------------------------------------------
   عقد الـ API المتوقع (Google Apps Script):
   GET  ?action=list  → { records: [ { id, payload } ] }
        (id = '__audit__' لسجل المراقبة، والباقي أعضاء)
   POST (text/plain, JSON body):
        { action: 'upsert', id, payload }   → حفظ/تعديل
        { action: 'delete', id }            → حذف
   الـ payload دائماً نص مشفر (AES-GCM).
   ================================================================== */
async function persistLocal() {
  try {
    localStorage.setItem(STORE_KEY, await encrypt(db));
  } catch (e) {
    toast('مساحة التخزين المحلي ممتلئة، تأكد من المزامنة أو عمل نسخة احتياطية', false);
  }
}

async function loadData() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) db = await decrypt(raw);
  } catch (e) {
    db = { members: [], logs: [] };
  }
  db.members = db.members || [];
  db.logs = db.logs || [];
  setSync('محلي');

  try {
    const res = await fetch(API_URL + '?action=list');
    const j = await res.json();
    const recs = j.records || [];
    const audit = recs.find(r => r.id === '__audit__');
    const remote = await Promise.all(recs.filter(r => r.id !== '__audit__').map(r => decrypt(r.payload)));

    if (remote.length) db.members = remote;
    else if (db.members.length) db.members.forEach(m => saveMemberRemote(m)); // رفع البيانات المحلية لأول مرة
    if (audit) db.logs = await decrypt(audit.payload);

    await persistLocal();
    setSync('متصل');
  } catch (e) {
    setSync('بدون اتصال');
  }
}

async function push(body) {
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    });
    const j = await res.json().catch(() => ({ ok: true }));
    if (j.ok === false) throw new Error(j.error || 'sheet error');
    setSync('متصل');
  } catch (e) {
    setSync('بدون اتصال');
  }
}

// كل عضو يُحفظ في شيت باسم شياخته، وسجل المراقبة في شيت مستقل
async function saveMemberRemote(m) {
  await push({ action: 'upsert', id: m.id, sheet: m.shiakha || 'غير محدد', payload: await encrypt(m) });
}
async function deleteMemberRemote(id) { await push({ action: 'delete', id }); }
async function saveAuditRemote() {
  await push({ action: 'upsert', id: '__audit__', sheet: 'سجل المراقبة', payload: await encrypt(db.logs) });
}

/* ==================================================================
   📜 سجل المراقبة الداخلي
   ================================================================== */
async function log(action, detail = '') {
  db.logs.unshift({
    user: session?.username || '-',
    role: session?.role || '-',
    action,
    detail,
    at: new Date().toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'medium' })
  });
  db.logs = db.logs.slice(0, 2000);
  await persistLocal();
  saveAuditRemote();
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
          <tr><td>${esc(l.at)}</td><td>${esc(l.user)}</td><td>${esc(l.action)}</td><td>${esc(l.detail)}</td></tr>`).join('') || '<tr><td colspan="4" class="ph">لا توجد سجلات</td></tr>'}
        </tbody>
      </table></div>
      <div class="foot"><button class="btn sec" data-act="close">إغلاق</button></div>
    </div>`);
}

/* ==================================================================
   🔑 تسجيل الدخول والخروج وتطبيق الصلاحيات
   ================================================================== */
async function logout() {
  await log('تسجيل خروج');
  session = null;
  activeShk = '';
  $('#q').value = '';
  $('#app').classList.add('hidden');
  $('#login').classList.remove('hidden');
  $('#loginForm').reset();
  closeModal();
}

function enterApp() {
  $('#login').classList.add('hidden');
  $('#app').classList.remove('hidden');
  applyRole();
  render();
}

// الصلاحيات: العناصر غير المسموحة لا تُنشأ في الـ DOM أصلاً
function applyRole() {
  $('#roleBadge').textContent = isAdmin() ? 'مسؤول (Admin)' : 'مدخل بيانات (User)';
  $('#stats').classList.toggle('hidden', !isAdmin());
  $('#adminView').classList.toggle('hidden', !isAdmin());
  $('#userView').classList.toggle('hidden', isAdmin());
  $('#tools').innerHTML = `
    <button class="btn" data-act="add">➕ إضافة عضو</button>
    ${isAdmin() ? `
      <label class="btn sec sm" for="fileImport">⬆️ استيراد نسخة</label>
      <input type="file" id="fileImport" accept=".json" hidden>
      <button class="btn sec sm" data-act="export">⬇️ تصدير نسخة</button>
      <button class="btn sec sm" data-act="logs">📜 سجل المراقبة</button>` : ''}
    <button class="btn sec sm" data-act="sync">🔄 مزامنة</button>`;
}

/* ==================================================================
   🖥️ العرض الرئيسي (لوحة الأدمن / نتائج البحث للمستخدم)
   ================================================================== */
function render() {
  const q = ($('#q').value || '').trim().toLowerCase();
  const match = m => !q || m.name.toLowerCase().includes(q) || String(m.nid).includes(q) || String(m.membershipNo).toLowerCase().includes(q);

  if (isAdmin()) {
    $('#stats').innerHTML = `
      <div class="stat ${activeShk ? '' : 'on'}" data-act="filter" data-v="">
        <span>إجمالي الأعضاء</span><b>${db.members.length}</b>
      </div>
      ${SHIAKHAT.map(s => `
        <div class="stat ${activeShk === s ? 'on' : ''}" data-act="filter" data-v="${esc(s)}">
          <span>${esc(s)}</span><b>${db.members.filter(m => m.shiakha === s).length}</b>
        </div>`).join('')}`;

    const list = db.members.filter(m => match(m) && (!activeShk || m.shiakha === activeShk));
    $('#adminView').innerHTML = `
      <div class="panel"><div class="tablewrap"><table>
        <thead><tr><th>رقم العضوية</th><th>الاسم</th><th>الرقم القومي</th><th>المحافظة</th><th>الشياخة</th><th>الموبايل</th><th>الإجراءات</th></tr></thead>
        <tbody>${list.map(m => `
          <tr>
            <td>${esc(m.membershipNo)}</td>
            <td>${esc(m.name)}</td>
            <td dir="ltr">${esc(m.nid)}</td>
            <td>${esc(m.gov)}</td>
            <td>${esc(m.shiakha)}</td>
            <td dir="ltr">${esc(m.phone)}</td>
            <td>
              <button class="ic" title="عرض البطاقة" data-act="view" data-id="${m.id}">🔍</button>
              <button class="ic" title="تعديل" data-act="edit" data-id="${m.id}">✏️</button>
              <button class="ic" title="طباعة" data-act="print" data-id="${m.id}">🖨️</button>
              <button class="ic" title="حذف" data-act="del" data-id="${m.id}">🗑️</button>
            </td>
          </tr>`).join('') || '<tr><td colspan="7" class="ph">لا توجد نتائج</td></tr>'}
        </tbody>
      </table></div></div>`;
  } else {
    const list = q ? db.members.filter(match) : [];
    $('#userView').innerHTML = !q
      ? `<div class="empty-box">اكتب الاسم أو الرقم القومي للبحث عن عضو</div>`
      : list.length
        ? list.map(m => `
            <div class="row-card">
              <div><b>${esc(m.name)}</b><small>${esc(m.nid)} • ${esc(m.membershipNo)}</small></div>
              <button class="btn sm" data-act="view" data-id="${m.id}">عرض البيانات</button>
            </div>`).join('')
        : `<div class="empty-box">لا توجد نتائج مطابقة</div>`;
  }
}

/* ==================================================================
   🪟 النوافذ المنبثقة
   ================================================================== */
function openModal(html) {
  const m = $('#modal');
  m.innerHTML = html;
  m.classList.remove('hidden');
}

function closeModal() {
  $('#modal').classList.add('hidden');
  $('#modal').innerHTML = '';
  draft = {};
  editingId = null;
}

/* ---------- نموذج الإضافة / التعديل ---------- */
function openForm(id) {
  if (id && !isAdmin()) return;             // التعديل للأدمن فقط
  const m = id ? db.members.find(x => x.id === id) : null;
  if (id && !m) return;

  editingId = id || null;
  draft = { photo: m?.photo || '', idFront: m?.idFront || '', idBack: m?.idBack || '', partyCard: m?.partyCard || '' };

  const v = k => { const x = m?.[k]; return x === 'لا' ? '' : esc(x ?? ''); };
  const sel = (arr, cur) => arr.map(o => `<option ${o === cur ? 'selected' : ''}>${esc(o)}</option>`).join('');
  const up = (k, t) => `
    <label class="up">${t}
      <input type="file" accept="image/*" data-up="${k}" hidden>
      <div class="prev" id="pv-${k}">${draft[k] ? `<img src="${draft[k]}">` : '<span>اضغط للرفع</span>'}</div>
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
        <label>الشياخة / الأمانة<select name="shiakha" required><option value="">اختر...</option>${sel(SHIAKHAT, m?.shiakha)}</select></label>
        <label>النقابة <small>(فارغ = لا)</small><input name="union" value="${v('union')}"></label>
        <label>النادي <small>(فارغ = لا)</small><input name="club" value="${v('club')}"></label>
      </form>
      <div class="uploads">
        ${up('photo', 'الصورة الشخصية')}
        ${up('idFront', 'البطاقة - الوجه')}
        ${up('idBack', 'البطاقة - الظهر')}
        ${up('partyCard', 'كارنيه الحزب - الوجه')}
      </div>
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
    union: val(f.union),   // شرط: فارغ = "لا"
    club: val(f.club)      // شرط: فارغ = "لا"
  };

  const err = validate(data, editingId);
  if (err) return toast(err, false);

  const now = new Date().toISOString();
  const existing = editingId ? db.members.find(x => x.id === editingId) : null;
  const rec = {
    ...(existing || { id: uid(), createdAt: now, createdBy: session.username }),
    ...data,
    ...draft,
    updatedAt: now,
    updatedBy: session.username
  };

  const idx = db.members.findIndex(x => x.id === rec.id);
  if (idx >= 0) db.members[idx] = rec; else db.members.push(rec);

  await persistLocal();
  saveMemberRemote(rec);
  await log(idx >= 0 ? 'تعديل بيانات عضو' : 'إضافة عضو', rec.name + ' - ' + rec.membershipNo);
  closeModal();
  render();
  toast('تم الحفظ بنجاح');
}

/* ---------- الكارت التفصيلي (Split View) ---------- */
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

  // ملاحظة: الجانب الأيمن (info) أولاً لأن الاتجاه RTL
  openModal(`
    <div class="modal-box wide">
      <button class="x" data-act="close">✕</button>
      <div class="split">
        <div class="info">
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
          ${img(m.photo, 'الصورة الشخصية')}
          <div class="pair">${img(m.idFront, 'البطاقة - الوجه')}${img(m.idBack, 'البطاقة - الظهر')}</div>
          ${img(m.partyCard, 'كارنيه الحزب - الوجه')}
        </div>
      </div>
    </div>`);
}

/* ---------- حذف وطباعة (للأدمن فقط) ---------- */
async function delMember(id) {
  if (!isAdmin()) return;
  const m = db.members.find(x => x.id === id);
  if (!m) return;
  if (!confirm(`حذف العضو "${m.name}" نهائياً؟`)) return;
  db.members = db.members.filter(x => x.id !== id);
  await persistLocal();
  deleteMemberRemote(id);
  await log('حذف عضو', m.name + ' - ' + m.membershipNo);
  closeModal();
  render();
  toast('تم الحذف');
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
  document.body.classList.add('print-ok');   // يفتح الطباعة فقط لهذه اللحظة
  log('طباعة بطاقة عضو', m.name + ' - ' + m.membershipNo);
  setTimeout(() => window.print(), 50);
}
window.addEventListener('afterprint', () => document.body.classList.remove('print-ok'));

/* ==================================================================
   💼 النسخ الاحتياطي (مشفر)
   ================================================================== */
async function exportBackup() {
  if (!isAdmin()) return;
  const blob = new Blob([JSON.stringify({ v: 1, app: 'mostakbal-watan', data: await encrypt(db) })], { type: 'application/json' });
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
      saveMemberRemote(m);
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
   🎛️ الأحداث (Event Delegation)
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
  zoom: d => { $('#lightbox').innerHTML = `<img src="${d.src}" alt="">`; $('#lightbox').classList.remove('hidden'); }
};

document.addEventListener('click', e => {
  if (e.target.id === 'modal') return closeModal();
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
  if (e.target.id === 'loginForm') return;
  if (e.target.id === 'mForm') saveMember(e);
});

$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const u = $('#lu').value.trim();
  const p = $('#lp').value;
  const user = USERS.find(x => x.username === u && x.password === p);
  if (!user) return toast('بيانات الدخول غير صحيحة', false);
  session = user;
  await log('تسجيل دخول');
  enterApp();
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeModal();
  // منع الطباعة من المتصفح (Ctrl+P / Cmd+P)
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
  $('#boot').classList.add('hidden');
  $('#login').classList.remove('hidden');
})();
