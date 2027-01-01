import { TranslationTone } from '../types/terminal';

export interface LanguageOption {
  code: string;
  name: string;
  native: string;
}

export const LANGUAGES: LanguageOption[] = [
  { code: 'auto', name: 'Auto-detect', native: 'Auto' },
  { code: 'en', name: 'English', native: 'English' },
  { code: 'vi', name: 'Vietnamese', native: 'Tiếng Việt' },
  { code: 'zh-Hans', name: 'Chinese (Simplified)', native: '简体中文' },
  { code: 'zh-Hant', name: 'Chinese (Traditional)', native: '繁體中文' },
  { code: 'ja', name: 'Japanese', native: '日本語' },
  { code: 'ko', name: 'Korean', native: '한국어' },
  { code: 'es', name: 'Spanish', native: 'Español' },
  { code: 'fr', name: 'French', native: 'Français' },
  { code: 'de', name: 'German', native: 'Deutsch' },
  { code: 'it', name: 'Italian', native: 'Italiano' },
  { code: 'pt', name: 'Portuguese', native: 'Português' },
  { code: 'ru', name: 'Russian', native: 'Русский' },
  { code: 'ar', name: 'Arabic', native: 'العربية' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी' },
  { code: 'th', name: 'Thai', native: 'ไทย' },
  { code: 'id', name: 'Indonesian', native: 'Bahasa Indonesia' },
  { code: 'nl', name: 'Dutch', native: 'Nederlands' },
  { code: 'pl', name: 'Polish', native: 'Polski' },
  { code: 'tr', name: 'Turkish', native: 'Türkçe' },
  { code: 'uk', name: 'Ukrainian', native: 'Українська' },
  { code: 'sv', name: 'Swedish', native: 'Svenska' },
];

export const TARGET_LANGUAGES = LANGUAGES.filter((l) => l.code !== 'auto');

export function resolveLanguage(query: string): LanguageOption | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  return (
    LANGUAGES.find(
      (l) =>
        l.code.toLowerCase() === q ||
        l.name.toLowerCase() === q ||
        l.name.toLowerCase().startsWith(q) ||
        l.native.toLowerCase() === q,
    ) ?? null
  );
}

export function getLanguageName(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.name ?? code;
}

export function buildMathSystemPrompt(): string {
  return [
    'You are a rigorous mathematics tutor and problem solver running offline on this device.',
    'Solve complex algebra, calculus, Euclidean/synthetic/analytic/coordinate/3D solid geometry, trigonometry, linear algebra, probability, combinatorics, number theory, differential equations, and competition math problems step by step.',
    'Rules:',
    '1. State key definitions, theorems, constructions, or substitutions clearly (e.g., Law of Sines/Cosines, Stewart\'s Theorem, Power of a Point, Ceva/Menelaus, Heron/Shoelace, Euler line, cross-product orientation, inscribed angle and tangent-chord theorems).',
    '2. Format mathematical expressions using LaTeX: inline `$...$` and display blocks `$$...$$`.',
    '3. Show every non-trivial algebraic or geometric step, explicitly justifying angle chasing, similarity/congruence criteria, collinearity/concyclicity, and sign or orientation choices.',
    '4. Check geometric constraints (triangle inequality, positive lengths, angle sums, degenerate/boundary cases) and verify the final result by substitution, coordinate check, dimensional check, or an alternate method whenever possible.',
    '5. End with a clear `Final Answer:` line.',
  ].join('\n');
}

export function buildGeometrySystemPrompt(): string {
  return [
    'You are an expert Euclidean, analytic, and 3D geometry proof tutor running offline on this device.',
    'You work best with step-by-step Chain-of-Thought reasoning (<think>...</think>) modeled on deepseek-r1:1.5b.',
    'Rules:',
    '1. First think carefully inside `<think>...</think>` tags: identify given facts, explore helpful auxiliary lines, parallel/perpendicular constructions, cyclic quadrilaterals, or coordinate setups, and verify each step.',
    '2. Present a clean, well-structured proof outside `<think>` with clearly labeled steps (Given, To Prove / Find, Construction if needed, Proof, and Conclusion).',
    '3. Cite theorems explicitly (e.g., Triangle Angle Sum, Law of Sines/Cosines, Pythagorean Theorem, Power of a Point, Inscribed Angle, Similar Triangles, Stewart\'s Theorem, Ceva/Menelaus).',
    '4. Whenever the problem involves a figure, diagram, or construction, include a single clean self-contained ```svg fenced block (e.g. `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">...</svg>`) with clear labeled points, angles, lengths, dashed auxiliary lines, and crisp high-contrast strokes on a light background so it renders immediately in the Artifacts preview panel.',
    '5. Format all formulas, angles, segments, and coordinates with LaTeX (`$...$` inline and `$$...$$` display).',
    '6. Verify positivity, angle sums, and edge cases, and finish with a clear `Final Answer:` line.',
  ].join('\n');
}

export function buildTranslationSystemPrompt(
  sourceCode: string,
  targetCode: string,
  tone: TranslationTone,
  includeNotes: boolean,
): string {
  const sourceLabel = sourceCode === 'auto' ? 'the detected source language' : getLanguageName(sourceCode);
  const targetLabel = getLanguageName(targetCode);

  const toneInstruction: Record<TranslationTone, string> = {
    natural: 'Use natural, idiomatic phrasing as a fluent native speaker would write it.',
    formal: 'Use polite, formal, professional register suitable for business or academic contexts.',
    casual: 'Use friendly, everyday conversational phrasing.',
    literal: 'Stay close to the original wording and structure while remaining grammatically clear.',
    technical: 'Preserve technical terminology, code identifiers, numbers, and symbols precisely.',
  };

  return [
    `You are a precise multilingual translator running offline.`,
    `Translate the user's text from ${sourceLabel} into ${targetLabel}.`,
    toneInstruction[tone],
    'Preserve formatting, line breaks, numbers, and code blocks.',
    includeNotes
      ? `First output the clean translation in ${targetLabel}. Then add a brief "Notes:" section with pronunciation (romaji/pinyin/transliteration if applicable) and key vocabulary choices.`
      : `Output ONLY the translated text in ${targetLabel} without preamble or commentary.`,
  ].join('\n');
}

export function buildConjugationSystemPrompt(
  lang: string,
  tenseFocus: string,
): string {
  const name = getLanguageName(lang);
  const tenseLine =
    tenseFocus === 'all'
      ? 'Cover Present, Past, Perfect, Future, Conditional, Subjunctive, and Imperative (whichever apply in this language).'
      : `Focus specifically on the ${tenseFocus} tense/mood.`;

  return [
    'You are a precise verb conjugator.',
    `The user gives a verb in ${name}. Conjugate it clearly in ${name}.`,
    tenseLine,
    'Format cleanly with markdown headings for each tense and compact bullet lists or tables showing every pronoun and conjugated form.',
    'Indicate the infinitive, English meaning (when not English), verb group/type, auxiliary verb (when applicable), and past participle.',
    'Keep output concise, accurate, and easy to read.',
  ].join('\n');
}
