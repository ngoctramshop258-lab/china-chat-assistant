import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { configureEngine, type Services } from "./services";
import type { AppSettings } from "./settings";

interface Ctx {
  svc: Services;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  toast: (msg: string) => void;
  /** Tăng mỗi khi cấu hình dịch vụ đổi, để màn hình tải lại trạng thái. */
  revision: number;
  bump: () => void;
}

const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ svc, initial, children }: { svc: Services; initial: AppSettings; children: ReactNode }) {
  const [settings, setSettings] = useState(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  const toast = useCallback((m: string) => {
    setMsg(m);
    window.setTimeout(() => setMsg((cur) => (cur === m ? null : cur)), 2500);
  }, []);

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      const next = { ...settings, ...patch };
      setSettings(next);
      await svc.db.setSetting("app", next);
      await configureEngine(svc, next);
      setRevision((r) => r + 1);
    },
    [settings, svc],
  );

  const bump = useCallback(() => setRevision((r) => r + 1), []);

  return (
    <AppCtx.Provider value={{ svc, settings, updateSettings, toast, revision, bump }}>
      {children}
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </AppCtx.Provider>
  );
}

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp ngoài AppProvider");
  return c;
}
