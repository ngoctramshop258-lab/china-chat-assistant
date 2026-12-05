// Đóng gói tiện ích Chrome: bundle TypeScript bằng esbuild, chép file tĩnh vào build/, tạo zip nếu có --zip.
import { build } from "esbuild";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const out = join(root, "build");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(root, "public"), out, { recursive: true });

const common = { bundle: true, target: "chrome116", minify: true, sourcemap: false, legalComments: "none", logLevel: "info" };
await build({ ...common, entryPoints: [join(root, "src/background.ts")], outfile: join(out, "background.js"), format: "esm" });
await build({ ...common, entryPoints: [join(root, "src/popup.ts")], outfile: join(out, "popup.js"), format: "esm" });
// Content script không hỗ trợ ES module: dùng IIFE.
await build({ ...common, entryPoints: [join(root, "src/content.ts")], outfile: join(out, "content.js"), format: "iife" });

if (process.argv.includes("--zip")) {
  const { version } = JSON.parse((await import("node:fs")).readFileSync(join(out, "manifest.json"), "utf8"));
  const zip = join(root, `china-chat-assistant-extension-${version}.zip`);
  rmSync(zip, { force: true });
  execFileSync("zip", ["-qr", zip, "."], { cwd: out });
  console.log("Đã tạo", zip);
}
