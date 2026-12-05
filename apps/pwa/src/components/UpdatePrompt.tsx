import { useEffect, useState } from "react";

/** Đăng ký service worker; khi có bản mới thì hỏi người dùng trước khi cập nhật. */
export function UpdatePrompt() {
  const [update, setUpdate] = useState<null | (() => Promise<void>)>(null);
  useEffect(() => {
    if (!("serviceWorker" in navigator) || import.meta.env.DEV) return;
    import("virtual:pwa-register").then(({ registerSW }) => {
      const updateSW = registerSW({
        onNeedRefresh() {
          setUpdate(() => () => updateSW(true));
        },
      });
    });
  }, []);
  if (!update) return null;
  return (
    <div className="update-bar">
      Có phiên bản mới.
      <button className="btn primary sm" onClick={() => update()}>
        Cập nhật
      </button>
      <button className="btn ghost sm" onClick={() => setUpdate(null)}>
        Để sau
      </button>
    </div>
  );
}
