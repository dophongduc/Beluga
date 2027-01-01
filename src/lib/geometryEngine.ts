import { GeometryDiagramData } from '../types/terminal';

export interface GeometryResult {
  ok: boolean;
  label: string;
  input: string;
  result: string;
  latex?: string;
  details?: string[];
  diagram?: GeometryDiagramData;
  error?: string;
}

const fmt = (n: number, digits = 6): string => {
  if (!Number.isFinite(n)) return String(n);
  if (Math.abs(n) < 1e-10) return '0';
  return Number(n.toPrecision(digits)).toString();
};

const toDeg = (rad: number) => (rad * 180) / Math.PI;
const toRad = (deg: number) => (deg * Math.PI) / 180;

function parseTuples(raw: string): number[][] {
  const tuples: number[][] = [];
  const regex = /\(\s*([^()]+)\s*\)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    const nums = match[1].split(',').map((s) => Number(s.trim()));
    if (nums.length === 0 || nums.some((v) => !Number.isFinite(v))) {
      throw new Error(`Invalid coordinate tuple: (${match[1]})`);
    }
    tuples.push(nums);
  }
  return tuples;
}

function parsePlainNumbers(raw: string): number[] {
  return raw
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((v) => Number.isFinite(v));
}

function buildTriangleFromPoints(
  input: string,
  A: { x: number; y: number },
  B: { x: number; y: number },
  C: { x: number; y: number },
): GeometryResult {
  const a = Math.hypot(B.x - C.x, B.y - C.y);
  const b = Math.hypot(A.x - C.x, A.y - C.y);
  const c = Math.hypot(A.x - B.x, A.y - B.y);
  const perimeter = a + b + c;
  const s = perimeter / 2;
  const signedArea = 0.5 * ((B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y));
  const area = Math.abs(signedArea);

  if (area < 1e-9) {
    return {
      ok: false,
      label: 'Triangle geometry',
      input,
      result: '',
      error: 'The three points are collinear (area = 0) and do not form a triangle.',
    };
  }

  const angleA = toDeg(Math.acos(Math.max(-1, Math.min(1, (b * b + c * c - a * a) / (2 * b * c)))));
  const angleB = toDeg(Math.acos(Math.max(-1, Math.min(1, (a * a + c * c - b * b) / (2 * a * c)))));
  const angleC = 180 - angleA - angleB;

  const inradius = area / s;
  const circumradius = (a * b * c) / (4 * area);

  // Classic centers
  const centroid = {
    x: (A.x + B.x + C.x) / 3,
    y: (A.y + B.y + C.y) / 3,
  };
  const incenter = {
    x: (a * A.x + b * B.x + c * C.x) / perimeter,
    y: (a * A.y + b * B.y + c * C.y) / perimeter,
  };

  const d = 2 * (A.x * (B.y - C.y) + B.x * (C.y - A.y) + C.x * (A.y - B.y));
  const circumcenter = {
    x:
      ((A.x * A.x + A.y * A.y) * (B.y - C.y) +
        (B.x * B.x + B.y * B.y) * (C.y - A.y) +
        (C.x * C.x + C.y * C.y) * (A.y - B.y)) /
      d,
    y:
      ((A.x * A.x + A.y * A.y) * (C.x - B.x) +
        (B.x * B.x + B.y * B.y) * (A.x - C.x) +
        (C.x * C.x + C.y * C.y) * (B.x - A.x)) /
      d,
  };

  // Orthocenter H = A + B + C - 2O
  const orthocenter = {
    x: A.x + B.x + C.x - 2 * circumcenter.x,
    y: A.y + B.y + C.y - 2 * circumcenter.y,
  };

  const maxAng = Math.max(angleA, angleB, angleC);
  const angleType = Math.abs(maxAng - 90) < 1e-4 ? 'Right' : maxAng > 90 ? 'Obtuse' : 'Acute';
  const sideType =
    Math.abs(a - b) < 1e-4 && Math.abs(b - c) < 1e-4
      ? 'Equilateral'
      : Math.abs(a - b) < 1e-4 || Math.abs(b - c) < 1e-4 || Math.abs(a - c) < 1e-4
        ? 'Isosceles'
        : 'Scalene';

  const eulerDist = Math.hypot(orthocenter.x - circumcenter.x, orthocenter.y - circumcenter.y);
  let eulerEq = 'O = G = H (equilateral — Euler line degenerate)';
  if (eulerDist > 1e-6) {
    if (Math.abs(orthocenter.x - circumcenter.x) < 1e-6) {
      eulerEq = `x = ${fmt(circumcenter.x)}`;
    } else {
      const m = (orthocenter.y - circumcenter.y) / (orthocenter.x - circumcenter.x);
      const intercept = circumcenter.y - m * circumcenter.x;
      eulerEq = `y = ${fmt(m)}x ${intercept >= 0 ? '+' : '-'} ${fmt(Math.abs(intercept))}`;
    }
  }

  return {
    ok: true,
    label: `${angleType} ${sideType} Triangle`,
    input,
    result: `Area = ${fmt(area)}, Perimeter = ${fmt(perimeter)}, r = ${fmt(inradius)}, R = ${fmt(circumradius)}`,
    latex: `K = ${fmt(area)}, \\quad P = ${fmt(perimeter)}, \\quad r = ${fmt(inradius)}, \\quad R = ${fmt(circumradius)}`,
    details: [
      `Sides: a = ${fmt(a)}, b = ${fmt(b)}, c = ${fmt(c)}`,
      `Angles: A = ${fmt(angleA)}°, B = ${fmt(angleB)}°, C = ${fmt(angleC)}°`,
      `Altitudes: ha = ${fmt((2 * area) / a)}, hb = ${fmt((2 * area) / b)}, hc = ${fmt((2 * area) / c)}`,
      `Centroid (G): (${fmt(centroid.x)}, ${fmt(centroid.y)})`,
      `Incenter (I): (${fmt(incenter.x)}, ${fmt(incenter.y)})`,
      `Circumcenter (O): (${fmt(circumcenter.x)}, ${fmt(circumcenter.y)})`,
      `Orthocenter (H): (${fmt(orthocenter.x)}, ${fmt(orthocenter.y)})`,
      `Euler line (O–G–H): ${eulerEq}`,
    ],
    diagram: {
      title: `${angleType} ${sideType} Triangle + Euler Line`,
      polygons: [{ points: [A, B, C], closed: true }],
      circles: [
        { cx: circumcenter.x, cy: circumcenter.y, r: circumradius, label: 'Circumcircle', dashed: true },
        { cx: incenter.x, cy: incenter.y, r: inradius, label: 'Incircle', dashed: true },
      ],
      segments:
        eulerDist > 1e-5
          ? [
              {
                x1: circumcenter.x,
                y1: circumcenter.y,
                x2: orthocenter.x,
                y2: orthocenter.y,
                dashed: true,
                accent: true,
                label: 'Euler line',
              },
            ]
          : [],
      points: [
        { ...A, label: 'A' },
        { ...B, label: 'B' },
        { ...C, label: 'C' },
        { ...centroid, label: 'G', accent: true },
        { ...circumcenter, label: 'O', accent: true },
        { ...incenter, label: 'I', accent: true },
        { ...orthocenter, label: 'H', accent: true },
      ],
      caption: `Circumcircle (R=${fmt(circumradius)}), Incircle (r=${fmt(inradius)}), Euler line O–G–H`,
    },
  };
}

function solveTriangle(argsRaw: string, input: string): GeometryResult {
  const tuples = parseTuples(argsRaw);
  if (tuples.length === 3 && tuples.every((t) => t.length === 2)) {
    return buildTriangleFromPoints(
      input,
      { x: tuples[0][0], y: tuples[0][1] },
      { x: tuples[1][0], y: tuples[1][1] },
      { x: tuples[2][0], y: tuples[2][1] },
    );
  }

  const nums = parsePlainNumbers(argsRaw);
  if (nums.length === 3) {
    const [a, b, c] = nums;
    if (a <= 0 || b <= 0 || c <= 0 || a + b <= c || a + c <= b || b + c <= a) {
      return {
        ok: false,
        label: 'Triangle inequality error',
        input,
        result: '',
        error: `Sides (${a}, ${b}, ${c}) do not satisfy the triangle inequality (sum of any two sides must exceed the third).`,
      };
    }
    // Place A at (0,0), B at (c,0), compute C from Law of Cosines
    const xC = (b * b + c * c - a * a) / (2 * c);
    const yC = Math.sqrt(Math.max(0, b * b - xC * xC));
    return buildTriangleFromPoints(input, { x: 0, y: 0 }, { x: c, y: 0 }, { x: xC, y: yC });
  }

  return {
    ok: false,
    label: 'Triangle solver',
    input,
    result: '',
    error: 'Use triangle(a, b, c) for sides OR triangle((x1,y1), (x2,y2), (x3,y3)) for vertices.',
  };
}

function solveTriangleSAS(argsRaw: string, input: string): GeometryResult {
  const nums = parsePlainNumbers(argsRaw);
  if (nums.length !== 3) {
    return { ok: false, label: 'SAS Triangle', input, result: '', error: 'Usage: sas(side1, angleDeg, side2)' };
  }
  const [b, angleDeg, c] = nums;
  if (b <= 0 || c <= 0 || angleDeg <= 0 || angleDeg >= 180) {
    return { ok: false, label: 'SAS Triangle', input, result: '', error: 'Sides must be positive and angle strictly between 0° and 180°.' };
  }
  const rad = toRad(angleDeg);
  return buildTriangleFromPoints(input, { x: 0, y: 0 }, { x: c, y: 0 }, { x: b * Math.cos(rad), y: b * Math.sin(rad) });
}

function solveCircleFrom3Points(argsRaw: string, input: string): GeometryResult {
  const pts = parseTuples(argsRaw);
  if (pts.length !== 3 || pts.some((p) => p.length !== 2)) {
    return { ok: false, label: 'Circle from 3 points', input, result: '', error: 'Usage: circle3((x1,y1), (x2,y2), (x3,y3))' };
  }
  const [p1, p2, p3] = pts.map(([x, y]) => ({ x, y }));
  const d = 2 * (p1.x * (p2.y - p3.y) + p2.x * (p3.y - p1.y) + p3.x * (p1.y - p2.y));
  if (Math.abs(d) < 1e-9) {
    return { ok: false, label: 'Circle from 3 points', input, result: '', error: 'The three points are collinear; no unique circle passes through them.' };
  }
  const cx =
    ((p1.x * p1.x + p1.y * p1.y) * (p2.y - p3.y) +
      (p2.x * p2.x + p2.y * p2.y) * (p3.y - p1.y) +
      (p3.x * p3.x + p3.y * p3.y) * (p1.y - p2.y)) /
    d;
  const cy =
    ((p1.x * p1.x + p1.y * p1.y) * (p3.x - p2.x) +
      (p2.x * p2.x + p2.y * p2.y) * (p1.x - p3.x) +
      (p3.x * p3.x + p3.y * p3.y) * (p2.x - p1.x)) /
    d;
  const r = Math.hypot(p1.x - cx, p1.y - cy);
  const hPart = cx >= 0 ? `(x - ${fmt(cx)})^2` : `(x + ${fmt(Math.abs(cx))})^2`;
  const kPart = cy >= 0 ? `(y - ${fmt(cy)})^2` : `(y + ${fmt(Math.abs(cy))})^2`;

  return {
    ok: true,
    label: 'Circumcircle from 3 points',
    input,
    result: `Center (${fmt(cx)}, ${fmt(cy)}), r = ${fmt(r)}`,
    latex: `${hPart} + ${kPart} = ${fmt(r * r)}`,
    details: [
      `Standard equation: ${hPart} + ${kPart} = ${fmt(r * r)}`,
      `Area: πr² = ${fmt(Math.PI * r * r)}`,
      `Circumference: 2πr = ${fmt(2 * Math.PI * r)}`,
    ],
    diagram: {
      title: 'Circle through 3 points',
      circles: [{ cx, cy, r }],
      points: [
        { ...p1, label: 'P₁' },
        { ...p2, label: 'P₂' },
        { ...p3, label: 'P₃' },
        { x: cx, y: cy, label: 'O', accent: true },
      ],
      segments: [{ x1: cx, y1: cy, x2: p1.x, y2: p1.y, dashed: true, accent: true }],
      caption: `Center O(${fmt(cx)}, ${fmt(cy)}), radius ${fmt(r)}`,
    },
  };
}

function solveCircleIntersection(argsRaw: string, input: string): GeometryResult {
  const tuples = parseTuples(argsRaw);
  if (tuples.length !== 2 || tuples.some((t) => t.length !== 3)) {
    return { ok: false, label: 'Circle-circle intersection', input, result: '', error: 'Usage: circles((x1,y1,r1), (x2,y2,r2))' };
  }
  const [[x1, y1, r1], [x2, y2, r2]] = tuples;
  if (r1 <= 0 || r2 <= 0) {
    return { ok: false, label: 'Circle-circle intersection', input, result: '', error: 'Radii must be positive.' };
  }

  const dist = Math.hypot(x2 - x1, y2 - y1);
  const details = [`Center distance d = ${fmt(dist)}`, `r₁ + r₂ = ${fmt(r1 + r2)}, |r₁ - r₂| = ${fmt(Math.abs(r1 - r2))}`];

  const baseDiagram: GeometryDiagramData = {
    title: 'Two Circles Relation',
    circles: [
      { cx: x1, cy: y1, r: r1, label: 'C₁' },
      { cx: x2, cy: y2, r: r2, label: 'C₂' },
    ],
    points: [
      { x: x1, y: y1, label: 'O₁', accent: true },
      { x: x2, y: y2, label: 'O₂', accent: true },
    ],
    segments: [{ x1, y1, x2, y2, dashed: true }],
  };

  if (dist < 1e-9 && Math.abs(r1 - r2) < 1e-9) {
    return { ok: true, label: 'Coincident circles', input, result: 'Infinitely many intersection points (identical circles)', details, diagram: baseDiagram };
  }
  if (dist > r1 + r2 + 1e-9) {
    return { ok: true, label: 'Separate circles (no intersection)', input, result: 'No intersection (externally disjoint)', details, diagram: baseDiagram };
  }
  if (dist < Math.abs(r1 - r2) - 1e-9) {
    return { ok: true, label: 'Nested circles (no intersection)', input, result: 'No intersection (one inside the other)', details, diagram: baseDiagram };
  }

  const a = (r1 * r1 - r2 * r2 + dist * dist) / (2 * dist);
  const hSq = Math.max(0, r1 * r1 - a * a);
  const h = Math.sqrt(hSq);
  const mx = x1 + (a * (x2 - x1)) / dist;
  const my = y1 + (a * (y2 - y1)) / dist;
  const ix1 = mx + (h * (y2 - y1)) / dist;
  const iy1 = my - (h * (x2 - x1)) / dist;
  const ix2 = mx - (h * (y2 - y1)) / dist;
  const iy2 = my + (h * (x2 - x1)) / dist;

  // Radical axis: 2(x2-x1)x + 2(y2-y1)y = r1^2 - r2^2 + x2^2 - x1^2 + y2^2 - y1^2
  const Acoef = 2 * (x2 - x1);
  const Bcoef = 2 * (y2 - y1);
  const Ccoef = r1 * r1 - r2 * r2 + x2 * x2 - x1 * x1 + y2 * y2 - y1 * y1;
  details.push(`Radical axis: ${fmt(Acoef)}x + ${fmt(Bcoef)}y = ${fmt(Ccoef)}`);

  if (h < 1e-7) {
    return {
      ok: true,
      label: Math.abs(dist - (r1 + r2)) < 1e-6 ? 'Externally tangent circles' : 'Internally tangent circles',
      input,
      result: `Tangent point (${fmt(mx)}, ${fmt(my)})`,
      latex: `P = (${fmt(mx)},\\, ${fmt(my)})`,
      details,
      diagram: {
        ...baseDiagram,
        points: [...baseDiagram.points, { x: mx, y: my, label: 'T', accent: true }],
        caption: `Tangent at T(${fmt(mx)}, ${fmt(my)})`,
      },
    };
  }

  const chord = 2 * h;
  details.push(`Common chord length: ${fmt(chord)}`);

  return {
    ok: true,
    label: 'Intersecting circles (2 points)',
    input,
    result: `(${fmt(ix1)}, ${fmt(iy1)}) and (${fmt(ix2)}, ${fmt(iy2)})`,
    latex: `P_1 = (${fmt(ix1)}, ${fmt(iy1)}), \\quad P_2 = (${fmt(ix2)}, ${fmt(iy2)})`,
    details,
    diagram: {
      ...baseDiagram,
      segments: [
        ...(baseDiagram.segments ?? []),
        { x1: ix1, y1: iy1, x2: ix2, y2: iy2, accent: true, label: 'Chord' },
      ],
      points: [
        ...baseDiagram.points,
        { x: ix1, y: iy1, label: 'P₁', accent: true },
        { x: ix2, y: iy2, label: 'P₂', accent: true },
      ],
      caption: `Common chord length ${fmt(chord)}`,
    },
  };
}

function solvePolygon(argsRaw: string, input: string): GeometryResult {
  const tuples = parseTuples(argsRaw);
  if (tuples.length >= 3 && tuples.every((t) => t.length === 2)) {
    const pts = tuples.map(([x, y]) => ({ x, y }));
    const n = pts.length;
    let signedArea = 0;
    let cxSum = 0;
    let cySum = 0;
    let perimeter = 0;
    let posCross = 0;
    let negCross = 0;

    for (let i = 0; i < n; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p0 = pts[(i - 1 + n) % n];
      const cross = p1.x * p2.y - p2.x * p1.y;
      signedArea += cross;
      cxSum += (p1.x + p2.x) * cross;
      cySum += (p1.y + p2.y) * cross;
      perimeter += Math.hypot(p2.x - p1.x, p2.y - p1.y);

      const v1x = p1.x - p0.x;
      const v1y = p1.y - p0.y;
      const v2x = p2.x - p1.x;
      const v2y = p2.y - p1.y;
      const turn = v1x * v2y - v1y * v2x;
      if (turn > 1e-8) posCross++;
      else if (turn < -1e-8) negCross++;
    }

    const area = Math.abs(signedArea) / 2;
    const isConvex = !(posCross > 0 && negCross > 0);
    const centroid =
      Math.abs(signedArea) > 1e-8
        ? { x: cxSum / (3 * signedArea), y: cySum / (3 * signedArea) }
        : { x: pts.reduce((a, b) => a + b.x, 0) / n, y: pts.reduce((a, b) => a + b.y, 0) / n };

    return {
      ok: true,
      label: `${isConvex ? 'Convex' : 'Concave'} ${n}-gon (Shoelace)`,
      input,
      result: `Area = ${fmt(area)}, Perimeter = ${fmt(perimeter)}`,
      latex: `K = ${fmt(area)}, \\quad P = ${fmt(perimeter)}`,
      details: [
        `Vertices: ${n}, Diagonals: ${(n * (n - 3)) / 2}`,
        `Centroid: (${fmt(centroid.x)}, ${fmt(centroid.y)})`,
        `Orientation: ${signedArea > 0 ? 'Counter-clockwise' : 'Clockwise'}`,
        `Interior angle sum: ${(n - 2) * 180}°`,
      ],
      diagram: {
        title: `${isConvex ? 'Convex' : 'Concave'} ${n}-gon`,
        polygons: [{ points: pts, closed: true }],
        points: [
          ...pts.map((p, i) => ({ ...p, label: `V${i + 1}` })),
          { ...centroid, label: 'G', accent: true },
        ],
        caption: `Area ${fmt(area)} · Perimeter ${fmt(perimeter)}`,
      },
    };
  }

  // Regular polygon: polygon(n, sideLength)
  const nums = parsePlainNumbers(argsRaw);
  if (nums.length === 2 && Number.isInteger(nums[0]) && nums[0] >= 3 && nums[1] > 0) {
    const [n, side] = nums;
    const apothem = side / (2 * Math.tan(Math.PI / n));
    const circumR = side / (2 * Math.sin(Math.PI / n));
    const perimeter = n * side;
    const area = 0.5 * perimeter * apothem;
    const interior = ((n - 2) * 180) / n;
    const exterior = 360 / n;
    const pts = Array.from({ length: n }, (_, i) => {
      const theta = (2 * Math.PI * i) / n - Math.PI / 2;
      return { x: circumR * Math.cos(theta), y: circumR * Math.sin(theta) };
    });

    return {
      ok: true,
      label: `Regular ${n}-gon`,
      input,
      result: `Area = ${fmt(area)}, Apothem = ${fmt(apothem)}, R = ${fmt(circumR)}`,
      latex: `K = \\frac{${n} s^2}{4\\tan(\\pi/${n})} = ${fmt(area)}`,
      details: [
        `Side s = ${fmt(side)}, Perimeter = ${fmt(perimeter)}`,
        `Interior angle = ${fmt(interior)}°, Exterior angle = ${fmt(exterior)}°`,
        `Apothem (inradius) = ${fmt(apothem)}, Circumradius = ${fmt(circumR)}`,
        `Diagonals = ${(n * (n - 3)) / 2}`,
      ],
      diagram: {
        title: `Regular ${n}-gon`,
        polygons: [{ points: pts, closed: true }],
        circles: [
          { cx: 0, cy: 0, r: circumR, dashed: true },
          { cx: 0, cy: 0, r: apothem, dashed: true },
        ],
        points: [
          ...pts.map((p, i) => ({ ...p, label: n <= 12 ? `V${i + 1}` : undefined })),
          { x: 0, y: 0, label: 'O', accent: true },
        ],
        caption: `Regular ${n}-gon · side ${fmt(side)}`,
      },
    };
  }

  return {
    ok: false,
    label: 'Polygon solver',
    input,
    result: '',
    error: 'Use polygon(n, side) for regular n-gons OR polygon((x1,y1), (x2,y2), ...) for coordinates.',
  };
}

function solveSolid(kind: string, argsRaw: string, input: string): GeometryResult {
  const nums = parsePlainNumbers(argsRaw);
  const k = kind.toLowerCase();

  if (k === 'sphere' && nums.length === 1 && nums[0] > 0) {
    const r = nums[0];
    const V = (4 / 3) * Math.PI * r ** 3;
    const S = 4 * Math.PI * r ** 2;
    return {
      ok: true,
      label: '3D Sphere',
      input,
      result: `Volume = ${fmt(V)}, Surface area = ${fmt(S)}`,
      latex: `V = \\frac{4}{3}\\pi r^3 = ${fmt(V)}, \\quad A = 4\\pi r^2 = ${fmt(S)}`,
      details: [`Radius r = ${fmt(r)}, Diameter d = ${fmt(2 * r)}, Great circle = ${fmt(2 * Math.PI * r)}`],
    };
  }

  if (k === 'cylinder' && nums.length === 2 && nums.every((v) => v > 0)) {
    const [r, h] = nums;
    const V = Math.PI * r * r * h;
    const lateral = 2 * Math.PI * r * h;
    const total = lateral + 2 * Math.PI * r * r;
    return {
      ok: true,
      label: '3D Cylinder',
      input,
      result: `Volume = ${fmt(V)}, Total surface area = ${fmt(total)}`,
      latex: `V = \\pi r^2 h = ${fmt(V)}, \\quad A = 2\\pi r(r + h) = ${fmt(total)}`,
      details: [`Lateral surface area = ${fmt(lateral)}, Base area = ${fmt(Math.PI * r * r)}`],
    };
  }

  if (k === 'cone' && nums.length === 2 && nums.every((v) => v > 0)) {
    const [r, h] = nums;
    const slant = Math.hypot(r, h);
    const V = (1 / 3) * Math.PI * r * r * h;
    const lateral = Math.PI * r * slant;
    const total = lateral + Math.PI * r * r;
    return {
      ok: true,
      label: '3D Right Circular Cone',
      input,
      result: `Volume = ${fmt(V)}, Surface area = ${fmt(total)}, Slant = ${fmt(slant)}`,
      latex: `V = \\frac{1}{3}\\pi r^2 h = ${fmt(V)}, \\quad \\ell = ${fmt(slant)}, \\quad A = ${fmt(total)}`,
      details: [`Lateral area = ${fmt(lateral)}, Half-apex angle = ${fmt(toDeg(Math.atan2(r, h)))}°`],
    };
  }

  if (k === 'frustum' && nums.length === 3 && nums.every((v) => v > 0)) {
    const [R, r, h] = nums;
    const slant = Math.hypot(R - r, h);
    const V = ((Math.PI * h) / 3) * (R * R + R * r + r * r);
    const lateral = Math.PI * (R + r) * slant;
    const total = lateral + Math.PI * (R * R + r * r);
    return {
      ok: true,
      label: '3D Conical Frustum',
      input,
      result: `Volume = ${fmt(V)}, Total surface area = ${fmt(total)}`,
      latex: `V = \\frac{\\pi h}{3}(R^2 + Rr + r^2) = ${fmt(V)}`,
      details: [`Slant height ℓ = ${fmt(slant)}, Lateral area = ${fmt(lateral)}`],
    };
  }

  if (k === 'torus' && nums.length === 2 && nums[0] > 0 && nums[1] > 0) {
    const [R, r] = nums;
    const V = 2 * Math.PI * Math.PI * R * r * r;
    const A = 4 * Math.PI * Math.PI * R * r;
    return {
      ok: true,
      label: '3D Torus',
      input,
      result: `Volume = ${fmt(V)}, Surface area = ${fmt(A)}`,
      latex: `V = 2\\pi^2 R r^2 = ${fmt(V)}, \\quad A = 4\\pi^2 R r = ${fmt(A)}`,
      details: [`Major radius R = ${fmt(R)}, Minor radius r = ${fmt(r)}`],
    };
  }

  if (k === 'tetrahedron' && nums.length === 1 && nums[0] > 0) {
    const a = nums[0];
    const V = a ** 3 / (6 * Math.SQRT2);
    const A = Math.sqrt(3) * a * a;
    const h = Math.sqrt(2 / 3) * a;
    const circR = (Math.sqrt(6) / 4) * a;
    const inR = a / Math.sqrt(24);
    const dihedral = toDeg(Math.acos(1 / 3));
    return {
      ok: true,
      label: 'Regular Tetrahedron',
      input,
      result: `Volume = ${fmt(V)}, Surface area = ${fmt(A)}`,
      latex: `V = \\frac{a^3}{6\\sqrt{2}} = ${fmt(V)}, \\quad A = a^2\\sqrt{3} = ${fmt(A)}`,
      details: [`Height = ${fmt(h)}, Circumradius = ${fmt(circR)}, Inradius = ${fmt(inR)}`, `Dihedral angle = ${fmt(dihedral)}°`],
    };
  }

  if (k === 'octahedron' && nums.length === 1 && nums[0] > 0) {
    const a = nums[0];
    const V = (Math.SQRT2 / 3) * a ** 3;
    const A = 2 * Math.sqrt(3) * a * a;
    const dihedral = toDeg(Math.acos(-1 / 3));
    return {
      ok: true,
      label: 'Regular Octahedron',
      input,
      result: `Volume = ${fmt(V)}, Surface area = ${fmt(A)}`,
      latex: `V = \\frac{\\sqrt{2}}{3}a^3 = ${fmt(V)}, \\quad A = 2a^2\\sqrt{3} = ${fmt(A)}`,
      details: [`Circumradius = ${fmt(a / Math.SQRT2)}, Inradius = ${fmt(a / Math.sqrt(6))}`, `Dihedral angle = ${fmt(dihedral)}°`],
    };
  }

  return {
    ok: false,
    label: '3D Geometry',
    input,
    result: '',
    error: 'Supported: sphere(r), cylinder(r,h), cone(r,h), frustum(R,r,h), torus(R,r), tetrahedron(a), octahedron(a)',
  };
}

function solveVec3(argsRaw: string, input: string): GeometryResult {
  const tuples = parseTuples(argsRaw);
  if (tuples.length !== 2 || tuples.some((t) => t.length !== 3)) {
    return { ok: false, label: '3D Vectors', input, result: '', error: 'Usage: vec3((x1,y1,z1), (x2,y2,z2))' };
  }
  const [u, v] = tuples;
  const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const cross = [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];
  const magU = Math.hypot(u[0], u[1], u[2]);
  const magV = Math.hypot(v[0], v[1], v[2]);
  const magCross = Math.hypot(cross[0], cross[1], cross[2]);
  const cosTheta = magU > 0 && magV > 0 ? Math.max(-1, Math.min(1, dot / (magU * magV))) : 1;
  const angleDeg = toDeg(Math.acos(cosTheta));
  const projScale = magV > 0 ? dot / (magV * magV) : 0;

  return {
    ok: true,
    label: '3D Vector Geometry',
    input,
    result: `u·v = ${fmt(dot)}, u×v = (${fmt(cross[0])}, ${fmt(cross[1])}, ${fmt(cross[2])}), θ = ${fmt(angleDeg)}°`,
    latex: `\\vec{u} \\cdot \\vec{v} = ${fmt(dot)}, \\quad \\vec{u} \\times \\vec{v} = (${fmt(cross[0])}, ${fmt(cross[1])}, ${fmt(cross[2])})`,
    details: [
      `|u| = ${fmt(magU)}, |v| = ${fmt(magV)}`,
      `Parallelogram area |u×v| = ${fmt(magCross)}, Triangle area = ${fmt(magCross / 2)}`,
      `Angle between vectors: ${fmt(angleDeg)}° (${fmt(Math.acos(cosTheta))} rad)`,
      `Projection of u onto v: (${fmt(projScale * v[0])}, ${fmt(projScale * v[1])}, ${fmt(projScale * v[2])})`,
    ],
  };
}

function solveLinePointDist(argsRaw: string, input: string): GeometryResult {
  const nums = parsePlainNumbers(argsRaw);
  // distpointline(px, py, A, B, C) for Ax + By + C = 0
  if (nums.length !== 5) {
    return {
      ok: false,
      label: 'Point-to-line distance',
      input,
      result: '',
      error: 'Usage: pointline(px, py, A, B, C) for line Ax + By + C = 0',
    };
  }
  const [px, py, A, B, C] = nums;
  const denom = Math.hypot(A, B);
  if (denom < 1e-10) {
    return { ok: false, label: 'Point-to-line distance', input, result: '', error: 'A and B cannot both be zero.' };
  }
  const dist = Math.abs(A * px + B * py + C) / denom;
  const factor = (A * px + B * py + C) / (A * A + B * B);
  const foot = { x: px - A * factor, y: py - B * factor };

  // Extend line segment across a nice view window around foot
  const dir = { x: -B / denom, y: A / denom };
  const span = Math.max(4, dist * 1.8);

  return {
    ok: true,
    label: 'Distance from point to line',
    input,
    result: `d = ${fmt(dist)}, Foot = (${fmt(foot.x)}, ${fmt(foot.y)})`,
    latex: `d = \\frac{|Ax_0 + By_0 + C|}{\\sqrt{A^2 + B^2}} = ${fmt(dist)}`,
    details: [
      `Line: ${fmt(A)}x + (${fmt(B)})y + (${fmt(C)}) = 0`,
      `Perpendicular foot H: (${fmt(foot.x)}, ${fmt(foot.y)})`,
    ],
    diagram: {
      title: 'Point to Line Distance',
      segments: [
        { x1: foot.x - dir.x * span, y1: foot.y - dir.y * span, x2: foot.x + dir.x * span, y2: foot.y + dir.y * span, label: 'Line' },
        { x1: px, y1: py, x2: foot.x, y2: foot.y, dashed: true, accent: true, label: `d=${fmt(dist)}` },
      ],
      points: [
        { x: px, y: py, label: 'P' },
        { ...foot, label: 'H', accent: true },
      ],
      caption: `Shortest distance d = ${fmt(dist)} to foot H(${fmt(foot.x)}, ${fmt(foot.y)})`,
    },
  };
}

export function runGeometry(rawInput: string): GeometryResult | null {
  const input = rawInput.trim();
  const match = input.match(/^([a-zA-Z0-9]+)\s*\(([\s\S]*)\)$/);
  if (!match) return null;

  const fn = match[1].toLowerCase();
  const args = match[2];

  try {
    switch (fn) {
      case 'triangle':
      case 'tri':
        return solveTriangle(args, input);
      case 'sas':
        return solveTriangleSAS(args, input);
      case 'circle3':
      case 'circumcircle':
        return solveCircleFrom3Points(args, input);
      case 'circles':
      case 'circleintersect':
        return solveCircleIntersection(args, input);
      case 'polygon':
      case 'poly':
        return solvePolygon(args, input);
      case 'sphere':
      case 'cylinder':
      case 'cone':
      case 'frustum':
      case 'torus':
      case 'tetrahedron':
      case 'octahedron':
        return solveSolid(fn, args, input);
      case 'vec3':
      case 'vector3':
        return solveVec3(args, input);
      case 'pointline':
        return solveLinePointDist(args, input);
      default:
        return null;
    }
  } catch (err) {
    return {
      ok: false,
      label: 'Geometry engine',
      input,
      result: '',
      error: err instanceof Error ? err.message : 'Could not parse geometry input.',
    };
  }
}

export const GEOMETRY_EXAMPLES = [
  'triangle((0,0), (7,0), (2,5))',
  'circles((0,0,3.5), (4.5,0,3))',
  'polygon(6, 4)',
  'circle3((0,0), (6,0), (2,4))',
  'pointline(3, 5, 1, -2, 1)',
  'vec3((1,2,3), (4,-5,6))',
  'torus(5, 1.5)',
  'tetrahedron(6)',
];
