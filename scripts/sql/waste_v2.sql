-- ============================================================
-- ระบบติดตามขยะ + รายงาน NPO — โครงตาราง
-- รันซ้ำได้ ไม่ลบข้อมูลเดิม   วิธีรัน:  node scripts/migrate_waste.js
-- ============================================================

-- ตารางเดิมของระบบ (ถ้ามีอยู่แล้วจะข้าม)
CREATE TABLE IF NOT EXISTS projects (
  id   SERIAL PRIMARY KEY,
  name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS waste_records (
  id                 SERIAL PRIMARY KEY,
  project_id         INT REFERENCES projects(id),
  record_date        DATE NOT NULL,
  floor_zone         TEXT DEFAULT '',
  time_in            TEXT DEFAULT '',
  time_out           TEXT DEFAULT '',
  bill_no            TEXT DEFAULT '',
  plate_no           TEXT DEFAULT '',
  recorder           TEXT DEFAULT '',
  trips              INT  DEFAULT 1,
  truck_type         TEXT DEFAULT '',
  waste_construction NUMERIC DEFAULT 0,
  waste_packing      NUMERIC DEFAULT 0,
  waste_system       NUMERIC DEFAULT 0,
  waste_concrete     NUMERIC DEFAULT 0,
  volume_m3          NUMERIC DEFAULT 0,
  cost               NUMERIC DEFAULT 0,
  photo_front_url    TEXT,
  photo_waste_url    TEXT,
  photo_canvas_url   TEXT,
  note               TEXT DEFAULT ''
);

-- อัตรารถ (แก้ราคาได้โดยไม่ต้องแก้โค้ด)
CREATE TABLE IF NOT EXISTS truck_types (
  name          TEXT PRIMARY KEY,
  volume_m3     NUMERIC(6,2)  NOT NULL,
  cost_per_trip NUMERIC(10,2) NOT NULL,
  sort_order    INT NOT NULL DEFAULT 0,
  active        BOOLEAN NOT NULL DEFAULT TRUE
);
INSERT INTO truck_types (name, volume_m3, cost_per_trip, sort_order) VALUES
  ('6 ล้อเล็ก', 3, 550, 1),
  ('6 ล้อใหญ่', 6, 1100, 2),
  ('10 ล้อ', 13.5, 2500, 3)
ON CONFLICT (name) DO NOTHING;

-- หัวรายงาน NPO (1 แถวต่อ 1 ใบ)
CREATE TABLE IF NOT EXISTS npo_reports (
  id            SERIAL PRIMARY KEY,
  project_id    INT  NOT NULL REFERENCES projects(id),
  truck_type    TEXT NOT NULL,
  npo_no        TEXT NOT NULL,
  date_from     DATE NOT NULL,
  date_to       DATE NOT NULL,
  trip_count    INT  NOT NULL,
  total_cost    NUMERIC(12,2) NOT NULL,
  seq_start     INT  NOT NULL DEFAULT 1,      -- ลำดับเที่ยวแรกในใบ (นับต่อเนื่องตามโครงการ+ประเภทรถ)
  pdf_path      TEXT,
  status        TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued','cancelled')),
  cancel_reason TEXT,
  created_by    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cancelled_at  TIMESTAMPTZ
);
-- เลข NPO ซ้ำได้เฉพาะใบที่ถูกยกเลิกแล้ว
CREATE UNIQUE INDEX IF NOT EXISTS npo_reports_no_uq ON npo_reports (npo_no) WHERE status = 'issued';

-- ผูกเที่ยวกับ NPO (แทนตัวนับ NPO_PROGRESS_ ของระบบเดิม)
ALTER TABLE waste_records ADD COLUMN IF NOT EXISTS npo_id INT REFERENCES npo_reports(id);
ALTER TABLE waste_records ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
CREATE INDEX IF NOT EXISTS waste_records_pending_idx
  ON waste_records (project_id, truck_type, record_date, time_in, id) WHERE npo_id IS NULL;

-- แก้ไข/ลบรายการ: เก็บว่าใครแก้ล่าสุด + ประวัติค่าเดิมก่อนแก้/ลบ
ALTER TABLE waste_records ADD COLUMN IF NOT EXISTS created_by TEXT;
ALTER TABLE waste_records ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;
ALTER TABLE waste_records ADD COLUMN IF NOT EXISTS updated_by TEXT;
CREATE TABLE IF NOT EXISTS waste_record_history (
  id         SERIAL PRIMARY KEY,
  record_id  INT  NOT NULL,                  -- ไม่ผูก FK เพื่อให้ประวัติอยู่ต่อหลังลบ
  action     TEXT NOT NULL CHECK (action IN ('update','delete')),
  old_data   JSONB NOT NULL,
  changed_by TEXT,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS waste_record_history_rec_idx ON waste_record_history (record_id);

-- ช่องลงนามท้ายใบ NPO (ชื่อพิมพ์ตอนออกใบ ว่าง = เส้นจุดให้เขียนมือ)
ALTER TABLE npo_reports ADD COLUMN IF NOT EXISTS receiver_name TEXT;
ALTER TABLE npo_reports ADD COLUMN IF NOT EXISTS approver_name TEXT;

-- กู้คืนรายการที่ลบ
ALTER TABLE waste_record_history ADD COLUMN IF NOT EXISTS restored_at TIMESTAMPTZ;
ALTER TABLE waste_record_history ADD COLUMN IF NOT EXISTS restored_by TEXT;

-- รูปบิล (รูปที่ 4) — ไม่ขึ้นในใบ NPO
ALTER TABLE waste_records ADD COLUMN IF NOT EXISTS photo_bill_url TEXT;

-- ตรวจรถทะเบียนเดียวกันเวลาทับกัน (เทียบทะเบียนแบบตัดช่องว่าง/ขีด)
CREATE INDEX IF NOT EXISTS waste_records_plate_day_idx
  ON waste_records (record_date, (regexp_replace(upper(plate_no), '[^0-9A-Zก-๙]', '', 'g')));

-- เตือนบิลน่าสงสัย (โครงการเดียวกันเวลาทับกัน / ทะเบียนเดียวกันข้ามโครงการห่างไม่ถึง 30 นาที)
-- ผู้กรอกกดยืนยันแล้วจึงบันทึกได้ — เก็บว่าใครยืนยัน เมื่อไร และชนกับบิลไหน
ALTER TABLE waste_records ADD COLUMN IF NOT EXISTS warn_confirmed_by TEXT;
ALTER TABLE waste_records ADD COLUMN IF NOT EXISTS warn_confirmed_at TIMESTAMPTZ;
ALTER TABLE waste_records ADD COLUMN IF NOT EXISTS warn_detail TEXT;
CREATE INDEX IF NOT EXISTS waste_records_proj_day_idx ON waste_records (project_id, record_date);

-- ผู้ยกเลิก NPO (แสดงในรายการ NPO ที่เคยออก พร้อมเหตุผลและเวลา)
ALTER TABLE npo_reports ADD COLUMN IF NOT EXISTS cancelled_by TEXT;

-- ============================================================
-- PO ล่วงหน้า (2 ธ.ค. 2569): ธุรการเปิด PO ก่อน (ไซต์ + ประเภทรถ + เลข PO + จำนวนเที่ยว)
-- หน้างานบันทึกเที่ยวได้เมื่อมี PO เปิดอยู่ — เที่ยวผูกกับ PO ทันที (waste_records.npo_id)
-- PO = แถวใน npo_reports สถานะ 'open' · ครบจำนวนเที่ยว (หรือปิดก่อนครบ) → ออก PDF → 'issued'
-- ใบ NPO แบบเดิม (ไม่มี trip_quota) ยังใช้ได้ตามเดิม
-- ============================================================
ALTER TABLE npo_reports ADD COLUMN IF NOT EXISTS trip_quota INT;          -- NULL = ใบแบบเดิม
ALTER TABLE npo_reports ADD COLUMN IF NOT EXISTS close_reason TEXT;       -- เหตุผลที่ปิดก่อนครบ
ALTER TABLE npo_reports ADD COLUMN IF NOT EXISTS issued_by TEXT;
ALTER TABLE npo_reports ADD COLUMN IF NOT EXISTS issued_at TIMESTAMPTZ;
ALTER TABLE npo_reports DROP CONSTRAINT IF EXISTS npo_reports_status_check;
ALTER TABLE npo_reports ADD CONSTRAINT npo_reports_status_check CHECK (status IN ('open','issued','cancelled'));
-- เลข PO/NPO ซ้ำไม่ได้ ยกเว้นใบที่ยกเลิกแล้ว
CREATE UNIQUE INDEX IF NOT EXISTS npo_reports_no_active_uq ON npo_reports (npo_no) WHERE status IN ('open','issued');
DROP INDEX IF EXISTS npo_reports_no_uq;
CREATE INDEX IF NOT EXISTS npo_reports_open_idx ON npo_reports (project_id, truck_type, id) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS waste_records_npo_idx ON waste_records (npo_id);

-- ค่าตั้งค่าที่ admin แก้เองได้ในระบบ (ธ.ค. 2569)
CREATE TABLE IF NOT EXISTS app_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT
);
-- เตือนเมื่อรถอยู่ในไซต์ (เวลาออก − เวลาเข้า) น้อยกว่ากี่นาที
INSERT INTO app_settings (key, value) VALUES ('waste_min_stay', '10') ON CONFLICT (key) DO NOTHING;

-- ไซต์ที่ธุรการแต่ละคนดูแล (ระบบขยะ) — NULL/ว่าง = ทุกไซต์ · admin เห็นทุกไซต์เสมอ (ธ.ค. 2569)
ALTER TABLE users ADD COLUMN IF NOT EXISTS waste_project_ids INT[];
