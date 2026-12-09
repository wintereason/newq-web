import { useEffect, useRef, useState } from "react";
import { LANGUAGES, type LangId } from "../learning/content";
import { useSpeechInput } from "../learning/ui/speechInput";
import type { Prefs } from "../state/settings";
import { checkRepeat, type RepeatResult } from "./repeat";

function RepeatFeedback({ result }: { result: RepeatResult | null }) {
  if (!result) return null;
  return <p role="status" className="phrase-feedback">
    {!result.text ? "No words were recognized. Try again or type the phrase." : <>
      <strong>{result.mode === "typed" ? "You typed" : "NewQ heard"}</strong> {result.text}. {result.matched ? "The words match." : "Try the phrase again."}
    </>}
  </p>;
}

function TypedRepeat({ onCheck }: { onCheck(text: string): void }) {
  const [typed, setTyped] = useState("");
  return <form className="row" onSubmit={(event) => { event.preventDefault(); if (typed.trim()) onCheck(typed); }}>
    <input aria-label="Type the practice phrase" value={typed} onChange={(event) => setTyped(event.target.value)} maxLength={200} />
    <button type="submit" disabled={!typed.trim()}>Check typed words</button>
  </form>;
}

export function PhrasePractice({ phrase, lang, prefs, play, stop, speaking }: {
  phrase: string; lang: LangId; prefs: Prefs; play(rate: number): void; stop(): void; speaking: boolean;
}) {
  const speech = useSpeechInput(lang, prefs);
  const [result, setResult] = useState<RepeatResult | null>(null);
  const generation = useRef(0);
  useEffect(() => () => { ++generation.current; }, []);
  const checkSpeech = async () => {
    const stamp = ++generation.current;
    const heard = await speech.finish();
    if (stamp === generation.current && heard) setResult(checkRepeat("text" in heard ? heard.text : "", phrase, "spoken", lang));
  };
  const active = speech.phase !== "idle";
  return <section className="phrase-practice" aria-label="Listen and repeat">
    <p><strong>Say it in {LANGUAGES[lang].name}</strong> <span lang={LANGUAGES[lang].tts}>{phrase}</span></p>
    <div className="row">
      <button type="button" disabled={active} onClick={() => play(.86)}>Listen</button>
      <button type="button" disabled={active} onClick={() => play(.65)}>Listen slowly</button>
      <button type="button" className="primary" disabled={speaking || !speech.available || speech.ready !== true || speech.phase === "starting" || speech.phase === "transcribing"}
        onClick={() => {
          if (speech.phase === "listening") { void checkSpeech(); return; }
          stop(); setResult(null); void speech.begin();
        }}>{speech.phase === "listening" ? "Stop and check" : speech.phase === "transcribing" ? "Checking…" : speech.phase === "starting" ? "Opening microphone…" : "Start speaking"}</button>
      {active && <button type="button" onClick={() => { ++generation.current; speech.cancel(); }}>Cancel recording</button>}
    </div>
    {!active && <details><summary>Type instead</summary><TypedRepeat onCheck={(text) => setResult(checkRepeat(text, phrase, "typed", lang))} /></details>}
    {speech.error && <p role="status">{speech.error}</p>}
    {speech.ready === false && <p className="hint">Set up speech recognition in Language &amp; voice to use the microphone.</p>}
    <RepeatFeedback result={result} />
  </section>;
}
