import { create, all, MathJsInstance, MathNode } from 'mathjs';
import { GeometryDiagramData } from '../types/terminal';
import { runGeometry } from './geometryEngine';

const math: MathJsInstance = create(all, {
  number: 'number',
  precision: 14,
});

const MAX_EXPR_LENGTH = 500;
const MAX_NESTING_DEPTH = 24;
const MAX_INTEGRAL_STEPS = 2000;
const MAX_FACTORIAL_ARG = 170;
const MAX_MATRIX_DIM = 32;

const BLOCKED_MATH_FNS = new Set([
  'import',
  'createUnit',
  'evaluate',
  'eval',
  'parse',
  'compile',
  'resolve',
  'reviver',
  'chain',
  'range',
  'help',
  'typed',
  'config',
  'parser',
  'symbolicEqual',
  'rationalize',
]);

const BLOCKED_PROPS = new Set(['constructor', '__proto__', 'prototype']);
const MATRIX_SIZE_FNS = new Set(['ones', 'zeros', 'identity', 'eye', 'diag']);
const COMBINATORIC_FNS = new Set(['combinations', 'permutations']);

function validateMathExpression(expr: string): string | null {
  if (expr.length > MAX_EXPR_LENGTH) {
    return `Expression exceeds the ${MAX_EXPR_LENGTH}-character limit.`;
  }

  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (quote) {
      if (ch === quote && expr[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') {
      depth += 1;
      if (depth > MAX_NESTING_DEPTH) {
        return `Expression nesting exceeds the maximum depth of ${MAX_NESTING_DEPTH}.`;
      }
    } else if (ch === ')' || ch === ']' || ch === '}') {
      depth -= 1;
      if (depth < 0) return 'Unmatched closing bracket in expression.';
    }
  }

  let parsed: MathNode | MathNode[];
  try {
    parsed = math.parse(expr);
  } catch {
    return null;
  }

  const roots = Array.isArray(parsed) ? parsed : [parsed];
  let violation: string | null = null;
  for (const root of roots) root.traverse((node: unknown) => {
    if (violation) return;
    const n = node as unknown as {
      type: string;
      fn?: { name?: string; type?: string; object?: unknown; index?: unknown } | string;
      op?: string;
      args?: Array<{ type?: string; value?: unknown }>;
      index?: { dimensions?: Array<{ type?: string; value?: unknown }> };
      name?: string;
    };

    if (n.type === 'SymbolNode' && n.name && BLOCKED_PROPS.has(n.name)) {
      violation = `Identifier "${n.name}" is not allowed.`;
      return;
    }

    if (n.type === 'AccessorNode') {
      const dims = n.index?.dimensions ?? [];
      for (const dim of dims) {
        if (typeof dim.value === 'string' && BLOCKED_PROPS.has(dim.value)) {
          violation = `Property "${dim.value}" is not allowed.`;
          return;
        }
        if (typeof dim.value === 'string' && BLOCKED_MATH_FNS.has(dim.value)) {
          violation = `Function "${dim.value}" is not allowed.`;
          return;
        }
      }
    }

    if (n.type === 'FunctionNode' && typeof n.fn === 'object' && n.fn) {
      const fnName = n.fn.name ?? '';
      if (BLOCKED_MATH_FNS.has(fnName)) {
        violation = `Function "${fnName}" is disabled for safety.`;
        return;
      }
      if (fnName === 'factorial' || COMBINATORIC_FNS.has(fnName)) {
        for (const arg of n.args ?? []) {
          if (arg.type === 'ConstantNode' && Number(arg.value) > MAX_FACTORIAL_ARG) {
            violation = `${fnName} arguments must be ${MAX_FACTORIAL_ARG} or smaller.`;
            return;
          }
        }
      }
      if (MATRIX_SIZE_FNS.has(fnName)) {
        for (const arg of n.args ?? []) {
          if (arg.type === 'ConstantNode' && Number(arg.value) > MAX_MATRIX_DIM) {
            violation = `${fnName} dimensions must be ${MAX_MATRIX_DIM} or smaller.`;
            return;
          }
        }
      }
    }

    if (n.type === 'OperatorNode' && n.fn === 'factorial') {
      const arg = n.args?.[0];
      if (arg && arg.type === 'ConstantNode' && Number(arg.value) > MAX_FACTORIAL_ARG) {
        violation = `Factorial argument must be ${MAX_FACTORIAL_ARG} or smaller.`;
      }
    }
  });

  return violation;
}

export interface LocalMathResult {
  ok: boolean;
  label: string;
  input: string;
  result: string;
  latex?: string;
  details?: string[];
  diagram?: GeometryDiagramData;
  error?: string;
}

function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (Math.abs(n) < 1e-12) return '0';
  if (Number.isInteger(n)) return String(n);
  return Number(n.toPrecision(12)).toString();
}

function primeFactorize(nRaw: number): LocalMathResult {
  if (!Number.isSafeInteger(Math.floor(Math.abs(nRaw)))) {
    return {
      ok: false,
      label: 'Prime factorization',
      input: `factor(${nRaw})`,
      result: '',
      error: 'Enter an integer between 2 and 100,000,000,000,000.',
    };
  }
  const n = Math.floor(Math.abs(nRaw));
  if (!Number.isFinite(n) || n < 2 || n > 1e14) {
    return {
      ok: false,
      label: 'Prime factorization',
      input: `factor(${nRaw})`,
      result: '',
      error: 'Enter an integer between 2 and 100,000,000,000,000.',
    };
  }

  let remaining = n;
  const counts = new Map<number, number>();
  let d = 2;
  while (d * d <= remaining) {
    while (remaining % d === 0) {
      counts.set(d, (counts.get(d) ?? 0) + 1);
      remaining = Math.floor(remaining / d);
    }
    d = d === 2 ? 3 : d + 2;
  }
  if (remaining > 1) {
    counts.set(remaining, (counts.get(remaining) ?? 0) + 1);
  }

  const factors = Array.from(counts.entries()).map(([p, exp]) => (exp === 1 ? `${p}` : `${p}^${exp}`));
  const latexFactors = Array.from(counts.entries()).map(([p, exp]) => (exp === 1 ? `${p}` : `${p}^{${exp}}`));
  const isPrime = counts.size === 1 && Array.from(counts.values())[0] === 1;

  return {
    ok: true,
    label: isPrime ? 'Prime check' : 'Prime factorization',
    input: `factor(${n})`,
    result: isPrime ? `${n} is prime` : factors.join(' * '),
    latex: isPrime ? `${n}\\text{ is prime}` : latexFactors.join(' \\cdot '),
  };
}

/**
 * Composite Simpson's rule numerical definite integral (offline, deterministic).
 */
function numericalIntegrate(expr: string, variable: string, a: number, b: number, n = 1000): LocalMathResult {
  const validationError = validateMathExpression(expr);
  if (validationError) {
    return {
      ok: false,
      label: 'Definite integral',
      input: `integrate(${expr}, ${variable}, ${a}, ${b})`,
      result: '',
      error: validationError,
    };
  }
  const compiled = math.compile(expr);
  const clamped = Math.min(Math.max(2, Math.floor(Number.isFinite(n) ? n : 1000)), MAX_INTEGRAL_STEPS);
  const steps = clamped % 2 === 0 ? clamped : clamped + 1;
  const h = (b - a) / steps;
  const evalAt = (x: number) => {
    const val = compiled.evaluate({ [variable]: x });
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      throw new Error(`Expression is undefined or non-real at ${variable} = ${x}.`);
    }
    return val;
  };

  let sum = evalAt(a) + evalAt(b);
  for (let i = 1; i < steps; i++) {
    sum += (i % 2 === 0 ? 2 : 4) * evalAt(a + i * h);
  }
  const value = (h / 3) * sum;
  const formatted = formatNumber(value);

  return {
    ok: true,
    label: 'Definite integral (Simpson, n=1000)',
    input: `integrate(${expr}, ${variable}, ${a}, ${b})`,
    result: formatted,
    latex: `\\int_{${a}}^{${b}} ${safeToTex(expr)}\\,d${variable} \\approx ${formatted}`,
  };
}

/**
 * Solve linear or quadratic equations symbolically & numerically in one variable.
 */
function solveEquation(equation: string, variable = 'x'): LocalMathResult {
  const sides = equation.split('=');
  if (sides.length !== 2) {
    return {
      ok: false,
      label: 'Equation solver',
      input: equation,
      result: '',
      error: 'Equation must contain exactly one "=" sign, e.g. 2x^2 - 5x + 2 = 0.',
    };
  }

  const normalized = `(${sides[0].trim()}) - (${sides[1].trim()})`;
  const validationError = validateMathExpression(normalized);
  if (validationError) {
    return {
      ok: false,
      label: 'Equation solver',
      input: equation,
      result: '',
      error: validationError,
    };
  }
  const f = math.compile(normalized);
  const evalF = (x: number) => Number(f.evaluate({ [variable]: x }));

  // Check if polynomial of degree <= 2 by sampling f(0), f(1), f(-1), f(2), f(-2)
  const y0 = evalF(0);
  const y1 = evalF(1);
  const ym1 = evalF(-1);
  const y2 = evalF(2);
  const ym2 = evalF(-2);

  const c = y0;
  const a = (y1 + ym1 - 2 * y0) / 2;
  const b = (y1 - ym1) / 2;

  const isQuadraticOrLinear =
    [y0, y1, ym1, y2, ym2].every(Number.isFinite) &&
    Math.abs(a * 4 + b * 2 + c - y2) < 1e-7 &&
    Math.abs(a * 4 - b * 2 + c - ym2) < 1e-7;

  if (isQuadraticOrLinear) {
    if (Math.abs(a) < 1e-11) {
      if (Math.abs(b) < 1e-11) {
        return {
          ok: true,
          label: 'Linear equation',
          input: equation,
          result: Math.abs(c) < 1e-11 ? 'Infinite solutions (identity)' : 'No solution (contradiction)',
        };
      }
      const root = formatNumber(-c / b);
      return {
        ok: true,
        label: 'Linear equation',
        input: equation,
        result: `${variable} = ${root}`,
        latex: `${variable} = ${root}`,
        details: [`Standard form: ${formatNumber(b)}${variable} + (${formatNumber(c)}) = 0`],
      };
    }

    const disc = b * b - 4 * a * c;
    const details = [
      `Standard form: ${formatNumber(a)}${variable}^2 + (${formatNumber(b)})${variable} + (${formatNumber(c)}) = 0`,
      `Discriminant Δ = b^2 - 4ac = ${formatNumber(disc)}`,
    ];

    if (disc > 1e-12) {
      const sqrtD = Math.sqrt(disc);
      const r1 = formatNumber((-b - sqrtD) / (2 * a));
      const r2 = formatNumber((-b + sqrtD) / (2 * a));
      return {
        ok: true,
        label: 'Quadratic equation (2 real roots)',
        input: equation,
        result: `${variable} = ${r1}, ${variable} = ${r2}`,
        latex: `${variable}_1 = ${r1}, \\quad ${variable}_2 = ${r2}`,
        details,
      };
    }
    if (Math.abs(disc) <= 1e-12) {
      const r = formatNumber(-b / (2 * a));
      return {
        ok: true,
        label: 'Quadratic equation (repeated root)',
        input: equation,
        result: `${variable} = ${r}`,
        latex: `${variable} = ${r}`,
        details,
      };
    }
    const real = formatNumber(-b / (2 * a));
    const imag = formatNumber(Math.sqrt(-disc) / Math.abs(2 * a));
    return {
      ok: true,
      label: 'Quadratic equation (2 complex roots)',
      input: equation,
      result: `${variable} = ${real} ± ${imag}i`,
      latex: `${variable} = ${real} \\pm ${imag}i`,
      details,
    };
  }

  // Fallback: Newton-Raphson numerical root search across several starting guesses
  const df = math.derivative(normalized, variable).compile();
  const roots: number[] = [];
  for (const start of [-100, -20, -5, -1, -0.25, 0.25, 1, 2, 5, 20, 100]) {
    let x = start;
    for (let iter = 0; iter < 60; iter++) {
      const fx = evalF(x);
      const dfx = Number(df.evaluate({ [variable]: x }));
      if (!Number.isFinite(fx) || !Number.isFinite(dfx) || Math.abs(dfx) < 1e-12) break;
      const next = x - fx / dfx;
      if (!Number.isFinite(next)) break;
      if (Math.abs(next - x) < 1e-10 && Math.abs(evalF(next)) < 1e-8) {
        if (!roots.some((r) => Math.abs(r - next) < 1e-5)) {
          roots.push(next);
        }
        break;
      }
      x = next;
    }
  }

  roots.sort((p, q) => p - q);
  if (roots.length === 0) {
    return {
      ok: false,
      label: 'Numerical solver',
      input: equation,
      result: '',
      error: 'No real roots found automatically. Let the local AI model derive it step by step.',
    };
  }

  const formatted = roots.map((r) => `${variable} = ${formatNumber(r)}`).join(', ');
  return {
    ok: true,
    label: 'Numerical root(s) (Newton-Raphson)',
    input: equation,
    result: formatted,
    latex: roots.map((r) => `${variable} \\approx ${formatNumber(r)}`).join(', \\quad '),
    details: ['Found via offline Newton-Raphson iteration from multiple initial guesses.'],
  };
}

function safeToTex(expr: string): string {
  try {
    return math.parse(expr).toTex();
  } catch {
    return expr;
  }
}

export function runLocalMath(rawInput: string): LocalMathResult {
  const input = rawInput.trim();
  if (!input) {
    return {
      ok: false,
      label: 'Math solver',
      input,
      result: '',
      error: 'Provide an expression, equation, derivative, integral, matrix, or unit conversion.',
    };
  }

  if (input.length > MAX_EXPR_LENGTH) {
    return {
      ok: false,
      label: 'Math solver',
      input: input.slice(0, MAX_EXPR_LENGTH),
      result: '',
      error: `Expression exceeds the ${MAX_EXPR_LENGTH}-character limit.`,
    };
  }

  try {
    // 0. Computational geometry (triangles, circles, polygons, 3D solids, vectors, point-line)
    const geo = runGeometry(input);
    if (geo) {
      return geo;
    }

    // 1. Prime factorization: factor(12345) or factor 12345
    const factorMatch = input.match(/^factor\s*(?:\(\s*(-?\d+)\s*\)|(-?\d+))$/i);
    if (factorMatch) {
      return primeFactorize(Number(factorMatch[1] ?? factorMatch[2]));
    }

    // 2. Definite integral: integrate(x^2, x, 0, 3)
    const intMatch = input.match(/^integrate\s*\(\s*([^,]+)\s*,\s*([a-zA-Z])\s*,\s*([^,]+)\s*,\s*([^)]+)\s*\)$/i);
    if (intMatch) {
      const expr = intMatch[1].trim().replace(/^['"]|['"]$/g, '');
      const variable = intMatch[2].trim();
      const boundAExpr = intMatch[3].trim();
      const boundBExpr = intMatch[4].trim();
      const boundErr = validateMathExpression(boundAExpr) || validateMathExpression(boundBExpr);
      if (boundErr) {
        return { ok: false, label: 'Definite integral', input, result: '', error: boundErr };
      }
      const a = Number(math.evaluate(boundAExpr));
      const b = Number(math.evaluate(boundBExpr));
      if (!Number.isFinite(a) || !Number.isFinite(b)) {
        return { ok: false, label: 'Definite integral', input, result: '', error: 'Integration bounds must evaluate to real numbers.' };
      }
      return numericalIntegrate(expr, variable, a, b);
    }

    // 3. Equation solver: solve(2x^2 - 5x + 2 = 0, x) OR raw equation like "2x^2 - 5x + 2 = 0"
    const solveFnMatch = input.match(/^solve\s*\(\s*([^,]+)(?:\s*,\s*([a-zA-Z]))?\s*\)$/i);
    if (solveFnMatch) {
      const eq = solveFnMatch[1].trim().replace(/^['"]|['"]$/g, '');
      const variable = (solveFnMatch[2] || 'x').trim();
      return solveEquation(eq, variable);
    }
    if (/^[0-9a-zA-Z+\-*/^().\s]+=[0-9a-zA-Z+\-*/^().\s]+$/.test(input) && /[a-zA-Z]/.test(input)) {
      return solveEquation(input, 'x');
    }

    // 4. Symbolic derivative: derivative('x^3 * sin(x)', 'x') OR derivative(x^3*sin(x), x)
    const derivMatch = input.match(/^derivative\s*\(\s*([^,]+)(?:\s*,\s*['"]?([a-zA-Z])['"]?)?\s*\)$/i);
    if (derivMatch) {
      const expr = derivMatch[1].trim().replace(/^['"]|['"]$/g, '');
      const variable = (derivMatch[2] || 'x').trim();
      const validationError = validateMathExpression(expr);
      if (validationError) {
        return { ok: false, label: 'Symbolic derivative', input, result: '', error: validationError };
      }
      const node = math.derivative(expr, variable);
      const simplified = math.simplify(node);
      return {
        ok: true,
        label: `Symbolic derivative w.r.t. ${variable}`,
        input,
        result: simplified.toString(),
        latex: `\\frac{d}{d${variable}}\\left(${safeToTex(expr)}\\right) = ${simplified.toTex()}`,
      };
    }

    // 5. Symbolic simplify: simplify('2x^2 + 3x + x^2 - x') OR simplify(2x + 3x)
    const simpMatch = input.match(/^simplify\s*\(\s*(.+)\s*\)$/i);
    if (simpMatch) {
      const expr = simpMatch[1].trim().replace(/^['"]|['"]$/g, '');
      const validationError = validateMathExpression(expr);
      if (validationError) {
        return { ok: false, label: 'Symbolic simplification', input, result: '', error: validationError };
      }
      const simplified = math.simplify(expr);
      return {
        ok: true,
        label: 'Symbolic simplification',
        input,
        result: simplified.toString(),
        latex: `${safeToTex(expr)} = ${simplified.toTex()}`,
      };
    }

    // 6. Standard mathjs evaluation (arithmetic, matrices, complex, units, stats, combinatorics)
    const validationError = validateMathExpression(input);
    if (validationError) {
      return { ok: false, label: 'Local math engine', input, result: '', error: validationError };
    }
    const evaluated = math.evaluate(input);
    let formatted: string;
    let latex: string | undefined;

    if (typeof evaluated === 'number') {
      formatted = formatNumber(evaluated);
      latex = `${safeToTex(input)} = ${formatted}`;
    } else if (typeof evaluated === 'boolean' || typeof evaluated === 'string') {
      formatted = String(evaluated);
    } else {
      formatted = math.format(evaluated, { precision: 12 });
    }

    return {
      ok: true,
      label: 'Exact local computation',
      input,
      result: formatted,
      latex,
    };
  } catch (err) {
    return {
      ok: false,
      label: 'Local math engine',
      input,
      result: '',
      error: err instanceof Error ? err.message : 'Unable to parse expression locally.',
    };
  }
}

/**
 * Only attempt automatic local math verification when the prompt clearly looks like
 * a standalone expression, equation, or symbolic function call (not a long word problem).
 */
export function tryAutoVerifyMath(prompt: string): LocalMathResult | null {
  const trimmed = prompt.trim();
  if (!trimmed || trimmed.length > 140) return null;

  const isExplicitFn =
    /^(factor|integrate|solve|derivative|simplify|det|inv|eigs|transpose|sqrt|cbrt|log|ln|sin|cos|tan|factorial|gcd|lcm|combinations|permutations|mean|std|variance|triangle|tri|sas|circle3|circumcircle|circles|circleintersect|polygon|poly|sphere|cylinder|cone|frustum|torus|tetrahedron|octahedron|vec3|vector3|pointline)\s*\(/i.test(
      trimmed,
    );
  const isEquation = /^[0-9a-zA-Z+\-*/^().\s]+=[0-9a-zA-Z+\-*/^().\s]+$/.test(trimmed) && /[0-9]/.test(trimmed);
  const isPureExpr = /^[0-9+\-*/^().%\s!]+$/.test(trimmed) && /[+\-*/^!%]/.test(trimmed);
  const isUnitConv = /^\d+(?:\.\d+)?\s*[a-zA-Z°/^\s]+to\s+[a-zA-Z°/^\s]+$/i.test(trimmed);

  if (!isExplicitFn && !isEquation && !isPureExpr && !isUnitConv) {
    return null;
  }

  const res = runLocalMath(trimmed);
  return res.ok ? res : null;
}

export const MATH_EXAMPLES = [
  "derivative('x^3 * sin(x)', 'x')",
  "integrate('e^(-x^2)', 'x', 0, 2)",
  '2x^2 - 5x + 2 = 0',
  'det([[2, -1, 0], [-1, 2, -1], [0, -1, 2]])',
  'factor(202608)',
  '(3 + 4i)^5',
];
