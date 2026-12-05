// Kiểm thử giao diện PWA bằng trình duyệt thật (Chrome headless qua Playwright).
// Chạy: pnpm build:pwa && node tests/e2e/pwa.e2e.mjs
// Biến môi trường PLAYWRIGHT_MODULE: đường dẫn tới gói playwright nếu không cài cục bộ.
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const shots = join(here, "screenshots");
mkdirSync(shots, { recursive: true });

const PORT = 4179;
const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], { cwd: join(root, "apps/pwa"), stdio: "ignore" });
const BASE = `http://localhost:${PORT}/`;
for (let i = 0; ; i++) {
  try {
    if ((await fetch(BASE)).ok) break;
  } catch {}
  if (i > 60) throw new Error("vite preview không khởi động");
  await new Promise((r) => setTimeout(r, 500));
}

let failures = 0;
const results = [];
let currentPage = null;
async function step(name, fn) {
  try {
    await fn();
    results.push(`✅ ${name}`);
    console.log(`✅ ${name}`);
  } catch (e) {
    failures++;
    results.push(`❌ ${name}: ${e.message.split("\n")[0]}`);
    console.log(`❌ ${name}: ${e.message.split("\n")[0]}`);
    await currentPage?.screenshot({ path: join(shots, `fail-${failures}.png`), fullPage: true }).catch(() => {});
  }
}
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome", headless: true });

// Giả lập MyMemory: không gọi mạng thật trong kiểm thử, kiểm tra đúng tham số gửi đi.
const FAKE = {
  "zh-CN|vi": { "这款产品有现货，今天下单明天可以发货。": "Sản phẩm này có sẵn hàng, đặt hôm nay ngày mai có thể giao." },
  "vi|zh-CN": { "Hàng có bảo hành không?": "产品有保修吗？" },
};
const mymemoryCalls = [];
async function mockNetwork(ctx) {
  await ctx.route("https://api.mymemory.translated.net/**", (route) => {
    const u = new URL(route.request().url());
    const q = u.searchParams.get("q");
    const lp = u.searchParams.get("langpair");
    mymemoryCalls.push({ q, lp });
    const t = FAKE[lp]?.[q] ?? `[${lp}] ${q}`;
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ responseStatus: 200, responseData: { translatedText: t } }) });
  });
}

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, permissions: ["clipboard-read", "clipboard-write"] });
  await mockNetwork(ctx);
  const page = await ctx.newPage();
  currentPage = page;
  const consoleErrors = [];
  page.on("pageerror", (e) => consoleErrors.push(e.message));
  page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));

  await page.goto(BASE + "#quick");
  await page.waitForSelector("text=Tiếng Việt");

  await step("Lần đầu: báo chưa có dịch vụ dịch tự do, mẫu câu vẫn dịch offline", async () => {
    expect(await page.isVisible("text=Chưa có dịch vụ dịch câu tự do"), "thiếu cảnh báo");
    await page.fill("textarea[lang=vi]", "Tôi muốn mua 50 chiếc, nếu mua số lượng này bạn có thể giảm giá thêm không?");
    await page.click("text=Dịch sang tiếng Trung →");
    await page.waitForFunction(() => document.querySelector("textarea[lang='zh-CN']").value.length > 0);
    const zh = await page.inputValue("textarea[lang='zh-CN']");
    expect(zh === "我想买50个，如果购买这个数量，您可以再给我优惠一些吗？", "sai: " + zh);
    expect(await page.isVisible("text=Mẫu câu offline"), "thiếu nhãn provider");
    expect(mymemoryCalls.length === 0, "không được gọi mạng");
  });

  await step("Câu tự do khi chưa bật dịch vụ: báo lỗi rõ ràng", async () => {
    await page.fill("textarea[lang=vi]", "Hàng có bảo hành không?");
    await page.click("text=Dịch sang tiếng Trung →");
    await page.waitForSelector(".notice.error");
  });

  await step("Bật MyMemory sau khi đồng ý → dịch Việt → Trung", async () => {
    await page.click("text=Bật MyMemory miễn phí");
    await page.waitForSelector("text=Chưa có dịch vụ dịch câu tự do", { state: "detached" });
    await page.click("text=Dịch sang tiếng Trung →");
    await page.waitForFunction(() => document.querySelector("textarea[lang='zh-CN']").value === "产品有保修吗？");
    expect(mymemoryCalls.at(-1).lp === "vi|zh-CN", "langpair sai");
  });

  await step("Dịch Trung → Việt + nút sao chép", async () => {
    await page.fill("textarea[lang='zh-CN']", "这款产品有现货，今天下单明天可以发货。");
    await page.click("text=← Dịch sang tiếng Việt");
    await page.waitForFunction(() => document.querySelector("textarea[lang=vi]").value.startsWith("Sản phẩm này"));
    await page.click("text=Sao chép tiếng Trung");
    await page.waitForSelector("text=Đã sao chép");
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    expect(clip === "这款产品有现货，今天下单明天可以发货。", "clipboard: " + clip);
  });

  await step("Cache: dịch lại câu cũ không gọi mạng", async () => {
    const before = mymemoryCalls.length;
    await page.click("text=← Dịch sang tiếng Việt");
    await page.waitForSelector("text=cache");
    expect(mymemoryCalls.length === before, "đã gọi lại mạng");
  });

  await step("Giải thích thuật ngữ", async () => {
    await page.click("text=Giải thích thuật ngữ");
    await page.waitForSelector(".terms li");
    expect(await page.isVisible(".terms >> text=现货"), "thiếu 现货");
  });
  await page.screenshot({ path: join(shots, "desktop-quick.png"), fullPage: true });

  await step("Smart Seller: hỏi điện áp 220V", async () => {
    await page.goto(BASE + "#seller");
    await page.click("button.chip:has-text('Hỏi điện áp')");
    await page.waitForSelector("text=请问这款产品有220V电压的版本吗？支持50Hz频率吗？适合越南使用吗？");
    expect(await page.isVisible("text=Nên hỏi thêm"), "thiếu câu hỏi bổ sung");
    await page.click("button.chip:has-text('Mặc cả giá')");
    await page.click("button.chip:has-text('Mặc cả mạnh')");
    await page.fill("input[placeholder='VD: 50']", "50");
    await page.fill("input[placeholder='VD: 35']", "32");
    await page.waitForSelector("text=我要50个，32元一个的话我马上下单");
  });
  await page.screenshot({ path: join(shots, "desktop-seller.png"), fullPage: true });

  let convId = "";
  await step("Dịch hội thoại: tạo hội thoại, thêm tin shop và tin của tôi, lưu lịch sử", async () => {
    await page.goto(BASE + "#chat");
    await page.fill("input[placeholder^='VD: 深圳']", "深圳测试电子");
    await page.fill("input[placeholder='VD: Camera IP 4MP']", "Camera IP");
    await page.click("text=Bắt đầu");
    await page.fill(".composer textarea", "这款产品有现货，今天下单明天可以发货。");
    await page.click("text=📥 Shop gửi");
    await page.waitForSelector(".bubble.seller >> text=Sản phẩm này");
    await page.fill(".composer textarea", "Hàng có bảo hành không?");
    await page.click("text=📤 Tôi gửi");
    await page.waitForSelector(".bubble.me >> text=产品有保修吗？");
    convId = await page.evaluate(async () => {
      const r = indexedDB.open("china-chat-assistant");
      return await new Promise((res) => {
        r.onsuccess = () => {
          const tx = r.result.transaction("conversations").objectStore("conversations").getAll();
          tx.onsuccess = () => res(tx.result[0]?.id + ":" + tx.result[0]?.messages.length);
        };
      });
    });
    expect(convId.endsWith(":2"), "chưa lưu 2 tin: " + convId);
  });
  await page.screenshot({ path: join(shots, "desktop-chat.png"), fullPage: true });

  await step("Lịch sử: tìm kiếm + xuất JSON + xuất CSV", async () => {
    await page.goto(BASE + "#history");
    await page.waitForSelector(".list-item >> text=深圳测试电子");
    await page.fill("input[placeholder^='Tìm trong lịch sử']", "保修");
    await page.waitForSelector(".list-item >> text=深圳测试电子");
    await page.fill("input[placeholder^='Tìm trong lịch sử']", "không-có-gì");
    await page.waitForSelector("text=Chưa có hội thoại nào");
    await page.fill("input[placeholder^='Tìm trong lịch sử']", "");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click("text=⬇ Sao lưu JSON")]);
    const json = JSON.parse(readFileSync(await dl.path(), "utf8"));
    expect(json.app === "china-chat-assistant" && json.conversations.length === 1, "backup sai");
    const [dl2] = await Promise.all([page.waitForEvent("download"), page.click("text=⬇ Xuất Excel (CSV)")]);
    expect(readFileSync(await dl2.path(), "utf8").includes("产品有保修吗？"), "CSV thiếu nội dung");
    globalThis.__backupPath = await dl.path();
  });

  await step("Khôi phục: nhập file sao lưu vào trình duyệt mới (thiết bị khác)", async () => {
    const ctx2 = await browser.newContext();
    const p2 = await ctx2.newPage();
    await p2.goto(BASE + "#history");
    await p2.waitForSelector("text=Chưa có hội thoại nào");
    await p2.setInputFiles("input[type=file][accept*='.json']", globalThis.__backupPath);
    await p2.waitForSelector("text=Đã nhập: 1 hội thoại mới");
    await p2.waitForSelector(".list-item >> text=深圳测试电子");
    await ctx2.close();
  });

  await step("Từ điển: tra không dấu, thêm từ mới", async () => {
    await page.goto(BASE + "#dict");
    await page.fill("input[placeholder^='Tra cứu']", "khoang cach tam xa");
    await page.waitForSelector(".term >> text=坑距");
    await page.click("text=+ Thêm từ");
    await page.fill(".card input[lang='zh-CN']", "防爆灯");
    await page.locator(".card .fields input").nth(1).fill("đèn chống cháy nổ");
    await page.click("text=Lưu (xác nhận)");
    await page.fill("input[placeholder^='Tra cứu']", "chong chay no");
    await page.waitForSelector(".term >> text=防爆灯");
  });

  await step("OCR ảnh tiếng Trung ngay trong trình duyệt (offline)", async () => {
    await page.goto(BASE + "#image");
    await page.setInputFiles("input[type=file]:not([capture])", join(root, "tests/fixtures/ocr-spec.png"));
    await page.waitForFunction(() => (document.querySelector("textarea[lang='zh-CN']")?.value ?? "").includes("220V"), null, { timeout: 90000 });
    const text = await page.inputValue("textarea[lang='zh-CN']");
    expect(text.includes("1500W") && text.includes("额定电压"), "OCR thiếu: " + text);
    await page.click("text=Dịch sang tiếng Việt");
    await page.waitForSelector("table.parallel td");
  });
  await page.screenshot({ path: join(shots, "desktop-ocr.png"), fullPage: true });

  await step("Chạy offline: tải lại khi mất mạng, mẫu câu + cache vẫn dịch được", async () => {
    await page.goto(BASE + "#quick");
    await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, { timeout: 15000 }).catch(() => page.reload());
    await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, { timeout: 15000 });
    await ctx.setOffline(true);
    await page.reload();
    await page.waitForSelector("text=Tiếng Việt");
    await page.fill("textarea[lang='zh-CN']", "这款产品有现货，今天下单明天可以发货。");
    await page.click("text=← Dịch sang tiếng Việt");
    await page.waitForFunction(() => document.querySelector("textarea[lang=vi]").value.startsWith("Sản phẩm này"));
    await page.fill("textarea[lang=vi]", "Cho tôi hỏi số lượng đặt tối thiểu là bao nhiêu ạ?");
    await page.click("text=Dịch sang tiếng Trung →");
    await page.waitForFunction(() => document.querySelector("textarea[lang='zh-CN']").value === "请问最低起订量是多少？");
    await ctx.setOffline(false);
  });

  await step("Dịch vụ lỗi: báo lỗi, không treo ứng dụng", async () => {
    await ctx.unroute("https://api.mymemory.translated.net/**");
    await ctx.route("https://api.mymemory.translated.net/**", (r) => r.fulfill({ status: 503, body: "down" }));
    await page.fill("textarea[lang=vi]", "Câu mới chưa có trong cache");
    await page.click("text=Dịch sang tiếng Trung →");
    await page.waitForSelector(".notice.error >> text=mymemory");
  });

  await step("Không có lỗi JavaScript", async () => {
    // Bỏ qua cảnh báo nội bộ của Tesseract và lỗi mạng giả lập có chủ đích.
    const real = consoleErrors.filter((e) => !/503|Failed to load resource|net::ERR|Parameter not found/.test(e));
    expect(real.length === 0, real.join(" | "));
  });
  await ctx.close();

  // Giao diện điện thoại (iPhone) + chế độ tối
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    colorScheme: "dark",
  });
  const mp = await mobile.newPage();
  await step("Giao diện điện thoại: bố cục dọc, thanh điều hướng dưới, chế độ tối", async () => {
    await mp.goto(BASE + "#quick");
    await mp.waitForSelector(".bottom-nav");
    expect(await mp.isVisible(".bottom-nav"), "thiếu bottom nav");
    expect(!(await mp.isVisible(".sidebar nav")) || (await mp.evaluate(() => getComputedStyle(document.querySelector(".sidebar")).transform !== "none")), "sidebar không ẩn");
    const [a, b] = await mp.$$eval(".split > .pane", (els) => els.map((e) => e.getBoundingClientRect().top));
    expect(b > a + 100, "hai khung chưa xếp dọc");
    expect((await mp.evaluate(() => document.documentElement.dataset.theme)) === "dark", "chưa theo chế độ tối");
    const overflow = await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(!overflow, "bị tràn ngang");
  });
  await mp.screenshot({ path: join(shots, "mobile-quick-dark.png") });
  await step("Nhận văn bản chia sẻ (Android Share Target)", async () => {
    await mp.goto(BASE + "?share_text=" + encodeURIComponent("请问最低起订量是多少？"));
    await mp.waitForFunction(() => document.querySelector("textarea[lang=vi]")?.value === "Cho tôi hỏi số lượng đặt tối thiểu là bao nhiêu ạ?");
  });
  await mp.goto(BASE + "#seller");
  await mp.screenshot({ path: join(shots, "mobile-seller-dark.png") });
  await mobile.close();
} finally {
  await browser.close();
  server.kill();
}

console.log(failures ? `\n${failures} bước thất bại` : "\nTất cả bước UI đạt");
process.exit(failures ? 1 : 0);
