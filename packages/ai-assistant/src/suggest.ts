import { foldVietnamese } from "@cca/dictionary";

export interface ScenarioSuggestion {
  scenarioId: string;
  /** Giá trị trích xuất được từ câu người dùng gõ. */
  values: Record<string, string>;
  score: number;
}

const RULES: { id: string; kw: string[] }[] = [
  { id: "voltage", kw: ["dien ap", "220v", "110v", "vol", "50hz", "dien the"] },
  { id: "power", kw: ["cong suat", "bao nhieu w", "bao nhieu oat", "watt"] },
  { id: "bargain", kw: ["giam gia", "bot", "re hon", "mac ca", "chiet khau", "uu dai", "fix gia", "giam them"] },
  { id: "wholesale-price", kw: ["gia si", "mua si", "lay si", "gia buon"] },
  { id: "retail-price", kw: ["gia bao nhieu", "bao nhieu tien", "gia le", "gia sao"] },
  { id: "moq", kw: ["toi thieu", "it nhat", "moq"] },
  { id: "stock", kw: ["con hang", "het hang", "co san", "ton kho", "co hang"] },
  { id: "specs", kw: ["thong so", "thong tin ky thuat", "datasheet", "chi tiet ky thuat"] },
  { id: "material", kw: ["chat lieu", "vat lieu", "lam bang", "inox", "nhua gi"] },
  { id: "size", kw: ["kich thuoc", "dai rong", "can nang", "trong luong", "size"] },
  { id: "accessories", kw: ["phu kien", "di kem", "kem theo"] },
  { id: "packaging", kw: ["dong goi", "thung", "bao bi", "dong go"] },
  { id: "shipping", kw: ["phi van chuyen", "ship", "van chuyen", "phi gui", "chuyen phat"] },
  { id: "delivery-time", kw: ["khi nao gui", "bao gio gui", "bao lau", "giao hang", "may ngay", "gui hang"] },
  { id: "warranty", kw: ["bao hanh"] },
  { id: "complaint", kw: ["loi", "hong", "vo", "khong hoat dong", "be", "nut", "khieu nai"] },
  { id: "refund", kw: ["hoan tien", "tra tien", "refund"] },
  { id: "exchange", kw: ["doi hang", "doi sang", "doi san pham", "doi tra"] },
  { id: "missing-items", kw: ["thieu", "gui bu", "khong du"] },
];

/** Gợi ý kịch bản Smart Seller từ câu tiếng Việt (offline, theo từ khóa). */
export function suggestScenarios(viText: string, limit = 3): ScenarioSuggestion[] {
  const f = ` ${foldVietnamese(viText).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ")} `;
  const values: Record<string, string> = {};
  const volt = viText.match(/(\d{2,3})\s*[vV]\b/);
  if (volt) values.voltage = `${volt[1]}V`;
  const qty = viText.match(/(\d+)\s*(chiếc|cái|bộ|sản phẩm|hộp|thùng|con|pcs)/i);
  if (qty) values.qty = qty[1]!;
  const price = viText.match(/(\d+(?:[.,]\d+)?)\s*(tệ|te|nhân dân tệ|ndt|元|¥|yuan)/i);
  if (price) values.price = price[1]!.replace(",", ".");
  const model = viText.match(/\b(?=[A-Za-z0-9-]*\d)(?=[A-Za-z0-9-]*[A-Za-z])[A-Za-z0-9][A-Za-z0-9-]{2,}\b/);
  if (model && !/^\d+[vV]$/.test(model[0])) values.model = model[0];

  const out: ScenarioSuggestion[] = [];
  for (const r of RULES) {
    let score = 0;
    for (const k of r.kw) if (f.includes(` ${k} `) || f.includes(` ${k}`)) score += k.includes(" ") ? 2 : 1;
    if (score > 0) out.push({ scenarioId: r.id, values, score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}
