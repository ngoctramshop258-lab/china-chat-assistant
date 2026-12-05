import type { LangCode, Tone, TranslationMode } from "@cca/shared-types";

const LANG_NAME: Record<LangCode, string> = {
  vi: "Vietnamese",
  zh: "Simplified Chinese",
  "zh-Hant": "Traditional Chinese",
  en: "English",
};

export const TONE_GUIDE: Record<Tone, string> = {
  polite: "polite and courteous (use 您, 请问, 麻烦 when writing Chinese)",
  friendly: "friendly and warm, like a regular customer (亲 is acceptable in Chinese)",
  professional: "concise and professional, like a B2B buyer",
  "hard-bargain": "firm price negotiation: polite but insist on a better price, mention quantity or competitor offers when relevant",
  "firm-complaint": "a firm but polite complaint: state the problem clearly, request a concrete remedy, no insults",
};

const MODE_GUIDE: Record<TranslationMode, string> = {
  fast: "Translate directly and briefly.",
  standard: "Translate faithfully, keeping all meaning and context.",
  commercial: "Translate naturally as a native speaker would write in e-commerce chat (Taobao/1688 style). Do not translate word by word.",
};

export function buildTranslatePrompt(o: {
  source: LangCode;
  target: LangCode;
  mode: TranslationMode;
  tone?: Tone;
  context?: string[];
  glossary?: { zh: string; vi: string }[];
}): string {
  const lines = [
    `You are a professional ${LANG_NAME[o.source]} → ${LANG_NAME[o.target]} translator for Vietnamese buyers chatting with Chinese sellers.`,
    MODE_GUIDE[o.mode],
    "Rules:",
    "- Keep product models, brand names, sizes, units, numbers, prices and URLs EXACTLY as in the source.",
    "- Never invent specifications.",
    "- Output ONLY the translation, no quotes, no explanations.",
  ];
  if (o.tone) lines.push(`- Tone: ${TONE_GUIDE[o.tone]}.`);
  if (o.glossary?.length) {
    lines.push("- Use this confirmed glossary (Chinese = Vietnamese):");
    for (const g of o.glossary.slice(0, 40)) lines.push(`  ${g.zh} = ${g.vi}`);
  }
  if (o.context?.length) {
    lines.push("Previous conversation for context (do not translate it):");
    for (const c of o.context.slice(-8)) lines.push(`  ${c}`);
  }
  return lines.join("\n");
}
