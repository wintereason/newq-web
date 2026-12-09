const WIDTH = 920;
const HEIGHT = 520;
const FONT = 15;
const LINE = 19;
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

const letterWidth = (letter) => FONT * (/^[ilI.,'! ]$/u.test(letter) ? .52 : /^[a-z]$/u.test(letter) ? .86 : 1.12);
const lettersOf = (word) => [...graphemes.segment(word)].map(({ segment }) => segment);
const measure = (letters) => letters.reduce((sum, letter) => sum + letterWidth(letter), 0);

export const chartNeedsKey = (data) => data.some(({ label }) => measure(lettersOf(label)) * .8 + 10 > 330 / data.length);
export const chartTick = (value) => String(value).length > 9 ? value.toExponential(2) : String(value);

function wrap(label, capacity) {
  const lines = [];
  let line = "";
  let size = 0;
  for (const word of label.trim().split(/\s+/u)) {
    const letters = lettersOf(word);
    const wordWidth = measure(letters);
    if (size && size + letterWidth(" ") + wordWidth > capacity) {
      lines.push(line); line = ""; size = 0;
    }
    if (size) { line += " "; size += letterWidth(" "); }
    for (const letter of letters) {
      const advance = letterWidth(letter);
      if (size && size + advance > capacity) { lines.push(line); line = ""; size = 0; }
      line += letter; size += advance;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const overlaps = (a, b) => a.left < b.left + b.width + 5 && b.left < a.left + a.width + 5 &&
  a.top < b.top + b.height + 5 && b.top < a.top + a.height + 5;
const nearest = (nodes, x, y) => {
  const ranked = nodes.map((node) => {
    const [x1, y1, x2, y2] = node.coordinates;
    const dx = x - clamp(x, Math.min(x1, x2), Math.max(x1, x2));
    const dy = y - clamp(y, Math.min(y1, y2), Math.max(y1, y2));
    return { node, distance: Math.hypot(dx, dy) };
  }).sort((a, b) => a.distance - b.distance);
  return ranked[0]?.distance <= 42 && (!ranked[1] || ranked[1].distance - ranked[0].distance > 5) ? ranked[0].node : undefined;
};

function boundary(node, targetX, targetY) {
  const x = node.left + node.width / 2;
  const y = node.top + node.height / 2;
  const dx = targetX - x;
  const dy = targetY - y;
  const ratio = node.kind === "circle"
    ? Math.hypot(dx / (node.width / 2), dy / (node.height / 2))
    : Math.max(Math.abs(dx) / (node.width / 2), Math.abs(dy) / (node.height / 2));
  return ratio ? [x + dx / ratio, y + dy / ratio] : [x, y];
}

/** Bounded SVG layout shared by the board and the PDF renderer. Provider coordinates describe topology. */
export function layoutStudyDiagram(shapes) {
  const positioned = shapes.flatMap(({ kind, label, points }) => points ? [{ kind, label, coordinates:
    points.map((value, axis) => 36 + value * (axis % 2 ? 4.48 : 8.48)) }] : []);
  const nodes = positioned.filter(({ kind }) => kind !== "arrow" && kind !== "line").map(({ kind, label, coordinates }, index) => {
    const [x, y, x2, y2] = coordinates;
    const inside = kind === "circle" ? .68 : 1;
    const longest = Math.max(0, ...label.split(/\s+/u).map((word) => measure(lettersOf(word))));
    const width = clamp(Math.abs(x2 - x), clamp((longest + 24) / inside, 160, 260), WIDTH - 32);
    const textWidth = width * inside;
    const lines = wrap(label, textWidth - 24);
    const textHeight = lines.length * LINE + 14;
    const height = Math.max(Math.abs(y2 - y), kind === "circle" ? textHeight / .68 : textHeight, 38);
    return { kind, label, coordinates, lines, width, height, index: index + 1,
      left: clamp((x + x2 - width) / 2, 12, WIDTH - width - 12), top: clamp((y + y2 - height) / 2, 12, HEIGHT - height - 12) };
  });
  const crowded = nodes.some((node, i) => nodes.slice(i + 1).some((other) => overlaps(node, other)));
  let height = HEIGHT;
  if (crowded) {
    for (const node of nodes) {
      const column = (node.index - 1) % 3;
      const row = Math.floor((node.index - 1) / 3);
      node.width = 264;
      node.height = 96;
      node.left = 24 + column * 306;
      node.top = 24 + row * 120;
      node.lines = [String(node.index)];
    }
    height = 48 + Math.ceil(nodes.length / 3) * 120;
  }
  const links = positioned.filter(({ kind }) => kind === "arrow" || kind === "line").flatMap(({ kind, label, coordinates }) => {
    const [x, y, x2, y2] = coordinates;
    const from = nearest(nodes, x, y);
    const to = nearest(nodes, x2, y2);
    const linked = from && to && from !== to ? [from, to] : undefined;
    if (crowded && !linked) return label ? [{ kind, label }] : [];
    const middle = (node) => [node.left + node.width / 2, node.top + node.height / 2];
    const start = linked ? boundary(linked[0], ...middle(linked[1])) : [x, y];
    const end = linked ? boundary(linked[1], ...middle(linked[0])) : [x2, y2];
    return [{ kind, label, from: linked?.[0].label, to: linked?.[1].label, points: [...start, ...end] }];
  });
  const ys = [...nodes.flatMap((node) => [node.top, node.top + node.height]),
    ...links.flatMap(({ points }) => points ? [points[1], points[3]] : [])];
  const top = ys.length ? Math.max(0, Math.min(...ys) - 26) : 0;
  const bottom = ys.length ? Math.min(height, Math.max(...ys) + 26) : height;
  return { width: WIDTH, top, height: Math.max(52, bottom - top), fontSize: FONT, lineHeight: LINE, crowded, nodes, links };
}

const SKETCH_LABEL = 62;
const FILLER = /^(?:for example|for instance|in other words|in general|however|also|moreover|meanwhile|overall|as a result)$/i;
const SEQUENCE_WORD = /^(?:first|second|third|next|then|finally|last|after(?: that)?|before(?: that)?|step \d+)$/i;

/**
 * A small 2D sketch built from the words of an explanation, for a board step
 * whose provider reply had no diagram. Pure: the same text always gives the
 * same shapes, every coordinate stays on the 0-100 grid, and labels stay
 * within the length the board accepts.
 */
export function sketchFromText(explanation) {
  const text = String(explanation ?? "")
    .replace(/\s*\[s\d+\]/gi, "")
    .replace(/[<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return [];
  const clean = (part) => part
    .trim()
    .replace(/^(?:[-–—•]|\d+[.)])\s+/, "")
    .replace(/^(?:first|second|third|next|then|finally|last|after that|before that|step \d+)[,:]?\s+/i, "")
    .replace(/[.,!?。！？;:]+$/, "")
    .trim();
  const short = (part, max = SKETCH_LABEL) => {
    const value = clean(part);
    return value.length <= max ? value : value.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
  };
  const shape = (kind, label, points) => ({ kind, label, ...(points ? { points } : {}) });
  const sentences = text.split(/(?<=[.!?。！？])\s+|\n+/u).map((part) => part.trim()).filter(Boolean);
  const clauses = [...new Set(sentences
    .flatMap((sentence) => sentence.split(/\s*[,;:]\s*|\s+(?:and then|then|after that|so that)\s+/i))
    .map((part) => short(part))
    .filter((part) => part.length >= 3 && !FILLER.test(part) && !SEQUENCE_WORD.test(part)))];

  // A comparison is two ideas side by side.
  const compare = text.match(/\b(?:vs\.?|versus|compared (?:to|with)|whereas|unlike|differs? from)\b/i);
  if (compare && compare.index !== undefined) {
    const left = short(text.slice(0, compare.index).match(/[^.!?。！？]*$/)?.[0] ?? "", 64);
    const right = short(text.slice(compare.index + compare[0].length).match(/^[^.!?。！？]*/)?.[0] ?? "", 64);
    if (left && right) return [shape("box", left, [4, 20, 47, 78]), shape("box", right, [53, 20, 96, 78])];
  }

  // A cause and its effect read best as two cards joined by an arrow.
  const cause = text.match(/\b(?:because|so|therefore|thus|leads? to|results? in|causes?|which means)\b/i);
  if (cause && cause.index !== undefined) {
    const before = short(text.slice(0, cause.index), 64);
    const after = short(text.slice(cause.index + cause[0].length), 64);
    if (before && after) return [shape("box", before, [8, 12, 92, 38]),
      shape("arrow", "", [50, 38, 50, 58]),
      shape("highlight", after, [8, 58, 92, 84])];
  }

  const ordered = /\b(?:first|second|third|next|then|after(?: that)?|finally|before|begins?|starts?|ends?|stage|step)\b/i.test(text)
    || clauses.length >= 3;
  const items = clauses.slice(0, 4);
  if (ordered && items.length >= 2) {
    const step = 88 / items.length;
    const height = Math.min(16, step - 6);
    return items.flatMap((label, index) => {
      const top = 4 + index * step;
      return [shape(index === 0 ? "highlight" : "box", label, [14, top, 86, top + height]),
        ...(index < items.length - 1 ? [shape("arrow", "", [50, top + height, 50, top + step])] : [])];
    });
  }

  if (items.length === 1) return [shape("highlight", items[0], [8, 30, 92, 66])];
  // Two ideas with no named relation still get both of them on the board.
  return [shape("box", items[0], [6, 12, 94, 46]),
    shape("arrow", "", [50, 46, 50, 56]),
    shape("box", items[1], [6, 56, 94, 90])];
}
