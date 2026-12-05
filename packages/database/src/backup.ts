import type { BackupFile, Conversation } from "@cca/shared-types";

export const SCHEMA_VERSION = 1;

export class BackupFormatError extends Error {}

/** Kiểm tra file sao lưu trước khi nhập – không tin dữ liệu từ file. */
export function validateBackup(data: unknown): BackupFile {
  if (!data || typeof data !== "object") throw new BackupFormatError("File không phải dữ liệu sao lưu");
  const d = data as Partial<BackupFile>;
  if (d.app !== "china-chat-assistant") throw new BackupFormatError("File không phải của China Chat Assistant");
  if (typeof d.schemaVersion !== "number" || d.schemaVersion > SCHEMA_VERSION) {
    throw new BackupFormatError("File sao lưu từ phiên bản mới hơn – hãy cập nhật ứng dụng trước");
  }
  const arr = <T>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);
  const okRecord = (r: unknown) =>
    !!r && typeof r === "object" && typeof (r as { id?: unknown }).id === "string" && typeof (r as { version?: unknown }).version === "number";
  return {
    app: "china-chat-assistant",
    schemaVersion: d.schemaVersion,
    exportedAt: Number(d.exportedAt) || 0,
    deviceId: String(d.deviceId ?? ""),
    conversations: arr<Conversation>(d.conversations)
      .filter(okRecord)
      .map((c) => ({ ...c, messages: Array.isArray(c.messages) ? c.messages : [], tags: Array.isArray(c.tags) ? c.tags : [] })),
    glossary: arr(d.glossary).filter(okRecord) as BackupFile["glossary"],
    phrases: arr(d.phrases).filter(okRecord) as BackupFile["phrases"],
  };
}

function csvCell(v: unknown): string {
  let s = v == null ? "" : String(v);
  // Chống CSV/formula injection khi mở bằng Excel.
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

const STATUS_VI: Record<string, string> = {
  inquiry: "Đang hỏi",
  negotiating: "Đang thương lượng",
  ordered: "Đã đặt",
  shipping: "Đang giao",
  received: "Đã nhận",
  complaint: "Khiếu nại",
  closed: "Đã đóng",
};

/** Xuất CSV UTF-8 có BOM – Excel mở trực tiếp, hiển thị đúng tiếng Việt và tiếng Trung. */
export function conversationsToCsv(list: Conversation[]): string {
  const header = ["Shop", "Website", "Sản phẩm", "Trạng thái", "Nhãn", "Ngày", "Người gửi", "Tiếng Trung", "Tiếng Việt", "Ghi chú"];
  const rows = [header.map(csvCell).join(",")];
  for (const c of list) {
    if (c.deleted) continue;
    const base = [c.shopName, c.website, c.product ?? "", STATUS_VI[c.status] ?? c.status, c.tags.join("; ")];
    if (!c.messages.length) {
      rows.push([...base, new Date(c.createdAt).toISOString().slice(0, 10), "", "", "", c.notes ?? ""].map(csvCell).join(","));
    }
    for (const m of c.messages) {
      rows.push(
        [...base, new Date(m.at).toISOString().replace("T", " ").slice(0, 16), m.from === "me" ? "Tôi" : "Shop", m.zh, m.vi, c.notes ?? ""]
          .map(csvCell)
          .join(","),
      );
    }
  }
  return "﻿" + rows.join("\r\n");
}
