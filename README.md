# md-ai-proxy

ตัวกลาง (proxy) เล็ก ๆ บน **Netlify Functions** สำหรับให้เว็บ `รวมงานเว็บ md`
(GitHub Pages) คุยกับ **ThaiLLM** ได้ โดย **API key ไม่หลุดไปฝั่ง browser**

```
[หน้าเว็บ GitHub Pages] --POST--> [ฟังก์ชันนี้ (เติม key)] --> [ThaiLLM API]
       ไม่มี key                    key อยู่ใน env var
```

> โบนัส: ThaiLLM เป็น endpoint `http://` ซึ่ง browser เรียกตรงจากหน้าเว็บ `https://`
> ไม่ได้อยู่แล้ว (mixed content โดนบล็อก) — proxy ตัวนี้แก้ปัญหานั้นไปในตัว

---

## โครงสร้าง

```
md-ai-proxy/
├─ netlify/functions/chat.js   ← ตัว proxy
├─ netlify.toml                ← config + ทางลัด /api/chat
├─ public/index.html           ← หน้า health check
└─ .gitignore
```

---

## วิธี deploy ขึ้น Netlify

**ทางที่ 1 — ผ่าน Git (แนะนำ ได้ auto-deploy)**

1. push โฟลเดอร์นี้ขึ้น GitHub repo ใหม่ (เช่น `md-ai-proxy`)
2. ไป [app.netlify.com](https://app.netlify.com) → **Add new site → Import an existing project** → เลือก repo นี้
3. ไม่ต้องตั้ง build command อะไร กด Deploy ได้เลย

**ทางที่ 2 — Netlify CLI**

```bash
npm i -g netlify-cli
netlify deploy --prod
```

---

## ⭐ ขั้นที่ห้ามลืม: ใส่ API key เป็น Environment Variable

Netlify dashboard → **Site configuration → Environment variables → Add a variable**

| Key                  | บริการ / โมเดล               | คำอธิบาย                                       |
| -------------------- | ---------------------------- | ---------------------------------------------- |
| `GEMINI_API_KEY`     | Google Gemini 2.5 Flash      | แนะนำเป็นหลัก ตอบเร็วมากและฉลาด               |
| `THAILLM_API_KEY`    | OpenThaiGPT / ThaiLLM 8B     | โมเดลภาษาไทยเฉพาะทางภาครัฐ                    |
| `OPENAI_API_KEY`     | OpenAI GPT-4o-mini / GPT-4o  | ฉลาดรอบด้าน วิเคราะห์ลึกซึ้ง                   |
| `DEEPSEEK_API_KEY`   | DeepSeek Chat V3 / Reasoner  | ตรรกะสูง ประหยัดต้นทุน                         |
| `ANTHROPIC_API_KEY`  | Claude 3.5 Haiku / Sonnet    | ภาษาธรรมชาติ เรียบเรียงสละสลวย                 |
| `OPENROUTER_API_KEY` | OpenRouter (ทางเลือกเสริม)   | ใช้คีย์เดียวเข้าถึงโมเดลสากลได้ทั้งหมด (Fallback) |

*สามารถใส่เฉพาะคีย์ของโมเดลที่ต้องการใช้งานได้ หากโมเดลไหนยังไม่ได้ใส่ ระบบจะแจ้งเตือนเมื่อผู้ใช้เลือกโมเดลนั้น*

จากนั้น **Deploy ใหม่ 1 ครั้ง** (Deploys → Trigger deploy) เพื่อให้ค่ามีผล

> key อยู่ตรงนี้ที่เดียว ฝังฝั่ง server ของ Netlify — ในโค้ดและในหน้าเว็บไม่มี key เลย

## ⚠️ อย่าลืม regenerate key

key เดิมเคยถูกพิมพ์เป็น plaintext มาแล้ว ถือว่าไม่ปลอดภัย —
ควรเข้าหน้า ThaiLLM กด **สร้าง key ใหม่** แล้วเอาตัวใหม่มาใส่ใน `THAILLM_API_KEY`
ส่วนตัวเก่าให้ยกเลิกทิ้ง

---

## ทดสอบ (สังเกตว่า "ไม่ต้องใส่ key" เลย — proxy ถือให้)

```bash
curl https://<ชื่อ-site>.netlify.app/api/chat \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"สวัสดี"}]}'
```

## เรียกจากหน้าเว็บ

```js
const res = await fetch("https://<ชื่อ-site>.netlify.app/api/chat", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    messages: [{ role: "user", content: "กระทรวงการคลังมีหน่วยงานอะไรบ้าง" }],
  }),
});
const data = await res.json();
const answer = data.choices?.[0]?.message?.content; // รูปแบบ OpenAI-compatible
```

---

## หมายเหตุ (ควรทำต่อ)

- **CORS** ล็อกไว้ที่ `nuttapatchuajeen-hue.github.io` แล้ว — กันเว็บอื่นยืมใช้ผ่าน browser
  ได้ แต่ **ไม่กัน curl/เรียกตรง** ฉะนั้นถ้าเปิดสาธารณะจริงควรเพิ่ม **rate limit**
  (เช่นต่อ IP ด้วย Upstash Redis) กันโดนยิงรัวจนค่า token พุ่ง
- ปรับ origin ที่อนุญาตได้ในไฟล์ `netlify/functions/chat.js` ตัวแปร `ALLOWED_ORIGINS`
