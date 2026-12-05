import type { Tone } from "@cca/shared-types";
import { TONE_GUIDE } from "@cca/translation-engine";

export interface AssistInput {
  /** Ý người dùng muốn nói, bằng tiếng Việt. */
  intentVi: string;
  tone: Tone;
  /** Lịch sử gần nhất – chỉ đưa vào khi người dùng cho phép gửi ngữ cảnh. */
  history?: { from: "me" | "seller"; zh: string }[];
  glossary?: { zh: string; vi: string }[];
}

export interface AssistOutput {
  zh: string;
  vi: string;
  followUps: { zh: string; vi: string }[];
}

export function buildSellerAssistMessages(i: AssistInput) {
  const sys = [
    "You help a Vietnamese buyer write messages to a Chinese seller on Taobao/1688/Pinduoduo/Alibaba.",
    "Write natural Simplified Chinese as a real buyer would, appropriate for Chinese e-commerce culture.",
    `Tone: ${TONE_GUIDE[i.tone]}.`,
    "Never change numbers, models, voltages, power, sizes, prices given by the user.",
    "You may suggest up to 3 useful follow-up questions the buyer may want to ask (e.g. 220V -> also ask 50Hz and plug type).",
    "You never send messages yourself; you only draft.",
    'Respond with ONLY a JSON object: {"zh": "...", "vi": "Vietnamese back-translation of zh", "followUps": [{"zh": "...", "vi": "..."}]}',
  ];
  if (i.glossary?.length) sys.push("Glossary (zh = vi): " + i.glossary.slice(0, 30).map((g) => `${g.zh}=${g.vi}`).join("; "));
  const msgs: { role: "system" | "user"; content: string }[] = [{ role: "system", content: sys.join("\n") }];
  if (i.history?.length) {
    msgs.push({
      role: "user",
      content: "Conversation so far:\n" + i.history.slice(-10).map((h) => `${h.from === "me" ? "Buyer" : "Seller"}: ${h.zh}`).join("\n"),
    });
  }
  msgs.push({ role: "user", content: `What I want to say (Vietnamese): ${i.intentVi}` });
  return msgs;
}

/** Đọc JSON từ phản hồi AI, chịu được ```json ... ``` và văn bản thừa. */
export function parseAssistOutput(raw: string): AssistOutput {
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("AI không trả về JSON hợp lệ");
  const obj = JSON.parse(m[0]) as Partial<AssistOutput>;
  if (typeof obj.zh !== "string" || !obj.zh.trim()) throw new Error("AI thiếu nội dung tiếng Trung");
  return {
    zh: obj.zh.trim(),
    vi: typeof obj.vi === "string" ? obj.vi.trim() : "",
    followUps: Array.isArray(obj.followUps)
      ? obj.followUps.filter((f): f is { zh: string; vi: string } => !!f && typeof f.zh === "string").slice(0, 3)
      : [],
  };
}
