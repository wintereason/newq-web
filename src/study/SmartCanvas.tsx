import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";

export type BoardTool = "select" | "pen" | "highlight" | "eraser" | "shape" | "note" | "text";

export interface BoardStroke {
  id: string;
  kind: "pen" | "highlight";
  color: string;
  points: Array<[number, number]>;
}

export interface BoardVectorShape {
  id: string;
  kind: "rect" | "ellipse" | "arrow";
  color: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface BoardAnnotation {
  id: string;
  kind: "note" | "text";
  x: number;
  y: number;
  text: string;
  tone?: "amber" | "sky" | "mint";
}

export interface CanvasSlide {
  id: string;
  strokes: BoardStroke[];
  shapes: BoardVectorShape[];
  annotations: BoardAnnotation[];
}

export function createEmptySlide(index = 1): CanvasSlide {
  return { id: `slide-${index}-${Math.random().toString(36).slice(2, 7)}`, strokes: [], shapes: [], annotations: [] };
}

const PEN_COLORS = [
  { id: "ink", value: "#1e293b", label: "Ink" },
  { id: "blue", value: "#2563eb", label: "Blue" },
  { id: "emerald", value: "#15803d", label: "Green" },
  { id: "amber", value: "#d97706", label: "Amber" },
  { id: "rose", value: "#e11d48", label: "Coral" },
] as const;

const NOTE_TONES: Array<"amber" | "sky" | "mint"> = ["amber", "sky", "mint"];

function pathFromPoints(points: Array<[number, number]>): string {
  if (!points.length) return "";
  if (points.length === 1) {
    const [x, y] = points[0];
    return `M ${x} ${y} L ${x + 0.1} ${y + 0.1}`;
  }
  return points.map(([x, y], index) => `${index === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
}

function ToolIcon({ kind }: { kind: BoardTool | "undo" | "clear" }) {
  switch (kind) {
    case "select":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 3.5l10 6.2-4.3 1.3-2.2 4.3L5 3.5z" /></svg>;
    case "pen":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M13.8 3.2a2.1 2.1 0 0 1 3 3L6.6 16.4l-3.8.8.8-3.8L13.8 3.2z" /></svg>;
    case "highlight":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11.5 3.5l5 5-7.6 7.6H4.5v-4.4l7-8.2z" /><path d="M3.5 17.5h13" /></svg>;
    case "eraser":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11.2 4.2l5.1 5.1-6.5 6.5H5.2L2.8 13.4l8.4-9.2z" /><path d="M8.5 16h8.7" /></svg>;
    case "shape":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="8.5" height="8.5" rx="1.8" /><circle cx="13" cy="12.8" r="3.8" /></svg>;
    case "note":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.5 3.5h11v9l-3.8 4H4.5v-13z" /><path d="M11.5 16.5v-4h4" /></svg>;
    case "text":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.5 5h11" /><path d="M10 5v10.5" /><path d="M7.5 15.5h5" /></svg>;
    case "undo":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 6.5L3.5 10 7 13.5" /><path d="M4 10h7.5a4.5 4.5 0 0 1 0 9H9" transform="translate(0 -2.5)" /></svg>;
    case "clear":
      return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.5 6h11" /><path d="M8 6V4.2h4V6" /><path d="M6.2 6l.8 10h6l.8-10" /></svg>;
  }
}

export function SmartCanvas({
  slide,
  onChangeSlide,
  pageIndex,
  pageCount,
  onPrevPage,
  onNextPage,
  onAddPage,
  children,
}: {
  slide: CanvasSlide;
  onChangeSlide(updater: (prev: CanvasSlide) => CanvasSlide): void;
  pageIndex: number;
  pageCount: number;
  onPrevPage(): void;
  onNextPage(): void;
  onAddPage?(): void;
  children: ReactNode;
}) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<BoardTool>("select");
  const [color, setColor] = useState<string>(PEN_COLORS[1].value);
  const [shapeKind, setShapeKind] = useState<BoardVectorShape["kind"]>("rect");
  const [draftStroke, setDraftStroke] = useState<BoardStroke | null>(null);
  const [draftShape, setDraftShape] = useState<BoardVectorShape | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const history = useRef<CanvasSlide[]>([]);

  function pushHistory(snapshot: CanvasSlide) {
    history.current = [...history.current.slice(-24), snapshot];
  }

  function undo() {
    const previous = history.current.pop();
    if (previous) onChangeSlide(() => previous);
  }

  function clearAnnotations() {
    if (!slide.strokes.length && !slide.shapes.length && !slide.annotations.length) return;
    pushHistory(slide);
    onChangeSlide((prev) => ({ ...prev, strokes: [], shapes: [], annotations: [] }));
  }

  function localPoint(event: ReactPointerEvent<Element>): [number, number] {
    const rect = surfaceRef.current?.getBoundingClientRect();
    if (!rect) return [0, 0];
    return [
      Math.max(0, Math.min(rect.width, event.clientX - rect.left)),
      Math.max(0, Math.min(rect.height, event.clientY - rect.top)),
    ];
  }

  function eraseNear(x: number, y: number) {
    const threshold = 18;
    const hitStroke = slide.strokes.some((s) => s.points.some(([px, py]) => Math.hypot(px - x, py - y) <= threshold));
    const hitShape = slide.shapes.some((sh) => {
      const minX = Math.min(sh.x1, sh.x2) - 10;
      const maxX = Math.max(sh.x1, sh.x2) + 10;
      const minY = Math.min(sh.y1, sh.y2) - 10;
      const maxY = Math.max(sh.y1, sh.y2) + 10;
      return x >= minX && x <= maxX && y >= minY && y <= maxY;
    });
    if (!hitStroke && !hitShape) return;
    pushHistory(slide);
    onChangeSlide((prev) => ({
      ...prev,
      strokes: prev.strokes.filter((s) => !s.points.some(([px, py]) => Math.hypot(px - x, py - y) <= threshold)),
      shapes: prev.shapes.filter((sh) => {
        const minX = Math.min(sh.x1, sh.x2) - 10;
        const maxX = Math.max(sh.x1, sh.x2) + 10;
        const minY = Math.min(sh.y1, sh.y2) - 10;
        const maxY = Math.max(sh.y1, sh.y2) + 10;
        return !(x >= minX && x <= maxX && y >= minY && y <= maxY);
      }),
    }));
  }

  function handlePointerDown(event: ReactPointerEvent<SVGSVGElement>) {
    if (tool === "select") return;
    event.preventDefault();
    const [x, y] = localPoint(event);
    if (tool === "note" || tool === "text") {
      const id = `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const tone = NOTE_TONES[slide.annotations.length % NOTE_TONES.length];
      pushHistory(slide);
      onChangeSlide((prev) => ({
        ...prev,
        annotations: [
          ...prev.annotations,
          { id, kind: tool, x: Math.max(16, x - 75), y: Math.max(16, y - 24), text: tool === "note" ? "Sticky note…" : "Label", tone },
        ],
      }));
      setEditingId(id);
      setTool("select");
      return;
    }
    if (tool === "eraser") {
      eraseNear(x, y);
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    if (tool === "shape") {
      event.currentTarget.setPointerCapture(event.pointerId);
      setDraftShape({ id: `shape-${Date.now()}`, kind: shapeKind, color, x1: x, y1: y, x2: x, y2: y });
      return;
    }
    if (tool === "pen" || tool === "highlight") {
      event.currentTarget.setPointerCapture(event.pointerId);
      setDraftStroke({
        id: `stroke-${Date.now()}`,
        kind: tool,
        color: tool === "highlight" ? "#facc15" : color,
        points: [[x, y]],
      });
    }
  }

  function handlePointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    const [x, y] = localPoint(event);
    if (tool === "eraser" && event.buttons === 1) {
      eraseNear(x, y);
      return;
    }
    if (draftStroke) {
      setDraftStroke((prev) => prev ? { ...prev, points: [...prev.points, [x, y]] } : null);
      return;
    }
    if (draftShape) {
      setDraftShape((prev) => prev ? { ...prev, x2: x, y2: y } : null);
    }
  }

  function handlePointerUp() {
    if (draftStroke) {
      pushHistory(slide);
      onChangeSlide((prev) => ({ ...prev, strokes: [...prev.strokes, draftStroke] }));
      setDraftStroke(null);
    }
    if (draftShape) {
      if (Math.hypot(draftShape.x2 - draftShape.x1, draftShape.y2 - draftShape.y1) > 8) {
        pushHistory(slide);
        onChangeSlide((prev) => ({ ...prev, shapes: [...prev.shapes, draftShape] }));
      }
      setDraftShape(null);
    }
  }

  const allShapes = draftShape ? [...slide.shapes, draftShape] : slide.shapes;
  const allStrokes = draftStroke ? [...slide.strokes, draftStroke] : slide.strokes;
  const drawMode = tool !== "select";
  const hasInk = slide.strokes.length > 0 || slide.shapes.length > 0 || slide.annotations.length > 0;

  return (
    <div className="smart-canvas-wrap">
      <div ref={surfaceRef} className="smart-canvas-surface" data-tool={tool}>
        <div className="smart-canvas-content">{children}</div>

        <svg
          className={`smart-canvas-svg ${drawMode ? "is-drawing" : ""}`}
          aria-label="Whiteboard drawing layer"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <defs>
            <marker id="smart-arrow-head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 9 5 L 0 9 z" fill="context-stroke" />
            </marker>
          </defs>
          {allShapes.map((sh) => {
            const x = Math.min(sh.x1, sh.x2);
            const y = Math.min(sh.y1, sh.y2);
            const w = Math.max(4, Math.abs(sh.x2 - sh.x1));
            const h = Math.max(4, Math.abs(sh.y2 - sh.y1));
            if (sh.kind === "rect") {
              return <rect key={sh.id} x={x} y={y} width={w} height={h} rx="10" fill="none" stroke={sh.color} strokeWidth="2.5" />;
            }
            if (sh.kind === "ellipse") {
              return <ellipse key={sh.id} cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} fill="none" stroke={sh.color} strokeWidth="2.5" />;
            }
            return <line key={sh.id} x1={sh.x1} y1={sh.y1} x2={sh.x2} y2={sh.y2} stroke={sh.color} strokeWidth="2.5" strokeLinecap="round" markerEnd="url(#smart-arrow-head)" />;
          })}
          {allStrokes.map((st) => (
            <path
              key={st.id}
              d={pathFromPoints(st.points)}
              fill="none"
              stroke={st.color}
              strokeWidth={st.kind === "highlight" ? 16 : 2.8}
              strokeOpacity={st.kind === "highlight" ? 0.34 : 0.95}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </svg>

        {slide.annotations.map((ann) => (
          <div
            key={ann.id}
            className={`smart-annotation smart-annotation-${ann.kind} ${ann.tone ? `tone-${ann.tone}` : ""}`}
            style={{ left: `${ann.x}px`, top: `${ann.y}px` }}
          >
            <div className="smart-annotation-bar">
              <span>{ann.kind === "note" ? "Note" : "Text"}</span>
              <button
                type="button"
                className="smart-annotation-remove"
                aria-label="Remove note"
                onClick={() => {
                  pushHistory(slide);
                  onChangeSlide((prev) => ({ ...prev, annotations: prev.annotations.filter((a) => a.id !== ann.id) }));
                }}
              >
                ×
              </button>
            </div>
            {editingId === ann.id ? (
              <textarea
                autoFocus
                rows={ann.kind === "note" ? 3 : 1}
                value={ann.text}
                onBlur={() => setEditingId(null)}
                onChange={(event) => {
                  const value = event.target.value;
                  onChangeSlide((prev) => ({
                    ...prev,
                    annotations: prev.annotations.map((a) => a.id === ann.id ? { ...a, text: value } : a),
                  }));
                }}
              />
            ) : (
              <button type="button" className="smart-annotation-body" onClick={() => setEditingId(ann.id)}>
                {ann.text || "Click to edit…"}
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="smart-dock-row">
        {(tool === "pen" || tool === "shape") && (
          <div className="smart-subpill" role="group" aria-label="Pen and shape options">
            {PEN_COLORS.map((swatch) => (
              <button
                key={swatch.id}
                type="button"
                className={`smart-swatch ${color === swatch.value ? "active" : ""}`}
                aria-label={`Color ${swatch.label}`}
                aria-pressed={color === swatch.value}
                style={{ backgroundColor: swatch.value }}
                onClick={() => setColor(swatch.value)}
              />
            ))}
            {tool === "shape" && (
              <>
                <span className="smart-divider" aria-hidden="true" />
                {(["rect", "ellipse", "arrow"] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    className={`smart-mini-btn ${shapeKind === kind ? "active" : ""}`}
                    onClick={() => setShapeKind(kind)}
                  >
                    {kind === "rect" ? "Box" : kind === "ellipse" ? "Circle" : "Arrow"}
                  </button>
                ))}
              </>
            )}
          </div>
        )}

        <div className="smart-docks">
          <div className="smart-toolbar" role="toolbar" aria-label="Whiteboard tools">
            {([
              ["select", "Select"],
              ["pen", "Pen"],
              ["highlight", "Highlight"],
              ["eraser", "Eraser"],
              ["shape", "Shape"],
              ["note", "Sticky"],
              ["text", "Text"],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`smart-tool-btn ${tool === id ? "active" : ""}`}
                aria-pressed={tool === id}
                onClick={() => setTool(id)}
              >
                <ToolIcon kind={id} />
                <span>{label}</span>
              </button>
            ))}
            <span className="smart-divider" aria-hidden="true" />
            <button
              type="button"
              className="smart-tool-btn"
              disabled={!history.current.length}
              onClick={undo}
            >
              <ToolIcon kind="undo" />
              <span>Undo</span>
            </button>
            {hasInk && (
              <button type="button" className="smart-tool-btn" onClick={clearAnnotations}>
                <ToolIcon kind="clear" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <div className="smart-pager" role="group" aria-label="Board pages">
            {onAddPage && (
              <button type="button" className="smart-pager-btn" aria-label="Add board page" onClick={onAddPage}>
                <span aria-hidden="true">+</span>
                <small>Add</small>
              </button>
            )}
            <button type="button" className="smart-pager-btn" aria-label="Previous page" disabled={pageIndex <= 0} onClick={onPrevPage}>
              <span aria-hidden="true">‹</span>
              <small>Prev</small>
            </button>
            <span className="smart-pager-count" aria-live="polite">
              {pageIndex + 1}/{Math.max(1, pageCount)}
            </span>
            <button type="button" className="smart-pager-btn" aria-label="Next page" disabled={pageIndex + 1 >= pageCount} onClick={onNextPage}>
              <span aria-hidden="true">›</span>
              <small>Next</small>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
