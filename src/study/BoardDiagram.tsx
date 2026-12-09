import { useId } from "react";
import { chartNeedsKey, chartTick, layoutStudyDiagram } from "../shared/studyDiagram.mjs";
import type { Step, StudyChart } from "./contracts";

export function BoardDiagram({ shapes }: { shapes: Step["shapes"] }) {
  const marker = useId();
  if (!shapes.length) return null;
  const layout = layoutStudyDiagram(shapes);
  const labelledLinks = layout.links.filter(({ label }) => label);
  const items = shapes.filter(({ points }) => !points);
  return <div className="study-diagram-content">
    {(layout.nodes.length > 0 || layout.links.some(({ points }) => points)) &&
      <div className="study-drawing-scroll" tabIndex={0} role="region" aria-label="Diagram canvas">
        <svg className="study-drawing" viewBox={[0, layout.top, layout.width, layout.height].join(" ")} aria-hidden="true">
          <defs><marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M0 0 L10 5 L0 10 Z" fill="currentColor" />
          </marker></defs>
          {layout.links.map(({ kind, points }, index) => points && <line key={index} className="study-link" x1={points[0]} y1={points[1]} x2={points[2]} y2={points[3]}
            stroke="currentColor" strokeWidth="2.5" markerEnd={kind === "arrow" ? "url(#" + marker + ")" : undefined} />)}
          {layout.nodes.map(({ kind, left, top, width, height, lines, index }, order) => {
            const x = left + width / 2;
            const y = top + height / 2;
            return <g key={index} className={`study-node study-node-${kind}`} style={{ animationDelay: `${Math.min(order, 10) * 45}ms` }}>
              {kind === "circle" ? <ellipse cx={x} cy={y} rx={width / 2} ry={height / 2} fill="#e9efd9" stroke="currentColor" />
                : kind !== "text" && <rect x={left} y={top} width={width} height={height}
                  rx="10" fill={kind === "highlight" ? "#fff0d8" : "#e7efff"} stroke="currentColor" />}
              <text fontSize={layout.fontSize} fontWeight={kind === "highlight" ? 700 : 600} textAnchor="middle" fill="#26382c">
                {lines.map((line, row) => <tspan key={row} x={x} y={y + (row - (lines.length - 1) / 2) * layout.lineHeight + layout.fontSize / 3}>{line}</tspan>)}
              </text>
            </g>;
          })}
        </svg>
      </div>}
    {layout.nodes.length > 0 && <ol className={layout.crowded ? "study-visual-key" : "sr-only"} aria-label="Diagram labels">
      {layout.nodes.filter(({ label }) => label).map(({ index, label }) => <li key={index} value={index} dir="auto">{label}</li>)}
    </ol>}
    {labelledLinks.length > 0 && <ul className="study-visual-key" aria-label="Connections">
      {labelledLinks.map(({ label, from, to }, index) => <li key={index} dir="auto">
        {from && to && <strong>{from} &rarr; {to} &middot; </strong>}{label}
      </li>)}
    </ul>}
    {!!items.length && <ul className="study-diagram" aria-label="Key ideas">
      {items.map(({ label, kind }, index) => <li className={kind} key={index}>{label}</li>)}
    </ul>}
  </div>;
}

export function BoardChart({ chart }: { chart: StudyChart }) {
  const values = chart.data.map(({ value }) => value);
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const y = (value: number) => 196 - (value - low) / (high - low || 1) * 164;
  const w = 394 / chart.data.length;
  const x = (index: number) => 79 + (index + .5) * w;
  const zero = y(0);
  const ticks = [...new Set([low, 0, high])];
  const numbered = chartNeedsKey(chart.data);
  return <figure className="tutor-chart">
    <figcaption>{chart.yLabel} by {chart.xLabel}</figcaption>
    <svg viewBox="0 0 495 246" aria-hidden="true">
      <line x1="79" y1="32" x2="79" y2="196" stroke="currentColor" />
      {ticks.map((tick) => <g key={tick}>
        <line x1="79" y1={y(tick)} x2="473" y2={y(tick)} stroke="currentColor" opacity={tick === 0 ? 1 : .25} />
        <text x="74" y={y(tick) + 4} textAnchor="end">{chartTick(tick)}</text>
      </g>)}
      {chart.kind === "line" && <polyline points={chart.data.map(({ value }, index) => x(index) + "," + y(value)).join(" ")} fill="none" stroke="currentColor" strokeWidth="2" />}
      {chart.data.map(({ label, value }, index) => <g key={index}>
        <title>{`${label} — ${value}`}</title>
        {chart.kind === "bar"
          ? <rect x={x(index) - w * .27} y={Math.min(zero, y(value))} width={w * .54} height={Math.max(1, Math.abs(zero - y(value)))} fill="currentColor" opacity=".76" />
          : <circle cx={x(index)} cy={y(value)} r="4" fill="currentColor" />}
        <text x={x(index)} y="214" textAnchor="middle">{numbered ? index + 1 : label}</text>
      </g>)}
      {chart.xLabel.length <= 30 && <text x="276" y="240" textAnchor="middle">{chart.xLabel}</text>}
    </svg>
    <details open={numbered}><summary>View chart values</summary>
      <table><thead><tr><th>{chart.xLabel}</th><th>{chart.yLabel}</th></tr></thead>
        <tbody>{chart.data.map(({ label, value }, index) => <tr key={index}><th scope="row">{numbered ? `${index + 1}. ` : ""}{label}</th><td>{value}</td></tr>)}</tbody>
      </table>
    </details>
  </figure>;
}
