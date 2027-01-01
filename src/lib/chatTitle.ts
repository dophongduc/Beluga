import { ChatMessage, WorkspaceMode } from '../types/terminal';

const MAX_TITLE_LEN = 42;

const GREETING_ONLY_RE =
  /^(hi+|hello+|hey+|yo+|hola|bonjour|xin chao|good\s+(morning|afternoon|evening)|help|test|ping|ok|okay|thanks|thank you)[!.,?\s]*$/i;

const LEADING_FILLER_PATTERNS: RegExp[] = [
  /^(please\s+)?(can|could|would|will)\s+you\s+(please\s+)?/i,
  /^(i\s+(want|need|would\s+like)\s+(you\s+)?to\s+)/i,
  /^(help\s+me\s+(to\s+)?)/i,
  /^(tell\s+me\s+(about\s+)?)/i,
  /^(give\s+me\s+(a|an|some)\s+)/i,
  /^(show\s+me\s+(how\s+to\s+)?)/i,
  /^(explain\s+(to\s+me\s+)?(how\s+to\s+|what\s+is\s+|why\s+|about\s+)?)/i,
  /^(what\s+is\s+(the\s+)?(difference\s+between\s+)?)/i,
  /^(how\s+(do\s+i|can\s+i|to)\s+)/i,
  /^(write\s+(me\s+)?(a|an)\s+)/i,
  /^(create\s+(me\s+)?(a|an)\s+)/i,
  /^(make\s+(me\s+)?(a|an)\s+)/i,
  /^(summarize\s+(this|the\s+following)(\s+text|\s+article|\s+notes)?[:\s-]*)/i,
];

const GENERIC_HEADINGS = new Set([
  'answer',
  'summary',
  'overview',
  'introduction',
  'intro',
  'conclusion',
  'solution',
  'steps',
  'step-by-step',
  'step by step',
  'explanation',
  'result',
  'results',
  'output',
  'response',
  'notes',
  'example',
  'examples',
  'key takeaways',
  'takeaways',
  'thought process',
]);

function stripThinkBlocks(text: string): string {
  return text.replace(/<think>[\s\S]*?(<\/think>|$)/gi, ' ').trim();
}

function stripMarkdownAndNoise(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s+/gm, '')
    .replace(/[*_~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function clampOnWordBoundary(text: string, maxLen = MAX_TITLE_LEN): string {
  const clean = text.replace(/\s+/g, ' ').trim().replace(/[,:;\-–—\s]+$/, '');
  if (!clean) return 'New chat';
  if (clean.length <= maxLen) return capitalizeFirst(clean);

  const sliced = clean.slice(0, maxLen + 1);
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace >= Math.floor(maxLen * 0.52) ? sliced.slice(0, lastSpace) : clean.slice(0, maxLen);
  return capitalizeFirst(cut.replace(/[,:;\-–—.?\s]+$/, ''));
}

function capitalizeFirst(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function stripFillerPrefixes(raw: string): string {
  let out = raw.trim();
  for (let pass = 0; pass < 2; pass += 1) {
    for (const re of LEADING_FILLER_PATTERNS) {
      const next = out.replace(re, '').trim();
      if (next.length >= 6) {
        out = next;
      }
    }
  }
  return out.replace(/^(a|an|the)\s+/i, (match, _article, offset) =>
    offset === 0 && out.length > 18 ? '' : match,
  ).trim();
}

function extractFirstClause(raw: string): string {
  const firstLine = raw.split(/\r?\n/).find((l) => l.trim().length > 0) ?? raw;
  const sentenceBreak = firstLine.match(/^(.{8,}?)[?!.]+(?:\s|$)/);
  return (sentenceBreak ? sentenceBreak[1] : firstLine).trim();
}

function extractCodeLanguage(content: string): string | null {
  const match = content.match(/```([a-zA-Z0-9+#_-]{1,16})/);
  if (!match) return null;
  const lang = match[1].toLowerCase();
  if (lang === 'text' || lang === 'txt' || lang === 'plaintext') return null;
  const map: Record<string, string> = {
    js: 'JavaScript',
    jsx: 'React JSX',
    ts: 'TypeScript',
    tsx: 'React TSX',
    py: 'Python',
    sql: 'SQL',
    html: 'HTML',
    css: 'CSS',
    sh: 'Shell',
    bash: 'Bash',
    json: 'JSON',
    cpp: 'C++',
    rs: 'Rust',
    go: 'Go',
  };
  return map[lang] ?? lang.toUpperCase();
}

function extractMeaningfulHeading(assistantText: string): string | null {
  const clean = stripThinkBlocks(assistantText);
  const lines = clean.split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^#{1,3}\s+(.+)$/);
    if (!m) continue;
    const candidate = stripMarkdownAndNoise(m[1]).replace(/[:?!.]+$/, '').trim();
    if (
      candidate.length >= 4 &&
      candidate.length <= 54 &&
      !GENERIC_HEADINGS.has(candidate.toLowerCase())
    ) {
      return clampOnWordBoundary(candidate);
    }
  }
  return null;
}

/**
 * Generates an instant, clean initial title from the user's first prompt.
 */
export function summarizeInitialPrompt(prompt: string, mode?: WorkspaceMode): string {
  const trimmed = prompt.trim();
  if (!trimmed) return 'New chat';

  // Handle slash commands gracefully if one ended up creating a chat
  if (trimmed.startsWith('/')) {
    const [cmd, ...rest] = trimmed.split(/\s+/);
    const body = rest.join(' ').trim();
    if (cmd === '/math' || cmd === '/geo') {
      return clampOnWordBoundary(body ? `Math: ${body}` : 'Math & Geometry');
    }
    if (cmd === '/translate' || cmd === '/tr') {
      return clampOnWordBoundary(body ? `Translate: ${body}` : 'Translation');
    }
  }

  const normalized = stripMarkdownAndNoise(extractFirstClause(trimmed));
  if (!normalized || GREETING_ONLY_RE.test(normalized)) {
    if (mode === 'math') return 'Math session';
    if (mode === 'translate') return 'Translation';
    return 'Quick chat';
  }

  const distilled = stripFillerPrefixes(normalized);
  const candidate = distilled.length >= 5 ? distilled : normalized;

  if (mode === 'math' && !/^(math|solve|calc|geo|triangle|circle)/i.test(candidate)) {
    return clampOnWordBoundary(candidate);
  }
  if (mode === 'translate' && !/^(translat|vi|ja|es|fr|de)/i.test(candidate)) {
    return clampOnWordBoundary(`Translate: ${candidate}`);
  }

  return clampOnWordBoundary(candidate);
}

/**
 * Summarizes a conversation from its full user + assistant message history
 * in <1ms without blocking WebGPU or network inference.
 */
export function summarizeConversationTitle(
  messages: ChatMessage[],
  fallback = 'New chat',
): string {
  const userMsgs = messages.filter((m) => m.role === 'user' && m.content.trim().length > 0);
  const assistantMsgs = messages.filter(
    (m) => m.role === 'assistant' && !m.error && m.content.trim().length > 0,
  );

  // 1. Check for exact math/geometry verification label first
  const mathMsg = assistantMsgs.find((m) => m.mathVerification?.label);
  if (mathMsg?.mathVerification) {
    const { label, input } = mathMsg.mathVerification;
    if (input && input.length <= 28) {
      return clampOnWordBoundary(`${label}: ${input}`);
    }
    return clampOnWordBoundary(label);
  }

  // 2. Prefer the first substantive user prompt (skipping pure greetings like "hello")
  const substantiveUser =
    userMsgs.find((m) => !GREETING_ONLY_RE.test(m.content.trim())) ?? userMsgs[0];

  const userSummary = substantiveUser
    ? summarizeInitialPrompt(substantiveUser.content, substantiveUser.mode)
    : '';

  // 3. Inspect assistant reply for a crisp topic heading or code language
  const firstGoodAssistant = assistantMsgs[0];
  if (firstGoodAssistant) {
    const heading = extractMeaningfulHeading(firstGoodAssistant.content);

    // If user prompt was vague/tiny/greeting/attachment-only, prefer the assistant heading
    const isVaguePrompt =
      !substantiveUser ||
      GREETING_ONLY_RE.test(substantiveUser.content.trim()) ||
      substantiveUser.content.trim().length < 10 ||
      userSummary.startsWith('Analyze ');

    if (heading && (isVaguePrompt || heading.length <= 32)) {
      // Combine if the user prompt is very short (1-2 words) and heading adds specificity
      if (isVaguePrompt) {
        return heading;
      }
      // If heading echoes a cleaner phrased summary, prefer whichever is more descriptive
      if (userSummary.split(/\s+/).length <= 2 && heading.split(/\s+/).length >= 2) {
        return heading;
      }
    }

    // Check bold topic title at start of assistant response (e.g., "**React Memoization**: ...")
    const cleanReply = stripThinkBlocks(firstGoodAssistant.content);
    const boldStart = cleanReply.match(/^\*\*([^*]{4,44})\*\*(?:[:\n]|$)/);
    if (boldStart && isVaguePrompt) {
      const boldClean = stripMarkdownAndNoise(boldStart[1]);
      if (boldClean && !GENERIC_HEADINGS.has(boldClean.toLowerCase())) {
        return clampOnWordBoundary(boldClean);
      }
    }

    // Enrich generic prompts like "fix this code" with detected language
    const codeLang = extractCodeLanguage(cleanReply);
    if (codeLang && substantiveUser) {
      const lower = substantiveUser.content.toLowerCase();
      if (!lower.includes(codeLang.toLowerCase()) && userSummary.length < 24) {
        return clampOnWordBoundary(`${codeLang}: ${userSummary}`);
      }
    }

    // If user only said a greeting and assistant answered without a heading, summarize assistant first sentence
    if (isVaguePrompt) {
      const firstSentence = stripMarkdownAndNoise(extractFirstClause(cleanReply));
      if (firstSentence.length >= 6) {
        return clampOnWordBoundary(stripFillerPrefixes(firstSentence));
      }
    }
  }

  return userSummary || fallback;
}
