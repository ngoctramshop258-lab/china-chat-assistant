import { ChromeBuiltinProvider } from "@cca/translation-engine";
import { useEffect, useState } from "react";
import { useApp } from "../lib/context";

/**
 * Cảnh báo rõ ràng khi chưa có dịch vụ dịch câu tự do sẵn sàng (chỉ còn mẫu câu offline).
 * Chrome on-device chỉ được tính là sẵn sàng khi mô hình đã tải xong.
 */
export function ProviderNotice() {
  const { svc, settings, updateSettings, revision } = useApp();
  const [ready, setReady] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const others = svc.engine.providers.filter((p) => p.id !== "phrasebook" && p.id !== "chrome-builtin");
      let ok = others.length > 0;
      if (!ok && settings.chromeBuiltin.enabled && svc.engine.getProvider("chrome-builtin")) {
        ok = (await ChromeBuiltinProvider.availability("zh", "vi")) === "available";
      }
      if (alive) setReady(ok);
    })();
    return () => {
      alive = false;
    };
  }, [svc, settings, revision]);

  if (ready !== false) return null;
  return (
    <div className="notice warn">
      <strong>Chưa có dịch vụ dịch câu tự do.</strong> Hiện chỉ dịch được các mẫu câu có sẵn (Smart Seller, câu đã lưu).
      <div className="row wrap gap">
        <button className="btn primary sm" onClick={() => updateSettings({ allowExternal: true, mymemory: { ...settings.mymemory, enabled: true } })}>
          Bật MyMemory miễn phí
        </button>
        <a className="btn ghost sm" href="#settings">
          Xem các lựa chọn khác
        </a>
      </div>
      <small>
        Bật MyMemory nghĩa là văn bản bạn dịch được gửi tới máy chủ MyMemory (Translated.net, Ý). Hạn mức miễn phí khoảng 5.000 ký tự/ngày (50.000
        nếu nhập email trong Cài đặt). Lịch sử chat không bị gửi đi.
        {svc.engine.getProvider("chrome-builtin") && " Trên Chrome máy tính, bộ dịch trên máy sẽ dùng được sau khi Chrome tải xong mô hình."}
      </small>
    </div>
  );
}
