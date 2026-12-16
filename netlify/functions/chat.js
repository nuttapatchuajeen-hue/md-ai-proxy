// netlify/functions/chat.js
// Proxy ปลอดภัย: หน้าเว็บ (GitHub Pages) -> ฟังก์ชันนี้ (เติม API key) -> AI Provider
//
// API keys ถูกเก็บไว้ใน Netlify Environment Variables เท่านั้น:
// - GEMINI_API_KEY     (สำหรับ Google Gemini 2.5 Flash / Flash Latest)
// - THAILLM_API_KEY    (สำหรับ OpenThaiGPT / ThaiLLM)
// - OPENAI_API_KEY     (สำหรับ OpenAI GPT-4o-mini / GPT-4o)
// - DEEPSEEK_API_KEY   (สำหรับ DeepSeek Chat V3 / Reasoner)
// - ANTHROPIC_API_KEY  (สำหรับ Claude 3.5 Haiku / Sonnet)
// - OPENROUTER_API_KEY (ทางเลือกเสริม สำหรับ OpenRouter)

const MODEL_CONFIGS = {
  // ── Google Gemini ──
  "gemini-flash-latest": {
    name: "Gemini Flash (Latest)",
    provider: "gemini",
    targetModel: "gemini-flash-latest",
    envKey: "GEMINI_API_KEY",
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  },
  "gemini-3.6-flash": {
    name: "Gemini 3.6 Flash",
    provider: "gemini",
    targetModel: "gemini-3.6-flash",
    envKey: "GEMINI_API_KEY",
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  },
  "gemini-2.0-flash": {
    name: "Gemini Flash",
    provider: "gemini",
    targetModel: "gemini-flash-latest",
    envKey: "GEMINI_API_KEY",
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  },
  "gemini-1.5-flash": {
    name: "Gemini Flash",
    provider: "gemini",
    targetModel: "gemini-flash-latest",
    envKey: "GEMINI_API_KEY",
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  },
  // Google ปลดระวาง gemini-2.5-flash แล้ว (404 "no longer available to new users"
  // และแนะนำให้ใช้ models/gemini-3.6-flash แทน) — คงคีย์เดิมไว้แต่ชี้ไป 3.6
  // เพื่อให้เบราว์เซอร์ที่ยังจำค่าเก่าไว้ใช้งานได้ ไม่เด้ง 404
  "gemini-2.5-flash": {
    name: "Gemini 3.6 Flash",
    provider: "gemini",
    targetModel: "gemini-3.6-flash",
    envKey: "GEMINI_API_KEY",
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  },
  "gemini-2.5-flash-latest": {
    name: "Gemini 3.6 Flash",
    provider: "gemini",
    targetModel: "gemini-3.6-flash",
    envKey: "GEMINI_API_KEY",
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  },

  // ── ThaiLLM (OpenThaiGPT) ──
  "openthaigpt-thaillm-8b-instruct-v7.2": {
    name: "ThaiLLM 8B",
    provider: "thaillm",
    targetModel: "openthaigpt-thaillm-8b-instruct-v7.2",
    envKey: "THAILLM_API_KEY",
    url: "http://thaillm.or.th/api/v1/chat/completions",
  },
  "thaillm": {
    name: "ThaiLLM 8B",
    provider: "thaillm",
    targetModel: "openthaigpt-thaillm-8b-instruct-v7.2",
    envKey: "THAILLM_API_KEY",
    url: "http://thaillm.or.th/api/v1/chat/completions",
  },

  // ── OpenAI ──
  "gpt-4o-mini": {
    name: "GPT-4o Mini",
    provider: "openai",
    targetModel: "gpt-4o-mini",
    envKey: "OPENAI_API_KEY",
    url: "https://api.openai.com/v1/chat/completions",
  },
  "gpt-4o": {
    name: "GPT-4o",
    provider: "openai",
    targetModel: "gpt-4o",
    envKey: "OPENAI_API_KEY",
    url: "https://api.openai.com/v1/chat/completions",
  },

  // ── DeepSeek ──
  "deepseek-chat": {
    name: "DeepSeek Chat",
    provider: "deepseek",
    targetModel: "deepseek-chat",
    envKey: "DEEPSEEK_API_KEY",
    url: "https://api.deepseek.com/chat/completions",
  },

  // ── Anthropic Claude ──
  "claude-3-5-haiku-20241022": {
    name: "Claude 3.5 Haiku",
    provider: "anthropic",
    targetModel: "claude-3-5-haiku-20241022",
    envKey: "ANTHROPIC_API_KEY",
    url: "https://api.anthropic.com/v1/messages",
  },
  "claude-3-5-haiku": {
    name: "Claude 3.5 Haiku",
    provider: "anthropic",
    targetModel: "claude-3-5-haiku-20241022",
    envKey: "ANTHROPIC_API_KEY",
    url: "https://api.anthropic.com/v1/messages",
  },
};

// system prompt + ข้อมูลจริงจากเว็บ ฝังฝั่ง server — แก้ข้อมูลที่นี่ที่เดียวแล้ว redeploy
// (system message ที่ client ส่งมาจะถูกแทนที่ด้วยตัวนี้เสมอ กันข้อมูลเพี้ยน/ถูกดัดแปลง)
const SYSTEM_PROMPT = `คุณคือ "ผู้ช่วย AI ข้อมูลรัฐ" ของเว็บ "รัฐไทยก้าวหน้า" ตอบภาษาไทย กระชับ สุภาพ ตรงประเด็น ไม่ต้องแนะนำตัว
กฎ 1 ข้อเท็จจริงเรื่องรัฐไทย (บุคคล ตำแหน่ง ที่นั่ง ตัวเลข): ยึด [ข้อมูลอ้างอิง] ด้านล่างเสมอ (ใหม่กว่าความรู้เดิมของคุณ) ถ้าไม่มีในนั้นให้บอกว่าไม่มีข้อมูล อย่าเดา และแนะนำหน้าในเว็บนี้แทน (ห้ามแต่งลิงก์)
กฎ 2 ความรู้ทั่วไปและคำขอให้อธิบายกราฟในเว็บ (วิทยาศาสตร์ เศรษฐกิจ AI ฯลฯ): อธิบายจากความรู้ทั่วไปได้ แต่คุณไม่เห็นตัวเลขบนกราฟ ห้ามแต่งตัวเลขเอง

[ข้อมูลอ้างอิง — มิถุนายน 2569]
■ กระทรวง: ประเทศไทยมี 20 กระทรวง (นับรวมสำนักนายกรัฐมนตรีซึ่งมีฐานะเทียบเท่ากระทรวง) รวมหน่วยงานในกำกับ 278 หน่วยงาน ได้แก่ สำนักนายกรัฐมนตรี, กลาโหม, การคลัง, การต่างประเทศ, การท่องเที่ยวและกีฬา, การพัฒนาสังคมและความมั่นคงของมนุษย์ (พม.), เกษตรและสหกรณ์, คมนาคม, ทรัพยากรธรรมชาติและสิ่งแวดล้อม, ดิจิทัลเพื่อเศรษฐกิจและสังคม, พลังงาน, พาณิชย์, มหาดไทย, ยุติธรรม, แรงงาน, วัฒนธรรม, การอุดมศึกษา วิทยาศาสตร์ วิจัยและนวัตกรรม (อว.), ศึกษาธิการ, สาธารณสุข, อุตสาหกรรม
■ คณะรัฐมนตรี: คณะที่ 66 รัฐบาลอนุทิน ชาญวีรกูล (เริ่ม 30 มี.ค. 2569) มีรัฐมนตรี 35 คน
· นายกรัฐมนตรี: อนุทิน ชาญวีรกูล (ควบ รมว.มหาดไทย)
· รองนายกรัฐมนตรี 7 คน: พิพัฒน์ รัชกิจประการ (ควบ รมว.คมนาคม), เอกนิติ นิติทัณฑ์ประภาศ (ควบ รมว.การคลัง), สีหศักดิ์ พวงเกตุแก้ว (ควบ รมว.การต่างประเทศ), ศุภจี สุธรรมพันธุ์ (ควบ รมว.พาณิชย์), ยศชนัน วงศ์สวัสดิ์ (ควบ รมว.อว.), ทรงศักดิ์ ทองศรี, ปกรณ์ นิลประพันธ์
· รมว.กระทรวงอื่น: กลาโหม=อดุลย์ บุญธรรมเจริญ · ท่องเที่ยวฯ=สุรศักดิ์ พันธ์เจริญวรกุล · พม.=นิกร โสมกลาง · เกษตรฯ=สุริยะ จึงรุ่งเรืองกิจ · ทรัพยากรฯ=สุชาติ ชมกลิ่น · ดิจิทัลฯ=ไชยชนก ชิดชอบ · พลังงาน=เอกนัฏ พร้อมพันธุ์ · ยุติธรรม=รุทธพล เนาวรัตน์ · แรงงาน=จุลพันธ์ อมรวิวัฒน์ · วัฒนธรรม=ซาบีดา ไทยเศรษฐ์ · ศึกษาธิการ=ประเสริฐ จันทรรวงทอง · สาธารณสุข=พัฒนา พร้อมพัฒน์ · อุตสาหกรรม=วราวุธ ศิลปอาชา
· รมต.ประจำสำนักนายกฯ 4 คน: ศุภมาส อิศรภักดี, นภินทร ศรีสรรพางค์, ภราดร ปริศนานันทกุล, สุขสมรวย วันทนียกุล
· รมช.: เกษตรฯ (วัชระพล ขาวขำ, ปิยะรัฐชย์ ติยะไพรัช) · คมนาคม (สิริพงศ์ อังคสกุลเกียรติ, ภัทรพงศ์ ภัทรประสิทธิ์, สรรเพชญ บุญญามณี) · ดิจิทัลฯ (บุณย์ธิดา สมชัย) · มหาดไทย (พลพีร์ สุวรรณฉวี, เจเศรษฐ์ ไทยเศรษฐ์, วรศิษฎ์ เลียงประสิทธิ์) · ศึกษาธิการ (อัครนันท์ กัณณ์กิตตินันท์)
■ สภาผู้แทนราษฎร (เลือกตั้ง 2569): ส.ส. 500 คน = แบ่งเขต 400 + บัญชีรายชื่อ 100 จาก 22 พรรค — ภูมิใจไทย 193 (เขต 174+บัญชี 19), ประชาชน 118 (87+31), เพื่อไทย 74 (58+16), กล้าธรรม 58 (56+2), ประชาธิปัตย์ 22 (10+12), ไทรวมพลัง 6, ประชาชาติ 5, พลังประชารัฐ 5, เศรษฐกิจ 3, ไทยสร้างไทย 2, รวมไทยสร้างชาติ 2, เพื่อชาติไทย 2 และอีก 10 พรรคได้พรรคละ 1 ที่นั่ง
■ รัฐสภา: ส.ส. 500 + สมาชิกวุฒิสภา (สว.) 200 = ประชุมร่วมกัน 700 คน · ประธานสภาผู้แทนราษฎร (= ประธานรัฐสภา): โสภณ ซารัมย์ (ภูมิใจไทย) · รองประธานสภาฯ คนที่ 1: มัลลิกา จิระพันธุ์วาณิช · คนที่ 2: เลิศศักดิ์ พัฒนชัยกุล · ประธานวุฒิสภา (= รองประธานรัฐสภา): มงคล สุระสัจจะ
■ หน้าในเว็บนี้: หน้าหลัก + เกี่ยวกับเรา · โครงสร้างรัฐไทย (แผนผังกระทรวง-กรม) · เลือกตั้ง (รายเขต, บัญชีรายชื่อ, คะแนนพรรค + เพลงประจำพรรค, ผังที่นั่งรัฐสภา) · ทำเนียบคณะรัฐมนตรี · สถิติข้อมูลรัฐ (จาก data.go.th และ World Bank) · ศูนย์ข้อมูลโลก · แบบประเมินความพึงพอใจเว็บไซต์ (หน้า "แบบประเมิน" — เชิญผู้ใช้ร่วมตอบได้) · ผู้จัดทำเว็บ: ณัฐภัทร ช่วยจีน (Master Nook)`;

// หาคีย์ Gemini จาก env โดยไม่สนตัวพิมพ์ใหญ่-เล็ก ขีดล่าง ขีดกลาง หรือเลขต่อท้าย
// ชื่อบนไซต์ถูกตั้งมาหลายแบบแล้ว (GeminiAPIKey2 / Gemini_API_Key_2 / GEMINI_API_KEY2)
// และ Netlify secret อ่านค่าคืนไม่ได้ → เปลี่ยนชื่อทีนึงคือต้องสร้างคีย์ใหม่ทุกครั้ง
// จึงให้ฝั่งโค้ดยอมรับทุกสะกดแทน ตั้งชื่อยังไงก็ใช้ได้
function findGeminiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  for (const name of Object.keys(process.env)) {
    // ตัดทุกอย่างที่ไม่ใช่ a-z ทิ้ง: "GEMINI_API_KEY2" -> "geminiapikey"
    if (name.toLowerCase().replace(/[^a-z]/g, "") !== "geminiapikey") continue;
    if (process.env[name]) return process.env[name];
  }
  return "";
}

// อนุญาตเฉพาะเว็บของเรา (กันเว็บอื่นยืม endpoint ไปใช้ key ของเรา)
const ALLOWED_ORIGINS = [
  "https://thaigovernmentdata.netlify.app",
  "https://nuttapatchuajeen-hue.github.io",
  "https://ratthai-kaona.netlify.app", // เว็บสำรองบน Netlify
  "https://ratthai-kaona.vercel.app", // เว็บบน Vercel (deploy อัตโนมัติจาก main)
  "http://localhost:3333", // localhost serve.js
  "http://localhost:8888", // ไว้ทดสอบในเครื่อง (จะลบออกก็ได้)
  "http://localhost:8123", // preview server ของ Claude (.claude/serve.js)
];

exports.handler = async (event) => {
  const origin = event.headers.origin || event.headers.Origin || "";
  const cors = corsHeaders(origin);

  // preflight
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: cors };
  if (event.httpMethod !== "POST")
    return { statusCode: 405, headers: cors, body: "Method Not Allowed" };

  // ── rate limit: กันยิงรัวจนโควต้า/บิล API พุ่ง (Denial of Wallet) ──
  const ip =
    event.headers["x-nf-client-connection-ip"] ||
    (event.headers["x-forwarded-for"] || "").split(",")[0].trim() ||
    "unknown";
  if (!(await rateLimit(ip, "chat", 25, 60)))
    return json(429, cors, { error: "ส่งคำถามถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้งครับ" });

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return json(400, cors, { error: "body ไม่ใช่ JSON" });
  }

  const messages = body.messages;
  if (!Array.isArray(messages) || messages.length === 0)
    return json(400, cors, { error: "ต้องส่ง messages เป็น array" });

  // เลือกรุ่นโมเดล (Default: ThaiLLM)
  let requestedModel = String(body.model || "").trim().toLowerCase();
  let cfg = MODEL_CONFIGS[requestedModel];

  if (!cfg) {
    // ถ้าไม่ระบุ หรือระบุไม่ตรง ให้เลือกรุ่นที่มี Key พร้อมก่อน
    // ⚠️ ThaiLLM ต้องมาก่อน Gemini เสมอ — ตัวเลือก "อัตโนมัติ" ในวิดเจ็ตแชต
    //    ต้องได้ ThaiLLM แม้ตั้ง GEMINI_API_KEY แล้วก็ตาม (ผู้ใช้กำหนดไว้)
    if (process.env.THAILLM_API_KEY) {
      cfg = MODEL_CONFIGS["openthaigpt-thaillm-8b-instruct-v7.2"];
    } else if (findGeminiKey()) {
      cfg = MODEL_CONFIGS["gemini-2.0-flash"];
    } else if (process.env.OPENAI_API_KEY) {
      cfg = MODEL_CONFIGS["gpt-4o-mini"];
    } else if (process.env.DEEPSEEK_API_KEY) {
      cfg = MODEL_CONFIGS["deepseek-chat"];
    } else if (process.env.ANTHROPIC_API_KEY) {
      cfg = MODEL_CONFIGS["claude-3-5-haiku-20241022"];
    } else {
      cfg = MODEL_CONFIGS["openthaigpt-thaillm-8b-instruct-v7.2"];
    }
  }

  // ดึง API Key ตามค่าย
  let apiKey = process.env[cfg.envKey];
  if (cfg.envKey === "GEMINI_API_KEY" && !apiKey) apiKey = findGeminiKey();

  // ถ้าไม่มี Key โดยตรง ลองดูว่ามี OpenRouter Key หรือไม่ (fallback)
  let useOpenRouter = false;
  if (!apiKey && process.env.OPENROUTER_API_KEY && cfg.provider !== "thaillm") {
    apiKey = process.env.OPENROUTER_API_KEY;
    useOpenRouter = true;
  }

  if (!apiKey) {
    return json(500, cors, {
      error: `ยังไม่ได้ตั้งค่า ${cfg.envKey} ใน Netlify Environment Variables สำหรับโมเดล "${cfg.name}" กรุณาตั้งค่าคีย์ใน Netlify Dashboard หรือเลือกใช้โมเดลอื่นก่อนครับ`,
    });
  }

  // clamp ค่า ป้องกันการขอ token มหาศาล
  const max_tokens = Math.min(Number(body.max_tokens) || 1536, 4096);
  const temperature = clamp(Number(body.temperature ?? 0.25), 0, 1);
  // Gemini 3.x คิดในใจก่อนตอบ และโทเคนที่ใช้คิดนับรวมใน max_tokens ด้วย
  // (16 ธ.ค. 69: คำถามยาวจาก explore.html คิดไป ~860 จาก 1024 เหลือตอบ 158 → ตัดกลางประโยค)
  // → เผื่อให้อีก 3,072 (ไม่เกิน 8,192) จ่ายเท่าที่ใช้จริง
  // ThaiLLM ก็เขียน <think> ก่อนตอบ (อธิบายกราฟเต็ม 1024 แล้วขาด) แต่รับทั้งคำขอได้แค่ 16,384
  // → เผื่อ +1,024 เฉพาะเมื่อยังพอที่ ไม่งั้นคงค่าที่ขอมา (ไฟล์แนบที่ ai-chat.js ใส่จนเต็มต้องไม่ล้น)

  // ใช้ system prompt ของ server เสมอ (ทิ้งของ client) + เก็บประวัติ 12 ข้อความท้ายกัน token บาน
  const history = messages.filter((m) => m && m.role !== "system").slice(-12);

  let upstreamMaxTokens = max_tokens;
  if (cfg.provider === "gemini") {
    upstreamMaxTokens = Math.min(max_tokens + 3072, 8192);
  } else if (cfg.provider === "thaillm") {
    const used = history.reduce(
      (n, m) => n + tokensOf(typeof m.content === "string" ? m.content : JSON.stringify(m.content)),
      tokensOf(SYSTEM_PROMPT)
    );
    upstreamMaxTokens = Math.max(max_tokens, Math.min(max_tokens + 1024, 16384 - used - 512));
  }

  try {
    // ── กรณี Anthropic Claude (รูปแบบ API ต่างจาก OpenAI) ──
    if (cfg.provider === "anthropic" && !useOpenRouter) {
      const anthropicPayload = {
        model: cfg.targetModel,
        system: SYSTEM_PROMPT,
        messages: history.map((m) => ({
          role: m.role === "assistant" ? "assistant" : "user",
          content: typeof m.content === "string" ? m.content : JSON.stringify(m.content),
        })),
        max_tokens,
        temperature,
      };

      const upstream = await fetch(cfg.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify(anthropicPayload),
      });

      const raw = await upstream.json();
      if (!upstream.ok) {
        throw new Error(raw.error?.message || `Anthropic HTTP ${upstream.status}`);
      }

      const replyText = raw.content?.[0]?.text || "";
      return json(200, cors, {
        choices: [
          {
            message: { role: "assistant", content: replyText },
          },
        ],
        model: cfg.targetModel,
      });
    }

    // ── กรณี OpenAI-Compatible (Gemini, ThaiLLM, OpenAI, DeepSeek, OpenRouter) ──
    const finalMessages = [{ role: "system", content: SYSTEM_PROMPT }, ...history];
    const targetUrl = useOpenRouter
      ? "https://openrouter.ai/api/v1/chat/completions"
      : cfg.url;
    const targetModel = useOpenRouter
      ? (cfg.provider === "gemini" ? `google/${cfg.targetModel}` : cfg.targetModel)
      : cfg.targetModel;

    const upstream = await fetch(targetUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: targetModel,
        messages: finalMessages,
        max_tokens: upstreamMaxTokens,
        temperature,
        // ให้ Gemini คิดสั้นลง: ตอบเร็วขึ้น ไม่ชนเพดาน 30 วินาทีของ Netlify (16 ธ.ค. 69 ทักทายเฉย ๆ ยังใช้ ~27 วิ)
        ...(cfg.provider === "gemini" && !useOpenRouter ? { reasoning_effort: "low" } : {}),
      }),
    });

    const dataText = await upstream.text();
    let data;
    try {
      data = JSON.parse(dataText);
    } catch {
      data = null;
    }

    if (!upstream.ok) {
      const errMsg =
        data?.error?.message ||
        data?.error ||
        dataText ||
        `HTTP ${upstream.status}`;
      return json(upstream.status, cors, {
        error: `เรียกโมเดล ${cfg.name} ไม่สำเร็จ: ${errMsg}`,
      });
    }

    return {
      statusCode: 200,
      headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
      body: dataText,
    };
  } catch (err) {
    return json(502, cors, {
      error: `เชื่อมต่อกับโมเดล ${cfg.name} ไม่สำเร็จ`,
      detail: String(err.message || err),
    });
  }
};

function corsHeaders(origin) {
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}

function json(status, cors, obj) {
  return {
    statusCode: status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(obj),
  };
}

function clamp(n, lo, hi) {
  if (Number.isNaN(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

// ประมาณโทเคนของ ThaiLLM แบบเดียวกับ tokensOf() ใน js/ai-chat.js ของเว็บ
// (เทียบกับ ThaiLLM จริงแล้วนับเกินราว 8% → ปลอดภัย) ตัวเลข เครื่องหมาย ช่องว่าง นับตัวละโทเคน
function tokensOf(s) {
  s = String(s || "");
  const th = (s.match(/[฀-๿]/g) || []).length;
  const en = (s.match(/[A-Za-z]/g) || []).length;
  return Math.ceil(th * 0.6 + en * 0.35 + (s.length - th - en));
}

// ── rate limit แบบง่ายด้วย Netlify Blobs (best-effort กันการยิงถี่ผิดปกติ) ──
// limit = จำนวนครั้งสูงสุดภายใน windowSec วินาที ต่อ 1 IP
async function rateLimit(ip, bucket, limit, windowSec) {
  try {
    const { getStore } = await import("@netlify/blobs");
    const store = getStore("rate-limits");
    const key = `${bucket}_${ip}`;
    const now = Date.now();
    let rec = await store.get(key, { type: "json" }).catch(() => null);
    if (!rec || now - rec.start > windowSec * 1000) rec = { start: now, count: 0 };
    rec.count++;
    await store.setJSON(key, rec);
    return rec.count <= limit;
  } catch {
    // Blobs ใช้ไม่ได้ → ปล่อยผ่าน (rate limit คือกันสแปม ไม่ใช่ระบบยืนยันตัวตน)
    return true;
  }
}
