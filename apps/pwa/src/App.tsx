import { useEffect, useState } from "react";
import { useApp } from "./lib/context";
import { ConversationScreen } from "./screens/Conversation";
import { DictionaryScreen } from "./screens/Dictionary";
import { HistoryScreen } from "./screens/History";
import { ImageScreen } from "./screens/ImageTranslate";
import { Overview } from "./screens/Overview";
import { QuickTranslate } from "./screens/QuickTranslate";
import { SettingsScreen } from "./screens/Settings";
import { SmartSeller } from "./screens/SmartSeller";
import { WebsiteScreen } from "./screens/Website";
import { UpdatePrompt } from "./components/UpdatePrompt";

export type Route = "overview" | "quick" | "chat" | "web" | "image" | "seller" | "dict" | "history" | "settings";

const NAV: { id: Route; label: string; icon: string }[] = [
  { id: "overview", label: "Tổng quan", icon: "🏠" },
  { id: "quick", label: "Dịch nhanh", icon: "⇄" },
  { id: "chat", label: "Dịch hội thoại", icon: "💬" },
  { id: "web", label: "Dịch website", icon: "🌐" },
  { id: "image", label: "Dịch hình ảnh", icon: "🖼" },
  { id: "seller", label: "Smart Seller", icon: "🤝" },
  { id: "dict", label: "Từ điển", icon: "📖" },
  { id: "history", label: "Lịch sử", icon: "🕘" },
  { id: "settings", label: "Cài đặt", icon: "⚙" },
];
// Thanh điều hướng dưới trên điện thoại: 5 mục chính.
const MOBILE_NAV: Route[] = ["quick", "chat", "seller", "history", "settings"];

const MINI = new URLSearchParams(location.search).get("mini") === "1";

function readRoute(): Route {
  const h = location.hash.replace(/^#\/?/, "").split("?")[0] as Route;
  return NAV.some((n) => n.id === h) ? h : "quick";
}

/** Văn bản được chia sẻ từ ứng dụng khác (Android Share Target) hoặc ?text= */
function readShared(): string {
  const p = new URLSearchParams(location.search);
  const parts = [p.get("share_title"), p.get("share_text"), p.get("text")].filter(Boolean) as string[];
  if (parts.length) history.replaceState(null, "", location.pathname + "#quick");
  return parts.join("\n");
}

export function App() {
  const { settings } = useApp();
  const [route, setRoute] = useState<Route>(readRoute);
  const [shared] = useState(readShared);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const on = () => setRoute(readRoute());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const dark = settings.theme === "dark" || (settings.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    root.dataset.theme = dark ? "dark" : "light";
  }, [settings.theme]);

  // Cửa sổ dịch nhanh của bản desktop (?mini=1): chỉ hiện màn hình Dịch nhanh, gọn nhẹ.
  if (MINI) {
    return (
      <div className="app mini">
        <main>
          <div className="content">
            <QuickTranslate initialText={shared} />
          </div>
        </main>
      </div>
    );
  }

  const go = (r: Route) => {
    location.hash = r;
    setMenuOpen(false);
  };

  return (
    <div className="app">
      <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
        <div className="brand">
          <img src="icons/icon-192.png" alt="" width={36} height={36} />
          <div>
            <strong>China Chat</strong>
            <small>Assistant</small>
          </div>
        </div>
        <nav>
          {NAV.map((n) => (
            <button key={n.id} className={route === n.id ? "active" : ""} onClick={() => go(n.id)}>
              <span className="ico">{n.icon}</span>
              {n.label}
            </button>
          ))}
        </nav>
      </aside>
      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} />}
      <main>
        <header className="topbar">
          <button className="icon-btn menu-btn" aria-label="Menu" onClick={() => setMenuOpen(true)}>
            ☰
          </button>
          <h1>{NAV.find((n) => n.id === route)?.label}</h1>
        </header>
        <div className="content">
          {route === "overview" && <Overview go={go} />}
          {route === "quick" && <QuickTranslate initialText={shared} />}
          {route === "chat" && <ConversationScreen />}
          {route === "web" && <WebsiteScreen go={go} />}
          {route === "image" && <ImageScreen />}
          {route === "seller" && <SmartSeller />}
          {route === "dict" && <DictionaryScreen />}
          {route === "history" && <HistoryScreen go={go} />}
          {route === "settings" && <SettingsScreen />}
        </div>
      </main>
      <nav className="bottom-nav">
        {MOBILE_NAV.map((id) => {
          const n = NAV.find((x) => x.id === id)!;
          return (
            <button key={id} className={route === id ? "active" : ""} onClick={() => go(id)}>
              <span className="ico">{n.icon}</span>
              <span>{n.label.replace("Dịch hội thoại", "Hội thoại")}</span>
            </button>
          );
        })}
      </nav>
      <UpdatePrompt />
    </div>
  );
}
