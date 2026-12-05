import { OcrEngine, type OcrResult } from "@cca/ocr-engine";
import { useEffect, useRef, useState } from "react";
import { CopyButton, GlossaryExplain, ProviderBadge, Warnings } from "../components/ResultCard";
import { useTranslator } from "../components/useTranslator";
import type { TranslateResult } from "@cca/shared-types";
import { errorMessage } from "../lib/util";

let shared: OcrEngine | null = null;
function getOcr(onProgress: (p: { status: string; progress: number }) => void) {
  if (!shared) {
    const base = new URL("ocr/", document.baseURI).href;
    shared = new OcrEngine({ langPath: base, workerPath: base + "worker.min.js", corePath: base, langs: "chi_sim", logger: (m) => onProgress(m) });
  }
  return shared;
}

const STATUS_VI: Record<string, string> = {
  "loading tesseract core": "Đang nạp bộ OCR",
  "initializing tesseract": "Đang khởi tạo",
  "loading language traineddata": "Đang nạp dữ liệu chữ Hán",
  "initializing api": "Đang khởi tạo",
  "recognizing text": "Đang nhận diện chữ",
};

export function ImageScreen() {
  const [img, setImg] = useState<string | null>(null);
  const [ocr, setOcr] = useState<OcrResult | null>(null);
  const [text, setText] = useState("");
  const [progress, setProgress] = useState<{ status: string; progress: number } | null>(null);
  const [err, setErr] = useState("");
  const [tr, setTr] = useState<TranslateResult | null>(null);
  const { translate, busy, error } = useTranslator();
  const imgRef = useRef<HTMLImageElement>(null);
  const [dims, setDims] = useState({ w: 1, h: 1 });

  const handleFile = async (file: File | Blob) => {
    setErr("");
    setOcr(null);
    setTr(null);
    setText("");
    const url = URL.createObjectURL(file);
    setImg(url);
    try {
      const r = await getOcr((m) => setProgress(m)).recognize(file);
      setOcr(r);
      setText(r.text);
      if (!r.text.trim()) setErr("Không tìm thấy chữ trong ảnh. Hãy thử ảnh rõ hơn, cắt sát vùng chữ.");
    } catch (e) {
      setErr("OCR lỗi: " + errorMessage(e));
    } finally {
      setProgress(null);
    }
  };

  // Dán ảnh chụp màn hình trực tiếp (Ctrl+V).
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"));
      const f = item?.getAsFile();
      if (f) handleFile(f);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  const doTranslate = async () => {
    const r = await translate(text, "vi", { source: "zh" });
    if (r) setTr(r);
  };

  const srcLines = text.split("\n");
  const viLines = tr?.text.split("\n") ?? [];

  return (
    <div className="stack">
      <section
        className="card dropzone"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f) handleFile(f);
        }}
      >
        <p>Kéo thả ảnh vào đây, dán ảnh chụp màn hình (Ctrl+V), hoặc:</p>
        <div className="row gap wrap center">
          <label className="btn primary">
            🖼 Chọn ảnh
            <input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
          </label>
          <label className="btn">
            📷 Chụp ảnh
            <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
          </label>
        </div>
        <small className="muted">OCR chạy ngay trên thiết bị của bạn – ảnh không được gửi đi đâu. Lần đầu cần tải khoảng 5 MB dữ liệu.</small>
      </section>

      {progress && (
        <div className="card">
          {STATUS_VI[progress.status] ?? progress.status}… {Math.round(progress.progress * 100)}%
          <progress value={progress.progress} max={1} />
        </div>
      )}
      {err && <div className="notice error">{err}</div>}

      {img && (
        <div className="split">
          <section className="pane">
            <h2>Ảnh gốc</h2>
            <div className="ocr-image">
              <img ref={imgRef} src={img} alt="Ảnh cần dịch" onLoad={(e) => setDims({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} />
              {ocr?.lines.map((l, i) => (
                <span
                  key={i}
                  className="ocr-box"
                  title={l.text}
                  style={{
                    left: `${(l.bbox.x0 / dims.w) * 100}%`,
                    top: `${(l.bbox.y0 / dims.h) * 100}%`,
                    width: `${((l.bbox.x1 - l.bbox.x0) / dims.w) * 100}%`,
                    height: `${((l.bbox.y1 - l.bbox.y0) / dims.h) * 100}%`,
                  }}
                />
              ))}
            </div>
          </section>
          <section className="pane">
            <h2>Chữ nhận diện được (sửa được)</h2>
            <textarea lang="zh-CN" value={text} onChange={(e) => setText(e.target.value)} />
            <div className="row gap wrap">
              <button className="btn primary" disabled={!text.trim() || busy} onClick={doTranslate}>
                {busy ? "Đang dịch…" : "Dịch sang tiếng Việt"}
              </button>
              <CopyButton text={text} label="Chép tiếng Trung" />
            </div>
            {ocr && <small className="muted">Độ tin cậy OCR: {Math.round(ocr.confidence)}%. Hãy kiểm tra số liệu, model trước khi dùng.</small>}
          </section>
        </div>
      )}

      {error && <div className="notice error">{error}</div>}
      {tr && (
        <section className="card">
          <div className="row gap wrap between">
            <h2>Bản dịch song song</h2>
            <ProviderBadge r={tr} />
          </div>
          <Warnings r={tr} />
          <table className="parallel">
            <thead>
              <tr>
                <th>Tiếng Trung</th>
                <th>Tiếng Việt</th>
              </tr>
            </thead>
            <tbody>
              {srcLines.map((l, i) => (
                <tr key={i}>
                  <td lang="zh-CN">{l}</td>
                  <td>{viLines.length === srcLines.length ? viLines[i] : i === 0 ? tr.text : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="row gap wrap">
            <CopyButton text={tr.text} label="Chép bản dịch" big />
          </div>
          <GlossaryExplain zh={text} />
        </section>
      )}
    </div>
  );
}
