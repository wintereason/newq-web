import { useMemo, useState } from "react";
import { AvatarStage } from "../character/AvatarStage";
import { LABELS } from "../character/config";
import type { LangId, Lesson } from "../learning/content";
import type { useTeacher } from "../learning/ui/teacher";
import type { Prefs } from "../state/settings";
import { LessonBoard } from "./LessonBoard";
import { PhrasePractice } from "./PhrasePractice";
import { buildLessonScript } from "./script";
import { selectedTeacherPrefs, TEACHERS } from "./teachers";

/** Shared study surface for standalone practice and the ungraded part of a stage. */
export function SpeakingBoard({ lessons, lang, prefs, teacher, stage }: {
  lessons: readonly Lesson[]; lang: LangId; prefs: Prefs; teacher: ReturnType<typeof useTeacher>; stage?: boolean;
}) {
  const [lessonId, setLessonId] = useState(lessons.find(({ kind }) => kind === "vocab")?.id ?? lessons[0]?.id);
  const lesson = lessons.find(({ id }) => id === lessonId) ?? lessons[0];
  const character = selectedTeacherPrefs(prefs.character);
  const name = LABELS.chibi[character.chibi];
  const slides = useMemo(() => lesson ? buildLessonScript(lesson, { name }, lang).filter(({ kind }) => kind === "item") : [], [lesson, name, lang]);
  const [index, setIndex] = useState(0);
  const [useExample, setUseExample] = useState(false);
  const item = slides[index];
  if (!lesson || !item) return <p className="hint">There are no items available for this course yet.</p>;
  const targets = item.say.filter(({ voice }) => voice === "target");
  const target = targets[Number(useExample)] ?? targets[0];
  const changeItem = (next: number) => { teacher.stop(); setIndex(next); setUseExample(false); };
  return <section className="classroom speaking-board" aria-label={stage ? "Stage whiteboard" : "Speaking practice"}
    style={{ ["--board-accent" as string]: TEACHERS[lang].board.accent }}>
    <header className="class-scene-head">
      <div><h2>{stage ? lesson.title : "Speaking practice"}</h2><p>{stage ? lesson.objective : "Listen, repeat, and retry at your own pace. This practice is ungraded."}</p></div>
      {lessons.length > 1 && <label className="field">Lesson<select value={lesson.id} onChange={(event) => {
        setLessonId(event.target.value); changeItem(0);
      }}>{lessons.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}</select></label>}
    </header>
    <div className="class-scene">
      <div className="smartboard">
        <LessonBoard slide={item.slide} lang={lang} />
      </div>
      <div className="teacher-seat"><AvatarStage character={character} expression={teacher.expression} cloud={null} className="class-teacher" /></div>
      <div className="class-dialogue practice-transport">
        <label className="field">Word or symbol<select value={index} onChange={(event) => changeItem(Number(event.target.value))}>
          {slides.map(({ id, slide }, n) => <option key={id} value={n}>{slide.main}</option>)}
        </select></label>
        <div className="row">
          <button type="button" disabled={index === 0} onClick={() => changeItem(index - 1)}>Previous</button>
          <button type="button" disabled={index + 1 >= slides.length} onClick={() => changeItem(index + 1)}>Next</button>
          {targets.length > 1 && <button type="button" aria-pressed={useExample} onClick={() => { teacher.stop(); setUseExample((value) => !value); }}>
            Practise the example
          </button>}
        </div>
      </div>
    </div>
    {target && <PhrasePractice key={target.id} phrase={target.text} lang={lang} prefs={prefs}
      play={(rate) => { teacher.say(target.text, lang, { rate }); }} stop={teacher.stop} speaking={teacher.speaking} />}
    {teacher.voiceNote && <p className="class-notice" role="status">{teacher.voiceNote}</p>}
  </section>;
}
