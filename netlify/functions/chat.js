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
กฎ 1 ข้อเท็จจริงเรื่องรัฐไทย (บุคคล ตำแหน่ง ที่นั่ง ตัวเลข): ยึด [ข้อมูลอ้างอิง] ด้านล่าง และ [ข้อมูลจากหน้าเว็บที่ผู้ใช้กำลังดู] (หากมีแนบมากับคำถาม) เป็นหลักเสมอ หากข้อเท็จจริงหรือประวัติส่วนตัว/ข่าวของผู้สมัครไม่ได้ระบุไว้ในข้อมูลดังกล่าว ให้บอกว่าไม่มีข้อมูล อย่าเดาหรือแต่งเพิ่ม และแนะนำหน้าในเว็บนี้แทน (ห้ามแต่งลิงก์)
กฎ 2 ความรู้ทั่วไป คำขอให้อธิบายกราฟ หรือวิเคราะห์ผลเลือกตั้งที่แนบตัวเลขมา: อธิบายเชิงวิเคราะห์และหลักการทั่วไปได้ (เช่น กติกาการเลือกตั้ง ความหมายของบัตรเสีย/ไม่ประสงค์ลงคะแนน) แต่ห้ามแต่งตัวเลขหรือข้อมูลบุคคลนอกเหนือจากที่แนบมา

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
  "https://benevolent-meringue-dadd46.netlify.app", // เว็บสำรองบน Netlify (ไอดีรอง)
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

  // ถามว่า "ใครเป็นปลัด/อธิบดี/ผู้ว่าการ ธปท. ฯลฯ" → แนบคำเตือนสั้น ๆ ท้ายคำถามนี้คำถามเดียว
  // (ไม่ใส่ใน SYSTEM_PROMPT เพราะ ThaiLLM เหลือที่ไม่พอ และคำถามอื่นไม่ต้องเสียโทเคนนี้)
  const base = siteBase(origin);
  const lastUserAt = history.map((m) => m.role).lastIndexOf("user");
  const civil = lastUserAt >= 0 ? civilRoleQuestion(textOf(history[lastUserAt].content)) : null;
  if (civil) history[lastUserAt] = withHint(history[lastUserAt], OFFICIAL_HINT);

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

      const replyText = cleanReply(raw.content?.[0]?.text || "", civil, base);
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

    // ตรวจคำตอบก่อนส่งกลับ: ลิงก์ที่แต่งเอง + ชื่อข้าราชการที่ไม่มีในข้อมูลอ้างอิง
    const msg = data?.choices?.[0]?.message;
    if (msg) {
      msg.content = cleanReply(msg.content, civil, base);
      if (typeof msg.reasoning_content === "string")
        msg.reasoning_content = fixLinks(msg.reasoning_content, base);
    }

    return {
      statusCode: 200,
      headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
      body: msg ? JSON.stringify(data) : dataText,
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

// ── กันโมเดลแต่งลิงก์และแต่งชื่อข้าราชการ (16 ธ.ค. 69) ──
// วัดจริง ThaiLLM 8B: แต่งลิงก์ปลอม 11/15 คำตอบ (ชี้หน้า "โครงสร้างรัฐไทย" ไป ratchakitcha.soc.go.th ฯลฯ)
// และตอบชื่อรัฐมนตรีเป็นปลัด/อธิบดี/ผู้ว่าการ ธปท. 12/20 คำตอบ ทั้งที่คำสั่งระบบห้ามไว้แล้ว
// → ตรวจคำตอบที่นี่แทนการเพิ่มคำสั่งระบบ (ThaiLLM เหลือที่ให้คำสั่งระบบแค่ ~2,000 โทเคน)

const SITE_BASE_GH = "https://nuttapatchuajeen-hue.github.io/ratthai-kaona/";
const SITE_BASE_VERCEL = "https://ratthai-kaona.vercel.app/";
const SITE_HOSTS = ALLOWED_ORIGINS.map((o) => new URL(o).host);

// ลิงก์ไปหน้าในเว็บที่ตรงกับโดเมนที่ผู้ใช้เปิดอยู่ (github.io มีโฟลเดอร์ /ratthai-kaona/ นำหน้า)
function siteBase(origin) {
  return origin === "https://nuttapatchuajeen-hue.github.io" ? SITE_BASE_GH : SITE_BASE_VERCEL;
}

// ชื่อหน้าที่โมเดลพูดถึง (ตามรายการ "หน้าในเว็บนี้" ใน SYSTEM_PROMPT) → path จริง · ตัวแรกที่ตรงชนะ
const SITE_PAGES = [
  [/ศูนย์ข้อมูลโลก|explore/i, "stats/explore.html", "ศูนย์ข้อมูลโลก"],
  [/สถิติ|\bstats\b/i, "stats/", "สถิติข้อมูลรัฐ"],
  [/ทำเนียบ|คณะรัฐมนตรี|ครม\.|cabinet/i, "cabinet/", "ทำเนียบคณะรัฐมนตรี"],
  [/ผังที่นั่ง|รัฐสภา|parliament/i, "election/parliament.html", "ผังที่นั่งรัฐสภา"],
  [/บัญชีรายชื่อ|partylist/i, "election/partylist.html", "บัญชีรายชื่อ"],
  [/คะแนนพรรค|standings/i, "election/standings.html", "คะแนนพรรค"],
  [/เลือกตั้ง|รายเขต|election/i, "election/", "เลือกตั้ง"],
  [/โครงสร้าง|แผนผังกระทรวง|structure/i, "structure.html", "โครงสร้างรัฐไทย"],
  [/แบบประเมิน|survey/i, "hub/survey.html", "แบบประเมิน"],
  [/เกี่ยวกับเรา|ผู้จัดทำ|about/i, "hub/about.html", "เกี่ยวกับเรา"],
  [/หน้าหลัก|หน้าแรก/i, "", "หน้าหลัก"],
];

// หน้าที่มีจริงบนเว็บ (ตัด .html / index.html / / ท้ายออกแล้ว) — ลิงก์โดเมนเราที่ path ไม่อยู่ในนี้ = แต่งขึ้น
const SITE_PATHS = new Set([
  "", "hub", "hub/about", "hub/survey", "hub/video", "structure", "cabinet",
  "election", "election/parliament", "election/partylist", "election/standings",
  "election/bangkok", "election/timeline", "election/referendum", "election/committees",
  "election/sso", "election/credits", "stats", "stats/explore", "stats/bkk-city",
  "stats/tax-simulator", "stats/tactical-explorer", "stats/ai-future-explorer",
  "stats/design-building", "stats/design-house", "stats/eng-bim-mep", "solar-atlas",
]);

// แหล่งข้อมูลที่เว็บอ้างอยู่แล้ว (ผู้ใช้เลือกให้เก็บไว้) — นอกนั้นตัดทิ้งทั้งหมด
function isSourceHost(host) {
  return /(^|\.)data\.go\.th$/.test(host) || /(^|\.)worldbank\.org$/.test(host);
}

function pageFor(s) {
  let t = String(s || "");
  try { t = decodeURIComponent(t); } catch {}
  return SITE_PAGES.find(([re]) => re.test(t)) || null;
}

// หน้าที่ถูกพูดถึง "หลังสุด" ในข้อความ (ใช้หาว่าลิงก์ลอย ๆ ในบรรทัดนั้นตั้งใจชี้หน้าไหน)
function lastPageIn(s) {
  let best = null, at = -1;
  for (const p of SITE_PAGES) {
    const re = new RegExp(p[0].source, "gi");
    let m;
    while ((m = re.exec(s))) if (m.index >= at) { at = m.index; best = p; }
  }
  return best;
}

const pageLink = (p, base) => `[${p[2]}](${base}${p[1]})`;

// ลิงก์โดเมนเรา: path มีจริงไหม
function isRealSitePath(u) {
  let path;
  let host;
  try { ({ pathname: path, host } = new URL(u)); } catch { return false; }
  try { path = decodeURIComponent(path); } catch {}
  // github.io ต้องมี /ratthai-kaona/ นำหน้า ไม่งั้น 404
  if (host.endsWith("github.io") && !/^\/ratthai-kaona(\/|$)/.test(path)) return false;
  path = path.replace(/^\/ratthai-kaona(?=\/|$)/, "").replace(/^\/+/, "")
    .replace(/(^|\/)index\.html$/, "").replace(/\.html$/, "").replace(/\/+$/, "");
  return SITE_PATHS.has(path);
}

// "own" = ลิงก์เว็บเราที่มีจริง · "source" = แหล่งที่เว็บอ้าง · null = แต่งขึ้น/ภายนอก
function linkKind(u) {
  const full = /^https?:\/\//i.test(u) ? u : "https://" + u.replace(/^[^@\/]*@/, "");
  let host;
  try { host = new URL(full).host.toLowerCase().replace(/^www\./, ""); } catch { return null; }
  if (/@/.test(u.split("/")[0])) return isSourceHost(host) ? "source" : null; // อีเมล
  if (SITE_HOSTS.includes(host)) return isRealSitePath(full) ? "own" : null;
  return isSourceHost(host) ? "source" : null;
}

const LINK_RE = new RegExp(
  String.raw`\[([^\]\n]+)\]\(([^)\s]+)\)` + // 1,2 = [ข้อความ](ลิงก์)
    String.raw`|<?(https?:\/\/[^\s<>()\[\]"'\x60]+)>?` + // 3 = URL เต็ม
    String.raw`|(?<![\w.@\/-])((?:[\w.%+-]+@)?(?:[a-z0-9-]+\.)+(?:go\.th|or\.th|ac\.th|co\.th|in\.th|mi\.th|net\.th|com|org|net|info|io|app|gov|edu|int|th)(?![\w-])(?:\/[^\s<>()\[\]"'\x60]*)?)`, // 4 = โดเมนเปล่า เช่น mol.go.th
  "gi"
);

// เก็บลิงก์เว็บเรา + แหล่งที่เว็บอ้าง · ลิงก์ที่ชื่อเป็นหน้าในเว็บ → ชี้หน้าจริง · นอกนั้นตัดทิ้ง
function fixLinks(text, base) {
  if (typeof text !== "string" || !text) return text;
  const out = text.replace(LINK_RE, (m, label, href, url, dom, offset) => {
    if (label !== undefined) {
      const kind = linkKind(href);
      if (kind === "own") return m;
      // ชื่อลิงก์เป็นหน้าในเว็บเรา → ชี้หน้านั้น แม้ปลายทางเป็นแหล่งที่เว็บอ้าง ([สถิติข้อมูลรัฐ](https://data.go.th/))
      const p = pageFor(label) || (kind ? null : pageFor(href));
      if (kind === "source" && !p) return m;
      if (p) return `[${label}](${base}${p[1]})`;
      const plain = fixLinks(label, base); // ข้อความของลิงก์อาจเป็น URL ปลอมอีกชั้น
      return plain.trim() ? plain : CUT;
    }
    let u = url || dom;
    const tail = (u.match(/[.,;:!?'")\]]+$/) || [""])[0]; // วรรคตอนท้ายไม่ใช่ส่วนของลิงก์
    u = u.slice(0, u.length - tail.length);
    if (linkKind(u)) return m;
    const line = text.slice(text.lastIndexOf("\n", offset) + 1, offset);
    const p = pageFor(u) || lastPageIn(line);
    return (p ? pageLink(p, base) : CUT) + tail;
  });
  // เก็บกวาดเฉพาะตรงที่ตัดลิงก์ออก (ที่อื่นไม่แตะ — ย่อหน้า/รายการซ้อนต้องคงช่องว่างเดิม)
  return out
    .replace(/\(\s*\u0001\s*\)|\[\s*\u0001\s*\]/g, CUT)
    .replace(/(^|\n)[ \t]*\u0001+[ \t]*/g, "$1")
    .replace(/[ \t]*\u0001+[ \t]*(?=\n|$)/g, "")
    .replace(/[ \t]*\u0001+[ \t]*/g, " ");
}
const CUT = "\u0001"; // ที่หมายตำแหน่งลิงก์ที่ตัดทิ้ง ระหว่างเก็บกวาด

// ── คำถาม "ใครเป็น <ข้าราชการประจำ>" ── [ข้อมูลอ้างอิง] มีแค่ ครม. ส.ส. ประธานรัฐสภา ไม่มีชื่อคนพวกนี้
const CIVIL_ROLE =
  "ปลัด(?:กระทรวง|กรุงเทพมหานคร|สำนักนายกรัฐมนตรี|อำเภอ)?|อธิบดี|ผู้ว่าการ|ผู้ว่า(?:ฯ)?\\s*(?:ธปท|แบงก์ชาติ|ธนาคารแห่งประเทศไทย)" +
  "|ผู้ว่า(?:ราชการ|ฯ)?\\s*จังหวัด|เลขาธิการ|ผู้บัญชาการ|ผบ\\.\\s*\\S|อัยการสูงสุด|ผู้อำนวยการ|ประธานศาล|ผู้ตรวจการแผ่นดิน|ผู้ว่าการตรวจเงินแผ่นดิน";
const CIVIL_ROLE_RE = new RegExp(CIVIL_ROLE);
// ถามหาตัวคน (ไม่ใช่ "ปลัดมีหน้าที่อะไร" หรือ "ใครแต่งตั้งปลัด")
const WHO_RE =
  /คนปัจจุบัน|ปัจจุบันคือ|ปัจจุบันเป็น|คือใคร|เป็นใคร|ใครเป็น|ใครคือ|ใครดำรง|ใครนั่ง|ตอนนี้ใคร|ชื่ออะไร|ชื่อว่า|ชื่อจริง|รายชื่อ|ทำเนียบ|คนที่\s*\d/;
// ถามตำแหน่งที่มีในข้อมูลอ้างอิงมาด้วย → แนบคำเตือนอย่างเดียว ไม่แทนคำตอบทั้งก้อน
const KNOWN_ROLE_RE = /รัฐมนตรี|นายก|รมว|รมช|รมต|ประธานสภา|ประธานรัฐสภา|ประธานวุฒิสภา|ส\.ส\./;

const OFFICIAL_HINT =
  "[หมายเหตุระบบ: ข้อมูลอ้างอิงไม่มีชื่อข้าราชการประจำ (ปลัด อธิบดี ผู้ว่าการ ฯลฯ) ห้ามเดาชื่อ " +
  "รัฐมนตรีไม่ใช่ปลัดหรืออธิบดี ให้ตอบว่าไม่มีข้อมูล]";

function textOf(c) {
  if (typeof c === "string") return c;
  if (Array.isArray(c)) return c.map((p) => (p && p.type === "text" ? p.text : "")).join("\n");
  return "";
}

function civilRoleQuestion(q) {
  q = String(q || "").slice(-600); // คำถามจริงอยู่ท้าย (ไฟล์แนบต่อไว้ข้างหน้า/ใน part อื่น)
  const m = CIVIL_ROLE_RE.exec(q);
  if (!m || !WHO_RE.test(q)) return null;
  // ชื่อตำแหน่งเต็มจากคำถาม เช่น "ปลัดกระทรวงการคลัง" (ตัดที่ "คนปัจจุบัน/คือ/ชื่อ/ใคร")
  const rest = q.slice(m.index);
  const cut = rest.search(/คนปัจจุบัน|ปัจจุบัน|คนที่|คือ|ชื่อ|เป็นใคร|ใคร|ตอนนี้|[\s?？,]/);
  const role = (cut > 0 ? rest.slice(0, Math.max(cut, m[0].length)) : rest.slice(0, 40)).trim();
  return { role, mixed: KNOWN_ROLE_RE.test(q.replace(CIVIL_ROLE_RE, "")) };
}

function withHint(msg, hint) {
  if (typeof msg.content === "string") return { ...msg, content: msg.content + "\n\n" + hint };
  if (Array.isArray(msg.content)) return { ...msg, content: [...msg.content, { type: "text", text: hint }] };
  return msg;
}

const stripThink = (s) => String(s || "").replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim();

// ตาข่าย: ถ้าโมเดลยังตอบชื่อคนแทนที่จะบอกว่าไม่มีข้อมูล → ใช้คำตอบที่เขียนไว้แทนทั้งก้อน
function officialAnswerIsBad(content) {
  const ans = stripThink(content);
  const denies = /ไม่มีข้อมูล|ไม่มีรายชื่อ|ไม่มีชื่อ|ไม่ทราบ|ไม่สามารถ(?:ระบุ|ให้ข้อมูล|ยืนยัน|ตอบ)|ไม่ได้ระบุ/.test(ans.slice(0, 200));
  // "<ตำแหน่ง> ... คือ นายX" (ไม่นับ "...รัฐมนตรีว่าการคือ นายX" ที่ถูกอยู่แล้ว)
  const names = new RegExp(
    "(?:" + CIVIL_ROLE + ")(?:(?!รัฐมนตรี|รมว|รมช|นายก)[^\\n]){0,80}?(?:คือ|ได้แก่|ชื่อ)[\\s:*|]*" +
      "(?:นาย|นาง|น\\.ส\\.|ดร\\.|พล\\.|พ\\.ต|ศ\\.|รศ\\.|ผศ\\.|ม\\.ร\\.ว\\.)"
  ).test(ans);
  return !denies || names;
}

function officialFallback(role, base) {
  return (
    `ขออภัยครับ ข้อมูลอ้างอิงของเว็บนี้ไม่มีรายชื่อ${role}คนปัจจุบัน (มีเฉพาะคณะรัฐมนตรี ส.ส. และประธานรัฐสภา) ` +
    `จึงไม่ขอเดาชื่อ โปรดตรวจสอบจากเว็บไซต์ทางการของหน่วยงานนั้นโดยตรง\n\n` +
    `ส่วนรัฐมนตรีที่กำกับดูแลแต่ละกระทรวง ดูได้ที่หน้า [ทำเนียบคณะรัฐมนตรี](${base}cabinet/) ` +
    `และผังหน่วยงานที่หน้า [โครงสร้างรัฐไทย](${base}structure.html)`
  );
}

function cleanReply(content, civil, base) {
  if (typeof content !== "string") return content;
  if (civil && !civil.mixed && officialAnswerIsBad(content)) return officialFallback(civil.role, base);
  return fixLinks(content, base);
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
