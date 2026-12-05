// Kiểm thử Chrome Extension trong Chrome thật với trang MÔ PHỎNG (không phải website thật).
// Tên miền detail.1688.com và api.mymemory.translated.net được trỏ về máy chủ HTTPS cục bộ.
// Chạy: pnpm build:extension && node tests/e2e/extension.e2e.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
const extPath = join(root, "apps/extension/build");
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");

const tmp = mkdtempSync(join(tmpdir(), "cca-ext-"));
execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", join(tmp, "k.pem"), "-out", join(tmp, "c.pem"), "-days", "1", "-subj", "/CN=localhost"], { stdio: "ignore" });

const FAKE = {
  "这款产品有现货，今天下单明天可以发货。": "Sản phẩm này có sẵn hàng, đặt hôm nay ngày mai gửi.",
};
const apiCalls = [];
const server = createServer({ key: readFileSync(join(tmp, "k.pem")), cert: readFileSync(join(tmp, "c.pem")) }, (req, res) => {
  const u = new URL(req.url, "https://x");
  if (u.pathname === "/get") {
    const q = u.searchParams.get("q");
    apiCalls.push({ q, lp: u.searchParams.get("langpair") });
    const out = q.split("\n").map((l) => FAKE[l] ?? `VI:${l}`).join("\n");
    res.writeHead(200, { "content-type": "application/json", "access-control-allow-origin": "*" });
    return res.end(JSON.stringify({ responseStatus: 200, responseData: { translatedText: out } }));
  }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(readFileSync(join(here, "ext-fixture/product.html")));
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;

let failures = 0;
async function step(name, fn) {
  try {
    await fn();
    console.log(`✅ ${name}`);
  } catch (e) {
    failures++;
    console.log(`❌ ${name}: ${e.message.split("\n")[0]}`);
  }
}
const expect = (c, m) => {
  if (!c) throw new Error(m);
};

const ctx = await chromium.launchPersistentContext(join(tmp, "profile"), {
  channel: process.env.PW_CHANNEL ?? "chrome",
  headless: true,
  ignoreHTTPSErrors: true,
  args: [
    `--disable-extensions-except=${extPath}`,
    `--load-extension=${extPath}`,
    "--disable-features=DisableLoadExtensionCommandLineSwitch",
    `--host-resolver-rules=MAP detail.1688.com 127.0.0.1:${port}, MAP api.mymemory.translated.net 127.0.0.1:${port}`,
    "--ignore-certificate-errors",
    "--no-proxy-server",
  ],
});

try {
  let sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker", { timeout: 15000 }));
  const extId = sw.url().split("/")[2];

  await step("Tiện ích nạp được, manifest đúng quyền tối thiểu", async () => {
    const m = JSON.parse(readFileSync(join(extPath, "manifest.json"), "utf8"));
    expect(m.manifest_version === 3, "không phải MV3");
    expect(!m.host_permissions.includes("<all_urls>") && !m.permissions.includes("tabs"), "quyền quá rộng");
    expect(!!extId, "không có extension id");
  });

  await step("Bật dịch vụ qua popup (đồng ý gửi văn bản ra ngoài)", async () => {
    const pop = await ctx.newPage();
    pop.on("pageerror", (e) => console.log("popup error:", e.message));
    pop.on("console", (m) => m.type() === "error" && console.log("popup console:", m.text()));
    await pop.goto(`chrome-extension://${extId}/popup.html`);
    await pop.waitForSelector("#consent:not([hidden])");
    await pop.click("#enable-mm");
    await pop.waitForSelector("#consent", { state: "hidden" });
    await pop.fill("#input", "这款产品有现货，今天下单明天可以发货。");
    await pop.click("#go");
    await pop.waitForFunction(() => document.getElementById("out").textContent.startsWith("Sản phẩm này"));
    await pop.fill("#input", "Cho tôi hỏi số lượng đặt tối thiểu là bao nhiêu ạ?");
    await pop.click("#go");
    await pop.waitForFunction(() => document.getElementById("out").textContent === "请问最低起订量是多少？");
    await pop.close();
  });

  const page = await ctx.newPage();
  await page.goto(`https://detail.1688.com/offer/test.html`);
  await page.bringToFront();

  await step("Content script tự chạy trên 1688 (mô phỏng); bôi đen + Alt+T/menu → dịch đúng đoạn được chọn", async () => {
    await page.waitForFunction(() => !!document.querySelector("cca-ui"), null, { timeout: 10000 });
    await page.evaluate(() => {
      const r = document.createRange();
      r.selectNodeContents(document.getElementById("li2"));
      getSelection().removeAllRanges();
      getSelection().addRange(r);
    });
    await page.bringToFront();
    const n = apiCalls.length;
    sw = ctx.serviceWorkers()[0];
    await sw.evaluate(async () => {
      const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      await chrome.tabs.sendMessage(t.id, { type: "translate-selection", text: "100个起批，批发价每个28元" });
    });
    await page.waitForTimeout(1500);
    const call = apiCalls.slice(n).find((c) => c.q === "100个起批，批发价每个28元");
    expect(call && call.lp === "zh-CN|vi", "không gọi dịch đoạn đã chọn: " + JSON.stringify(apiCalls.slice(n)));
  });

  await step("Dịch cả trang: chèn bản dịch, gồm Shadow DOM và nội dung động; không đổi văn bản gốc", async () => {
    const before = await page.evaluate(() => document.getElementById("p1").firstChild.nodeValue);
    sw = ctx.serviceWorkers()[0];
    const tabId = await sw.evaluate(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0].id);
    await sw.evaluate(async (id) => chrome.tabs.sendMessage(id, { type: "toggle-page" }), tabId);
    await page.waitForSelector("#p1 cca-tr");
    expect((await page.textContent("#p1 cca-tr")).startsWith("Sản phẩm này"), "bản dịch sai");
    expect((await page.evaluate(() => document.getElementById("p1").firstChild.nodeValue)) === before, "văn bản gốc bị sửa");
    await page.waitForSelector("#li1 cca-tr");
    await page.waitForFunction(() => !!document.getElementById("shadow-host").shadowRoot.querySelector("#sp cca-tr"));
    await page.waitForSelector("#chat-msg cca-tr", { timeout: 10000 });
    const batched = apiCalls.some((c) => c.q.includes("\n"));
    expect(batched, "không gộp đoạn khi gọi API");
    expect(!apiCalls.some((c) => c.q.includes("secret")), "đọc cả ô mật khẩu!");
    await sw.evaluate(async (id) => chrome.tabs.sendMessage(id, { type: "toggle-page" }), tabId);
    await page.waitForFunction(() => !document.querySelector("cca-tr"));
  });
  await page.screenshot({ path: join(here, "screenshots/extension-page.png") });

  await step("Không chạy trên website không được khai báo", async () => {
    const other = await ctx.newPage();
    await other.goto(`https://127.0.0.1:${port}/x.html`);
    await other.waitForTimeout(1500);
    expect(!(await other.evaluate(() => !!document.querySelector("cca-ui"))), "content script chạy trên site lạ");
    await other.close();
  });
} finally {
  await ctx.close();
  server.close();
}
console.log(failures ? `\n${failures} bước thất bại` : "\nTất cả bước Extension đạt");
process.exit(failures ? 1 : 0);
