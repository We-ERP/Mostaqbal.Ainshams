/* ==================================================================
   مستقبل وطن | Google Apps Script (الباك إند)
   - ينشئ الشيتات أوتوماتيك: شيت لكل شياخة/أمانة + شيت لسجل المراقبة
   - البيانات تُحفظ مشفرة (عمود payload) ولا تُقرأ كنص واضح
   ================================================================== */

const CHUNK = 45000;                    // حد الخلية في Google Sheets = 50,000 حرف
const AUDIT_SHEET = 'سجل المراقبة';
const DEFAULT_SHEET = 'غير محدد';
const HEADERS = ['id', 'updatedAt'];    // باقي الأعمدة = أجزاء البيانات المشفرة

// تنظيف اسم الشيت (ممنوع: [ ] * ? : / \ ) والحد الأقصى 100 حرف
function cleanName_(name) {
  const n = String(name || DEFAULT_SHEET).replace(/[\[\]\*\?:\/\\]/g, ' ').trim().slice(0, 90);
  return n || DEFAULT_SHEET;
}

// ينشئ الشيت أوتوماتيك لو مش موجود
function getSheet_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function allSheets_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSheets();
}

// يدور على السجل في كل الشيتات (علشان العضو لو اتنقل لشياخة تانية ميتكررش)
function findRow_(id) {
  for (const sh of allSheets_()) {
    const last = sh.getLastRow();
    if (last < 2) continue;
    const ids = sh.getRange(2, 1, last - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(id)) return { sh: sh, row: i + 2 };
    }
  }
  return null;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// GET ?action=list → كل السجلات من كل الشيتات
function doGet(e) {
  if (!e || !e.parameter || e.parameter.action !== 'list') {
    return json_({ ok: false, error: 'unknown action' });
  }
  const records = [];
  for (const sh of allSheets_()) {
    const values = sh.getDataRange().getValues();
    for (let i = 1; i < values.length; i++) {
      const r = values[i];
      if (!r[0]) continue;
      records.push({ id: String(r[0]), payload: r.slice(2).join('') });
    }
  }
  return json_({ ok: true, records: records });
}

// POST { action: 'upsert' | 'delete', id, sheet, payload }
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const body = JSON.parse(e.postData.contents);
    if (body.action === 'upsert') upsert_(body);
    else if (body.action === 'delete') remove_(body);
    else return json_({ ok: false, error: 'unknown action' });
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function upsert_(body) {
  const id = String(body.id);
  const target = cleanName_(body.sheet);
  const payload = String(body.payload || '');

  // تقسيم البيانات الطويلة (الصور) على أكثر من خلية
  const parts = [];
  for (let i = 0; i < payload.length; i += CHUNK) parts.push(payload.slice(i, i + CHUNK));
  const vals = [id, new Date().toISOString()].concat(parts.length ? parts : ['']);

  const existing = findRow_(id);
  if (existing && existing.sh.getName() === target) {
    // نفس الشيت: نحدّث الصف في مكانه
    const sh = existing.sh;
    sh.getRange(existing.row, 1, 1, Math.max(sh.getLastColumn(), vals.length)).clearContent();
    sh.getRange(existing.row, 1, 1, vals.length).setValues([vals]);
    return;
  }
  // الشياخة اتغيرت أو سجل جديد: نحذف القديم (لو موجود) ونضيف في الشيت الصح
  if (existing) existing.sh.deleteRow(existing.row);
  getSheet_(target).appendRow(vals);
}

function remove_(body) {
  const found = findRow_(String(body.id));
  if (found) found.sh.deleteRow(found.row);
}
