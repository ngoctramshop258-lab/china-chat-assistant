/** Đếm byte UTF-8 (MyMemory giới hạn theo byte). */
export function utf8Bytes(s: string): number {
  return new TextEncoder().encode(s).length;
}

/**
 * Chia đoạn chat dài thành các phần không vượt quá maxBytes,
 * ưu tiên cắt theo dòng, rồi theo câu, cuối cùng mới cắt cứng.
 */
export function splitText(text: string, maxBytes: number): string[] {
  if (utf8Bytes(text) <= maxBytes) return [text];
  const out: string[] = [];
  let buf = "";
  const push = () => {
    if (buf) out.push(buf);
    buf = "";
  };
  const units = text.split(/(?<=\n)/).flatMap((line) =>
    utf8Bytes(line) <= maxBytes ? [line] : line.split(/(?<=[。！？!?；;.…])/),
  );
  for (const u of units) {
    if (utf8Bytes(buf + u) <= maxBytes) {
      buf += u;
      continue;
    }
    push();
    if (utf8Bytes(u) <= maxBytes) {
      buf = u;
      continue;
    }
    // Câu quá dài: cắt cứng theo ký tự.
    let piece = "";
    for (const ch of u) {
      if (utf8Bytes(piece + ch) > maxBytes) {
        out.push(piece);
        piece = "";
      }
      piece += ch;
    }
    buf = piece;
  }
  push();
  return out;
}
