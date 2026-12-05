/** Mã ngôn ngữ hỗ trợ. zh = tiếng Trung giản thể, zh-Hant = phồn thể. */
export type LangCode = "vi" | "zh" | "zh-Hant" | "en";

/** Chế độ dịch theo yêu cầu sản phẩm (Phần 3.3). */
export type TranslationMode = "fast" | "standard" | "commercial";

/** Văn phong cho Smart Seller Mode (Phần 4). */
export type Tone = "polite" | "friendly" | "professional" | "hard-bargain" | "firm-complaint";

export interface TranslateRequest {
  text: string;
  source: LangCode | "auto";
  target: LangCode;
  mode?: TranslationMode;
  tone?: Tone;
  /** Ngữ cảnh hội thoại trước đó. Chỉ gửi ra ngoài khi người dùng cho phép. */
  context?: string[];
  signal?: AbortSignal;
}

export interface TranslateResult {
  text: string;
  source: LangCode;
  target: LangCode;
  /** id của provider đã dịch, hoặc "cache" / "phrasebook". */
  provider: string;
  fromCache: boolean;
  /** Cảnh báo, ví dụ: số liệu/model bị thay đổi sau khi dịch. */
  warnings: string[];
}

export type ProviderStatus = "ok" | "unavailable" | "quota-exceeded" | "error" | "disabled" | "unknown";

export interface ProviderHealth {
  id: string;
  status: ProviderStatus;
  message?: string;
  checkedAt: number;
}

export interface ProviderConfig {
  id: string;
  enabled: boolean;
  /** Thứ tự ưu tiên: số nhỏ hơn được thử trước. */
  priority: number;
  /** Giới hạn số lần gọi mỗi ngày (0 = không giới hạn phía ứng dụng). */
  dailyLimit: number;
  /** Các tham số riêng: url, apiKey, model, email... Không bao giờ hard-code. */
  options: Record<string, string>;
}

/** Bản ghi đồng bộ được: có id duy nhất, phiên bản và thời gian cập nhật (Phần 11). */
export interface SyncRecord {
  id: string;
  createdAt: number;
  updatedAt: number;
  /** Tăng mỗi lần sửa; dùng để phát hiện xung đột. */
  version: number;
  /** Xóa mềm để đồng bộ không làm mất dữ liệu trên thiết bị khác. */
  deleted?: boolean;
  deviceId?: string;
}

export type DealStatus = "inquiry" | "negotiating" | "ordered" | "shipping" | "received" | "complaint" | "closed";

export interface ChatMessage {
  id: string;
  /** me = người dùng gửi cho shop, seller = shop gửi. */
  from: "me" | "seller";
  zh: string;
  vi: string;
  at: number;
}

export interface Conversation extends SyncRecord {
  shopName: string;
  website: string;
  product?: string;
  productUrl?: string;
  notes?: string;
  status: DealStatus;
  tags: string[];
  favorite: boolean;
  messages: ChatMessage[];
}

export interface GlossaryTerm extends SyncRecord {
  zh: string;
  vi: string;
  category: string;
  explanation?: string;
  /** Thuật ngữ người dùng đã xác nhận: được ưu tiên khi dịch. */
  confirmed: boolean;
  favorite: boolean;
  /** "builtin" cho từ điển gốc, "user" cho từ người dùng thêm. */
  origin: "builtin" | "user";
}

export interface SavedPhrase extends SyncRecord {
  vi: string;
  zh: string;
  category: string;
  favorite: boolean;
}

export interface BackupFile {
  app: "china-chat-assistant";
  schemaVersion: number;
  exportedAt: number;
  deviceId: string;
  conversations: Conversation[];
  glossary: GlossaryTerm[];
  phrases: SavedPhrase[];
}
