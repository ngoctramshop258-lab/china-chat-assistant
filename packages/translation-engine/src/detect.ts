import type { LangCode } from "@cca/shared-types";

const HAN = /[㐀-䶿一-鿿豈-﫿]/g;
// Chữ cái chỉ có trong tiếng Việt (có dấu) – đủ để phân biệt với tiếng Anh.
const VI_CHARS = /[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/gi;
const LATIN = /[a-z]/gi;

// Một số chữ phồn thể thường gặp mà bản giản thể khác mặt chữ.
const TRADITIONAL_ONLY = new Set(
  "們這個來時說對開關貨價錢單買賣發運寄號碼還請問電壓機質產廠款換讓應該麼裡為點樣實際邊頭進過現從東車書長門見聽語難題網頁幾間後".split(""),
);
const SIMPLIFIED_ONLY = new Set(
  "们这个来时说对开关货价钱单买卖发运寄号码还请问电压机质产厂款换让应该么里为点样实际边头进过现从东车书长门见听语难题网页几间后".split(""),
);

export interface DetectResult {
  lang: LangCode | "unknown";
  /** 0..1 */
  confidence: number;
}

/**
 * Nhận diện ngôn ngữ bằng phân tích ký tự – chạy cục bộ, không cần mạng.
 * Đủ cho các cặp vi / zh / zh-Hant / en của ứng dụng.
 */
export function detectLanguage(input: string): DetectResult {
  const text = input.trim();
  if (!text) return { lang: "unknown", confidence: 0 };
  const han = text.match(HAN) ?? [];
  const vi = text.match(VI_CHARS)?.length ?? 0;
  const latin = text.match(LATIN)?.length ?? 0;
  const letters = han.length + latin + vi;
  if (letters === 0) return { lang: "unknown", confidence: 0 };

  if (han.length / letters >= 0.3) {
    let trad = 0;
    let simp = 0;
    for (const c of han) {
      if (TRADITIONAL_ONLY.has(c)) trad++;
      else if (SIMPLIFIED_ONLY.has(c)) simp++;
    }
    const lang: LangCode = trad > simp ? "zh-Hant" : "zh";
    return { lang, confidence: Math.min(1, 0.6 + han.length / letters / 2) };
  }
  // Có dấu tiếng Việt => tiếng Việt. Ngưỡng thấp vì nhiều từ Việt không dấu.
  if (vi > 0 && vi / (latin + vi) >= 0.04) {
    return { lang: "vi", confidence: Math.min(1, 0.6 + (vi / (latin + vi)) * 2) };
  }
  if (latin > 0) {
    // Không dấu: có thể là tiếng Việt gõ không dấu. Kiểm tra từ thông dụng.
    const words = text.toLowerCase().split(/\s+/);
    const viCommon = new Set(["toi", "ban", "khong", "co", "mua", "gia", "bao", "nhieu", "hang", "shop", "duoc", "cai", "chiec", "giam", "nay", "ko", "k"]);
    const enCommon = new Set(["the", "is", "and", "you", "i", "to", "of", "a", "price", "how", "much", "do", "have", "can"]);
    let v = 0;
    let e = 0;
    for (const w of words) {
      if (viCommon.has(w)) v++;
      if (enCommon.has(w)) e++;
    }
    if (v > e) return { lang: "vi", confidence: 0.5 };
    return { lang: "en", confidence: e > 0 ? 0.6 : 0.4 };
  }
  return { lang: "unknown", confidence: 0 };
}

export function isChinese(lang: string): boolean {
  return lang === "zh" || lang === "zh-Hant";
}
