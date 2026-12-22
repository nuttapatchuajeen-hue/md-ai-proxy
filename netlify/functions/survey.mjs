// netlify/functions/survey.mjs  (Netlify Functions v2)
// แบบประเมินความพึงพอใจเว็บ "รัฐไทยก้าวหน้า"
//   POST /api/survey              -> บันทึกคำตอบ 1 ชุดลง Netlify Blobs (rate limit + honeypot)
//   GET  /api/survey              -> ผลวิเคราะห์รวม (ร้อยละ / Mean / S.D.) เป็น JSON
//   GET  /api/survey?format=csv   -> ดาวน์โหลดข้อมูลดิบ CSV (เปิดสาธารณะ — เปิดใน Excel/SPSS)
//
// ไม่เก็บข้อมูลส่วนบุคคล (ชื่อ/อีเมล/IP) — สอดคล้อง PDPA ใช้เพื่อการวิจัยเท่านั้น

import { getStore } from "@netlify/blobs";

const STORE_NAME = "survey-responses";

// อนุญาตเฉพาะเว็บของเรา (เหมือน chat.js)
const ALLOWED_ORIGINS = [
  "https://thaigovernmentdata.netlify.app",
  "https://nuttapatchuajeen-hue.github.io",
  "https://ratthai-kaona.netlify.app",
  "https://benevolent-meringue-dadd46.netlify.app",
  "https://ratthai-kaona.vercel.app",
  "http://localhost:3333",
  "http://localhost:8888",
  "http://localhost:8123",
];

// ── ตัวเลือกที่ยอมรับ (ต้องตรงกับฝั่งหน้าเว็บ hub/survey.html) ──
const CHOICES = {
  gender: ["ชาย", "หญิง", "ไม่ระบุ"],
  age: ["ต่ำกว่า 18 ปี", "18 – 25 ปี", "26 – 35 ปี", "36 – 45 ปี", "46 ปีขึ้นไป"],
  status: [
    "นักเรียน / นักศึกษา",
    "ข้าราชการ / พนักงานของรัฐ",
    "พนักงานบริษัทเอกชน",
    "ประกอบอาชีพอิสระ / ค้าขาย",
    "อื่น ๆ",
  ],
  freq: ["ใช้งานครั้งแรก", "เดือนละ 1 – 2 ครั้ง", "สัปดาห์ละ 1 – 2 ครั้ง", "เกือบทุกวัน"],
};

const ITEM_COUNT = 16;
const SECTIONS = [
  { name: "ด้านเนื้อหา", items: [0, 1, 2, 3] },
  { name: "ด้านการออกแบบและการจัดรูปแบบเว็บไซต์", items: [4, 5, 6, 7] },
  { name: "ด้านการใช้งาน", items: [8, 9, 10, 11] },
  { name: "ด้านประโยชน์และการนำไปใช้", items: [12, 13, 14, 15] },
];

export default async (req) => {
  const origin = req.headers.get("origin") || "";
  const cors = corsHeaders(origin);

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

  const store = getStore(STORE_NAME);

  if (req.method === "POST") {
    // ── rate limit: กันสคริปต์ spam คำตอบปลอมเข้า Blobs ──
    const ip =
      req.headers.get("x-nf-client-connection-ip") ||
      (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
      "unknown";
    if (!(await rateLimit(ip, "survey", 5, 3600)))
      return json(429, cors, { error: "ส่งแบบประเมินถี่เกินไป กรุณาลองใหม่ภายหลัง" });
    return handleSubmit(req, store, cors);
  }
  if (req.method === "GET") {
    const url = new URL(req.url);
    if (url.searchParams.get("format") === "csv") return handleCsv(store); // ข้อมูลดิบ = สาธารณะ
    return handleResults(store, cors); // ผลสรุป (ร้อยละ/Mean/S.D.) ใช้แสดงแท็บผลสด
  }
  return json(405, cors, { error: "Method Not Allowed" });
};

// ── POST: บันทึกคำตอบ ──
async function handleSubmit(req, store, cors) {
  let body;
  try {
    body = await req.json();
  } catch {
    return json(400, cors, { error: "body ไม่ใช่ JSON" });
  }

  // honeypot กันบอท: ฟิลด์ซ่อนต้องว่างเสมอ — ถ้ามีค่า แกล้งตอบ ok แต่ไม่บันทึก
  if (body.website) return json(201, cors, { ok: true });

  for (const field of ["gender", "age", "status", "freq"]) {
    if (!CHOICES[field].includes(body[field]))
      return json(400, cors, { error: `ค่า ${field} ไม่ถูกต้อง` });
  }

  const ratings = body.ratings;
  if (
    !Array.isArray(ratings) ||
    ratings.length !== ITEM_COUNT ||
    !ratings.every((r) => Number.isInteger(r) && r >= 1 && r <= 5)
  )
    return json(400, cors, { error: `ratings ต้องเป็นเลข 1–5 จำนวน ${ITEM_COUNT} ข้อ` });

  const comment = String(body.comment || "").trim().slice(0, 2000);

  const row = {
    ts: new Date().toISOString(),
    gender: body.gender,
    age: body.age,
    status: body.status,
    freq: body.freq,
    ratings,
    comment,
  };

  const key = `r_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await store.setJSON(key, row);
  return json(201, cors, { ok: true, key });
}

// ── อ่านทุกแถวจาก Blobs ──
async function readAll(store) {
  const { blobs } = await store.list();
  const rows = await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })));
  return rows
    .filter((r) => r && Array.isArray(r.ratings) && r.ratings.length === ITEM_COUNT)
    .sort((a, b) => (a.ts < b.ts ? -1 : 1));
}

// ── GET: ผลวิเคราะห์รวม ──
async function handleResults(store, cors) {
  const rows = await readAll(store);
  const n = rows.length;

  // ตอนที่ 1: ข้อมูลทั่วไป -> จำนวน + ร้อยละ
  const demographics = {};
  for (const [field, choices] of Object.entries(CHOICES)) {
    demographics[field] = choices.map((label) => {
      const count = rows.filter((r) => r[field] === label).length;
      return { label, count, percent: n ? round2((count / n) * 100) : 0 };
    });
  }

  // ตอนที่ 2: รายข้อ -> Mean / S.D. / จำนวนแต่ละระดับ
  const items = [];
  for (let i = 0; i < ITEM_COUNT; i++) {
    const vals = rows.map((r) => r.ratings[i]);
    const counts = [1, 2, 3, 4, 5].map((lv) => vals.filter((v) => v === lv).length);
    items.push({ mean: mean(vals), sd: sd(vals), counts });
  }

  // รายด้าน + รวม: เฉลี่ยจากคะแนนทุกข้อในด้านนั้นของทุกคน
  const sections = SECTIONS.map((s) => {
    const vals = rows.flatMap((r) => s.items.map((i) => r.ratings[i]));
    return { name: s.name, mean: mean(vals), sd: sd(vals) };
  });
  const allVals = rows.flatMap((r) => r.ratings);
  const overall = { mean: mean(allVals), sd: sd(allVals) };

  const comments = rows
    .filter((r) => r.comment)
    .slice(-30)
    .reverse()
    .map((r) => ({ ts: r.ts, text: r.comment }));

  return json(200, cors, { n, demographics, items, sections, overall, comments });
}

// ── GET ?format=csv: ข้อมูลดิบสำหรับ Excel / SPSS (เปิดสาธารณะ) ──
async function handleCsv(store) {
  const rows = await readAll(store);
  const header = [
    "เวลาที่ตอบ", "เพศ", "อายุ", "สถานภาพ", "ความถี่การใช้งาน",
    ...Array.from({ length: ITEM_COUNT }, (_, i) => `ข้อ${i + 1}`),
    "ข้อเสนอแนะ",
  ];
  const lines = [header, ...rows.map((r) => [r.ts, r.gender, r.age, r.status, r.freq, ...r.ratings, r.comment])];
  const csv = "﻿" + lines.map((l) => l.map(csvCell).join(",")).join("\r\n"); // BOM ให้ Excel อ่านไทยได้
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="survey-responses.csv"',
    },
  });
}

// ── helpers ──
function csvCell(v) {
  let s = String(v ?? "");
  // กัน formula injection: เซลล์ที่ขึ้นต้นด้วย = + - @ (หรือ tab/CR) อาจถูก Excel รันเป็นสูตร
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function mean(vals) {
  if (!vals.length) return 0;
  return round2(vals.reduce((a, b) => a + b, 0) / vals.length);
}
// S.D. แบบกลุ่มตัวอย่าง (หาร n-1) ตามที่ใช้ในงานวิจัย
function sd(vals) {
  if (vals.length < 2) return 0;
  const m = vals.reduce((a, b) => a + b, 0) / vals.length;
  const variance = vals.reduce((a, v) => a + (v - m) ** 2, 0) / (vals.length - 1);
  return round2(Math.sqrt(variance));
}
function round2(x) {
  return Math.round(x * 100) / 100;
}
// ── rate limit แบบง่ายด้วย Netlify Blobs (best-effort กันสแปม) ──
async function rateLimit(ip, bucket, limit, windowSec) {
  try {
    const store = getStore("rate-limits");
    const key = `${bucket}_${ip}`;
    const now = Date.now();
    let rec = await store.get(key, { type: "json" }).catch(() => null);
    if (!rec || now - rec.start > windowSec * 1000) rec = { start: now, count: 0 };
    rec.count++;
    await store.setJSON(key, rec);
    return rec.count <= limit;
  } catch {
    return true; // Blobs ล่ม → ปล่อยผ่าน
  }
}
function corsHeaders(origin) {
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}
function json(status, cors, obj) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
  });
}
