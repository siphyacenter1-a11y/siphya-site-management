// ============================================================
// ระบบติดตามขยะภายในไซต์ + รายงาน NPO — ตรรกะฝั่ง server
//
// ส่วนหน้างาน (ชื่อ/อินพุต/คำตอบ เหมือน Code.gs ของ hub เดิม เพื่อให้ public/waste.html ใช้ได้ทันที)
//   WASTE_getProjects()            รายชื่อโครงการ
//   WASTE_saveNewProject(name)     เพิ่มโครงการ
//   WASTE_saveData(data)           บันทึก 1 เที่ยว (รูป 4 รูป: หน้ารถ / ขยะ / คลุมผ้า / บิล — รูปบิลไม่ขึ้นในใบ NPO)
//   WASTE_getDashboardData()       ข้อมูลแดชบอร์ด (key เป็นหัวคอลัมน์ภาษาไทยเดิม)
//   WASTE_listRecords({project, q})  รายการสำหรับแก้ไข (ล่าสุด 200 รายการ)
//   WASTE_getRecord(id)            ข้อมูล 1 รายการสำหรับเปิดในฟอร์ม
//   WASTE_updateRecord(id, data)   แก้ไข (รูปที่ไม่ได้เปลี่ยนใช้รูปเดิม) — เที่ยวที่ออก NPO แล้วแก้ไม่ได้
//   WASTE_deleteRecord(id)         ลบ — เที่ยวที่ออก NPO แล้วลบไม่ได้
//   WASTE_timeConflicts()          (admin) รถทะเบียนเดียวกัน วันเดียวกัน เวลาเข้า-ออกทับกัน
//                                  — ตอนบันทึก/แก้ไข/กู้คืน ถ้าทับกับรายการอื่นจะไม่ให้บันทึก
//   WASTE_suspectBills()           (admin) บิลน่าสงสัย: โครงการเดียวกันเวลาทับกัน (ทะเบียนต่าง) /
//                                  ทะเบียนเดียวกันข้ามโครงการห่างไม่ถึง 30 นาที — ตอนบันทึก/แก้ไขต้องกดยืนยันก่อน
//                                  (data.confirmWarnings = true) ถ้าไม่ยืนยันจะได้ {needConfirm, warnings}
//   WASTE_listDeleted({project})   รายการที่ลบแล้ว (ยังไม่กู้คืน)
//   WASTE_restoreRecord(historyId) กู้คืนรายการที่ลบ (ข้อมูล+รูปเดิมครบ)
//
// ส่วนธุรการออก NPO (ใหม่ ใช้กับ public/npo.html)
//   WASTE_npoOptions()                         โครงการ + ประเภทรถ
//   WASTE_npoPending(projectId, truckType)     เที่ยวที่ยังไม่เคยออก NPO
//   WASTE_npoPreview(projectId, truckType, n)  ดูก่อนออก (ไม่บันทึก)
//   WASTE_npoCreate({projectId, truckType, npoNo, trips, receiverName, approverName})  ออก NPO + PDF
//   WASTE_npoList(projectId)                   NPO ที่เคยออก
//   WASTE_npoCancel({npoId, reason})           ยกเลิก NPO (เที่ยวกลับเป็นยังไม่ออก)
//   WASTE_npoPdf(npoId)                        ลิงก์ PDF (สร้างใหม่ถ้าไฟล์หาย)
//
// PO ล่วงหน้า (ธ.ค. 2569) — ต้องมี PO เปิดอยู่ หน้างานถึงบันทึกเที่ยวได้
//   WASTE_poOpen({projectId, truckType, npoNo, quota, receiverName, approverName})  เปิด PO (เลข PO = เลขบนใบ NPO)
//   WASTE_poUpdate({npoId, npoNo, quota, receiverName, approverName})              แก้ PO ที่ยังเปิดอยู่
//   WASTE_poIssue({npoId, early, reason})      ครบจำนวนเที่ยว → ออก PDF · early = ปิดก่อนครบ (ต้องมีเหตุผล)
//   WASTE_poStatus(projectName, truckType)     PO ที่เปิดอยู่ของไซต์+ประเภทรถ (ใช้ในฟอร์มหน้างาน)
//   WASTE_poByProject(projectName)             PO ทั้งหมดของไซต์ (หน้าเลือก PO + Dashboard)
//   WASTE_poTrips(npoId)                       เที่ยวทั้งหมดใน PO (ธุรการตรวจก่อนออก PDF)
//   WASTE_saveData: data.poId = PO ที่หน้างานเลือก (ไม่ส่ง = ระบบเลือกใบที่เปิดก่อน)
//   เที่ยวผูกกับ PO ที่เปิดก่อนจนครบแล้วต่อใบถัดไป · PO เต็มหมด/ไม่มี PO → บันทึกไม่ได้
//   ใช้ถึง PO_WARN (60%) → เตือนใกล้ครบ · เที่ยวใน PO ที่ยังเปิดอยู่แก้/ลบได้ (คืนโควตา) · ออก PDF แล้วล็อก
//
// ประเภทรถ/ราคา:
//   WASTE_truckTypes()             ประเภทรถที่เปิดใช้ + คิว + ราคา (ใช้ทำตัวเลือกในฟอร์ม)
//   WASTE_adminTruckTypes()        ทั้งหมด รวมที่ปิดแล้ว (admin)
//   WASTE_saveTruckType(t)         เพิ่ม/แก้ราคา/เปิด-ปิด (admin) — ราคาใหม่มีผลกับเที่ยวที่บันทึกหลังจากนั้น
// ============================================================
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { sitePool } = require('../db');
const { UserError, withTx, htmlToPdf } = require('./common');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const PHOTO_DIR = path.join(PUBLIC_DIR, 'uploads', 'waste');
const NPO_DIR = path.join(PUBLIC_DIR, 'uploads', 'npo');
const PHOTO_TAGS = ['front', 'waste', 'canvas', 'bill'];
const MIME_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max || 500);
const num = v => { const n = Number(v); return isFinite(n) ? n : 0; };

// ---------- helpers ----------
function parseDate(raw) {
  const s = str(raw);
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return s;
  return null;
}

function savePhotoFile(dataUrl, tag) {
  const m = String(dataUrl || '').match(/^data:(image\/[a-z]+);base64,(.+)$/);
  if (!m || !MIME_EXT[m[1]]) throw new Error('รูปไม่ถูกต้อง');
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length || buf.length > 8 * 1024 * 1024) throw new Error('ขนาดรูปไม่ถูกต้อง');
  const month = new Date().toISOString().slice(0, 7);
  const dir = path.join(PHOTO_DIR, month);
  fs.mkdirSync(dir, { recursive: true });
  const name = `${Date.now()}_${tag}_${crypto.randomBytes(4).toString('hex')}.${MIME_EXT[m[1]]}`;
  fs.writeFileSync(path.join(dir, name), buf);
  return `/uploads/waste/${month}/${name}`;
}

async function truckInfo(client, name) {
  const r = await client.query('SELECT volume_m3, cost_per_trip FROM truck_types WHERE name = $1 AND active', [name]);
  return r.rows[0] || null;
}

function projectCode(name, id) {
  const m = String(name || '').match(/\(([A-Za-z0-9]+)\)\s*$/);
  return m ? m[1].toUpperCase() : 'P' + id;
}

// "วันที่ 2 มกราคม - 24 มีนาคม 2569" (ปี พ.ศ., ข้ามปีใส่ปีทั้งสองฝั่ง)
function thaiRange(from, to) {
  const a = new Date(from + 'T00:00:00Z'), b = new Date(to + 'T00:00:00Z');
  const d = x => `${x.getUTCDate()} ${TH_MONTHS[x.getUTCMonth()]}`;
  const y = x => x.getUTCFullYear() + 543;
  if (from === to) return `วันที่ ${d(a)} ${y(a)}`;
  if (y(a) === y(b)) return `วันที่ ${d(a)} - ${d(b)} ${y(b)}`;
  return `วันที่ ${d(a)} ${y(a)} - ${d(b)} ${y(b)}`;
}

// หา id โครงการจากชื่อ ถ้าไม่มีให้สร้าง (ไม่พึ่ง UNIQUE บนคอลัมน์ name เพราะตารางเดิมอาจไม่มี)
// create = false → ไม่สร้างใหม่ (ตอนบันทึกเที่ยว: โครงการต้องมีอยู่แล้ว — admin เป็นคนเพิ่ม)
async function ensureProject(client, name, create = true) {
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['project_' + name]);
  const f = await client.query('SELECT id FROM projects WHERE name = $1 ORDER BY id LIMIT 1', [name]);
  if (f.rows.length) return f.rows[0].id;
  if (!create) throw new UserError('ไม่พบโครงการ "' + name + '" — ให้ admin เพิ่มโครงการก่อน');
  return (await client.query('INSERT INTO projects (name) VALUES ($1) RETURNING id', [name])).rows[0].id;
}

// ---------- สิทธิ์ไซต์ (ธุรการแต่ละคนเห็นเฉพาะไซต์ที่ admin ติ๊กให้ในหน้า /users) ----------
// คืน null = ทุกไซต์ (admin / ยังไม่ได้ติ๊ก) · หรือ [project_id, ...] — อ่านจากฐานข้อมูลทุกครั้ง แก้แล้วมีผลทันที
async function wasteScope(ctx) {
  const u = ctx && ctx.user;
  if (!u || u.role === 'admin') return null;
  try {
    const r = (await sitePool.query('SELECT role, waste_project_ids AS ids FROM users WHERE id = $1', [u.id])).rows[0];
    if (!r || r.role === 'admin' || !r.ids || !r.ids.length) return null;
    return r.ids.map(Number);
  } catch (e) { return null; } // ยังไม่ได้ migrate
}
const NO_SITE = 'คุณไม่มีสิทธิ์ในไซต์นี้ — ถ้าต้องใช้ ให้ admin เพิ่มไซต์ให้ที่หน้าจัดการผู้ใช้';
function inScope(scope, projectId) { return !scope || scope.includes(Number(projectId)); }
async function requireSite(ctx, projectId) {
  const scope = await wasteScope(ctx);
  if (!inScope(scope, projectId)) throw new UserError(NO_SITE);
  return scope;
}
async function requirePoSite(ctx, npoId) {
  const r = (await sitePool.query('SELECT project_id FROM npo_reports WHERE id = $1', [Number(npoId) || 0])).rows[0];
  if (r) await requireSite(ctx, r.project_id);
}

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ============================================================
// ส่วนหน้างาน
// ============================================================

async function WASTE_getProjects() {
  const r = await sitePool.query('SELECT name FROM projects WHERE ($1::int[] IS NULL OR id = ANY($1)) ORDER BY id', [await wasteScope(this)]);
  return r.rows.map(x => x.name).filter(Boolean);
}

async function WASTE_saveNewProject(projectName) {
  requireAdminCtx(this); // เพิ่มโครงการได้เฉพาะ admin (กันชื่อซ้ำ/สะกดเพี้ยน)
  const name = str(projectName, 200);
  if (!name) throw new UserError('กรุณากรอกชื่อโครงการ');
  await withTx(client => ensureProject(client, name));
  return true;
}

// เวลา "8:5" / "08:05" → "08:05" (เทียบเป็นข้อความได้)
function hhmm(v) {
  const m = String(v || '').trim().match(/^(\d{1,2})[:.](\d{2})/);
  return m ? m[1].padStart(2, '0') + ':' + m[2] : '';
}
const PLATE_SQL = c => `regexp_replace(upper(${c}), '[^0-9A-Zก-๙]', '', 'g')`;
const normPlate = v => String(v || '').toUpperCase().replace(/[^0-9A-Zก-๙]/g, '');

// รถทะเบียนเดียวกัน วันเดียวกัน ช่วงเวลาเข้า-ออกทับกัน (ต่อกันพอดีไม่นับ) → คืนรายการที่ชน หรือ null
async function findTimeClash(client, plate, date, timeIn, timeOut, excludeId) {
  const p = normPlate(plate), a = hhmm(timeIn), b = hhmm(timeOut);
  if (!p || !date || !a || !b) return null;
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['wplate_' + p + '_' + date]);
  const r = await client.query(
    `SELECT w.id, w.bill_no, w.plate_no, w.floor_zone, w.recorder, COALESCE(w.created_by, '') AS created_by,
            lpad(split_part(w.time_in, ':', 1), 2, '0') || ':' || split_part(w.time_in, ':', 2) AS tin,
            lpad(split_part(w.time_out, ':', 1), 2, '0') || ':' || split_part(w.time_out, ':', 2) AS tout,
            p.name AS project
       FROM waste_records w LEFT JOIN projects p ON p.id = w.project_id
      WHERE w.record_date = $1 AND ${PLATE_SQL('w.plate_no')} = $2 AND w.id <> $5
        AND COALESCE(w.time_in, '') <> '' AND COALESCE(w.time_out, '') <> ''
        AND lpad(split_part(w.time_in, ':', 1), 2, '0') || ':' || split_part(w.time_in, ':', 2) < $4
        AND $3 < lpad(split_part(w.time_out, ':', 1), 2, '0') || ':' || split_part(w.time_out, ':', 2)
      ORDER BY w.time_in LIMIT 1`, [date, p, a, b, excludeId || 0]);
  return r.rows[0] || null;
}
function clashMessage(c, plate) {
  return `รถทะเบียน ${plate} มีบันทึกเวลา ${c.tin}–${c.tout} อยู่แล้ว ` +
    `(${c.project || '-'} · ${c.floor_zone || '-'} · บิล ${c.bill_no || '-'} · ผู้บันทึก ${c.recorder || '-'}) ` +
    `— รถคันเดียวเข้า 2 รอบเวลาทับกันไม่ได้ กรุณาตรวจ: (1) วันที่ในบิลกับวันเวลาในรูป timestamp ` +
    `(บิลอาจเขียนวันที่ผิด → ให้บันทึกตามวันที่จริงในรูป แล้วเขียนหมายเหตุว่าบิลเขียนวันที่ผิด) (2) ทะเบียน (3) เวลาเข้า-ออก`;
}

// ---------- เตือนบิลน่าสงสัย (ยืนยันแล้วบันทึกได้) ----------
// (เดิมมี "site": โครงการเดียวกัน เวลาทับกัน ทะเบียนต่าง — เอาออก ธ.ค. 2569 เพราะรถหลายคันเข้าพร้อมกันเป็นเรื่องปกติ
//  เคสบิลเดียวกันเขียนทะเบียนผิดยังจับได้ด้วยกฎ "bill" เลขบิลซ้ำ ทะเบียนต่าง)
// 1) bill: เลขที่บิลซ้ำ ทะเบียนต่าง (โครงการเดียวกัน)
// 2) gap:  ทะเบียนเดียวกัน คนละโครงการ ออกจากที่หนึ่งแล้วเข้าอีกที่ห่างกันไม่ถึง GAP_MIN นาที
// 3) same: ทะเบียนเดียวกัน โครงการเดียวกัน รอบถัดไปเข้าหลังรอบก่อนออกไม่ถึง GAP_MIN นาที (ไปทิ้งแล้ววนกลับเร็วผิดปกติ)
const GAP_MIN = 30;
const TSQL = c => `lpad(split_part(${c}, ':', 1), 2, '0') || ':' || split_part(${c}, ':', 2)`;
const MSQL = c => `(CASE WHEN ${c} ~ '^\\d{1,2}[:.]\\d{2}'
  THEN split_part(replace(${c}, '.', ':'), ':', 1)::int * 60 + left(split_part(replace(${c}, '.', ':'), ':', 2), 2)::int END)`;
const toMin = t => { const m = hhmm(t).match(/^(\d{2}):(\d{2})$/); return m ? +m[1] * 60 + +m[2] : null; };

// 4) short: รถอยู่ในไซต์ (ออก − เข้า) สั้นกว่าที่ตั้งไว้ — ลงขยะไม่ทัน น่าจะกรอกเวลาผิด (admin ตั้งนาทีได้)
const MIN_STAY_DEFAULT = 10;
async function getMinStay(db) {
  try {
    const r = await (db || sitePool).query("SELECT value FROM app_settings WHERE key = 'waste_min_stay'");
    const v = r.rows[0] ? parseInt(r.rows[0].value, 10) : MIN_STAY_DEFAULT;
    return Number.isFinite(v) && v >= 0 ? v : MIN_STAY_DEFAULT;
  } catch (e) { return MIN_STAY_DEFAULT; } // ยังไม่ได้ migrate
}

async function findWarnings(client, projectId, plate, date, timeIn, timeOut, excludeId, bill) {
  const list = await findWarningsOther(client, projectId, plate, date, timeIn, timeOut, excludeId, bill);
  const ia = toMin(timeIn), ob = toMin(timeOut);
  if (ia != null && ob != null && ob > ia) {
    const min = await getMinStay(client), stay = ob - ia;
    if (min > 0 && stay < min) list.unshift({ kind: 'short', id: 0, stay, min, timeIn: hhmm(timeIn), timeOut: hhmm(timeOut) });
  }
  return list;
}
async function findWarningsOther(client, projectId, plate, date, timeIn, timeOut, excludeId, bill) {
  const p = normPlate(plate), a = hhmm(timeIn), b = hhmm(timeOut);
  if (!date || !a || !b) return moreWarnings(client, projectId, p, bill, date, null, null, excludeId,
    `w.id, w.bill_no AS "billNo", w.plate_no AS "plateNo", w.floor_zone AS zone, w.recorder,
      COALESCE(w.photo_bill_url, '') AS "billPhoto", COALESCE(w.photo_front_url, '') AS "frontPhoto",
      p.name AS project, w.time_in AS "timeIn", w.time_out AS "timeOut"`, []);
  const cols = `w.id, w.bill_no AS "billNo", w.plate_no AS "plateNo", w.floor_zone AS zone, w.recorder,
      COALESCE(w.photo_bill_url, '') AS "billPhoto", COALESCE(w.photo_front_url, '') AS "frontPhoto", p.name AS project,
      ${TSQL('w.time_in')} AS "timeIn", ${TSQL('w.time_out')} AS "timeOut"`;
  return moreWarnings(client, projectId, p, bill, date, a, b, excludeId, cols, []);
}
async function moreWarnings(client, projectId, p, bill, date, a, b, excludeId, cols, site) {
  let gap = [];
  if (p && a && b) {
    const ia = toMin(a), ob = toMin(b);
    gap = (await client.query(
      `SELECT CASE WHEN w.project_id = $3 THEN 'same' ELSE 'gap' END AS kind, ${cols}
         FROM waste_records w LEFT JOIN projects p ON p.id = w.project_id
        WHERE w.record_date = $1 AND ${PLATE_SQL('w.plate_no')} = $2 AND w.id <> $6
          AND ((${MSQL('w.time_out')} <= $4 AND $4 - ${MSQL('w.time_out')} < ${GAP_MIN})
            OR (${MSQL('w.time_in')} >= $5 AND ${MSQL('w.time_in')} - $5 < ${GAP_MIN}))
        ORDER BY w.time_in LIMIT 5`, [date, p, projectId, ia, ob, excludeId || 0])).rows;
  }
  // 3) bill: เลขที่บิลเดียวกัน โครงการเดียวกัน แต่ทะเบียนต่างกัน (บิลไม่มีเลขซ้ำ → น่าจะกรอกซ้ำ ทะเบียนผิด) — ทุกวันที่
  const nb = normPlate(bill);
  let dupBill = [];
  if (nb) {
    const seen = new Set(site.map(x => x.id));
    dupBill = (await client.query(
      `SELECT 'bill' AS kind, ${cols}, TO_CHAR(w.record_date, 'DD/MM/YYYY') AS date
         FROM waste_records w LEFT JOIN projects p ON p.id = w.project_id
        WHERE w.project_id = $1 AND ${PLATE_SQL('w.bill_no')} = $2 AND ${PLATE_SQL('w.plate_no')} <> $3 AND w.id <> $4
        ORDER BY w.record_date DESC LIMIT 5`, [projectId, nb, p, excludeId || 0])).rows.filter(x => !seen.has(x.id));
  }
  return dupBill.concat(gap);
}
function warningSummary(list) {
  return list.map(w => w.kind === 'short' ? `อยู่ในไซต์แค่ ${w.stay} นาที (${w.timeIn}–${w.timeOut}) น้อยกว่า ${w.min} นาที` : ({ site: 'เวลาทับกับ', bill: 'เลขบิลเดียวกับ', same: `ไซต์เดียวกัน วนกลับไม่ถึง ${GAP_MIN} นาที:` }[w.kind] || `ทะเบียนเดียวกันห่างไม่ถึง ${GAP_MIN} นาที:`) +
    ` บิล ${w.billNo || '-'} ทะเบียน ${w.plateNo || '-'} ${w.timeIn}–${w.timeOut} (${w.project || '-'})`).join(' | ').slice(0, 1000);
}

function userName(ctx) { return (ctx && ctx.user && (ctx.user.username || ctx.user.full_name)) || ''; }

// ตรวจข้อมูลฟอร์ม คืนข้อความผิด หรือ null ถ้าผ่าน (photos = รูปที่มีอยู่แล้วตอนแก้ไข)
function validateForm(data, photos) {
  if (!data || !str(data.project)) return 'กรุณาระบุโครงการ';
  const REQUIRED = [
    ['location', 'ชั้น / โซน'], ['timeIn', 'เวลาเข้า'], ['time', 'เวลารถออก'],
    ['recorder', 'ผู้บันทึกข้อมูล'], ['billNo', 'เลขที่บิล'], ['plateNo', 'เลขทะเบียนรถ'],
    ['truck', 'ประเภทรถ']
  ];
  const missing = REQUIRED.filter(f => !str(data[f[0]])).map(f => f[1]);
  const has = i => data['photo' + i] || (photos && photos[i - 1]);
  if (!has(1)) missing.push('รูปหน้ารถ (ตอนเข้าไซต์ให้เห็นป้ายทะเบียน)');
  if (!has(2)) missing.push('รูปขยะบนรถ (ภาพมุมสูง)');
  if (!has(3)) missing.push('รูปก่อนคลุมผ้า (ให้เห็นปริมาณขยะก่อนคลุมผ้า)');
  if (!has(4)) missing.push('รูปบิล');
  if (missing.length) return 'กรุณากรอกให้ครบ: ' + missing.join(', ');
  const sum = num(data.wasteConcrete) + num(data.wasteConstruction) + num(data.wastePacking) + num(data.wasteSystem);
  if (sum !== 100) return 'สัดส่วนขยะต้องรวมเป็น 100% (ปัจจุบัน ' + sum + '%)';
  if (!parseDate(data.date)) return 'กรุณากรอกวันที่ให้ถูกต้อง (วว/ดด/ปปปป)';
  if (hhmm(data.timeIn) && hhmm(data.time) && hhmm(data.time) <= hhmm(data.timeIn)) return 'เวลารถออกต้องหลังเวลาเข้า';
  return null;
}

// ---------- PO ----------
const PO_WARN = 0.6;   // ใช้ไปถึง 60% → เตือนว่า PO ใกล้ครบ
const PO_USED_SQL = `(SELECT COALESCE(SUM(COALESCE(w.trips, 1)), 0) FROM waste_records w WHERE w.npo_id = n.id)::int`;

// หา PO ที่เปิดอยู่และยังไม่เต็มของไซต์+ประเภทรถ (ใบที่เปิดก่อนได้ก่อน) — ล็อกแถว PO ไว้จนจบ transaction
// excludeId = เที่ยวที่กำลังแก้ (ไม่นับตัวเอง)
async function pickPo(client, projectId, truckType, excludeId) {
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['po_' + projectId + '_' + truckType]);
  const r = await client.query(
    `SELECT n.id, n.npo_no, n.trip_quota,
            (SELECT COALESCE(SUM(COALESCE(w.trips, 1)), 0) FROM waste_records w WHERE w.npo_id = n.id AND w.id <> $3)::int AS used
       FROM npo_reports n
      WHERE n.project_id = $1 AND n.truck_type = $2 AND n.status = 'open' AND n.trip_quota IS NOT NULL
      ORDER BY n.id FOR UPDATE`, [projectId, truckType, excludeId || 0]);
  return r.rows.find(x => x.used < x.trip_quota) || null;
}
function noPoMessage(project, truckType, anyOpen) {
  return (anyOpen ? `PO ของ ${project} · ${truckType} เต็มแล้ว` : `ยังไม่มี PO ที่เปิดอยู่สำหรับ ${project} · ${truckType}`) +
    ' — บันทึกไม่ได้ กรุณาแจ้งธุรการเปิด PO ใหม่ก่อน';
}
async function anyOpenPo(client, projectId, truckType) {
  return (await client.query(
    "SELECT 1 FROM npo_reports WHERE project_id = $1 AND truck_type = $2 AND status = 'open' AND trip_quota IS NOT NULL LIMIT 1",
    [projectId, truckType])).rows.length > 0;
}

async function WASTE_saveData(data) {
  const bad = validateForm(data);
  if (bad) return { success: false, message: bad };
  const date = parseDate(data.date);
  const by = userName(this);
  const scope = await wasteScope(this);

  return withTx(async client => {
    const truck = await truckInfo(client, str(data.truck));
    if (!truck) return { success: false, message: 'ประเภทรถไม่ถูกต้อง: ' + str(data.truck) };

    const projectId = await ensureProject(client, str(data.project, 200), false);
    if (!inScope(scope, projectId)) return { success: false, message: NO_SITE };

    // กันบันทึกซ้ำ: โครงการ + เลขบิล + ทะเบียน ซ้ำกับที่มีอยู่ (ล็อกตามโครงการกันกดซ้ำพร้อมกัน)
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['waste_' + projectId]);
    const dup = await client.query(
      'SELECT 1 FROM waste_records WHERE project_id = $1 AND bill_no = $2 AND plate_no = $3 LIMIT 1',
      [projectId, str(data.billNo, 50), str(data.plateNo, 50)]);
    if (dup.rows.length) return { success: true, duplicatePrevented: true };

    const clash = await findTimeClash(client, data.plateNo, date, data.timeIn, data.time, 0);
    if (clash) return { success: false, message: clashMessage(clash, str(data.plateNo, 50)), clash: true };

    const warnings = await findWarnings(client, projectId, data.plateNo, date, data.timeIn, data.time, 0, data.billNo);
    if (warnings.length && !data.confirmWarnings) return { success: false, needConfirm: true, warnings };
    const warnBy = warnings.length ? by || '(ไม่ทราบ)' : null, warnText = warnings.length ? warningSummary(warnings) : null;

    let po;
    if (Number(data.poId) > 0) {
      // หน้างานเลือก PO มาเอง — ต้องเป็น PO ที่เปิดอยู่ ไซต์+ประเภทรถตรง และยังไม่เต็ม
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['po_' + projectId + '_' + str(data.truck)]);
      po = (await client.query(
        `SELECT n.id, n.npo_no, n.trip_quota, n.status, n.project_id, n.truck_type, ${PO_USED_SQL} AS used
           FROM npo_reports n WHERE n.id = $1 FOR UPDATE`, [Number(data.poId)])).rows[0];
      if (!po || po.trip_quota == null) return { success: false, message: 'ไม่พบ PO ที่เลือก กรุณาเลือก PO ใหม่', poGone: true };
      if (po.status !== 'open') return { success: false, message: 'PO ' + po.npo_no + ' ออก PDF/ปิดไปแล้ว กรุณาเลือก PO ใหม่', poGone: true };
      if (po.project_id !== projectId || po.truck_type !== str(data.truck)) return { success: false, message: 'ไซต์/ประเภทรถไม่ตรงกับ PO ' + po.npo_no, poGone: true };
      if (po.used >= po.trip_quota) return { success: false, message: 'PO ' + po.npo_no + ' ครบ ' + po.trip_quota + ' เที่ยวแล้ว กรุณาเลือก PO อื่น หรือแจ้งธุรการเปิด PO ใหม่', poGone: true };
    } else {
      po = await pickPo(client, projectId, str(data.truck), 0);
      if (!po) return { success: false, message: noPoMessage(str(data.project, 200), str(data.truck), await anyOpenPo(client, projectId, str(data.truck))) };
    }

    const urls = [data.photo1, data.photo2, data.photo3, data.photo4].map((d, i) => {
      try { return savePhotoFile(d, PHOTO_TAGS[i]); }
      catch (e) { console.warn('[waste] บันทึกรูปไม่สำเร็จ:', e.message); return null; }
    });

    await client.query(
      `INSERT INTO waste_records (
         project_id, record_date, floor_zone, time_in, time_out, bill_no, plate_no, recorder,
         trips, truck_type, waste_concrete, waste_construction, waste_packing, waste_system,
         volume_m3, cost, photo_front_url, photo_waste_url, photo_canvas_url, note, created_at, created_by, photo_bill_url,
         warn_confirmed_by, warn_confirmed_at, warn_detail, npo_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,1,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,NOW(),$20,$21,
         $22::text, CASE WHEN $22::text IS NULL THEN NULL ELSE NOW() END, $23, $24)`,
      [projectId, date, str(data.location, 100), str(data.timeIn, 10), str(data.time, 10),
        str(data.billNo, 50), str(data.plateNo, 50), str(data.recorder, 100), str(data.truck),
        num(data.wasteConcrete), num(data.wasteConstruction), num(data.wastePacking), num(data.wasteSystem),
        truck.volume_m3, truck.cost_per_trip, urls[0], urls[1], urls[2], str(data.note, 1000), by, urls[3],
        warnBy, warnText, po.id]);
    const used = po.used + 1;
    return { success: true, po: { npoNo: po.npo_no, used, quota: po.trip_quota, full: used >= po.trip_quota,
      warn: used / po.trip_quota >= PO_WARN } };
  });
}

// ---------- แก้ไข / ลบ ----------
const RECORD_SELECT = `
  SELECT w.id, p.name AS project, TO_CHAR(w.record_date, 'DD/MM/YYYY') AS date, w.floor_zone AS location,
         w.time_in AS "timeIn", w.time_out AS time, w.bill_no AS "billNo", w.plate_no AS "plateNo",
         w.recorder, w.truck_type AS truck, w.waste_concrete::float AS "wasteConcrete",
         w.waste_construction::float AS "wasteConstruction", w.waste_packing::float AS "wastePacking",
         w.waste_system::float AS "wasteSystem", w.note, w.cost::float AS cost,
         w.photo_front_url AS "photo1Url", w.photo_waste_url AS "photo2Url", w.photo_canvas_url AS "photo3Url",
         w.photo_bill_url AS "photo4Url",
         n.npo_no AS "npoNo", n.status AS "npoStatus", COALESCE(w.updated_by, '') AS "updatedBy",
         COALESCE(TO_CHAR(w.updated_at AT TIME ZONE 'Asia/Bangkok', 'DD/MM/YYYY HH24:MI'), '') AS "updatedAt"
    FROM waste_records w
    LEFT JOIN projects p ON p.id = w.project_id
    LEFT JOIN npo_reports n ON n.id = w.npo_id`;

async function WASTE_listRecords(opts) {
  const o = opts || {};
  const params = [];
  const where = [];
  if (str(o.project)) { params.push(str(o.project, 200)); where.push(`p.name = $${params.length}`); }
  const scope = await wasteScope(this);
  if (scope) { params.push(scope); where.push(`w.project_id = ANY($${params.length})`); }
  if (str(o.q)) {
    params.push('%' + str(o.q, 50).toLowerCase() + '%');
    where.push(`(LOWER(w.bill_no) LIKE $${params.length} OR LOWER(w.plate_no) LIKE $${params.length} OR LOWER(w.recorder) LIKE $${params.length})`);
  }
  const r = await sitePool.query(
    `${RECORD_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY w.record_date DESC, w.time_in DESC, w.id DESC LIMIT 200`, params);
  return r.rows;
}

async function WASTE_getRecord(id) {
  const r = await sitePool.query(`${RECORD_SELECT} WHERE w.id = $1 AND ($2::int[] IS NULL OR w.project_id = ANY($2))`,
    [Number(id) || 0, await wasteScope(this)]);
  if (!r.rows.length) throw new UserError('ไม่พบรายการนี้ (อาจถูกลบไปแล้ว หรือเป็นไซต์ที่คุณไม่มีสิทธิ์)');
  return r.rows[0];
}

// ล็อกแถว + ตรวจว่าแก้/ลบได้ คืนค่าแถวเดิม
async function lockEditable(client, id, verb) {
  const r = await client.query(
    `SELECT w.*, n.npo_no, n.status AS npo_status FROM waste_records w LEFT JOIN npo_reports n ON n.id = w.npo_id WHERE w.id = $1 FOR UPDATE OF w`, [id]);
  if (!r.rows.length) throw new UserError('ไม่พบรายการนี้ (อาจถูกลบไปแล้ว)');
  const row = r.rows[0];
  if (row.npo_id && row.npo_status !== 'open') throw new UserError(`เที่ยวนี้ออกใบ NPO ${row.npo_no || ''} แล้ว ${verb}ไม่ได้ — ต้องยกเลิกใบ NPO ก่อน`);
  return row;
}

// เก็บค่าเดิมทั้งแถว (to_jsonb ให้วันที่เป็น YYYY-MM-DD ไม่เลื่อนตามเขตเวลา)
async function snapshot(client, rid, action, by) {
  await client.query(
    `INSERT INTO waste_record_history (record_id, action, old_data, changed_by)
     SELECT id, $2, to_jsonb(w), $3 FROM waste_records w WHERE id = $1`, [rid, action, by]);
}

// วันที่ในสำเนา: YYYY-MM-DD หรือ ISO แบบเก่า (แปลงเป็นวันที่ตามเขตเวลาเครื่อง)
function snapDate(v) {
  const s = String(v || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (isNaN(d)) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function WASTE_updateRecord(id, data) {
  const rid = Number(id) || 0;
  const by = userName(this);
  const scope = await wasteScope(this);
  return withTx(async client => {
    const old = await lockEditable(client, rid, 'แก้ไข');
    if (!inScope(scope, old.project_id)) throw new UserError(NO_SITE);
    const keep = [old.photo_front_url, old.photo_waste_url, old.photo_canvas_url, old.photo_bill_url];
    const bad = validateForm(data, keep);
    if (bad) throw new UserError(bad);
    const truck = await truckInfo(client, str(data.truck));
    if (!truck) throw new UserError('ประเภทรถไม่ถูกต้อง: ' + str(data.truck));
    const projectId = await ensureProject(client, str(data.project, 200), false);
    if (!inScope(scope, projectId)) throw new UserError(NO_SITE);
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['waste_' + projectId]);
    const dup = await client.query(
      'SELECT 1 FROM waste_records WHERE project_id = $1 AND bill_no = $2 AND plate_no = $3 AND id <> $4 LIMIT 1',
      [projectId, str(data.billNo, 50), str(data.plateNo, 50), rid]);
    if (dup.rows.length) throw new UserError('เลขที่บิล + ทะเบียนรถ นี้มีอยู่แล้วในโครงการนี้');
    const clash = await findTimeClash(client, data.plateNo, parseDate(data.date), data.timeIn, data.time, rid);
    if (clash) throw new UserError(clashMessage(clash, str(data.plateNo, 50)));
    const warnings = await findWarnings(client, projectId, data.plateNo, parseDate(data.date), data.timeIn, data.time, rid, data.billNo);
    if (warnings.length && !data.confirmWarnings) return { success: false, needConfirm: true, warnings };
    const warnBy = warnings.length ? by || '(ไม่ทราบ)' : null, warnText = warnings.length ? warningSummary(warnings) : null;

    const urls = [1, 2, 3, 4].map(i => {
      const d = data['photo' + i];
      if (!d) return keep[i - 1];
      try { return savePhotoFile(d, PHOTO_TAGS[i - 1]); }
      catch (e) { throw new UserError('รูปที่ ' + i + ' ไม่ถูกต้อง'); }
    });
    // PO: ไซต์+ประเภทรถเดิม และยังอยู่ใน PO ที่เปิดอยู่ → คงไว้ · ไม่งั้นย้ายไป PO ที่เปิดอยู่ของไซต์+ประเภทรถใหม่
    let npoId = old.npo_id;
    if (!(old.npo_id && old.npo_status === 'open' && old.project_id === projectId && old.truck_type === str(data.truck))) {
      const po = await pickPo(client, projectId, str(data.truck), rid);
      if (!po) throw new UserError(noPoMessage(str(data.project, 200), str(data.truck), await anyOpenPo(client, projectId, str(data.truck))));
      npoId = po.id;
    }
    await snapshot(client, rid, 'update', by);
    await client.query(
      `UPDATE waste_records SET project_id=$1, record_date=$2, floor_zone=$3, time_in=$4, time_out=$5, bill_no=$6,
         plate_no=$7, recorder=$8, truck_type=$9, waste_concrete=$10, waste_construction=$11, waste_packing=$12,
         waste_system=$13, volume_m3=$14, cost=$15, photo_front_url=$16, photo_waste_url=$17, photo_canvas_url=$18,
         note=$19, updated_at=NOW(), updated_by=$20, photo_bill_url=$22,
         warn_confirmed_by=$23::text, warn_confirmed_at=CASE WHEN $23::text IS NULL THEN NULL ELSE NOW() END, warn_detail=$24,
         npo_id=$25
       WHERE id = $21`,
      [projectId, parseDate(data.date), str(data.location, 100), str(data.timeIn, 10), str(data.time, 10),
        str(data.billNo, 50), str(data.plateNo, 50), str(data.recorder, 100), str(data.truck),
        num(data.wasteConcrete), num(data.wasteConstruction), num(data.wastePacking), num(data.wasteSystem),
        truck.volume_m3, truck.cost_per_trip, urls[0], urls[1], urls[2], str(data.note, 1000), by, rid, urls[3],
        warnBy, warnText, npoId]);
    return { success: true };
  });
}

async function WASTE_deleteRecord(id) {
  const rid = Number(id) || 0;
  const by = userName(this);
  const scope = await wasteScope(this);
  return withTx(async client => {
    const old = await lockEditable(client, rid, 'ลบ');
    if (!inScope(scope, old.project_id)) throw new UserError(NO_SITE);
    await snapshot(client, rid, 'delete', by);
    await client.query('DELETE FROM waste_records WHERE id = $1', [rid]);
    return { success: true };
  });
}

// รายงานรถซ้ำเวลา (admin): คู่รายการที่ทะเบียนเดียวกัน วันเดียวกัน เวลาทับกัน
async function WASTE_timeConflicts() {
  if (!(this && this.user && this.user.role === 'admin')) throw new UserError('ต้องใช้บัญชีผู้ดูแลระบบ (admin)');
  const T = (c, f) => `lpad(split_part(${c}.${f}, ':', 1), 2, '0') || ':' || split_part(${c}.${f}, ':', 2)`;
  const side = c => `json_build_object('id', ${c}.id, 'project', p${c}.name, 'zone', ${c}.floor_zone,
      'timeIn', ${T(c, 'time_in')}, 'timeOut', ${T(c, 'time_out')}, 'billNo', ${c}.bill_no, 'plateNo', ${c}.plate_no,
      'billPhoto', COALESCE(${c}.photo_bill_url, ''), 'recorder', ${c}.recorder, 'createdBy', COALESCE(${c}.created_by, ''),
      'createdAt', COALESCE(TO_CHAR(${c}.created_at AT TIME ZONE 'Asia/Bangkok', 'DD/MM/YYYY HH24:MI'), ''),
      'updatedBy', COALESCE(${c}.updated_by, ''), 'npo', n${c}.npo_no)`;
  const r = await sitePool.query(
    `SELECT TO_CHAR(a.record_date, 'DD/MM/YYYY') AS date, ${PLATE_SQL('a.plate_no')} AS plate,
            ${side('a')} AS a, ${side('b')} AS b
       FROM waste_records a
       JOIN waste_records b ON b.record_date = a.record_date AND b.id > a.id
        AND ${PLATE_SQL('b.plate_no')} = ${PLATE_SQL('a.plate_no')}
       LEFT JOIN projects pa ON pa.id = a.project_id LEFT JOIN projects pb ON pb.id = b.project_id
       LEFT JOIN npo_reports na ON na.id = a.npo_id LEFT JOIN npo_reports nb ON nb.id = b.npo_id
      WHERE COALESCE(a.time_in, '') <> '' AND COALESCE(a.time_out, '') <> ''
        AND COALESCE(b.time_in, '') <> '' AND COALESCE(b.time_out, '') <> ''
        AND ${T('a', 'time_in')} < ${T('b', 'time_out')} AND ${T('b', 'time_in')} < ${T('a', 'time_out')}
      ORDER BY a.record_date DESC, ${T('a', 'time_in')} LIMIT 300`);
  return r.rows;
}

// รายงานบิลน่าสงสัย (admin): คู่รายการที่ระบบเตือนตอนกรอก — ใช้ไล่ตรวจก่อนออก NPO / ทำ payment
//   site = โครงการเดียวกัน วันเดียวกัน เวลาทับกัน (ทะเบียนต่างกัน)
//   gap  = ทะเบียนเดียวกัน คนละโครงการ ห่างกันไม่ถึง GAP_MIN นาที
async function WASTE_suspectBills() {
  if (!(this && this.user && this.user.role === 'admin')) throw new UserError('ต้องใช้บัญชีผู้ดูแลระบบ (admin)');
  const T = (c, f) => TSQL(`${c}.${f}`);
  const M = (c, f) => MSQL(`${c}.${f}`);
  const side = c => `json_build_object('id', ${c}.id, 'project', p${c}.name, 'zone', ${c}.floor_zone,
      'timeIn', ${T(c, 'time_in')}, 'timeOut', ${T(c, 'time_out')}, 'billNo', ${c}.bill_no, 'plateNo', ${c}.plate_no,
      'billPhoto', COALESCE(${c}.photo_bill_url, ''), 'frontPhoto', COALESCE(${c}.photo_front_url, ''),
      'recorder', ${c}.recorder, 'createdBy', COALESCE(${c}.created_by, ''),
      'confirmedBy', COALESCE(${c}.warn_confirmed_by, ''),
      'confirmedAt', COALESCE(TO_CHAR(${c}.warn_confirmed_at AT TIME ZONE 'Asia/Bangkok', 'DD/MM/YYYY HH24:MI'), ''),
      'npo', n${c}.npo_no)`;
  const filled = c => `COALESCE(${c}.time_in, '') <> '' AND COALESCE(${c}.time_out, '') <> ''`;
  const r = await sitePool.query(
    `SELECT CASE WHEN a.project_id = b.project_id THEN 'same' ELSE 'gap' END AS kind,
            TO_CHAR(a.record_date, 'DD/MM/YYYY') AS date, ${side('a')} AS a, ${side('b')} AS b
       FROM waste_records a
       JOIN waste_records b ON b.record_date = a.record_date AND b.id > a.id
       LEFT JOIN projects pa ON pa.id = a.project_id LEFT JOIN projects pb ON pb.id = b.project_id
       LEFT JOIN npo_reports na ON na.id = a.npo_id LEFT JOIN npo_reports nb ON nb.id = b.npo_id
      WHERE ${filled('a')} AND ${filled('b')}
        AND ${PLATE_SQL('a.plate_no')} = ${PLATE_SQL('b.plate_no')}
        AND ((${M('a', 'time_out')} <= ${M('b', 'time_in')} AND ${M('b', 'time_in')} - ${M('a', 'time_out')} < ${GAP_MIN})
          OR (${M('b', 'time_out')} <= ${M('a', 'time_in')} AND ${M('a', 'time_in')} - ${M('b', 'time_out')} < ${GAP_MIN}))
      ORDER BY a.record_date DESC, ${T('a', 'time_in')} LIMIT 300`);
  // เลขที่บิลเดียวกัน โครงการเดียวกัน ทะเบียนต่างกัน (ข้ามวันได้)
  const rb = await sitePool.query(
    `SELECT 'bill' AS kind, TO_CHAR(a.record_date, 'DD/MM/YYYY') AS date, ${side('a')} AS a, ${side('b')} AS b
       FROM waste_records a
       JOIN waste_records b ON b.project_id = a.project_id AND b.id > a.id
        AND ${PLATE_SQL('b.bill_no')} = ${PLATE_SQL('a.bill_no')} AND ${PLATE_SQL('a.bill_no')} <> ''
        AND ${PLATE_SQL('b.plate_no')} <> ${PLATE_SQL('a.plate_no')}
       LEFT JOIN projects pa ON pa.id = a.project_id LEFT JOIN projects pb ON pb.id = b.project_id
       LEFT JOIN npo_reports na ON na.id = a.npo_id LEFT JOIN npo_reports nb ON nb.id = b.npo_id
      ORDER BY a.record_date DESC LIMIT 300`);
  const key = x => Math.min(x.a.id, x.b.id) + '_' + Math.max(x.a.id, x.b.id);
  const seen = new Set(rb.rows.map(key));
  // อยู่ในไซต์สั้นกว่าที่ตั้งไว้ (เที่ยวเดียว ไม่มีคู่ → b = null)
  const min = await getMinStay();
  const rs = min > 0 ? (await sitePool.query(
    `SELECT 'short' AS kind, TO_CHAR(a.record_date, 'DD/MM/YYYY') AS date, ${side('a')} AS a, NULL AS b,
            ${M('a', 'time_out')} - ${M('a', 'time_in')} AS stay, $1::int AS min
       FROM waste_records a LEFT JOIN projects pa ON pa.id = a.project_id LEFT JOIN npo_reports na ON na.id = a.npo_id
      WHERE ${filled('a')} AND ${M('a', 'time_out')} > ${M('a', 'time_in')} AND ${M('a', 'time_out')} - ${M('a', 'time_in')} < $1
      ORDER BY a.record_date DESC, ${T('a', 'time_in')} LIMIT 300`, [min])).rows : [];
  return rb.rows.concat(r.rows.filter(x => !seen.has(key(x)))).concat(rs);
}

// ---------- ตั้งค่า + สถิติเวลาอยู่ในไซต์ (admin) ----------
async function WASTE_getSettings() {
  requireAdminCtx(this);
  return { minStay: await getMinStay() };
}
async function WASTE_saveSettings(d) {
  requireAdminCtx(this);
  const v = parseInt(d && d.minStay, 10);
  if (!Number.isFinite(v) || v < 0 || v > 240) throw new UserError('กรุณาใส่จำนวนนาที 0–240 (0 = ไม่เตือน)');
  await sitePool.query(
    `INSERT INTO app_settings (key, value, updated_at, updated_by) VALUES ('waste_min_stay', $1, NOW(), $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW(), updated_by = EXCLUDED.updated_by`,
    [String(v), userName(this)]);
  return { success: true, minStay: v };
}
// เวลาอยู่ในไซต์ (นาที) แยกไซต์ × ประเภทรถ — ไว้ดูว่าปกติใช้กี่นาที แล้วค่อยปรับเกณฑ์เตือน
async function WASTE_stayStats(opts) {
  requireAdminCtx(this);
  const o = opts || {}, params = [];
  let where = `COALESCE(w.time_in, '') <> '' AND COALESCE(w.time_out, '') <> ''
    AND ${MSQL('w.time_out')} > ${MSQL('w.time_in')}`;
  if (/^\d{4}-\d{2}$/.test(str(o.month))) { params.push(o.month); where += ` AND TO_CHAR(w.record_date, 'YYYY-MM') = $${params.length}`; }
  const st = `(${MSQL('w.time_out')} - ${MSQL('w.time_in')})`;
  const r = await sitePool.query(
    `SELECT p.name AS project, w.truck_type AS truck, COUNT(*)::int AS n,
            ROUND(AVG(${st}))::int AS avg, MIN(${st})::int AS min,
            (PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY ${st}))::int AS median, MAX(${st})::int AS max
       FROM waste_records w LEFT JOIN projects p ON p.id = w.project_id
      WHERE ${where}
      GROUP BY p.name, w.truck_type ORDER BY p.name, w.truck_type`, params);
  return { rows: r.rows, minStay: await getMinStay() };
}

async function WASTE_listDeleted(opts) {
  const o = opts || {};
  const params = [];
  let where = "h.action = 'delete' AND h.restored_at IS NULL";
  if (str(o.project)) { params.push(str(o.project, 200)); where += ` AND p.name = $${params.length}`; }
  const scope = await wasteScope(this);
  if (scope) { params.push(scope); where += ` AND (h.old_data->>'project_id')::int = ANY($${params.length})`; }
  const r = await sitePool.query(
    `SELECT h.id AS "historyId", h.record_id AS id, p.name AS project,
            h.old_data->>'record_date' AS "rawDate",
            h.old_data->>'bill_no' AS "billNo", h.old_data->>'plate_no' AS "plateNo",
            h.old_data->>'truck_type' AS truck, h.old_data->>'floor_zone' AS location,
            h.old_data->>'time_in' AS "timeIn", h.old_data->>'time_out' AS time, h.old_data->>'recorder' AS recorder,
            COALESCE(h.changed_by, '') AS "deletedBy",
            TO_CHAR(h.changed_at AT TIME ZONE 'Asia/Bangkok', 'DD/MM/YYYY HH24:MI') AS "deletedAt"
       FROM waste_record_history h
       LEFT JOIN projects p ON p.id = (h.old_data->>'project_id')::int
      WHERE ${where}
      ORDER BY h.changed_at DESC LIMIT 200`, params);
  return r.rows.map(x => {
    const d = snapDate(x.rawDate);
    delete x.rawDate;
    return Object.assign(x, { date: d ? d.split('-').reverse().join('/') : '' });
  });
}

async function WASTE_restoreRecord(historyId) {
  const hid = Number(historyId) || 0;
  const by = userName(this);
  const scope = await wasteScope(this);
  return withTx(async client => {
    const h = (await client.query(
      "SELECT * FROM waste_record_history WHERE id = $1 AND action = 'delete' FOR UPDATE", [hid])).rows[0];
    if (!h) throw new UserError('ไม่พบรายการที่ลบนี้');
    if (h.restored_at) throw new UserError('รายการนี้กู้คืนไปแล้ว');
    const d = h.old_data;
    if (!inScope(scope, d.project_id)) throw new UserError(NO_SITE);
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['waste_' + d.project_id]);
    const dup = await client.query(
      'SELECT 1 FROM waste_records WHERE project_id = $1 AND bill_no = $2 AND plate_no = $3 LIMIT 1',
      [d.project_id, d.bill_no, d.plate_no]);
    if (dup.rows.length) throw new UserError(`กู้คืนไม่ได้: มีรายการบิล ${d.bill_no} ทะเบียน ${d.plate_no} อยู่ในโครงการนี้แล้ว`);
    const clash = await findTimeClash(client, d.plate_no, snapDate(d.record_date), d.time_in, d.time_out, 0);
    if (clash) throw new UserError('กู้คืนไม่ได้: ' + clashMessage(clash, d.plate_no));
    // ใส่กลับด้วยค่าเดิมทุกคอลัมน์ (id เดิม) แล้วผูกกับ PO ที่เปิดอยู่ของไซต์+ประเภทรถนั้น
    const po = await pickPo(client, d.project_id, d.truck_type, 0);
    if (!po) {
      const pn = (await client.query('SELECT name FROM projects WHERE id = $1', [d.project_id])).rows[0];
      throw new UserError('กู้คืนไม่ได้: ' + noPoMessage(pn ? pn.name : '', d.truck_type, await anyOpenPo(client, d.project_id, d.truck_type)));
    }
    await client.query(
      `INSERT INTO waste_records SELECT * FROM jsonb_populate_record(NULL::waste_records, $1::jsonb)`,
      [JSON.stringify(Object.assign({}, d, { record_date: snapDate(d.record_date), npo_id: po.id,
        updated_at: new Date().toISOString(), updated_by: by }))]);
    await client.query('UPDATE waste_record_history SET restored_at = NOW(), restored_by = $2 WHERE id = $1', [hid, by]);
    return { success: true };
  });
}

async function WASTE_getDashboardData() {
  const r = await sitePool.query(`
    SELECT p.name AS "โครงการ",
           TO_CHAR(w.record_date, 'DD/MM/YYYY') AS "วันที่",
           w.floor_zone AS "ชั้น/โซน",
           COALESCE(NULLIF(w.time_in, ''), '-') AS "เวลาเข้า",
           COALESCE(NULLIF(w.time_out, ''), '-') AS "เวลารถออก",
           w.bill_no AS "เลขที่บิล",
           w.plate_no AS "เลขทะเบียนรถ",
           w.recorder AS "ผู้บันทึก",
           w.trips AS "จำนวนเที่ยว",
           w.truck_type AS "ประเภทรถ",
           w.waste_concrete::float AS "% เศษคอนกรีต-ปูน",
           w.waste_construction::float AS "% เศษวัสดุก่อสร้าง",
           w.waste_packing::float AS "% เศษวัสดุ Packing",
           w.waste_system::float AS "% เศษวัสดุงานระบบ",
           w.volume_m3::float AS "ปริมาณขยะ (คิว)",
           w.note AS "หมายเหตุ",
           w.cost::float AS "ค่าใช้จ่ายรวม (บาท)",
           COALESCE(w.photo_bill_url, '') AS "_billPhoto",
           COALESCE(n.npo_no, '') AS "_po", (COALESCE(w.warn_detail, '') <> '') AS "_warn"
      FROM waste_records w
      LEFT JOIN projects p ON p.id = w.project_id
      LEFT JOIN npo_reports n ON n.id = w.npo_id AND n.trip_quota IS NOT NULL
     WHERE ($1::int[] IS NULL OR w.project_id = ANY($1))
     ORDER BY w.record_date, w.time_in, w.id`, [await wasteScope(this)]);
  return { rows: r.rows };
}

// ============================================================
// ส่วน NPO
// ============================================================

async function WASTE_npoOptions() {
  const p = await sitePool.query(`
    SELECT p.id, p.name, COUNT(w.id) FILTER (WHERE w.npo_id IS NULL)::int AS pending,
           COALESCE(l.receiver_name, '') AS "lastReceiver", COALESCE(l.approver_name, '') AS "lastApprover"
      FROM projects p LEFT JOIN waste_records w ON w.project_id = p.id
      LEFT JOIN LATERAL (SELECT receiver_name, approver_name FROM npo_reports n
                          WHERE n.project_id = p.id ORDER BY n.id DESC LIMIT 1) l ON TRUE
     WHERE ($1::int[] IS NULL OR p.id = ANY($1))
     GROUP BY p.id, l.receiver_name, l.approver_name ORDER BY p.id`, [await wasteScope(this)]);
  // ประเภทรถที่เปิดใช้ + ที่ปิดแล้วแต่ยังมีเที่ยวค้างออก NPO
  const t = await sitePool.query(
    `SELECT name FROM truck_types t WHERE active
        OR EXISTS (SELECT 1 FROM waste_records w WHERE w.truck_type = t.name AND w.npo_id IS NULL)
      ORDER BY sort_order, name`);
  return { projects: p.rows, trucks: t.rows.map(x => x.name), isAdmin: !!(this && this.user && this.user.role === 'admin') };
}

// ---------- ประเภทรถ / ราคา ----------
function requireAdminCtx(ctx) {
  if (!(ctx && ctx.user && ctx.user.role === 'admin')) throw new UserError('ต้องใช้บัญชีผู้ดูแลระบบ (admin)');
}

async function WASTE_truckTypes() {
  const r = await sitePool.query(
    'SELECT name, volume_m3::float AS volume, cost_per_trip::float AS cost FROM truck_types WHERE active ORDER BY sort_order, name');
  return r.rows;
}

async function WASTE_adminTruckTypes() {
  requireAdminCtx(this);
  const r = await sitePool.query(
    `SELECT t.name, t.volume_m3::float AS volume, t.cost_per_trip::float AS cost, t.sort_order AS "sortOrder", t.active,
            (SELECT COUNT(*)::int FROM waste_records w WHERE w.truck_type = t.name) AS used
       FROM truck_types t ORDER BY t.sort_order, t.name`);
  return r.rows;
}

async function WASTE_saveTruckType(t) {
  requireAdminCtx(this);
  t = t || {};
  const name = str(t.name, 30);
  const volume = Number(t.volume), cost = Number(t.cost), sortOrder = parseInt(t.sortOrder, 10) || 0;
  if (!name) throw new UserError('กรุณาระบุชื่อประเภทรถ');
  if (!(volume > 0) || volume > 1000) throw new UserError('ปริมาณ (คิว) ต้องมากกว่า 0');
  if (!(cost >= 0) || cost > 1000000) throw new UserError('ราคาต่อเที่ยวไม่ถูกต้อง');
  if (t.isNew) {
    const r = await sitePool.query(
      `INSERT INTO truck_types (name, volume_m3, cost_per_trip, sort_order, active) VALUES ($1,$2,$3,$4,TRUE)
       ON CONFLICT (name) DO NOTHING RETURNING name`, [name, volume, cost, sortOrder]);
    if (!r.rows.length) throw new UserError('มีประเภทรถชื่อ "' + name + '" อยู่แล้ว');
  } else {
    const r = await sitePool.query(
      'UPDATE truck_types SET volume_m3 = $2, cost_per_trip = $3, sort_order = $4, active = $5 WHERE name = $1 RETURNING name',
      [name, volume, cost, sortOrder, t.active !== false]);
    if (!r.rows.length) throw new UserError('ไม่พบประเภทรถ "' + name + '"');
  }
  return { success: true };
}

async function pendingRows(client, projectId, truckType, limit, forUpdate) {
  return (await client.query(
    `SELECT id, TO_CHAR(record_date, 'YYYY-MM-DD') AS d, TO_CHAR(record_date, 'DD/MM/YYYY') AS date,
            time_in, time_out, bill_no, plate_no, cost::float AS cost, trips
       FROM waste_records
      WHERE project_id = $1 AND truck_type = $2 AND npo_id IS NULL
      ORDER BY record_date, time_in, id
      LIMIT $3 ${forUpdate ? 'FOR UPDATE SKIP LOCKED' : ''}`,
    [projectId, truckType, limit])).rows;
}

async function nextSeq(client, projectId, truckType) {
  const r = await client.query(
    `SELECT COALESCE(SUM(trip_count), 0)::int + 1 AS n FROM npo_reports
      WHERE project_id = $1 AND truck_type = $2 AND status = 'issued'`, [projectId, truckType]);
  return r.rows[0].n;
}

function checkArgs(projectId, truckType) {
  if (!(Number(projectId) > 0)) throw new UserError('กรุณาเลือกโครงการ');
  if (!str(truckType)) throw new UserError('กรุณาเลือกประเภทรถ');
}

async function WASTE_npoPending(projectId, truckType) {
  checkArgs(projectId, truckType);
  await requireSite(this, projectId);
  const r = await sitePool.query(
    `SELECT COUNT(*)::int AS n, TO_CHAR(MIN(record_date), 'DD/MM/YYYY') AS oldest
       FROM waste_records WHERE project_id = $1 AND truck_type = $2 AND npo_id IS NULL`,
    [Number(projectId), str(truckType)]);
  return { pendingCount: r.rows[0].n, oldestDate: r.rows[0].oldest || '', nextSeq: await nextSeq(sitePool, Number(projectId), str(truckType)) };
}

async function WASTE_npoPreview(projectId, truckType, trips) {
  checkArgs(projectId, truckType);
  await requireSite(this, projectId);
  const n = Math.max(1, Math.min(500, parseInt(trips, 10) || 50));
  const rows = await pendingRows(sitePool, Number(projectId), str(truckType), n, false);
  if (!rows.length) throw new UserError('ไม่มีเที่ยวที่ยังไม่ได้ออก NPO สำหรับโครงการและประเภทรถนี้');
  const seq = await nextSeq(sitePool, Number(projectId), str(truckType));
  return {
    dateFrom: rows[0].date, dateTo: rows[rows.length - 1].date,
    dateText: thaiRange(rows[0].d, rows[rows.length - 1].d),
    totalTrips: rows.reduce((s, r) => s + (r.trips || 1), 0),
    totalCost: rows.reduce((s, r) => s + r.cost, 0),
    seqStart: seq,
    rows: rows.map((r, i) => ({ seq: seq + i, date: r.date, timeIn: r.time_in || '-', timeOut: r.time_out || '-',
      bill: r.bill_no, plate: r.plate_no, cost: r.cost }))
  };
}

async function WASTE_npoCreate(req) {
  req = req || {};
  const projectId = Number(req.projectId), truckType = str(req.truckType);
  checkArgs(projectId, truckType);
  await requireSite(this, projectId);
  const npoNo = str(req.npoNo, 30);
  if (!npoNo) throw new UserError('กรุณากรอกเลข NPO');
  const n = Math.max(1, Math.min(500, parseInt(req.trips, 10) || 50));
  const receiverName = str(req.receiverName, 100), approverName = str(req.approverName, 100);
  const user = (this && this.user && (this.user.username || this.user.full_name)) || '';

  try {
    return await withTx(async client => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['npo_' + projectId + '_' + truckType]);
      const used = await client.query("SELECT 1 FROM npo_reports WHERE npo_no = $1 AND status = 'issued'", [npoNo]);
      if (used.rows.length) throw new UserError('เลข NPO ' + npoNo + ' ถูกใช้แล้ว');

      const rows = await pendingRows(client, projectId, truckType, n, true);
      if (!rows.length) throw new UserError('ไม่มีเที่ยวที่ยังไม่ได้ออก NPO สำหรับโครงการและประเภทรถนี้');
      const seq = await nextSeq(client, projectId, truckType);
      const r = await client.query(
        `INSERT INTO npo_reports (project_id, truck_type, npo_no, date_from, date_to, trip_count, total_cost, seq_start, created_by,
                                  receiver_name, approver_name)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [projectId, truckType, npoNo, rows[0].d, rows[rows.length - 1].d,
          rows.reduce((s, x) => s + (x.trips || 1), 0), rows.reduce((s, x) => s + x.cost, 0), seq, user,
          receiverName || null, approverName || null]);
      const npoId = r.rows[0].id;
      await client.query('UPDATE waste_records SET npo_id = $1 WHERE id = ANY($2)', [npoId, rows.map(x => x.id)]);

      // สร้าง PDF ใน transaction เดียวกัน — ถ้า PDF พัง ทุกอย่างถูกยกเลิก เที่ยวไม่หลุด (หลักเดิมของระบบ)
      const pdfUrl = await buildNpoPdf(client, npoId);
      return { npoId, pdfUrl };
    });
  } catch (err) {
    if (err && err.code === '23505') throw new UserError('เลข NPO ' + npoNo + ' ถูกใช้แล้ว');
    throw err;
  }
}

async function WASTE_npoList(projectId) {
  const r = await sitePool.query(
    `SELECT n.id, n.npo_no, n.truck_type, TO_CHAR(n.date_from,'DD/MM/YYYY') AS date_from,
            TO_CHAR(n.date_to,'DD/MM/YYYY') AS date_to, n.trip_count, n.total_cost::float AS total_cost,
            n.seq_start, n.status, n.cancel_reason, n.created_by, COALESCE(n.cancelled_by, '') AS cancelled_by,
            n.trip_quota, ${PO_USED_SQL} AS used, COALESCE(n.close_reason, '') AS close_reason,
            COALESCE(n.receiver_name, '') AS receiver_name, COALESCE(n.approver_name, '') AS approver_name,
            COALESCE(n.issued_by, '') AS issued_by,
            TO_CHAR(n.issued_at AT TIME ZONE 'Asia/Bangkok','DD/MM/YYYY HH24:MI') AS issued_at,
            TO_CHAR(n.created_at AT TIME ZONE 'Asia/Bangkok','DD/MM/YYYY HH24:MI') AS created_at,
            TO_CHAR(n.cancelled_at AT TIME ZONE 'Asia/Bangkok','DD/MM/YYYY HH24:MI') AS cancelled_at,
            p.name AS project
       FROM npo_reports n JOIN projects p ON p.id = n.project_id
      WHERE ($1::int IS NULL OR n.project_id = $1) AND ($2::int[] IS NULL OR n.project_id = ANY($2))
      ORDER BY (n.status = 'open') DESC, CASE WHEN n.status = 'open' THEN n.id END, n.created_at DESC, n.id DESC`,
    [Number(projectId) > 0 ? Number(projectId) : null, await wasteScope(this)]);
  return r.rows.map(x => Object.assign(x, { warnAt: PO_WARN }));
}

async function WASTE_npoCancel(req) {
  req = req || {};
  const id = Number(req.npoId);
  const reason = str(req.reason, 300);
  if (!reason) throw new UserError('กรุณาระบุเหตุผลที่ยกเลิก');
  await requirePoSite(this, id);
  const by = (this && this.user && (this.user.full_name || this.user.username)) || '';
  let oldPdf = null;
  await withTx(async client => {
    const r = await client.query('SELECT status, pdf_path, trip_quota FROM npo_reports WHERE id = $1 FOR UPDATE', [id]);
    if (!r.rows.length) throw new UserError('ไม่พบ NPO นี้');
    const h = r.rows[0];
    if (h.trip_quota != null) {
      // PO: ยังเปิดอยู่ → ยกเลิกได้เมื่อยังไม่มีเที่ยว · ออก PDF แล้ว → ยกเลิกใบ PDF แล้ว PO กลับไปเปิด (เที่ยวยังอยู่ใน PO)
      if (h.status === 'open') {
        const n = (await client.query('SELECT COUNT(*)::int AS n FROM waste_records WHERE npo_id = $1', [id])).rows[0].n;
        if (n) throw new UserError('PO นี้มีเที่ยวแล้ว ' + n + ' เที่ยว ยกเลิกไม่ได้ — ลบหรือย้ายเที่ยวออกก่อน');
        await client.query(
          `UPDATE npo_reports SET status = 'cancelled', cancel_reason = $2, cancelled_at = NOW(), cancelled_by = $3 WHERE id = $1`,
          [id, reason, by]);
        return;
      }
      if (h.status !== 'issued') throw new UserError('PO นี้ถูกยกเลิกไปแล้ว');
      oldPdf = h.pdf_path;
      await client.query(
        `UPDATE npo_reports SET status = 'open', pdf_path = NULL, close_reason = NULL, issued_at = NULL, issued_by = NULL,
                cancel_reason = $2, cancelled_at = NOW(), cancelled_by = $3 WHERE id = $1`, [id, reason, by]);
      return;
    }
    if (h.status !== 'issued') throw new UserError('NPO นี้ถูกยกเลิกไปแล้ว');
    oldPdf = h.pdf_path;
    await client.query('UPDATE waste_records SET npo_id = NULL WHERE npo_id = $1', [id]);
    await client.query(
      `UPDATE npo_reports SET status = 'cancelled', cancel_reason = $2, cancelled_at = NOW(), cancelled_by = $3, pdf_path = NULL WHERE id = $1`,
      [id, reason, by]);
  });
  if (oldPdf) fs.promises.unlink(path.join(PUBLIC_DIR, oldPdf)).catch(() => {});
  return true;
}

function poQuota(v) {
  const q = parseInt(v, 10);
  if (!(q >= 1 && q <= 5000)) throw new UserError('จำนวนเที่ยวตาม PO ต้องเป็น 1–5,000');
  return q;
}

async function WASTE_poOpen(req) {
  req = req || {};
  let projectId = Number(req.projectId);
  const truckType = str(req.truckType);
  if (!(projectId > 0) && str(req.projectName)) {
    const p = (await sitePool.query('SELECT id FROM projects WHERE name = $1 ORDER BY id LIMIT 1', [str(req.projectName, 200)])).rows[0];
    if (p) projectId = p.id;
  }
  checkArgs(projectId, truckType);
  await requireSite(this, projectId);
  const npoNo = str(req.npoNo, 30);
  if (!npoNo) throw new UserError('กรุณากรอกเลข PO');
  const quota = poQuota(req.quota);
  const user = userName(this);
  try {
    return await withTx(async client => {
      const t = await client.query('SELECT 1 FROM truck_types WHERE name = $1', [truckType]);
      if (!t.rows.length) throw new UserError('ไม่พบประเภทรถ ' + truckType);
      const r = await client.query(
        `INSERT INTO npo_reports (project_id, truck_type, npo_no, date_from, date_to, trip_count, total_cost, seq_start,
                                  created_by, receiver_name, approver_name, status, trip_quota)
         VALUES ($1,$2,$3,CURRENT_DATE,CURRENT_DATE,0,0,1,$4,$5,$6,'open',$7) RETURNING id`,
        [projectId, truckType, npoNo, user, str(req.receiverName, 100) || null, str(req.approverName, 100) || null, quota]);
      return { npoId: r.rows[0].id };
    });
  } catch (err) {
    if (err && err.code === '23505') throw new UserError('เลข PO ' + npoNo + ' ถูกใช้แล้ว');
    throw err;
  }
}

async function WASTE_poUpdate(req) {
  req = req || {};
  const id = Number(req.npoId);
  const npoNo = str(req.npoNo, 30);
  if (!npoNo) throw new UserError('กรุณากรอกเลข PO');
  const quota = poQuota(req.quota);
  await requirePoSite(this, id);
  try {
    return await withTx(async client => {
      const r = await client.query(`SELECT n.status, n.trip_quota, ${PO_USED_SQL} AS used FROM npo_reports n WHERE n.id = $1 FOR UPDATE`, [id]);
      if (!r.rows.length) throw new UserError('ไม่พบ PO นี้');
      const h = r.rows[0];
      if (h.trip_quota == null || h.status !== 'open') throw new UserError('แก้ได้เฉพาะ PO ที่ยังเปิดอยู่ (ยังไม่ออก PDF)');
      if (quota < h.used) throw new UserError('จำนวนเที่ยวตาม PO ต้องไม่น้อยกว่าที่ใช้ไปแล้ว (' + h.used + ' เที่ยว)');
      await client.query('UPDATE npo_reports SET npo_no = $2, trip_quota = $3, receiver_name = $4, approver_name = $5 WHERE id = $1',
        [id, npoNo, quota, str(req.receiverName, 100) || null, str(req.approverName, 100) || null]);
      return { success: true };
    });
  } catch (err) {
    if (err && err.code === '23505') throw new UserError('เลข PO ' + npoNo + ' ถูกใช้แล้ว');
    throw err;
  }
}

// ออก PDF ของ PO: ครบจำนวนเที่ยวแล้ว หรือ early = ปิดก่อนครบ (ต้องมีเหตุผล)
async function WASTE_poIssue(req) {
  req = req || {};
  const id = Number(req.npoId);
  const early = !!req.early, reason = str(req.reason, 300);
  if (early && reason.length < 3) throw new UserError('กรุณาใส่เหตุผลที่ปิด PO ก่อนครบ');
  await requirePoSite(this, id);
  const user = userName(this);
  return withTx(async client => {
    const h = (await client.query('SELECT * FROM npo_reports WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!h) throw new UserError('ไม่พบ PO นี้');
    if (h.trip_quota == null || h.status !== 'open') throw new UserError('PO นี้ออก PDF ไปแล้ว หรือถูกยกเลิก');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['po_' + h.project_id + '_' + h.truck_type]);
    const rows = (await client.query(
      `SELECT id, TO_CHAR(record_date, 'YYYY-MM-DD') AS d, cost::float AS cost, trips
         FROM waste_records WHERE npo_id = $1 ORDER BY record_date, time_in, id FOR UPDATE`, [id])).rows;
    if (!rows.length) throw new UserError('PO นี้ยังไม่มีเที่ยว');
    const used = rows.reduce((s, x) => s + (x.trips || 1), 0);
    if (used < h.trip_quota && !early) throw new UserError(`PO ยังไม่ครบ (${used}/${h.trip_quota} เที่ยว) — ถ้างานจบแล้วให้กด "ปิด PO ก่อนครบ"`);
    const seq = await nextSeq(client, h.project_id, h.truck_type);
    await client.query(
      `UPDATE npo_reports SET status = 'issued', date_from = $2, date_to = $3, trip_count = $4, total_cost = $5, seq_start = $6,
              close_reason = $7, issued_by = $8, issued_at = NOW() WHERE id = $1`,
      [id, rows[0].d, rows[rows.length - 1].d, used, rows.reduce((s, x) => s + x.cost, 0), seq,
        used < h.trip_quota ? reason : null, user]);
    const pdfUrl = await buildNpoPdf(client, id);
    return { npoId: id, pdfUrl };
  });
}

function poView(x) {
  return { id: x.id, npoNo: x.npo_no, truckType: x.truck_type, quota: x.trip_quota, used: x.used, status: x.status,
    full: x.used >= x.trip_quota, warn: x.used / x.trip_quota >= PO_WARN };
}

// PO ที่เปิดอยู่ของไซต์+ประเภทรถ (ฟอร์มหน้างาน) — current = ใบที่เที่ยวถัดไปจะถูกนับเข้า
async function WASTE_poStatus(projectName, truckType) {
  const r = await sitePool.query(
    `SELECT n.id, n.npo_no, n.truck_type, n.trip_quota, n.status, ${PO_USED_SQL} AS used
       FROM npo_reports n JOIN projects p ON p.id = n.project_id
      WHERE p.name = $1 AND n.truck_type = $2 AND n.status = 'open' AND n.trip_quota IS NOT NULL
        AND ($3::int[] IS NULL OR n.project_id = ANY($3))
      ORDER BY n.id`, [str(projectName, 200), str(truckType), await wasteScope(this)]);
  const list = r.rows.map(poView);
  const current = list.find(x => !x.full) || null;
  return { list, current, remaining: list.reduce((s, x) => s + Math.max(0, x.quota - x.used), 0), warnAt: PO_WARN };
}

// PO ทั้งหมดของไซต์ (Dashboard) — ไม่รวมที่ยกเลิก
async function WASTE_poByProject(projectName) {
  const r = await sitePool.query(
    `SELECT n.id, n.npo_no, n.truck_type, n.trip_quota, n.status, ${PO_USED_SQL} AS used, p.name AS project,
            TO_CHAR(n.created_at AT TIME ZONE 'Asia/Bangkok','DD/MM/YYYY') AS created_at,
            COALESCE(n.receiver_name, '') AS receiver_name, COALESCE(n.approver_name, '') AS approver_name,
            (SELECT COALESCE(SUM(w.cost), 0) FROM waste_records w WHERE w.npo_id = n.id)::float AS used_cost,
            COALESCE(t.cost_per_trip, 0)::float AS price
       FROM npo_reports n JOIN projects p ON p.id = n.project_id
       LEFT JOIN truck_types t ON t.name = n.truck_type
      WHERE n.trip_quota IS NOT NULL AND n.status <> 'cancelled' AND ($1 = '' OR p.name = $1)
        AND ($2::int[] IS NULL OR n.project_id = ANY($2))
      ORDER BY p.name, (n.status = 'open') DESC, CASE WHEN n.status = 'open' THEN n.id END, n.id DESC LIMIT 200`, [str(projectName, 200), await wasteScope(this)]);
  // มูลค่า PO = จำนวนเที่ยวตาม PO × ราคาต่อเที่ยว (ราคาปัจจุบันของประเภทรถ + เที่ยวที่ใช้ไปคิดตามราคาจริงที่บันทึก)
  return { rows: r.rows.map(x => Object.assign(poView(x), { project: x.project, createdAt: x.created_at,
    receiverName: x.receiver_name, approverName: x.approver_name, usedCost: x.used_cost,
    value: x.used_cost + Math.max(0, x.trip_quota - x.used) * x.price })), warnAt: PO_WARN };
}

// เที่ยวทั้งหมดใน PO (หน้าธุรการตรวจข้อมูลก่อนออก PDF)
async function WASTE_poTrips(npoId) {
  const id = Number(npoId);
  await requirePoSite(this, id);
  const h = (await sitePool.query(
    `SELECT n.id, n.npo_no, n.truck_type, n.trip_quota, n.status, p.name AS project, ${PO_USED_SQL} AS used
       FROM npo_reports n JOIN projects p ON p.id = n.project_id WHERE n.id = $1`, [id])).rows[0];
  if (!h) throw new UserError('ไม่พบ PO นี้');
  const r = await sitePool.query(
    `SELECT id, TO_CHAR(record_date, 'DD/MM/YYYY') AS date, floor_zone AS location, time_in AS "timeIn", time_out AS "timeOut",
            bill_no AS "billNo", plate_no AS "plateNo", recorder, COALESCE(created_by, '') AS "createdBy", cost::float AS cost,
            photo_front_url AS p1, photo_waste_url AS p2, photo_canvas_url AS p3, photo_bill_url AS p4,
            COALESCE(warn_detail, '') AS "warnDetail", COALESCE(warn_confirmed_by, '') AS "warnBy",
            ${MSQL('time_out')} - ${MSQL('time_in')} AS stay
       FROM waste_records WHERE npo_id = $1 ORDER BY record_date, time_in, id`, [id]);
  const isAdmin = !!(this && this.user && this.user.role === 'admin');
  if (!isAdmin) r.rows.forEach(x => delete x.stay); // เวลาอยู่ในไซต์ — ดูได้เฉพาะ admin
  return { isAdmin, minStay: isAdmin ? await getMinStay() : null, po: { id: h.id, npoNo: h.npo_no, truckType: h.truck_type, quota: h.trip_quota, used: h.used, status: h.status, project: h.project },
    rows: r.rows, total: r.rows.reduce((s, x) => s + x.cost, 0) };
}

async function WASTE_npoPdf(npoId) {
  const id = Number(npoId);
  await requirePoSite(this, id);
  const r = await sitePool.query('SELECT status, pdf_path FROM npo_reports WHERE id = $1', [id]);
  if (!r.rows.length) throw new UserError('ไม่พบ NPO นี้');
  if (r.rows[0].status !== 'issued') throw new UserError('NPO นี้ถูกยกเลิกแล้ว');
  const p = r.rows[0].pdf_path;
  if (p && fs.existsSync(path.join(PUBLIC_DIR, p))) return { url: encodeURI(p) };
  return { url: await buildNpoPdf(sitePool, id) };
}

// ---------- PDF ----------

// โหลดรูป แล้วย่อเป็น 800x600 (4:3) JPEG คุณภาพ 70 — คมพอสำหรับกรอบ 69 มม. และไฟล์ไม่ใหญ่
async function loadImage(url) {
  if (!url) return null;
  try {
    let buf;
    const u = String(url);
    const local = u.match(/^(?:https?:\/\/[^/]+)?(\/uploads\/[\w\-/.]+)$/);
    const drive = u.match(/drive\.google\.com\/.*[?&]id=([a-zA-Z0-9_-]+)/) || u.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (local) {
      const file = path.join(PUBLIC_DIR, local[1]);
      if (!file.startsWith(path.join(PUBLIC_DIR, 'uploads'))) return null;
      buf = await fs.promises.readFile(file);
    } else if (drive) {
      const res = await fetch(`https://drive.google.com/thumbnail?id=${drive[1]}&sz=w1600`);
      if (!res.ok) return null;
      buf = Buffer.from(await res.arrayBuffer());
    } else if (/^https?:\/\//.test(u)) {
      const res = await fetch(u);
      if (!res.ok) return null;
      buf = Buffer.from(await res.arrayBuffer());
    } else return null;
    const sharp = require('sharp');
    // ย่ออย่างเดียว ไม่ครอป (fit: inside) — รูปแนวตั้งจากมือถือยังเห็น timestamp ที่มุมรูป · ช่องในตารางใช้ object-fit: contain
    const out = await sharp(buf).rotate().resize(800, 800, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 70 }).toBuffer();
    return 'data:image/jpeg;base64,' + out.toString('base64');
  } catch (e) {
    console.warn('[npo] โหลดรูปไม่ได้:', url, e.message);
    return null;
  }
}

let fontCss = null;
function getFontCss() {
  if (fontCss !== null) return fontCss;
  try {
    const dir = path.join(__dirname, '..', 'fonts');
    fontCss =
      `@font-face{font-family:"NpoThai";src:url(data:font/ttf;base64,${fs.readFileSync(path.join(dir, 'tahoma.ttf')).toString('base64')});font-weight:normal;}` +
      `@font-face{font-family:"NpoThai";src:url(data:font/ttf;base64,${fs.readFileSync(path.join(dir, 'tahomabd.ttf')).toString('base64')});font-weight:bold;}`;
  } catch (e) { fontCss = ''; }
  return fontCss;
}

// ความกว้างคอลัมน์ (มม.) คำนวณจากความกว้างคอลัมน์ของชีตรายงานเดิม (พิมพ์แบบ fit-to-width บน A4 แนวนอน)
const COLS_MM = [6.7, 12.5, 9.5, 9.5, 9.5, 13.8, 8.6, 10.4, 69.7, 69.7, 69.7]; // B กว้างขึ้นให้วันที่ไม่ถูกตัด
const ROW_MM = 50;   // 3 เที่ยว/หน้า + เหลือที่ให้ช่องลงนามท้ายหน้าสุดท้าย

async function buildNpoPdf(client, npoId) {
  const h = (await client.query(
    `SELECT n.*, TO_CHAR(n.date_from,'YYYY-MM-DD') AS f, TO_CHAR(n.date_to,'YYYY-MM-DD') AS t, p.name AS project
       FROM npo_reports n JOIN projects p ON p.id = n.project_id WHERE n.id = $1`, [npoId])).rows[0];
  const rows = (await client.query(
    `SELECT TO_CHAR(record_date,'DD/MM/YYYY') AS date, time_in, time_out, bill_no, plate_no,
            cost::float AS cost, trips, photo_front_url, photo_waste_url, photo_canvas_url
       FROM waste_records WHERE npo_id = $1 ORDER BY record_date, time_in, id`, [npoId])).rows;

  // โหลดรูปทีละ 6 รูปพร้อมกัน
  const urls = rows.flatMap(r => [r.photo_front_url, r.photo_waste_url, r.photo_canvas_url]);
  const imgs = new Array(urls.length);
  for (let i = 0; i < urls.length; i += 6) {
    const part = await Promise.all(urls.slice(i, i + 6).map(loadImage));
    part.forEach((v, j) => { imgs[i + j] = v; });
  }

  const img = src => src ? `<img src="${src}">` : '<span class="noimg">ไม่มีรูป</span>';
  const fmt = n => Number.isInteger(n) ? String(n) : n.toFixed(2);
  const body = rows.map((r, i) => `
    <tr class="trip">
      <td>${h.seq_start + i}</td><td>${esc(r.date)}</td><td>${esc(r.time_in || '-')}</td><td>${esc(r.time_out || '-')}</td>
      <td>${esc(r.bill_no)}</td><td>${esc(r.plate_no)}</td><td>${fmt(r.cost)}</td><td>${r.trips || 1}</td>
      <td class="ph">${img(imgs[i * 3])}</td><td class="ph">${img(imgs[i * 3 + 1])}</td><td class="ph">${img(imgs[i * 3 + 2])}</td>
    </tr>`).join('');
  const totalCost = rows.reduce((s, r) => s + r.cost, 0);
  const totalTrips = rows.reduce((s, r) => s + (r.trips || 1), 0);
  const dots = '.'.repeat(60);
  const signName = n => n ? esc(n) : '.'.repeat(45);   // ไม่ใส่ชื่อ = เว้นให้เขียนมือ

  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    ${getFontCss()}
    @page { size: A4 landscape; margin: 3.8mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { margin: 0; font-family: "NpoThai", Tahoma, sans-serif; font-size: 7pt; color: #000; }
    table { width: ${COLS_MM.reduce((a, b) => a + b, 0)}mm; border-collapse: collapse; table-layout: fixed; }
    td, th { border: 0.6pt solid #000; text-align: center; vertical-align: middle; padding: 0 1mm; overflow: hidden; }
    .t1 td { height: 6mm; font-weight: bold; font-size: 8pt; }
    .t2 td { height: 6mm; font-weight: bold; font-size: 8pt; }
    th { height: 7mm; font-weight: bold; font-size: 6.5pt; line-height: 1.15; }
    tr.trip { height: ${ROW_MM}mm; break-inside: avoid; page-break-inside: avoid; }
    tr.trip td { height: ${ROW_MM}mm; font-size: 6pt; padding: 0 0.4mm; white-space: nowrap; }
    td.ph { padding: 0; }
    /* contain = เห็นรูปทั้งใบ (timestamp ที่มุมรูปไม่ถูกตัด) ช่องว่างข้างรูปเป็นสีเทาอ่อน */
    td.ph img { display: block; width: 100%; height: ${ROW_MM}mm; object-fit: contain; background: #eee; }
    .noimg { color: #999; }
    tr.sum td { height: 6mm; background: #D3D3D3; font-weight: bold; }
    tr.sum td.num { padding: 0; font-size: ${totalCost >= 10000 ? 5.5 : 7}pt; white-space: nowrap; }
    thead { display: table-header-group; }
    .sign { width: ${COLS_MM.reduce((a, b) => a + b, 0)}mm; display: flex; justify-content: space-around;
            margin-top: 1.5mm; font-size: 7.5pt; break-inside: avoid; page-break-inside: avoid; }
    .sign div { width: 70mm; text-align: center; line-height: 1.3; }
    .sign .line { margin-top: 5.5mm; letter-spacing: 0.5pt; }
  </style></head><body>
  <table>
    <colgroup>${COLS_MM.map(w => `<col style="width:${w}mm">`).join('')}</colgroup>
    <thead>
      <tr class="t1"><td colspan="4">สรุปรถขยะ ${esc(h.truck_type)}</td><td colspan="3">NPO ${esc(h.npo_no)}</td>
          <td colspan="4">${esc(thaiRange(h.f, h.t))}</td></tr>
      <tr class="t2"><td colspan="11">โครงการ ${esc(h.project)}</td></tr>
      <tr><th>ลำดับ</th><th>วัน/เดือน/ปี</th><th>เวลาเข้า</th><th>เวลาออก</th><th>เลขที่บิล</th><th>เลขทะเบียนรถ</th>
          <th>ราคา</th><th>จำนวนเที่ยว</th><th>รูปหน้ารถ (เห็นป้ายทะเบียน)</th><th>รูปขยะในรถ</th><th>รูปก่อนคลุมผ้า</th></tr>
    </thead>
    <tbody>${body}
      <tr class="sum"><td colspan="5"></td><td style="text-align:right">รวม</td><td class="num">${fmt(totalCost)}</td><td class="num">${totalTrips}</td><td colspan="3"></td></tr>
    </tbody>
  </table>
  <div class="sign">
    <div>รับวางบิล<div class="line">${dots}</div>(${signName(h.receiver_name)})</div>
    <div>อนุมัติ<div class="line">${dots}</div>(${signName(h.approver_name)})</div>
  </div></body></html>`;

  const pdf = await htmlToPdf(html, { landscape: true, format: 'A4' });

  const safe = s => String(s).replace(/[\\/:*?"<>|#%&{}$!'@+`=\s]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  const code = projectCode(h.project, h.project_id);
  const dir = path.join(NPO_DIR, safe(code));
  fs.mkdirSync(dir, { recursive: true });
  const name = `NPO_${safe(code)}_${safe(h.truck_type)}_${safe(h.npo_no)}_${h.f.replace(/-/g, '')}-${h.t.replace(/-/g, '')}.pdf`;
  await fs.promises.writeFile(path.join(dir, name), pdf);
  const rel = `/uploads/npo/${safe(code)}/${name}`;
  await client.query('UPDATE npo_reports SET pdf_path = $2 WHERE id = $1', [npoId, rel]);
  return encodeURI(rel);
}

module.exports = {
  thaiRange,
  functions: {
    WASTE_getProjects, WASTE_saveNewProject, WASTE_saveData, WASTE_getDashboardData,
    WASTE_listRecords, WASTE_getRecord, WASTE_updateRecord, WASTE_deleteRecord,
    WASTE_listDeleted, WASTE_restoreRecord, WASTE_timeConflicts, WASTE_suspectBills,
    WASTE_getSettings, WASTE_saveSettings, WASTE_stayStats,
    WASTE_truckTypes, WASTE_adminTruckTypes, WASTE_saveTruckType,
    WASTE_npoOptions, WASTE_npoPending, WASTE_npoPreview, WASTE_npoCreate,
    WASTE_npoList, WASTE_npoCancel, WASTE_npoPdf,
    WASTE_poOpen, WASTE_poUpdate, WASTE_poIssue, WASTE_poStatus, WASTE_poByProject, WASTE_poTrips
  }
};
