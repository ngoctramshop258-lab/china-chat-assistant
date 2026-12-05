import {
  SCENARIOS,
  SCENARIO_GROUPS,
  TONE_LABELS,
  buildSellerAssistMessages,
  composeMessage,
  parseAssistOutput,
  suggestScenarios,
  type AssistOutput,
} from "@cca/ai-assistant";
import type { Tone } from "@cca/shared-types";
import { useMemo, useState } from "react";
import { CopyButton, SpeakButton } from "../components/ResultCard";
import { useApp } from "../lib/context";
import { errorMessage } from "../lib/util";

export function SmartSeller() {
  const { svc, settings } = useApp();
  const [scenarioId, setScenarioId] = useState(SCENARIOS[0]!.id);
  const [tone, setTone] = useState<Tone>("polite");
  const [values, setValues] = useState<Record<string, string>>({});
  const [intent, setIntent] = useState("");
  const [ai, setAi] = useState<AssistOutput | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiErr, setAiErr] = useState("");

  const scenario = SCENARIOS.find((s) => s.id === scenarioId)!;
  const composed = useMemo(() => composeMessage(scenarioId, tone, values), [scenarioId, tone, values]);
  const toneAvailable = Object.keys(scenario.templates) as Tone[];

  const pickFromIntent = () => {
    const s = suggestScenarios(intent, 1)[0];
    if (s) {
      setScenarioId(s.scenarioId);
      setValues(s.values);
    }
  };

  const askAi = async () => {
    if (!svc.ai) return;
    setAiBusy(true);
    setAiErr("");
    setAi(null);
    try {
      const glossary = svc.dictionary.findInText(intent).map((m) => ({ zh: m.term.zh, vi: m.term.vi }));
      const raw = await svc.ai.chat(buildSellerAssistMessages({ intentVi: intent, tone, glossary }), undefined, 0.4);
      setAi(parseAssistOutput(raw));
    } catch (e) {
      setAiErr(errorMessage(e));
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="stack">
      <p className="muted">
        Chọn tình huống, điền thông tin – ứng dụng soạn sẵn câu tiếng Trung tự nhiên để bạn sao chép và gửi cho shop. Ứng dụng không bao
        giờ tự gửi tin nhắn.
      </p>

      <section className="card">
        <h2>Bạn muốn nói gì?</h2>
        <textarea className="short" value={intent} onChange={(e) => setIntent(e.target.value)} placeholder="VD: Shop có loại 220V không?" />
        <div className="row gap wrap">
          <button className="btn" disabled={!intent.trim()} onClick={pickFromIntent}>
            Tìm mẫu câu phù hợp (offline)
          </button>
          {svc.ai ? (
            <button className="btn primary" disabled={!intent.trim() || aiBusy} onClick={askAi}>
              {aiBusy ? "AI đang soạn…" : "✨ Nhờ AI soạn câu"}
            </button>
          ) : (
            <small className="muted">Bật AI trong Cài đặt để soạn câu tự do theo ngữ cảnh.</small>
          )}
        </div>
        {aiErr && <div className="notice error">{aiErr}</div>}
        {ai && (
          <div className="draft">
            <p lang="zh-CN" className="zh big">
              {ai.zh}
            </p>
            <p className="muted">{ai.vi}</p>
            <div className="row gap wrap">
              <CopyButton text={ai.zh} label="Sao chép tiếng Trung" big />
              <SpeakButton text={ai.zh} lang="zh" />
            </div>
            {ai.followUps.length > 0 && <FollowUps items={ai.followUps} />}
            <small className="muted">Bản nháp do AI ({settings.ai.model}) soạn – hãy đọc bản dịch ngược trước khi gửi.</small>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Tình huống</h2>
        {(Object.keys(SCENARIO_GROUPS) as (keyof typeof SCENARIO_GROUPS)[]).map((g) => (
          <div key={g} className="chips">
            <small className="muted group-label">{SCENARIO_GROUPS[g]}</small>
            {SCENARIOS.filter((s) => s.group === g).map((s) => (
              <button
                key={s.id}
                className={`chip ${s.id === scenarioId ? "on" : ""}`}
                onClick={() => {
                  setScenarioId(s.id);
                  setValues({});
                }}
              >
                {s.title}
              </button>
            ))}
          </div>
        ))}

        <div className="chips">
          <small className="muted group-label">Văn phong</small>
          {(Object.keys(TONE_LABELS) as Tone[]).map((t) => (
            <button key={t} className={`chip ${t === tone ? "on" : ""}`} onClick={() => setTone(t)} disabled={!toneAvailable.includes(t)}>
              {TONE_LABELS[t]}
            </button>
          ))}
        </div>

        {scenario.fields.length > 0 && (
          <div className="fields">
            {scenario.fields.map((f) => (
              <label key={f.key}>
                {f.label}
                {!f.optional && !f.default && " *"}
                <input
                  value={values[f.key] ?? ""}
                  placeholder={f.placeholder ?? f.default}
                  onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
                />
              </label>
            ))}
          </div>
        )}

        <div className="draft">
          {composed.missing.length > 0 ? (
            <div className="notice warn">Hãy điền: {composed.missing.map((k) => scenario.fields.find((f) => f.key === k)?.label).join(", ")}</div>
          ) : (
            <>
              <p lang="zh-CN" className="zh big">
                {composed.zh}
              </p>
              <p className="muted">🇻🇳 {composed.vi}</p>
              <div className="row gap wrap">
                <CopyButton text={composed.zh} label="Sao chép tiếng Trung" big />
                <SpeakButton text={composed.zh} lang="zh" />
              </div>
            </>
          )}
          {composed.usedTone !== tone && <small className="muted">Tình huống này chưa có văn phong “{TONE_LABELS[tone]}”, đang dùng “Lịch sự”.</small>}
        </div>
        {composed.followUps.length > 0 && <FollowUps items={composed.followUps} />}
      </section>
    </div>
  );
}

function FollowUps({ items }: { items: { zh: string; vi: string }[] }) {
  return (
    <div className="followups">
      <h3>Nên hỏi thêm</h3>
      {items.map((f, i) => (
        <div key={i} className="followup">
          <div>
            <p lang="zh-CN" className="zh">
              {f.zh}
            </p>
            <small className="muted">{f.vi}</small>
          </div>
          <CopyButton text={f.zh} label="Chép" />
        </div>
      ))}
    </div>
  );
}
