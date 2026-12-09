import { useEffect, useMemo, useRef, useState } from "react";
import { ChibiView } from "../../character/ChibiView";
import { chibiPose } from "../../character/chibiPose";
import { MouthSync } from "../../character/speechMouth";
import { EXPRESSIONS, type ExpressionId } from "../../character/face";
import { PERSONAS, phrase } from "../../character/personality";
import {
  ANIMATION_LEVELS, CHIBIS, LABELS, PERSONALITIES, PERSONALITY_BLURB, THEMES,
  defaultCharacter, type CharacterPrefs,
} from "../../character/config";
import { CHARACTER_VOICE_NAMES, characterVoice, NATURAL_VOICE } from "../../character/replyVoice";
import { Speaker } from "../../voice/tts";
import { attachOnlineVoice, avatarReplyVoice } from "../../voice/onlineVoice";
import { desktop } from "../../desktop";
import { SpeechCloud, useSpokenCloud } from "../../character/SpeechCloud";
import { faceWhileSpeaking } from "../../character/textExpression";
import type { PageProps } from "../SettingsApp";
import "../../styles/character-card.css";

type Group = keyof typeof LABELS;

const BARCODE_WIDTHS = [2, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 3, 2, 1, 2, 1];

function Chips<K extends Group>({ legend, group, options, value, onPick }: { legend: string; group: K; options: readonly string[]; value: string; onPick(v: string): void }) {
  const labels = LABELS[group] as Record<string, string>;
  return (
    <fieldset className="chips">
      <legend>{legend}</legend>
      <div role="radiogroup" aria-label={legend}>
        {options.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={value === o} className={value === o ? "chip on" : "chip"} onClick={() => onPick(o)}>{labels[o]}</button>
        ))}
      </div>
    </fieldset>
  );
}

/** Customise NewQ and watch the same character that appears on the desktop. Nothing here changes what NewQ can do. */
export function CharacterPage({ prefs, set }: PageProps) {
  const c = prefs.character;
  const patch = (p: Partial<CharacterPrefs>) => set({ character: { ...c, ...p } });
  const [forced, setForced] = useState<ExpressionId | null>(null);
  const mouth = useMemo(() => new MouthSync(), []);
  const speaker = useRef<Speaker | null>(null);
  if (!speaker.current) { speaker.current = new Speaker(); attachOnlineVoice(speaker.current); }
  const spoken = useSpokenCloud();
  const [onlineNote, setOnlineNote] = useState<string | null>(null);
  useEffect(() => {
    const preview = speaker.current;
    preview?.listen((e) => {
      mouth.handle(e);
      spoken.handle(e);
      if (e.type === "start" || e.type === "end") setOnlineNote(preview.playbackNote);
    });
    return () => { preview?.listen(null); preview?.stop(); };
  }, [mouth]);
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => mouth.subscribe(() => setSpeaking(mouth.speaking)), [mouth]);

  const base: ExpressionId = speaking ? "speaking" : PERSONAS[c.personality].idle;
  const shown: ExpressionId = forced ?? faceWhileSpeaking(base, speaking ? spoken.words : null, c.personality);
  const hello = `${phrase("ready", c.personality)} ${phrase("listenAgent", c.personality)}`;
  const vp = characterVoice(c);
  const voiceOptions = avatarReplyVoice(c, "en", prefs.voiceOutput.rate);
  const onlineEnabled = !!voiceOptions.onlineVoiceId;
  useEffect(() => { speaker.current?.stop(); setOnlineNote(null); }, [c.chibi]);
  // is an online-voice key saved? (the shell only ever answers yes/no)
  const [voiceReady, setVoiceReady] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    const check = () => void desktop?.envStatus().then((s) => {
      if (active) setVoiceReady(!!s?.speech.onlineVoiceKey);
    }).catch(() => { if (active) setVoiceReady(false); });
    check();
    window.addEventListener("focus", check);
    return () => { active = false; window.removeEventListener("focus", check); };
  }, []);
  const say = () => {
    const preview = speaker.current;
    if (!preview) return;
    setOnlineNote(null);
    preview.lastOnlineError = null;
    const started = preview.speak(hello, voiceOptions, true);
    if (!started) setOnlineNote(preview.lastOnlineError ?? "Voice playback is unavailable.");
  };
  const changed = JSON.stringify(c) !== JSON.stringify(defaultCharacter);
  const setVoice = (p: Partial<typeof vp>) => patch({ chibiVoices: { ...c.chibiVoices, [c.chibi]: { ...vp, ...p } } });
  const [windowsVoices, setWindowsVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    const synth = window.speechSynthesis;
    const load = () => setWindowsVoices(synth?.getVoices().filter((voice) => voice.localService) ?? []);
    load();
    synth?.addEventListener("voiceschanged", load);
    return () => synth?.removeEventListener("voiceschanged", load);
  }, []);

  const cardNumber = String(CHIBIS.indexOf(c.chibi) + 1).padStart(2, "0");

  return (
    <>
      <header className="page-head">
        <h1>Character</h1>
        <p className="lead">Make NewQ yours. Appearance and personality only change how NewQ looks and sounds: its skills, its safety checks and what it asks permission for stay exactly the same.</p>
      </header>

      <section className="char-id-card" aria-label="Character profile card">
        <svg className="char-id-sparkles" viewBox="0 0 800 420" preserveAspectRatio="none" aria-hidden="true">
          <circle cx="215" cy="44" r="2.2" fill="#fde8ea" />
          <circle cx="385" cy="36" r="1.8" fill="#fde8ea" />
          <circle cx="430" cy="148" r="2.5" fill="#fde8ea" />
          <circle cx="515" cy="70" r="2" fill="#fde8ea" />
          <circle cx="745" cy="64" r="2.2" fill="#fde8ea" />
          <circle cx="758" cy="240" r="2" fill="#fde8ea" />
          <path d="M188 30l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="none" stroke="#fde8ea" strokeWidth="1.4" />
          <path d="M448 118l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#fde8ea" />
        </svg>

        <div className="char-id-left">
          <div className="char-id-top-badges">
            <span className="char-id-number">{cardNumber}</span>
            <span className="char-id-circle-badge" title="Voice profile" aria-hidden="true">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M8 14V5.5l7-1.5V12.5" />
                <circle cx="6" cy="14.5" r="2" />
                <circle cx="13" cy="13" r="2" />
              </svg>
            </span>
            <span className="char-id-circle-badge" title="Audio feedback" aria-hidden="true">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4.5 11.5v-1a5.5 5.5 0 0 1 11 0v1" />
                <rect x="3.5" y="11.5" width="3" height="4.5" rx="1.2" />
                <rect x="13.5" y="11.5" width="3" height="4.5" rx="1.2" />
              </svg>
            </span>
            <span className="char-id-stamp-badge">{LABELS.personality[c.personality]}</span>
          </div>

          <ul className="char-id-fields">
            <li><span className="char-id-dot">•</span><span className="char-id-key">name :</span><span className="char-id-val">{LABELS.chibi[c.chibi]}</span></li>
            <li><span className="char-id-dot">•</span><span className="char-id-key">style :</span><span className="char-id-val">{LABELS.personality[c.personality]}</span></li>
            <li><span className="char-id-dot">•</span><span className="char-id-key">voice :</span><span className="char-id-val">{CHARACTER_VOICE_NAMES[c.chibi]}</span></li>
            <li><span className="char-id-dot">•</span><span className="char-id-key">theme :</span><span className="char-id-val">{LABELS.theme[c.theme]}</span></li>
          </ul>

          <p className="char-id-quote">“{hello}”</p>

          <div className="char-id-bottom">
            <div className="char-id-barcode-wrap" aria-hidden="true">
              <div className="char-id-barcode">
                {BARCODE_WIDTHS.map((w, idx) => <i key={idx} style={{ width: `${w}px` }} />)}
              </div>
              <span className="char-id-date">NEWQ · 2026</span>
            </div>

            <div className="char-id-doodles" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2l2.1 6.4L20.5 10l-6.4 1.6L12 18l-2.1-6.4L3.5 10l6.4-1.6z" />
              </svg>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="8" cy="8.5" r="1.4" />
                <circle cx="12" cy="7" r="1.4" />
                <circle cx="16" cy="8.5" r="1.4" />
                <path d="M8.5 15.5c0-2 1.6-3.5 3.5-3.5s3.5 1.5 3.5 3.5c0 1.4-1.2 2.2-3.5 2.2s-3.5-.8-3.5-2.2z" />
              </svg>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9.5" y="4" width="5" height="9" rx="2.5" />
                <path d="M6.5 11.5a5.5 5.5 0 0 0 11 0M12 17v3M9 20h6" />
              </svg>
            </div>
          </div>
        </div>

        <div className="char-id-right">
          <div className="char-id-portrait-frame" data-theme={c.theme}>
            <ChibiView chibi={c.chibi} pose={chibiPose(shown, true)} motion={c.animation} />
            <SpeechCloud cloud={spoken.cloud} className="stage-cloud" />
          </div>
          <div className="char-id-actions">
            <button type="button" className="char-say-btn" onClick={say}>Say hello</button>
            <button type="button" className="char-auto-btn" onClick={() => setForced(null)} disabled={forced === null}>Auto pose</button>
          </div>
        </div>
      </section>

      <div className="char-expr-bar" role="group" aria-label="Preview expression">
        <span className="char-expr-label">Expression preview</span>
        {EXPRESSIONS.map((e) => (
          <button key={e} type="button" className={forced === e ? "chip sm on" : "chip sm"} onClick={() => setForced(e)}>{e}</button>
        ))}
      </div>

      <section className="panel">
        <label className="switch-row">
          <span><strong>Show NewQ on the desktop</strong><small>Turn off to keep only the small status bar.</small></span>
          <span className="switch"><input type="checkbox" role="switch" checked={c.enabled} onChange={(e) => patch({ enabled: e.target.checked })} /><i aria-hidden="true" /></span>
        </label>
        <p className="hint">The chibi fades when your pointer passes over it.</p>
      </section>

      <section className="panel">
        <h2 className="tight">Appearance</h2>
        <Chips legend="Desktop companion" group="chibi" options={CHIBIS} value={c.chibi} onPick={(v) => patch({ chibi: v as CharacterPrefs["chibi"] })} />
        <Chips legend="Preview theme" group="theme" options={THEMES} value={c.theme} onPick={(v) => patch({ theme: v as CharacterPrefs["theme"] })} />
      </section>

      <section className="panel">
        <h2 className="tight">Personality</h2>
        <Chips legend="How NewQ talks to you" group="personality" options={PERSONALITIES} value={c.personality} onPick={(v) => patch({ personality: v as CharacterPrefs["personality"] })} />
        <p className="hint">{PERSONALITY_BLURB[c.personality]} It changes NewQ's wording and manner only, never its intelligence or what it is allowed to do.</p>
        <ul className="plain sample">
          <li>“{phrase("listenAgent", c.personality)}”</li>
          <li>“{phrase("done", c.personality)}”</li>
          <li>“{phrase("failed", c.personality)}”</li>
        </ul>
      </section>

      <section className="panel">
        <h2 className="tight">{LABELS.chibi[c.chibi]}’s voice</h2>
        <p>Online voice <strong>{CHARACTER_VOICE_NAMES[c.chibi]}</strong></p>
        <label className="field">Windows voice
          <select value={vp.voiceURI ?? ""} onChange={(e) => setVoice({ voiceURI: e.target.value || null })}>
            <option value="">Automatic for this character</option>
            {vp.voiceURI && !windowsVoices.some((voice) => voice.voiceURI === vp.voiceURI) &&
              <option value={vp.voiceURI}>Saved voice unavailable</option>}
            {windowsVoices.map((voice) => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} ({voice.lang})</option>)}
          </select>
        </label>
        <label className="field">Speed: {vp.rate.toFixed(2)}
          <input type="range" min="0.6" max="1.6" step="0.02" value={vp.rate} onChange={(e) => setVoice({ rate: Number(e.target.value) })} />
        </label>
        <label className="field check">
          <input type="checkbox" checked={onlineEnabled} onChange={(e) => patch(c.art === "drawn" ? { drawnOnlineVoice: e.target.checked } : { onlineVoice: e.target.checked })} />
          <span>Use the assigned voice for live speech</span>
        </label>
        <p className="hint">
          This assignment follows the character. When online speech is enabled, ElevenLabs receives the reply text. NewQ uses an installed Windows voice when online playback is unavailable.
          {voiceReady === true && " Use Test this voice to check playback."}
          {voiceReady === false && " Add an ElevenLabs key in Connection maintenance to use the online voice."}
        </p>
        {onlineNote && <p className="error" role="status">{onlineNote}</p>}
        <div className="row"><button onClick={say}>Test this voice</button><button onClick={() => setVoice(NATURAL_VOICE)}>Reset this voice</button></div>
      </section>

      <section className="panel">
        <h2 className="tight">Animation</h2>
        <Chips legend="Movement" group="animation" options={ANIMATION_LEVELS} value={c.animation} onPick={(v) => patch({ animation: v as CharacterPrefs["animation"] })} />
        <p className="hint">Full adds a short movement when a pose changes. Reduced and Off use still poses. NewQ respects reduced motion in Windows.</p>
      </section>

      <section className="panel">
        <div className="row"><button onClick={() => { setForced(null); set({ character: defaultCharacter }); }} disabled={!changed}>Reset character to defaults</button></div>
        <p className="hint">Your choices are saved on this PC only, with your other settings, and removed by “Delete my data”.</p>
      </section>
    </>
  );
}
