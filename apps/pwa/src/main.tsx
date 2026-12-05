import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { AppProvider } from "./lib/context";
import { initDesktopBridge } from "./lib/desktop";
import { createServices } from "./lib/services";
import "./styles.css";

const root = createRoot(document.getElementById("root")!);

createServices()
  .then(({ svc, settings }) => {
    void initDesktopBridge();
    root.render(
      <StrictMode>
        <AppProvider svc={svc} initial={settings}>
          <App />
        </AppProvider>
      </StrictMode>,
    );
  })
  .catch((e) => {
    root.render(
      <div className="fatal">
        <h1>Không mở được dữ liệu</h1>
        <p>{String(e?.message ?? e)}</p>
        <p>Trình duyệt có thể đang ở chế độ ẩn danh hoặc chặn lưu trữ. Hãy mở bằng cửa sổ thường.</p>
      </div>,
    );
  });
