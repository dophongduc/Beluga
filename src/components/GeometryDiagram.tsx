import React, { memo, useState } from 'react';
import { GeometryDiagramData } from '../types/terminal';

interface GeometryDiagramProps {
  diagram: GeometryDiagramData;
}

export const GeometryDiagram: React.FC<GeometryDiagramProps> = memo(({ diagram }) => {
  const [showGrid, setShowGrid] = useState(true);
  const [showCircles, setShowCircles] = useState(true);
  const [showCenters, setShowCenters] = useState(true);

  const W = 440;
  const H = 260;
  const pad = 34;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const include = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };

  for (const p of diagram.points) {
    if (!showCenters && p.accent) continue;
    include(p.x, p.y);
  }
  for (const poly of diagram.polygons ?? []) {
    for (const p of poly.points) include(p.x, p.y);
  }
  for (const seg of diagram.segments ?? []) {
    include(seg.x1, seg.y1);
    include(seg.x2, seg.y2);
  }
  if (showCircles) {
    for (const c of diagram.circles ?? []) {
      include(c.cx - c.r, c.cy - c.r);
      include(c.cx + c.r, c.cy + c.r);
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) {
    minX = -5;
    maxX = 5;
    minY = -5;
    maxY = 5;
  }

  const dx = Math.max(1e-3, maxX - minX);
  const dy = Math.max(1e-3, maxY - minY);
  const scale = Math.min((W - pad * 2) / dx, (H - pad * 2) / dy);
  const cxWorld = (minX + maxX) / 2;
  const cyWorld = (minY + maxY) / 2;

  const sx = (x: number) => W / 2 + (x - cxWorld) * scale;
  const sy = (y: number) => H / 2 - (y - cyWorld) * scale;

  const rawStep = Math.max(dx, dy) / 6;
  const mag = 10 ** Math.floor(Math.log10(rawStep));
  const norm = rawStep / mag;
  const step = norm < 1.5 ? mag : norm < 3.5 ? 2 * mag : norm < 7.5 ? 5 * mag : 10 * mag;

  const gridLinesX: number[] = [];
  for (let gx = Math.floor((minX - step) / step) * step; gx <= maxX + step; gx += step) {
    const px = sx(gx);
    if (px >= 0 && px <= W) gridLinesX.push(gx);
  }
  const gridLinesY: number[] = [];
  for (let gy = Math.floor((minY - step) / step) * step; gy <= maxY + step; gy += step) {
    const py = sy(gy);
    if (py >= 0 && py <= H) gridLinesY.push(gy);
  }

  const hasCircles = (diagram.circles?.length ?? 0) > 0;
  const hasCenters = diagram.points.some((p) => p.accent);

  return (
    <div className="m3-tonal-card my-3 overflow-hidden rounded-2xl p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-2 pt-1 text-xs">
        <span className="font-md-mono truncate font-medium text-[var(--md-on-surface)]">{diagram.title}</span>
        <div className="apple-glass-subtle flex items-center gap-1 rounded-full p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className={`apple-pill-btn whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${
              showGrid
                ? 'apple-pill-active text-[var(--md-primary)]'
                : 'text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
            }`}
          >
            Grid
          </button>
          {hasCircles && (
            <button
              type="button"
              onClick={() => setShowCircles((v) => !v)}
              className={`apple-pill-btn whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${
                showCircles
                  ? 'apple-pill-active text-[var(--md-primary)]'
                  : 'text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
              }`}
            >
              Circles
            </button>
          )}
          {hasCenters && (
            <button
              type="button"
              onClick={() => setShowCenters((v) => !v)}
              className={`apple-pill-btn whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${
                showCenters
                  ? 'apple-pill-active text-[var(--md-primary)]'
                  : 'text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
              }`}
            >
              Centers
            </button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-2 py-2">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={diagram.title}
          className="mx-auto block h-auto w-full max-w-[540px]"
        >
          {showGrid && (
            <g stroke="var(--md-outline-var)" strokeOpacity="0.45" strokeWidth="1">
              {gridLinesX.map((gx) => (
                <line key={`gx-${gx}`} x1={sx(gx)} y1={0} x2={sx(gx)} y2={H} />
              ))}
              {gridLinesY.map((gy) => (
                <line key={`gy-${gy}`} x1={0} y1={sy(gy)} x2={W} y2={sy(gy)} />
              ))}
              {sx(0) >= 0 && sx(0) <= W && (
                <line x1={sx(0)} y1={0} x2={sx(0)} y2={H} stroke="var(--md-outline)" strokeOpacity="0.65" />
              )}
              {sy(0) >= 0 && sy(0) <= H && (
                <line x1={0} y1={sy(0)} x2={W} y2={sy(0)} stroke="var(--md-outline)" strokeOpacity="0.65" />
              )}
            </g>
          )}

          {showCircles &&
            diagram.circles?.map((c, idx) => (
              <circle
                key={`c-${idx}`}
                cx={sx(c.cx)}
                cy={sy(c.cy)}
                r={Math.max(1, c.r * scale)}
                fill="none"
                stroke={c.dashed ? 'var(--md-outline)' : 'var(--md-primary)'}
                strokeOpacity={c.dashed ? '0.65' : '0.9'}
                strokeWidth={c.dashed ? '1.35' : '2'}
                strokeDasharray={c.dashed ? '5 4' : undefined}
              />
            ))}

          {diagram.segments?.map((seg, idx) => (
            <line
              key={`s-${idx}`}
              x1={sx(seg.x1)}
              y1={sy(seg.y1)}
              x2={sx(seg.x2)}
              y2={sy(seg.y2)}
              stroke={seg.accent ? 'var(--md-primary-mid)' : 'var(--md-on-surface)'}
              strokeOpacity={seg.dashed ? '0.7' : '0.9'}
              strokeWidth={seg.accent ? '1.75' : '1.5'}
              strokeDasharray={seg.dashed ? '4 4' : undefined}
            />
          ))}

          {diagram.polygons?.map((poly, idx) => {
            const ptsStr = poly.points.map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ');
            return poly.closed !== false ? (
              <polygon
                key={`p-${idx}`}
                points={ptsStr}
                fill="var(--md-scrim-tint)"
                stroke="var(--md-primary)"
                strokeWidth="2.1"
                strokeLinejoin="round"
              />
            ) : (
              <polyline
                key={`p-${idx}`}
                points={ptsStr}
                fill="none"
                stroke="var(--md-primary)"
                strokeWidth="2.1"
              />
            );
          })}

          {diagram.points.map((p, idx) => {
            if (!showCenters && p.accent) return null;
            const px = sx(p.x);
            const py = sy(p.y);
            return (
              <g key={`pt-${idx}`}>
                <circle
                  cx={px}
                  cy={py}
                  r={p.accent ? 3.5 : 4}
                  fill={p.accent ? 'var(--md-primary-mid)' : 'var(--md-primary)'}
                  stroke="var(--md-surface)"
                  strokeWidth="1.5"
                />
                {p.label && (
                  <text
                    x={px + 7}
                    y={py - 6}
                    fontSize="11"
                    fontFamily="'JetBrains Mono', monospace"
                    fontWeight={p.accent ? '500' : '600'}
                    fill={p.accent ? 'var(--md-primary)' : 'var(--md-on-surface)'}
                  >
                    {p.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {diagram.caption && (
        <div className="px-3 pb-1 pt-2 text-xs text-[var(--md-on-surface-var)]">
          {diagram.caption}
        </div>
      )}
    </div>
  );
});
