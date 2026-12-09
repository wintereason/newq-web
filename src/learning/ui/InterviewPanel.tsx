import { useEffect, useRef, useState } from "react";
import { desktop, type EnvStatus } from "../../desktop";
import type { Prefs } from "../../state/settings";
import { allLessons, LANGUAGES } from "../content";
import { interviewAvailable, levelStatus } from "../progress";
import type { LearningState } from "../state";
import { type InterviewSessionV1, interviewBus } from "../interview/contract";
import { abandonSession, addAiTurn, addEvent, addUserTurn, completeSession, historyFor, openSession, saveSession, startInterview } from "../interview/engine";
import { SCENARIOS, scenarioById, type Scenario } from "../interview/scenarios";
import { interviewReport } from "../interview/report";
import { normalizeAnswer } from "../text";
import { useSpeechInput } from "./speechInput";
import type { useTeacher } from "./teacher";

type Teacher = ReturnType<typeof useTeacher>;
type Update = (fn: (s: LearningState) => LearningState) => LearningState | null;

/** vocabulary from the course (verified content) that appears in a line: its pronunciation guide, never AI-made */
function guidesIn(text: string, lang: string): { text: string; roman?: string; guide: string; meaning: string }[] {
  const n = normalizeAnswer(text);
  return allLessons().filter((l) => l.lang === lang && l.kind === "vocab").flatMap((l) => l.vocab ?? []).filter((v) => normalizeAnswer(v.text).length > 1 && n.includes(normalizeAnswer(v.text))).slice(0, 6);
}

/**
 * The final stage of a level: a spoken or typed conversation in the target language, with NewQ's AI playing the other role. This
 * panel runs the interview and shows a local report from its saved session.
 */
export function InterviewPanel({ state, update, teacher, prefs, profileId }: { state: LearningState; update: Update; teacher: Teacher; prefs: Prefs; profileId: string | null }) {
  const { lang, level } = state.settings;
  const info = LANGUAGES[lang];
  const avail = interviewAvailable(state, lang, level);
  const st = levelStatus(state, lang, level);
  const [env, setEnv] = useState<EnvStatus | null>(null);
  useEffect(() => { void desktop?.envStatus().then(setEnv).catch(() => setEnv(null)); }, []);
  const open = openSession(state);
  const [sid, setSid] = useState<string | null>(null);
  const session = sid ? state.sessions[sid] ?? null : null;
  const [scenarioId, setScenarioId] = useState<string>("restaurant");
  const [roleId, setRoleId] = useState<string>("");
  const [custom, setCustom] = useState({ setting: "", userRole: "", aiRole: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const [showEn, setShowEn] = useState(true);
  const [recognized, setRecognized] = useState<{ text: string; engine: Prefs["speechEngine"] } | null>(null);
  const [retryAi, setRetryAi] = useState(false);
  const speech = useSpeechInput(lang, prefs);
  const scenario: Scenario | undefined = scenarioById(scenarioId);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { endRef.current?.scrollIntoView?.({ block: "nearest" }); }, [session?.turns.length]);
  useEffect(() => { if (scenario && !scenario.roles.some((r) => r.id === roleId)) setRoleId(scenario.roles[0].id); }, [scenarioId]); // eslint-disable-line react-hooks/exhaustive-deps
  const aiRequest = useRef<symbol | null>(null);
  useEffect(() => () => { aiRequest.current = null; teacher.stop(); }, [teacher.stop]);

  /** ask the AI for the next line of the conversation (the opening line when nobody has spoken yet) */
  const askAi = async (x: InterviewSessionV1, retry = false) => {
    if (aiRequest.current) return;
    let current = x;
    if (retry) update((s) => { current = addEvent(s.sessions[x.sessionId] ?? x, "retry", Date.now()); return saveSession(s, current); });
    setBusy(true); setErr(null); setRetryAi(false);
    if (!desktop) { setErr("The interview needs the NewQ desktop app."); setBusy(false); return; }
    teacher.react("thinking", 20000);
    const token = Symbol();
    aiRequest.current = token;
    const res = await desktop.languageConverse({
      language: current.language.code, level: current.course.level,
      scenario: { title: current.scenario.title, setting: current.scenario.setting, userRole: current.scenario.userRole, aiRole: current.scenario.aiRole, objectives: current.objectives },
      history: historyFor(current), userTurns: current.completion.userTurns, minTurns: current.completion.minTurns,
    }).catch(() => ({ ok: false as const, message: "Could not get an interview reply. Try again." }));
    if (aiRequest.current !== token) return;
    aiRequest.current = null;
    setBusy(false);
    if (!res.ok) {
      update((s) => saveSession(s, addEvent(s.sessions[x.sessionId] ?? current, "ai-error", Date.now(), res.message.slice(0, 120))));
      setErr(res.message);
      setRetryAi(true);
      teacher.react("apologetic", 3500);
      return;
    }
    let next: InterviewSessionV1 = x;
    update((s) => { next = addAiTurn(s.sessions[current.sessionId] ?? current, res.reply, Date.now()); return saveSession(s, next); });
    teacher.say(res.reply.reply, lang, { rate: level === "beginner" ? 0.8 : 0.95 });
  };

  const begin = async (resume?: InterviewSessionV1) => {
    setErr(null); setRetryAi(false); setText(""); setRecognized(null);
    if (resume) {
      const x = addEvent(resume, "resumed", Date.now());
      update((s) => saveSession(s, x));
      setSid(resume.sessionId);
      if (x.turns.length === 0 || x.turns[x.turns.length - 1].speaker === "user") await askAi(x);
      return;
    }
    const id = `i${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
    let started: InterviewSessionV1 | null = null, reason: string | null = null;
    update((s) => { const r = startInterview(s, { scenarioId, userRoleId: roleId, custom }, Date.now(), profileId, id); if (!r.ok) { reason = r.reason; return s; } started = r.session; return r.state; });
    if (reason || !started) { setErr(reason ?? "Could not start."); return; }
    setSid(id);
    await askAi(started);
  };

  const send = async (given: string, mode: "typed" | "spoken") => {
    if (!session || busy || aiRequest.current || retryAi || speech.phase !== "idle" || session.turns.at(-1)?.speaker !== "ai") return;
    let x: InterviewSessionV1 | null = null, reason: string | null = null;
    update((s) => { const r = addUserTurn(s.sessions[session.sessionId], given, { mode, transcript: mode === "spoken" ? recognized?.text ?? given : undefined, engine: mode === "spoken" ? recognized?.engine : undefined }, Date.now()); if (!r.ok) { reason = r.reason; return s; } x = r.session; return saveSession(s, r.session); });
    if (reason || !x) { setErr(reason ?? "Nothing to send."); return; }
    setText(""); setRecognized(null);
    await askAi(x);
  };

  const talk = async () => {
    if (speech.phase === "listening") {
      const heard = await speech.finish();
      if (!heard) return;
      if ("message" in heard) { setErr(heard.message); teacher.react("confused", 2500); return; }
      setRecognized({ text: heard.text, engine: prefs.speechEngine });
      setText(heard.text);
      teacher.react("calm", 1500);
    } else { teacher.stop(); setErr(null); teacher.react("listening", 20000); await speech.begin(); }
  };

  const interrupt = () => {
    teacher.stop();
    if (session) update((s) => saveSession(s, addEvent(s.sessions[session.sessionId], "interrupted", Date.now())));
  };

  const finish = async () => {
    if (!session || busy || speech.phase !== "idle" || recognized !== null) return;
    let done: InterviewSessionV1 | null = null;
    update((s) => { const r = completeSession(s, session.sessionId, Date.now()); if (!r.ok) return s; done = r.session; return r.state; });
    teacher.stop();
    if (done) {
      void interviewBus.publish(done).catch(() => {});
      teacher.react((done as InterviewSessionV1).completion.countsAsCompleted ? "happy" : "calm", 3500);
    }
  };
  const leave = () => { aiRequest.current = null; setBusy(false); speech.cancel(); setRetryAi(false); setErr(null); if (session && session.status === "in_progress") update((s) => abandonSession(s, session.sessionId, Date.now())); teacher.stop(); setSid(null); };

  // ----- not available yet
  if (!avail.ok && !session && !state.interviews.some(i => i.lang === lang)) {
    return (
      <section className="panel">
        <h2 className="tight">Final interview</h2>
        <p>{avail.reason}</p>
        <p className="hint">The interview is the last stage of each level: after the lessons, you hold a real conversation in {info.name}.</p>
      </section>
    );
  }
  if (!env?.ai.ready && !session && !state.interviews.some(i => i.lang === lang)) {
    return (
      <section className="panel">
        <h2 className="tight">Final interview</h2>
        <p>Interview conversations are unavailable right now. You can continue with your lessons.</p>
      </section>
    );
  }

  // ----- the conversation
  if (session) {
    const over = session.status !== "in_progress";
    const enough = session.completion.userTurns >= session.completion.minTurns;
    const last = session.turns[session.turns.length - 1];
    const aiEnded = !over && last?.speaker === "ai" && (last.kind === "closing" || last.end === true);
    return (
      <>
        <section className="panel interview">
          <div className="row between">
            <div><strong>{session.scenario.title}</strong> <span className="hint">You: {session.scenario.userRole} · NewQ: {session.scenario.aiRole}</span></div>
            <label className="check-row"><input type="checkbox" checked={showEn} onChange={(e) => setShowEn(e.target.checked)} /> <span>Show English translations</span></label>
          </div>
          <p className="hint">{session.scenario.setting} {env?.ai.provider && (env.ai.provider !== "ollama" ? `Your conversation text is sent to ${env.ai.provider} to produce NewQ's lines.` : "The conversation stays on this PC.")}</p>
          <div className="chat" role={over ? "region" : "log"} aria-label="Interview transcript" aria-live={over ? "off" : "polite"}>
            {session.turns.map((t) => (
              <div key={t.index} className={`bubble ${t.speaker}`}>
                <div className="who">{t.speaker === "user" ? "You" : t.role}</div>
                <div className={`line script-${lang}`}>{t.text}</div>
                {t.speaker === "ai" && (
                  <>
                    {showEn && t.translation && <div className="tr">{t.translation} <small>(AI translation, may contain mistakes)</small></div>}
                    {t.romanization && <div className="tr"><em>{t.romanization}</em> <small>(AI-generated, unverified)</small></div>}
                    {guidesIn(t.text, lang).length > 0 && (
                      <div className="guides">{guidesIn(t.text, lang).map((g) => <span key={g.text} className="guide"><b className={`script-${lang}`}>{g.text}</b> {g.roman && <em>{g.roman}</em>} — {g.guide}</span>)}</div>
                    )}
                    <button className="mini" disabled={speech.phase !== "idle"} onClick={() => teacher.say(t.text, lang, { rate: 0.8 })}>▶ Play</button>
                  </>
                )}
                {t.speaker === "user" && (t.input?.mode === "spoken" ? <small className="tag spoken">🎙 spoken answer: reviewed transcript</small> : <small className="tag typed">⌨ typed</small>)}
              </div>
            ))}
            {busy && <div className="bubble ai"><div className="who">{session.scenario.aiRole}</div><div className="line">…</div></div>}
            <div ref={endRef} />
          </div>
          {!err && speech.error && <p className="error" role="alert">{speech.error}</p>}
          {err && <p className="error">{err} {retryAi && !busy && <button onClick={() => void askAi(session, true)}>Try again</button>}</p>}
          {!over && (
            <div className="compose">
              {recognized !== null && <p className="hint">Review what NewQ heard before sending. You can correct the text or discard this recording.</p>}
              <form onSubmit={(e) => { e.preventDefault(); void send(text, recognized === null ? "typed" : "spoken"); }} className="row">
                <input lang={lang} value={text} onChange={(e) => setText(e.target.value)} placeholder={`Answer in ${info.name}`} aria-label="Your answer" disabled={busy || retryAi || speech.phase !== "idle" || last?.speaker !== "ai"} />
                <button className="primary" type="submit" disabled={busy || retryAi || speech.phase !== "idle" || last?.speaker !== "ai" || !text.trim()}>Send</button>
                {recognized !== null && <button type="button" onClick={() => { setRecognized(null); setText(""); }}>Discard transcript</button>}
              </form>
              <div className="row">
                {speech.available && speech.ready === true
                  ? <><button className={speech.phase === "listening" ? "primary rec" : ""} disabled={busy || retryAi || last?.speaker !== "ai" || (speech.phase === "idle" && !!text.trim()) || speech.phase === "starting" || speech.phase === "transcribing"} onClick={() => void talk()}>{speech.phase === "listening" ? "■ Stop and review" : speech.phase === "transcribing" ? "Turning your speech into text…" : speech.error ? "🎙 Try again" : "🎙 Speak your answer"}</button>
                    {(speech.phase === "listening" || speech.phase === "starting" || speech.phase === "transcribing") && <button onClick={() => { speech.cancel(); teacher.react("calm", 1500); setErr("Cancelled: nothing was sent."); }}>Cancel</button>}</>
                  : <span className="hint">Speaking needs a microphone and speech set up (Settings → Language &amp; voice); you can type instead.</span>}
                <button onClick={interrupt} disabled={!teacher.speaking}>Stop NewQ talking</button>
                <span className="grow" />
                <span className="hint">{session.completion.userTurns} of {session.completion.minTurns} answers</span>
                <button disabled={busy || speech.phase !== "idle" || recognized !== null} className={enough || aiEnded ? "primary" : ""} onClick={() => void finish()} title={enough ? "" : `Needs ${session.completion.minTurns} answers to count as completed`}>Finish interview</button>
                <button onClick={leave}>Leave (not completed)</button>
              </div>
            </div>
          )}
          {over && (
            <section className={session.completion.countsAsCompleted ? "interview-summary is-complete" : "interview-summary"}>
              <p className="interview-outcome"><strong>{session.status === "completed" ? (session.completion.countsAsCompleted ? "Interview completed." : "Interview ended early.") : "Interview left."}</strong> {session.status !== "abandoned" && session.completion.reason}</p>
              <InterviewReport session={session} />
              <div className="row"><button className="primary" onClick={() => setSid(null)}>Back to interviews</button></div>
            </section>
          )}
        </section>
      </>
    );
  }

  // ----- choose a scenario and a role
  const mine = scenario?.roles.find((r) => r.id === roleId);
  return (
    <>
      <section className="panel">
        <h2 className="tight">Final interview · {level}</h2>
        <p className="hint">A real conversation in {info.name}, in a scene you choose. NewQ's AI plays the other role, asks follow-up questions that depend on what you say, and adapts to your {level} level. {st.interviewDone ? "You have completed this stage; you can practise again any time." : "Completing it counts toward opening the next level."}</p>
        {open && (
          <div className="notice">
            <strong>Unfinished interview:</strong> {open.scenario.title} ({open.completion.userTurns} answers so far).
            <div className="row"><button className="primary" disabled={!env?.ai.ready} onClick={() => void begin(open)}>Resume it</button><button onClick={() => update((s) => abandonSession(s, open.sessionId, Date.now()))}>Discard it</button></div>
          </div>
        )}
        <div className="scenes" role="radiogroup" aria-label="Scenario">
          {SCENARIOS.map((s) => <button key={s.id} role="radio" aria-checked={scenarioId === s.id} className={scenarioId === s.id ? "scene on" : "scene"} onClick={() => setScenarioId(s.id)}><strong>{s.title}</strong><small>{s.blurb}</small></button>)}
          <button role="radio" aria-checked={scenarioId === "custom"} className={scenarioId === "custom" ? "scene on" : "scene"} onClick={() => setScenarioId("custom")}><strong>Custom roleplay</strong><small>Describe your own scene and both roles.</small></button>
        </div>
        {scenarioId === "custom" ? (
          <div>
            <label className="field">The scene<input value={custom.setting} maxLength={240} onChange={(e) => setCustom({ ...custom, setting: e.target.value })} placeholder="e.g. a visit to the doctor because of a cold" /></label>
            <label className="field">Your role<input value={custom.userRole} maxLength={40} onChange={(e) => setCustom({ ...custom, userRole: e.target.value })} placeholder="e.g. patient" /></label>
            <label className="field">NewQ plays<input value={custom.aiRole} maxLength={40} onChange={(e) => setCustom({ ...custom, aiRole: e.target.value })} placeholder="e.g. doctor" /></label>
          </div>
        ) : scenario && (
          <fieldset className="chips"><legend>I will play</legend>
            <div role="radiogroup" aria-label="Your role">{scenario.roles.map((r) => <button key={r.id} role="radio" aria-checked={roleId === r.id} className={roleId === r.id ? "chip on" : "chip"} onClick={() => setRoleId(r.id)}>{r.label}</button>)}</div>
            {mine && <p className="hint">NewQ will play: {scenario.roles.find((r) => r.id !== roleId)?.label}.</p>}
          </fieldset>
        )}
        {err && <p className="error">{err}</p>}
        <div className="row"><button className="primary" disabled={!env?.ai.ready || !avail.ok} onClick={() => void begin()}>Start the interview</button></div>
        {!env?.ai.ready && <p className="hint">Starting or resuming interviews is unavailable. Saved reports are available offline.</p>}
        <p className="hint">Your lines and NewQ's lines are the only text sent to the AI service ({env?.ai.provider ?? "AI"}); no recording is ever saved.</p>
      </section>
      {state.interviews.filter((i) => i.lang === lang).length > 0 && (
        <section className="panel">
          <h2 className="tight">Past interviews</h2>
          <ul className="plain">{[...state.interviews].filter((i) => i.lang === lang).sort((a, b) => b.startedAt - a.startedAt).map((i) => (
            <li key={i.sessionId}>{new Date(i.startedAt).toLocaleString()} · {scenarioById(i.scenarioId)?.title ?? "Custom roleplay"} ({i.userRole}) · {i.status === "completed" ? (i.countsAsCompleted ? "completed" : "ended early") : i.status === "abandoned" ? "left" : "in progress"} · {i.userTurns} answers {i.status !== "in_progress" && state.sessions[i.sessionId] && <button onClick={() => { setErr(null); setSid(i.sessionId); }}>View report</button>}</li>
          ))}</ul>
        </section>
      )}
    </>
  );
}

function InterviewReport({ session }: { session: InterviewSessionV1 }) {
  const report = interviewReport(session);
  return <div>
    <h3>Interview report</h3>
    <dl className="interview-metrics">
      <div><dt>Answers</dt><dd>{report.answers}</dd></div>
      <div><dt>Spoken</dt><dd>{report.spoken}</dd></div>
      <div><dt>Typed</dt><dd>{report.typed}</dd></div>
      <div><dt>Vocabulary matches</dt><dd>{report.vocabulary}</dd></div>
    </dl>
    {report.corrected > 0 && <p>You corrected {report.corrected} speech transcripts before sending.</p>}
    {report.remainingAnswers > 0 && <p>For the next attempt, aim for {session.completion.minTurns} answers to complete the interview.</p>}
    <p className="hint">This report uses your submitted answers. Pronunciation was not scored.</p>
  </div>;
}
