/**
 * Mã hóa dữ liệu nhạy cảm (API key) bằng WebCrypto AES-GCM.
 * Khóa thiết bị là CryptoKey không xuất được (non-extractable), lưu trong IndexedDB:
 * file sao lưu / dữ liệu bị sao chép ra ngoài không chứa khóa.
 * Giới hạn: mã chạy trong cùng ứng dụng vẫn giải mã được – xem docs/SECURITY.md.
 */
const enc = new TextEncoder();
const dec = new TextDecoder();

function b64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function unb64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function generateDeviceKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export async function encryptString(key: CryptoKey, plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(plain));
  return `v1.${b64(iv)}.${b64(ct)}`;
}

export async function decryptString(key: CryptoKey, payload: string): Promise<string> {
  const [v, iv, ct] = payload.split(".");
  if (v !== "v1" || !iv || !ct) throw new Error("Dữ liệu mã hóa không hợp lệ");
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, key, unb64(ct));
  return dec.decode(pt);
}

/** Mã hóa file sao lưu bằng mật khẩu (PBKDF2-SHA256 210.000 vòng + AES-GCM). */
export async function encryptWithPassword(password: string, plain: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await passwordKey(password, salt);
  return `p1.${b64(salt)}.${await encryptString(key, plain)}`;
}

export async function decryptWithPassword(password: string, payload: string): Promise<string> {
  const m = payload.match(/^p1\.([^.]+)\.(v1\..+)$/s);
  if (!m) throw new Error("Không phải file sao lưu được mã hóa");
  const key = await passwordKey(password, unb64(m[1]!));
  try {
    return await decryptString(key, m[2]!);
  } catch {
    throw new Error("Sai mật khẩu hoặc file bị hỏng");
  }
}

async function passwordKey(password: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 210_000, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
