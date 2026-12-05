import type { Tone } from "@cca/shared-types";
import { SCENARIOS, type Scenario, type Template } from "./scenarios";

export interface ComposeResult {
  vi: string;
  zh: string;
  tone: Tone;
  /** Văn phong thực tế dùng (nếu kịch bản không có văn phong đã chọn thì dùng lịch sự). */
  usedTone: Tone;
  followUps: Template[];
  /** Các trường bắt buộc còn thiếu – UI cần yêu cầu người dùng nhập. */
  missing: string[];
}

const FIELD = /\{(\w+)\}/g;

function fill(tpl: string, values: Record<string, string>): { text: string; missing: string[] } {
  const missing: string[] = [];
  // 1) Các phần tùy chọn [ ... ]: bỏ nếu có trường trống.
  let text = tpl.replace(/\[([^\]]*)\]/g, (_m, inner: string) => {
    const keys = [...inner.matchAll(FIELD)].map((m) => m[1]!);
    return keys.every((k) => values[k]?.trim()) ? inner : "";
  });
  // 2) Thay giá trị. Không chỉnh sửa giá trị người dùng (giữ nguyên số liệu, model).
  text = text.replace(FIELD, (_m, k: string) => {
    const v = values[k]?.trim();
    if (!v) {
      missing.push(k);
      return "";
    }
    return v;
  });
  text = text
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([,.?!，。？！])/g, "$1")
    .trim();
  return { text, missing };
}

export function getScenario(id: string): Scenario | undefined {
  return SCENARIOS.find((s) => s.id === id);
}

export function composeMessage(scenarioId: string, tone: Tone, input: Record<string, string> = {}): ComposeResult {
  const sc = getScenario(scenarioId);
  if (!sc) throw new Error(`Không có kịch bản ${scenarioId}`);
  const values: Record<string, string> = {};
  for (const f of sc.fields) values[f.key] = input[f.key]?.trim() || f.default || "";
  const usedTone: Tone = sc.templates[tone] ? tone : "polite";
  const tpl = sc.templates[usedTone] ?? sc.templates.polite;
  const vi = fill(tpl.vi, values);
  const zh = fill(tpl.zh, values);
  const optional = new Set(sc.fields.filter((f) => f.optional).map((f) => f.key));
  const missing = [...new Set([...vi.missing, ...zh.missing])].filter((k) => !optional.has(k));
  // Trường tùy chọn nằm ngoài [ ] mà để trống: chấp nhận câu đã lược bỏ.
  return { vi: vi.text, zh: zh.text, tone, usedTone, followUps: sc.followUps ?? [], missing };
}
