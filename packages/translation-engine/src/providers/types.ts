import type { LangCode, ProviderHealth, Tone, TranslationMode } from "@cca/shared-types";

export interface ProviderTranslateOptions {
  mode: TranslationMode;
  tone?: Tone;
  context?: string[];
  signal?: AbortSignal;
}

export type FetchFn = typeof fetch;

export interface TranslationProvider {
  readonly id: string;
  readonly label: string;
  /** true nếu văn bản được gửi tới máy chủ bên ngoài thiết bị. */
  readonly external: boolean;
  /** true nếu là mô hình AI hiểu được chỉ dẫn văn phong/ngữ cảnh. */
  readonly understandsInstructions: boolean;
  /** Kích thước tối đa mỗi lần gọi (byte UTF-8). */
  readonly maxBytes: number;
  supports(source: LangCode, target: LangCode): boolean;
  translate(text: string, source: LangCode, target: LangCode, opts: ProviderTranslateOptions): Promise<string>;
  healthCheck(): Promise<ProviderHealth>;
}
