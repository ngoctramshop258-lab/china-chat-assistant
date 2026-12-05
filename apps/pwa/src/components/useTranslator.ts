import type { LangCode, Tone, TranslateResult, TranslationMode } from "@cca/shared-types";
import { useCallback, useRef, useState } from "react";
import { useApp } from "../lib/context";
import { errorMessage } from "../lib/util";

export function useTranslator() {
  const { svc, settings } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const translate = useCallback(
    async (text: string, target: LangCode, opts: { source?: LangCode | "auto"; mode?: TranslationMode; tone?: Tone; context?: string[] } = {}) => {
      abort.current?.abort();
      const ac = new AbortController();
      abort.current = ac;
      setBusy(true);
      setError(null);
      try {
        const r: TranslateResult = await svc.engine.translate({
          text,
          target,
          source: opts.source ?? "auto",
          mode: opts.mode ?? settings.mode,
          tone: opts.tone,
          context: opts.context,
          signal: ac.signal,
        });
        return r;
      } catch (e) {
        if (!ac.signal.aborted) setError(errorMessage(e));
        return null;
      } finally {
        if (abort.current === ac) setBusy(false);
      }
    },
    [svc, settings.mode],
  );

  return { translate, busy, error, setError };
}
