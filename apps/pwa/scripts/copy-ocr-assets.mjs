// Sao chép worker/core Tesseract + dữ liệu chữ Hán vào public/ để OCR chạy offline, không tải từ CDN.
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const ocrPkg = join(here, "../../../packages/ocr-engine/package.json");
const require = createRequire(ocrPkg);
const out = join(here, "../public/ocr");
mkdirSync(out, { recursive: true });

const tess = dirname(require.resolve("tesseract.js/package.json"));
const core = dirname(require.resolve("tesseract.js-core/package.json", { paths: [tess] }));
const data = dirname(require.resolve("@tesseract.js-data/chi_sim/package.json"));

const files = [
  [join(tess, "dist/worker.min.js"), "worker.min.js"],
  [join(core, "tesseract-core-lstm.wasm.js"), "tesseract-core-lstm.wasm.js"],
  [join(core, "tesseract-core-simd-lstm.wasm.js"), "tesseract-core-simd-lstm.wasm.js"],
  [join(core, "tesseract-core-relaxedsimd-lstm.wasm.js"), "tesseract-core-relaxedsimd-lstm.wasm.js"],
  [join(data, "4.0.0_best_int/chi_sim.traineddata.gz"), "chi_sim.traineddata.gz"],
];
for (const [src, name] of files) {
  const dst = join(out, name);
  if (existsSync(dst) && statSync(dst).size === statSync(src).size) continue;
  copyFileSync(src, dst);
}
console.log("OCR assets ready in public/ocr");
