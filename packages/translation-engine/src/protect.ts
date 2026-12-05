/**
 * Bảo vệ số liệu, model, đơn vị đo (Phần 3.1, 5, 6):
 * trích xuất các "token cứng" ở bản gốc rồi kiểm tra chúng còn nguyên trong bản dịch.
 * Không tự sửa bản dịch – chỉ cảnh báo để người dùng kiểm tra.
 */

// Model / mã sản phẩm: có cả chữ và số, có thể có - _ / .   VD: DS-2CD1043G0-I, XR-500, A4, M8x20
const MODEL = /\b(?=[A-Za-z0-9\-_/.]*\d)(?=[A-Za-z0-9\-_/.]*[A-Za-z])[A-Za-z0-9][A-Za-z0-9\-_/.]*[A-Za-z0-9]\b/g;
// Số (kèm thập phân, dải 10-20) – kể cả khi dính liền chữ Hán.
// Bỏ qua số đi kèm 万/亿/千 (VD: 400万像素 = 4MP) vì bản dịch đổi đơn vị là hợp lệ.
const NUMBER = /\d+(?:[.,]\d+)*(?:\s*[-~～]\s*\d+(?:[.,]\d+)*)?(?![\d.,]*\s*[万亿千])/g;
const URL = /https?:\/\/[^\s，。！？、]+/g;

export interface ProtectedTokens {
  numbers: string[];
  models: string[];
  urls: string[];
}

/**
 * Chuẩn hóa để so sánh: 3,5 (kiểu Việt) = 3.5; 1.500 / 1,500 (phân cách hàng nghìn) = 1500.
 */
function normNum(s: string): string {
  return s
    .replace(/\s+/g, "")
    .replace(/[～~]/g, "-")
    .replace(/[.,](?=\d{3}(?!\d))/g, "")
    .replace(/,/g, ".");
}

export function extractProtected(text: string): ProtectedTokens {
  const urls = text.match(URL) ?? [];
  const noUrl = text.replace(URL, " ");
  const models = (noUrl.match(MODEL) ?? []).filter((m) => !/^\d+(?:[.,]\d+)?[a-zA-Z]{1,3}$/.test(m) || /[A-Z].*\d.*[A-Z]/.test(m));
  const numbers = (noUrl.match(NUMBER) ?? []).map(normNum);
  return { numbers, models: [...new Set(models)], urls: [...new Set(urls)] };
}

/** Trả về danh sách cảnh báo (tiếng Việt) nếu bản dịch làm mất/sửa token cứng. */
export function verifyPreserved(original: string, translated: string): string[] {
  const a = extractProtected(original);
  const b = extractProtected(translated);
  const warnings: string[] = [];
  const bNumbers = [...b.numbers];
  const missingNums: string[] = [];
  for (const n of a.numbers) {
    const i = bNumbers.indexOf(n);
    if (i >= 0) bNumbers.splice(i, 1);
    else missingNums.push(n);
  }
  if (missingNums.length) warnings.push(`Số liệu có thể bị thay đổi: ${[...new Set(missingNums)].join(", ")}`);
  const tUpper = translated.toUpperCase();
  const missingModels = a.models.filter((m) => !tUpper.includes(m.toUpperCase()));
  if (missingModels.length) warnings.push(`Model/mã sản phẩm có thể bị thay đổi: ${missingModels.join(", ")}`);
  const missingUrls = a.urls.filter((u) => !translated.includes(u));
  if (missingUrls.length) warnings.push(`Đường dẫn bị thay đổi: ${missingUrls.join(", ")}`);
  return warnings;
}
