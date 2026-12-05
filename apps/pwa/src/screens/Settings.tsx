import type { ProviderHealth } from "@cca/shared-types";
import { ChromeBuiltinProvider } from "@cca/translation-engine";
import { useEffect, useState } from "react";
import { useApp } from "../lib/context";
import type { AppSettings } from "../lib/settings";

const STATUS_VI: Record<string, string> = {
  ok: "✅ Hoạt động",
  unavailable: "⛔ Không dùng được",
  "quota-exceeded": "⚠ Hết hạn mức",
  error: "❌ Lỗi",
  disabled: "Tắt",
  unknown: "?",
};

export function SettingsScreen() {
  const { svc, settings: s, updateSettings, toast, revision } = useApp();
  const [health, setHealth] = useState<ProviderHealth[]>([]);
  const [checking, setChecking] = useState(false);
  const [usage, setUsage] = useState<Record<string, number>>({});
  const [aiKey, setAiKey] = useState("");
  const [libreKey, setLibreKey] = useState("");
  const [cacheCount, setCacheCount] = useState(0);

  useEffect(() => {
    (async () => {
      const u: Record<string, number> = {};
      for (const id of ["mymemory", "libretranslate", "ai", "chrome-builtin"]) u[id] = await svc.engine.usageToday(id);
      setUsage(u);
      setCacheCount(await svc.db.cacheCount());
      setAiKey((await svc.db.getSecret("ai.apiKey")) ? "••••••••" : "");
      setLibreKey((await svc.db.getSecret("libre.apiKey")) ? "••••••••" : "");
    })();
  }, [svc, revision]);

  const check = async () => {
    setChecking(true);
    setHealth(await svc.engine.healthCheckAll());
    setChecking(false);
  };
  const h = (id: string) => health.find((x) => x.id === id);
  const set = <K extends keyof AppSettings>(k: K, v: AppSettings[K]) => updateSettings({ [k]: v } as Partial<AppSettings>);

  return (
    <div className="stack settings">
      <section className="card">
        <h2>Giao diện & cách dịch</h2>
        <label>
          Giao diện
          <select value={s.theme} onChange={(e) => set("theme", e.target.value as AppSettings["theme"])}>
            <option value="system">Theo hệ thống</option>
            <option value="light">Sáng</option>
            <option value="dark">Tối</option>
          </select>
        </label>
        <label>
          Chế độ dịch mặc định
          <select value={s.mode} onChange={(e) => set("mode", e.target.value as AppSettings["mode"])}>
            <option value="fast">Dịch nhanh – ưu tiên tốc độ</option>
            <option value="standard">Dịch chuẩn – giữ đầy đủ ngữ cảnh</option>
            <option value="commercial">Dịch thương mại – văn phong giao dịch (tốt nhất khi bật AI)</option>
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={s.autoTranslate} onChange={(e) => set("autoTranslate", e.target.checked)} />
          Tự động dịch khi gõ (tắt = chỉ dịch khi bấm nút, tiết kiệm hạn mức)
        </label>
      </section>

      <section className="card">
        <h2>Quyền riêng tư</h2>
        <label className="check">
          <input type="checkbox" checked={s.allowExternal} onChange={(e) => set("allowExternal", e.target.checked)} />
          Cho phép gửi văn bản cần dịch tới dịch vụ bên ngoài (MyMemory, LibreTranslate/AI trên máy chủ khác)
        </label>
        <label className="check">
          <input type="checkbox" checked={s.allowExternalContext} onChange={(e) => set("allowExternalContext", e.target.checked)} />
          Cho phép gửi kèm vài tin nhắn trước làm ngữ cảnh (dịch chính xác hơn, nhưng lộ nhiều nội dung hơn)
        </label>
        <small className="muted">Lịch sử, từ điển, mẫu câu luôn lưu trên thiết bị này. Ứng dụng không đọc mật khẩu, cookie hay thông tin thanh toán.</small>
      </section>

      <section className="card">
        <div className="row between wrap">
          <h2>Dịch vụ dịch</h2>
          <button className="btn sm" onClick={check} disabled={checking}>
            {checking ? "Đang kiểm tra…" : "Kiểm tra trạng thái"}
          </button>
        </div>
        <p className="muted">Thứ tự thử: Mẫu câu offline → AI (nếu bật) → Chrome trên máy → LibreTranslate → MyMemory. Lỗi hoặc hết hạn mức sẽ tự chuyển sang dịch vụ kế tiếp.</p>

        <div className="provider">
          <h3>Mẫu câu offline</h3>
          <small>Luôn bật. Dịch chính xác các câu mẫu Smart Seller và câu bạn đã lưu. {h("phrasebook")?.message}</small>
        </div>

        <div className="provider">
          <h3>Chrome dịch trên máy {ChromeBuiltinProvider.isPresent() ? "" : "(không có trên trình duyệt này)"}</h3>
          <label className="check">
            <input type="checkbox" disabled={!ChromeBuiltinProvider.isPresent()} checked={s.chromeBuiltin.enabled} onChange={(e) => set("chromeBuiltin", { enabled: e.target.checked })} />
            Bật – miễn phí, không gửi dữ liệu ra ngoài. Cần Chrome 138+ trên máy tính.
          </label>
          <Status h={h("chrome-builtin")} used={usage["chrome-builtin"]} />
        </div>

        <div className="provider">
          <h3>MyMemory (miễn phí có hạn mức)</h3>
          <label className="check">
            <input type="checkbox" checked={s.mymemory.enabled} onChange={(e) => set("mymemory", { ...s.mymemory, enabled: e.target.checked })} />
            Bật – gửi văn bản tới api.mymemory.translated.net
          </label>
          <label>
            Email (tùy chọn, tăng hạn mức lên ~50.000 ký tự/ngày)
            <input type="email" value={s.mymemory.email} onChange={(e) => set("mymemory", { ...s.mymemory, email: e.target.value })} placeholder="ban@example.com" />
          </label>
          <label>
            Giới hạn số lần gọi/ngày (0 = không giới hạn)
            <input type="number" min={0} value={s.mymemory.dailyLimit} onChange={(e) => set("mymemory", { ...s.mymemory, dailyLimit: Number(e.target.value) })} />
          </label>
          <Status h={h("mymemory")} used={usage.mymemory} />
        </div>

        <div className="provider">
          <h3>LibreTranslate (tự cài, chạy offline)</h3>
          <label className="check">
            <input type="checkbox" checked={s.libre.enabled} onChange={(e) => set("libre", { ...s.libre, enabled: e.target.checked })} />
            Bật
          </label>
          <label>
            Địa chỉ máy chủ
            <input value={s.libre.url} onChange={(e) => set("libre", { ...s.libre, url: e.target.value })} />
          </label>
          <label>
            API key (nếu máy chủ yêu cầu)
            <input
              type="password"
              value={libreKey}
              onFocus={() => libreKey.startsWith("•") && setLibreKey("")}
              onChange={(e) => setLibreKey(e.target.value)}
              onBlur={async () => {
                if (libreKey.startsWith("•")) return;
                await svc.db.setSecret("libre.apiKey", libreKey);
                await updateSettings({});
                toast("Đã lưu API key (mã hóa)");
              }}
            />
          </label>
          <small className="muted">Xem hướng dẫn cài đặt trong docs/API_CONFIG.md.</small>
          <Status h={h("libretranslate")} used={usage.libretranslate} />
        </div>
      </section>

      <section className="card">
        <h2>AI Assistant (tùy chọn)</h2>
        <label className="check">
          <input type="checkbox" checked={s.ai.enabled} onChange={(e) => set("ai", { ...s.ai, enabled: e.target.checked })} />
          Bật AI. Tắt = AI hoàn toàn không được gọi.
        </label>
        <label>
          Địa chỉ API (chuẩn OpenAI)
          <input value={s.ai.baseUrl} onChange={(e) => set("ai", { ...s.ai, baseUrl: e.target.value })} />
        </label>
        <label>
          Model
          <input value={s.ai.model} onChange={(e) => set("ai", { ...s.ai, model: e.target.value })} />
        </label>
        <label>
          API key (để trống nếu dùng Ollama trên máy)
          <input
            type="password"
            value={aiKey}
            onFocus={() => aiKey.startsWith("•") && setAiKey("")}
            onChange={(e) => setAiKey(e.target.value)}
            onBlur={async () => {
              if (aiKey.startsWith("•")) return;
              await svc.db.setSecret("ai.apiKey", aiKey);
              await updateSettings({});
              toast("Đã lưu API key (mã hóa trên thiết bị)");
            }}
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={s.ai.useForTranslation} onChange={(e) => set("ai", { ...s.ai, useForTranslation: e.target.checked })} />
          Dùng AI để dịch (văn phong thương mại tự nhiên nhất). Bỏ chọn = chỉ dùng cho Smart Seller.
        </label>
        <label>
          Giới hạn số lần gọi AI/ngày
          <input type="number" min={0} value={s.ai.dailyLimit} onChange={(e) => set("ai", { ...s.ai, dailyLimit: Number(e.target.value) })} />
        </label>
        <small className="muted">
          Miễn phí: cài Ollama trên máy tính và chạy model như qwen2.5:7b. Dịch vụ AI trên mạng có thể tính phí theo tài khoản của bạn – ứng dụng
          không tự chọn dịch vụ trả phí.
        </small>
        <Status h={h("ai")} used={usage.ai} />
      </section>

      <section className="card">
        <h2>Dữ liệu</h2>
        <p className="muted">Cache dịch: {cacheCount} câu (giúp dịch lại câu cũ không tốn hạn mức, dùng được offline).</p>
        <div className="row gap wrap">
          <button
            className="btn"
            onClick={async () => {
              await svc.engine.cache.clear();
              setCacheCount(0);
              toast("Đã xóa cache");
            }}
          >
            Xóa cache dịch
          </button>
          <button
            className="btn danger"
            onClick={async () => {
              if (!confirm("Xóa TOÀN BỘ lịch sử hội thoại trên thiết bị này? Không thể hoàn tác. Hãy sao lưu trước nếu cần.")) return;
              await svc.db.wipeHistory();
              toast("Đã xóa lịch sử");
            }}
          >
            Xóa toàn bộ lịch sử
          </button>
          <button
            className="btn danger"
            onClick={async () => {
              if (!confirm("Xóa TẤT CẢ dữ liệu (lịch sử, từ điển riêng, mẫu câu, cài đặt, API key)? Không thể hoàn tác.")) return;
              await svc.db.wipeAll();
              location.reload();
            }}
          >
            Xóa tất cả dữ liệu
          </button>
        </div>
      </section>
      <p className="muted center">China Chat Assistant {__APP_VERSION__} · dữ liệu lưu cục bộ</p>
    </div>
  );
}

function Status({ h, used }: { h?: ProviderHealth; used?: number }) {
  return (
    <small className="status">
      {h ? `${STATUS_VI[h.status] ?? h.status}${h.message ? ` – ${h.message}` : ""}` : ""}
      {used ? ` · Hôm nay đã gọi ${used} lần` : ""}
    </small>
  );
}
