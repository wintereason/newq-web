import { LANGUAGES, type LangId } from "../learning/content";
import { AI_LABEL, COURSE_LABEL, type BoardSlide } from "./board";
import apple from "../../assets/lesson-visuals/apple.webp";

/** the slide on the smartboard */
export function LessonBoard({ slide, lang, activeExample = false }: { slide: BoardSlide; lang: LangId; activeExample?: boolean }) {
  return (
    <div className={`board-slide ${slide.kind}`} aria-live="polite">
      <div className="board-title">{slide.title}{slide.subtitle && <small>{slide.subtitle}</small>}</div>
      {slide.main && <div className={`board-main script-${lang}`} lang={LANGUAGES[lang].tts}>{slide.main}</div>}
      {slide.roman && <div className="board-roman">{slide.roman}</div>}
      {slide.meaning && <div className="board-meaning">{slide.meaning}</div>}
      {slide.guide && <div className="board-guide">say it: {slide.guide}</div>}
      {slide.itemId === "fr-six" && <figure className="board-illustration" aria-label="Six apples">
        {Array.from({ length: 6 }, (_, index) => <img key={index} src={apple} alt="" />)}
        <figcaption>Six apples</figcaption>
      </figure>}
      {slide.example && <div className="board-example" aria-current={activeExample || undefined}>
        <strong className="board-example-label">Example</strong>
        <span className={`script-${lang}`} lang={LANGUAGES[lang].tts}>{slide.example.text}</span>{slide.example.roman && <em> {slide.example.roman}</em>}<span> — {slide.example.meaning}</span>
      </div>}
      {slide.grid && <div className="board-grid">{slide.grid.map((g, i) => <div key={i} className="tile"><span className={`script-${lang}`}>{g.text}</span>{g.roman && <small>{g.roman}</small>}{g.meaning && <small>{g.meaning}</small>}</div>)}</div>}
      {slide.lines && slide.lines.map((ln, i) => <div key={i} className="board-line">{ln}</div>)}
      <div className="board-foot">
        <span>{slide.source === "ai" ? AI_LABEL : slide.source === "phrasebook" ? "Everyday phrases" : COURSE_LABEL}</span>
        {slide.progress && <span>{slide.progress.index} of {slide.progress.total}</span>}
      </div>
    </div>
  );
}

