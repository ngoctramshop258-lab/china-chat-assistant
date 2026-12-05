import { filterLines, type OcrLine } from "./postprocess";

export interface OcrOptions {
  /** Thư mục chứa chi_sim.traineddata(.gz). Trong app trỏ tới file đóng gói sẵn để chạy offline. */
  langPath?: string;
  workerPath?: string;
  corePath?: string;
  /** "chi_sim" (giản thể), có thể thêm "+eng" để đọc model/thông số tiếng Anh. */
  langs?: string;
  /** Mặc định true: dữ liệu gzip. */
  gzip?: boolean;
  logger?: (m: { status: string; progress: number }) => void;
}

export interface OcrResult {
  text: string;
  lines: OcrLine[];
  confidence: number;
}

type TesseractWorker = {
  recognize(image: unknown, opts?: unknown, output?: unknown): Promise<{ data: TesseractData }>;
  terminate(): Promise<unknown>;
};
type TesseractData = {
  text: string;
  confidence: number;
  blocks?: { paragraphs?: { lines?: { text: string; confidence: number; bbox: OcrLine["bbox"] }[] }[] }[] | null;
};

/**
 * OCR chạy cục bộ bằng Tesseract (WebAssembly) – không gửi ảnh ra ngoài.
 * Worker được tạo lười (lần đầu dùng) và có thể giải phóng để tiết kiệm RAM.
 */
export class OcrEngine {
  private worker?: Promise<TesseractWorker>;
  constructor(private readonly opts: OcrOptions = {}) {}

  private async getWorker(): Promise<TesseractWorker> {
    if (!this.worker) {
      this.worker = (async () => {
        const { createWorker } = await import("tesseract.js");
        const opts: Record<string, unknown> = { gzip: this.opts.gzip ?? true, cacheMethod: "none" };
        // Chỉ truyền tùy chọn có giá trị – undefined sẽ ghi đè mặc định của tesseract.js.
        for (const k of ["langPath", "workerPath", "corePath", "logger"] as const) if (this.opts[k]) opts[k] = this.opts[k];
        const w = await createWorker(this.opts.langs ?? "chi_sim", 1, opts);
        return w as unknown as TesseractWorker;
      })();
      this.worker.catch(() => (this.worker = undefined));
    }
    return this.worker;
  }

  async recognize(image: unknown): Promise<OcrResult> {
    const w = await this.getWorker();
    const { data } = await w.recognize(image, {}, { text: true, blocks: true });
    const raw: OcrLine[] = [];
    for (const b of data.blocks ?? []) for (const p of b.paragraphs ?? []) for (const l of p.lines ?? []) raw.push({ text: l.text, confidence: l.confidence, bbox: l.bbox });
    const lines = filterLines(raw);
    return { text: lines.map((l) => l.text).join("\n"), lines, confidence: data.confidence };
  }

  async dispose() {
    const w = this.worker;
    this.worker = undefined;
    if (w) await (await w).terminate();
  }
}
