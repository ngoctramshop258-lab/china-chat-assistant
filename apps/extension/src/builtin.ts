/**
 * Dùng bộ dịch on-device của Chrome (Translator API, Chrome 138+) ngay trong trang nếu có:
 * miễn phí, không gửi dữ liệu ra ngoài. Không có thì trả về null để chuyển sang service worker.
 */
interface T {
  translate(s: string): Promise<string>;
}
type TS = {
  availability(o: { sourceLanguage: string; targetLanguage: string }): Promise<string>;
  create(o: { sourceLanguage: string; targetLanguage: string }): Promise<T>;
};
const cache = new Map<string, Promise<T | null>>();

export function builtinTranslator(source: "zh" | "vi", target: "zh" | "vi"): Promise<T | null> {
  const Tr = (globalThis as unknown as { Translator?: TS }).Translator;
  if (!Tr) return Promise.resolve(null);
  const key = `${source}>${target}`;
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      try {
        const a = await Tr.availability({ sourceLanguage: source, targetLanguage: target });
        // Chỉ dùng khi mô hình đã có sẵn trên máy; nếu chưa, không chờ tải (có thể treo) – dùng dịch vụ khác.
        if (a !== "available") return null;
        return await Promise.race([
          Tr.create({ sourceLanguage: source, targetLanguage: target }),
          new Promise<null>((r) => setTimeout(() => r(null), 5000)),
        ]);
      } catch {
        return null; // VD: chưa có thao tác người dùng để tải mô hình
      }
    })();
    p.then((v) => v || cache.delete(key));
    // Mỗi bản dịch cũng có giới hạn thời gian ở nơi gọi.
    cache.set(key, p);
  }
  return p;
}
