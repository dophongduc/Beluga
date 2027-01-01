export type ConjugationTenseId =
  | 'present'
  | 'presentContinuous'
  | 'past'
  | 'imperfect'
  | 'perfect'
  | 'pluperfect'
  | 'future'
  | 'conditional'
  | 'subjunctive'
  | 'imperative';

export interface ConjugationRow {
  pronoun: string;
  form: string;
}

export interface ConjugationTenseBlock {
  id: ConjugationTenseId;
  label: string;
  nativeLabel?: string;
  group: 'present' | 'past' | 'perfect' | 'future' | 'conditional' | 'subjunctive' | 'imperative';
  rows: ConjugationRow[];
}

export interface VerbConjugationResult {
  language: 'en' | 'fr';
  infinitive: string;
  displayTitle: string;
  partOfSpeech: string;
  groupLabel: string;
  auxiliary?: string;
  gerund?: string;
  pastParticiple: string;
  source: 'offline';
  tenses: ConjugationTenseBlock[];
}

export interface VerbPairSuggestion {
  en: string;
  fr: string;
  gloss: string;
}

export const QUICK_VERB_PAIRS: VerbPairSuggestion[] = [
  { en: 'be', fr: 'être', gloss: 'be' },
  { en: 'have', fr: 'avoir', gloss: 'have' },
  { en: 'go', fr: 'aller', gloss: 'go' },
  { en: 'do', fr: 'faire', gloss: 'do / make' },
  { en: 'eat', fr: 'manger', gloss: 'eat' },
  { en: 'speak', fr: 'parler', gloss: 'speak' },
  { en: 'write', fr: 'écrire', gloss: 'write' },
  { en: 'finish', fr: 'finir', gloss: 'finish' },
  { en: 'take', fr: 'prendre', gloss: 'take' },
];

function stripAccents(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function normalizeVerbInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^to\s+/, '')
    .replace(/\s+/g, ' ');
}

function startsWithFrenchVowelOrMuteH(word: string): boolean {
  const clean = stripAccents(word.toLowerCase().trim());
  if (!clean) return false;
  if (/^[aeiouy]/.test(clean)) return true;
  // Common h aspiré exceptions (keep "je" / "le")
  const hAspire = ['haine', 'honte', 'haricot', 'hasard', 'haut', 'heros', 'hibou', 'heurter', 'hurler'];
  if (clean.startsWith('h')) {
    return !hAspire.some((w) => clean.startsWith(w));
  }
  return false;
}

function formatFrenchJe(form: string, reflexive?: boolean): string {
  if (reflexive) {
    return startsWithFrenchVowelOrMuteH(form) ? `je m'${form}` : `je me ${form}`;
  }
  return startsWithFrenchVowelOrMuteH(form) ? `j'${form}` : `je ${form}`;
}

function formatFrenchPronoun(pronoun: string, form: string, reflexive?: boolean): string {
  if (pronoun === 'je') return formatFrenchJe(form, reflexive);
  if (!reflexive) return `${pronoun} ${form}`;
  const reflMap: Record<string, string> = {
    tu: startsWithFrenchVowelOrMuteH(form) ? `t'${form}` : `te ${form}`,
    'il / elle': startsWithFrenchVowelOrMuteH(form) ? `s'${form}` : `se ${form}`,
    nous: `nous ${form}`,
    vous: `vous ${form}`,
    'ils / elles': startsWithFrenchVowelOrMuteH(form) ? `s'${form}` : `se ${form}`,
  };
  return `${pronoun} ${reflMap[pronoun] ?? form}`;
}

// ---------- ENGLISH CONJUGATION ENGINE ----------

interface EnglishIrregular {
  past: string;
  pp: string;
  third?: string;
  ing?: string;
  present?: [string, string, string, string, string, string];
  pastForms?: [string, string, string, string, string, string];
}

const EN_IRREGULARS: Record<string, EnglishIrregular> = {
  be: {
    past: 'was',
    pp: 'been',
    ing: 'being',
    present: ['am', 'are', 'is', 'are', 'are', 'are'],
    pastForms: ['was', 'were', 'was', 'were', 'were', 'were'],
  },
  have: {
    past: 'had',
    pp: 'had',
    third: 'has',
    ing: 'having',
  },
  do: { past: 'did', pp: 'done', third: 'does', ing: 'doing' },
  go: { past: 'went', pp: 'gone', third: 'goes', ing: 'going' },
  say: { past: 'said', pp: 'said', third: 'says' },
  make: { past: 'made', pp: 'made' },
  get: { past: 'got', pp: 'gotten', ing: 'getting' },
  know: { past: 'knew', pp: 'known' },
  think: { past: 'thought', pp: 'thought' },
  take: { past: 'took', pp: 'taken' },
  see: { past: 'saw', pp: 'seen', ing: 'seeing' },
  come: { past: 'came', pp: 'come' },
  find: { past: 'found', pp: 'found' },
  give: { past: 'gave', pp: 'given' },
  tell: { past: 'told', pp: 'told' },
  feel: { past: 'felt', pp: 'felt' },
  become: { past: 'became', pp: 'become' },
  leave: { past: 'left', pp: 'left' },
  put: { past: 'put', pp: 'put', ing: 'putting' },
  mean: { past: 'meant', pp: 'meant' },
  keep: { past: 'kept', pp: 'kept' },
  let: { past: 'let', pp: 'let', ing: 'letting' },
  begin: { past: 'began', pp: 'begun', ing: 'beginning' },
  show: { past: 'showed', pp: 'shown' },
  hear: { past: 'heard', pp: 'heard' },
  run: { past: 'ran', pp: 'run', ing: 'running' },
  hold: { past: 'held', pp: 'held' },
  bring: { past: 'brought', pp: 'brought' },
  write: { past: 'wrote', pp: 'written' },
  sit: { past: 'sat', pp: 'sat', ing: 'sitting' },
  stand: { past: 'stood', pp: 'stood' },
  lose: { past: 'lost', pp: 'lost' },
  pay: { past: 'paid', pp: 'paid' },
  meet: { past: 'met', pp: 'met' },
  set: { past: 'set', pp: 'set', ing: 'setting' },
  lead: { past: 'led', pp: 'led' },
  understand: { past: 'understood', pp: 'understood' },
  speak: { past: 'spoke', pp: 'spoken' },
  read: { past: 'read', pp: 'read' },
  spend: { past: 'spent', pp: 'spent' },
  grow: { past: 'grew', pp: 'grown' },
  win: { past: 'won', pp: 'won', ing: 'winning' },
  buy: { past: 'bought', pp: 'bought' },
  send: { past: 'sent', pp: 'sent' },
  build: { past: 'built', pp: 'built' },
  fall: { past: 'fell', pp: 'fallen' },
  cut: { past: 'cut', pp: 'cut', ing: 'cutting' },
  eat: { past: 'ate', pp: 'eaten' },
  drink: { past: 'drank', pp: 'drunk' },
  sleep: { past: 'slept', pp: 'slept' },
  drive: { past: 'drove', pp: 'driven' },
  swim: { past: 'swam', pp: 'swum', ing: 'swimming' },
  fly: { past: 'flew', pp: 'flown' },
  sing: { past: 'sang', pp: 'sung' },
  break: { past: 'broke', pp: 'broken' },
  choose: { past: 'chose', pp: 'chosen' },
  draw: { past: 'drew', pp: 'drawn' },
  forget: { past: 'forgot', pp: 'forgotten', ing: 'forgetting' },
  freeze: { past: 'froze', pp: 'frozen' },
  hide: { past: 'hid', pp: 'hidden' },
  ride: { past: 'rode', pp: 'ridden' },
  ring: { past: 'rang', pp: 'rung' },
  rise: { past: 'rose', pp: 'risen' },
  shake: { past: 'shook', pp: 'shaken' },
  shine: { past: 'shone', pp: 'shone' },
  shoot: { past: 'shot', pp: 'shot' },
  shut: { past: 'shut', pp: 'shut', ing: 'shutting' },
  sink: { past: 'sank', pp: 'sunk' },
  steal: { past: 'stole', pp: 'stolen' },
  strike: { past: 'struck', pp: 'struck' },
  swear: { past: 'swore', pp: 'sworn' },
  sweep: { past: 'swept', pp: 'swept' },
  teach: { past: 'taught', pp: 'taught' },
  tear: { past: 'tore', pp: 'torn' },
  throw: { past: 'threw', pp: 'thrown' },
  wake: { past: 'woke', pp: 'woken' },
  wear: { past: 'wore', pp: 'worn' },
  catch: { past: 'caught', pp: 'caught' },
  fight: { past: 'fought', pp: 'fought' },
  sell: { past: 'sold', pp: 'sold' },
  lie: { past: 'lay', pp: 'lain', ing: 'lying' },
  die: { past: 'died', pp: 'died', ing: 'dying' },
  bear: { past: 'bore', pp: 'born' },
  can: {
    past: 'could',
    pp: 'been able to',
    third: 'can',
    ing: 'being able to',
    present: ['can', 'can', 'can', 'can', 'can', 'can'],
    pastForms: ['could', 'could', 'could', 'could', 'could', 'could'],
  },
  must: {
    past: 'had to',
    pp: 'had to',
    third: 'must',
    ing: 'having to',
    present: ['must', 'must', 'must', 'must', 'must', 'must'],
    pastForms: ['had to', 'had to', 'had to', 'had to', 'had to', 'had to'],
  },
};

function isVowel(ch: string): boolean {
  return 'aeiou'.includes(ch.toLowerCase());
}

function shouldDoubleFinalConsonant(word: string): boolean {
  if (word.length < 3 || word.length > 5) return false;
  const last = word[word.length - 1];
  const prev = word[word.length - 2];
  const prev2 = word[word.length - 3];
  if ('wxy'.includes(last)) return false;
  return !isVowel(last) && isVowel(prev) && !isVowel(prev2);
}

function enThirdPerson(base: string): string {
  if (/(s|x|z|ch|sh|o)$/i.test(base)) return `${base}es`;
  if (/[^aeiou]y$/i.test(base)) return `${base.slice(0, -1)}ies`;
  return `${base}s`;
}

function enRegularPast(base: string): string {
  if (base.endsWith('e')) return `${base}d`;
  if (/[^aeiou]y$/i.test(base)) return `${base.slice(0, -1)}ied`;
  if (shouldDoubleFinalConsonant(base)) return `${base}${base[base.length - 1]}ed`;
  return `${base}ed`;
}

function enGerund(base: string): string {
  if (base.endsWith('ie')) return `${base.slice(0, -2)}ying`;
  if (base.endsWith('e') && !/(ee|ye|oe)$/.test(base)) return `${base.slice(0, -1)}ing`;
  if (shouldDoubleFinalConsonant(base)) return `${base}${base[base.length - 1]}ing`;
  return `${base}ing`;
}

export function conjugateEnglishVerb(raw: string): VerbConjugationResult {
  const base = normalizeVerbInput(raw);
  const parts = base.split(' ');
  const main = parts[0] || base;
  const rest = parts.length > 1 ? ` ${parts.slice(1).join(' ')}` : '';
  const irr = EN_IRREGULARS[main];

  const third = irr?.third ?? enThirdPerson(main);
  const past = irr?.past ?? enRegularPast(main);
  const pp = irr?.pp ?? past;
  const ing = irr?.ing ?? enGerund(main);

  const pronouns = ['I', 'you', 'he / she / it', 'we', 'you (pl.)', 'they'] as const;
  const presentForms = irr?.present ?? [main, main, third, main, main, main];
  const pastForms = irr?.pastForms ?? [past, past, past, past, past, past];
  const bePresent = ['am', 'are', 'is', 'are', 'are', 'are'];
  const bePast = ['was', 'were', 'was', 'were', 'were', 'were'];
  const havePresent = ['have', 'have', 'has', 'have', 'have', 'have'];

  const tenses: ConjugationTenseBlock[] = [
    {
      id: 'present',
      label: 'Present Simple',
      group: 'present',
      rows: pronouns.map((pronoun, i) => ({ pronoun, form: `${presentForms[i]}${rest}` })),
    },
    {
      id: 'presentContinuous',
      label: 'Present Continuous',
      group: 'present',
      rows: pronouns.map((pronoun, i) => ({ pronoun, form: `${bePresent[i]} ${ing}${rest}` })),
    },
    {
      id: 'past',
      label: 'Past Simple',
      group: 'past',
      rows: pronouns.map((pronoun, i) => ({ pronoun, form: `${pastForms[i]}${rest}` })),
    },
    {
      id: 'imperfect',
      label: 'Past Continuous',
      group: 'past',
      rows: pronouns.map((pronoun, i) => ({ pronoun, form: `${bePast[i]} ${ing}${rest}` })),
    },
    {
      id: 'perfect',
      label: 'Present Perfect',
      group: 'perfect',
      rows: pronouns.map((pronoun, i) => ({ pronoun, form: `${havePresent[i]} ${pp}${rest}` })),
    },
    {
      id: 'pluperfect',
      label: 'Past Perfect',
      group: 'perfect',
      rows: pronouns.map((pronoun) => ({ pronoun, form: `had ${pp}${rest}` })),
    },
    {
      id: 'future',
      label: 'Future Simple',
      group: 'future',
      rows: pronouns.map((pronoun) => ({ pronoun, form: `will ${main}${rest}` })),
    },
    {
      id: 'conditional',
      label: 'Conditional',
      group: 'conditional',
      rows: pronouns.map((pronoun) => ({ pronoun, form: `would ${main}${rest}` })),
    },
    {
      id: 'subjunctive',
      label: 'Subjunctive',
      group: 'subjunctive',
      rows: pronouns.map((pronoun) => ({ pronoun, form: `${main}${rest}` })),
    },
    {
      id: 'imperative',
      label: 'Imperative',
      group: 'imperative',
      rows: [
        { pronoun: '(you)', form: `${main}${rest}` },
        { pronoun: '(we)', form: `let's ${main}${rest}` },
        { pronoun: '(negative)', form: `do not ${main}${rest}` },
      ],
    },
  ];

  return {
    language: 'en',
    infinitive: `to ${base}`,
    displayTitle: `to ${base}`,
    partOfSpeech: 'Verb',
    groupLabel: irr ? 'Irregular verb' : 'Regular verb',
    gerund: `${ing}${rest}`,
    pastParticiple: `${pp}${rest}`,
    source: 'offline',
    tenses,
  };
}

// ---------- FRENCH CONJUGATION ENGINE ----------

const FR_PRONOUNS = ['je', 'tu', 'il / elle', 'nous', 'vous', 'ils / elles'] as const;

type Tuple6 = [string, string, string, string, string, string];

interface FrenchIrregular {
  group?: string;
  aux?: 'avoir' | 'être';
  pp: string;
  present: Tuple6;
  imperfectStem: string;
  futureStem: string;
  subjunctive: Tuple6;
  imperative?: [string, string, string];
  imperfect?: Tuple6;
}

const FR_ETRE_PRES: Tuple6 = ['suis', 'es', 'est', 'sommes', 'êtes', 'sont'];
const FR_AVOIR_PRES: Tuple6 = ['ai', 'as', 'a', 'avons', 'avez', 'ont'];
const FR_ETRE_IMP: Tuple6 = ['étais', 'étais', 'était', 'étions', 'étiez', 'étaient'];
const FR_AVOIR_IMP: Tuple6 = ['avais', 'avais', 'avait', 'avions', 'aviez', 'avaient'];
const FR_IMPERFECT_ENDS: Tuple6 = ['ais', 'ais', 'ait', 'ions', 'iez', 'aient'];
const FR_FUTURE_ENDS: Tuple6 = ['ai', 'as', 'a', 'ons', 'ez', 'ont'];
const FR_SUBJ_ENDS: Tuple6 = ['e', 'es', 'e', 'ions', 'iez', 'ent'];

function fromStem(stem: string, endings: Tuple6): Tuple6 {
  return [
    `${stem}${endings[0]}`,
    `${stem}${endings[1]}`,
    `${stem}${endings[2]}`,
    `${stem}${endings[3]}`,
    `${stem}${endings[4]}`,
    `${stem}${endings[5]}`,
  ];
}

function buildSubjFromStems(singStem: string, nousStem: string): Tuple6 {
  return [
    `${singStem}e`,
    `${singStem}es`,
    `${singStem}e`,
    `${nousStem}ions`,
    `${nousStem}iez`,
    `${singStem}ent`,
  ];
}

const FR_IRREGULARS: Record<string, FrenchIrregular> = {
  être: {
    group: 'Auxiliary · 3rd group',
    pp: 'été',
    present: FR_ETRE_PRES,
    imperfectStem: 'ét',
    futureStem: 'ser',
    subjunctive: ['sois', 'sois', 'soit', 'soyons', 'soyez', 'soient'],
    imperative: ['sois', 'soyons', 'soyez'],
  },
  avoir: {
    group: 'Auxiliary · 3rd group',
    pp: 'eu',
    present: FR_AVOIR_PRES,
    imperfectStem: 'av',
    futureStem: 'aur',
    subjunctive: ['aie', 'aies', 'ait', 'ayons', 'ayez', 'aient'],
    imperative: ['aie', 'ayons', 'ayez'],
  },
  aller: {
    group: 'Irregular · 3rd group',
    aux: 'être',
    pp: 'allé',
    present: ['vais', 'vas', 'va', 'allons', 'allez', 'vont'],
    imperfectStem: 'all',
    futureStem: 'ir',
    subjunctive: ['aille', 'ailles', 'aille', 'allions', 'alliez', 'aillent'],
    imperative: ['va', 'allons', 'allez'],
  },
  faire: {
    group: 'Irregular · 3rd group',
    pp: 'fait',
    present: ['fais', 'fais', 'fait', 'faisons', 'faites', 'font'],
    imperfectStem: 'fais',
    futureStem: 'fer',
    subjunctive: fromStem('fass', FR_SUBJ_ENDS),
  },
  dire: {
    group: 'Irregular · 3rd group',
    pp: 'dit',
    present: ['dis', 'dis', 'dit', 'disons', 'dites', 'disent'],
    imperfectStem: 'dis',
    futureStem: 'dir',
    subjunctive: fromStem('dis', FR_SUBJ_ENDS),
  },
  pouvoir: {
    group: 'Irregular · 3rd group',
    pp: 'pu',
    present: ['peux', 'peux', 'peut', 'pouvons', 'pouvez', 'peuvent'],
    imperfectStem: 'pouv',
    futureStem: 'pourr',
    subjunctive: fromStem('puiss', FR_SUBJ_ENDS),
    imperative: ['—', '—', '—'],
  },
  vouloir: {
    group: 'Irregular · 3rd group',
    pp: 'voulu',
    present: ['veux', 'veux', 'veut', 'voulons', 'voulez', 'veulent'],
    imperfectStem: 'voul',
    futureStem: 'voudr',
    subjunctive: buildSubjFromStems('veuill', 'voul'),
    imperative: ['veuille', 'veuillons', 'veuillez'],
  },
  savoir: {
    group: 'Irregular · 3rd group',
    pp: 'su',
    present: ['sais', 'sais', 'sait', 'savons', 'savez', 'savent'],
    imperfectStem: 'sav',
    futureStem: 'saur',
    subjunctive: fromStem('sach', FR_SUBJ_ENDS),
    imperative: ['sache', 'sachons', 'sachez'],
  },
  voir: {
    group: 'Irregular · 3rd group',
    pp: 'vu',
    present: ['vois', 'vois', 'voit', 'voyons', 'voyez', 'voient'],
    imperfectStem: 'voy',
    futureStem: 'verr',
    subjunctive: buildSubjFromStems('voi', 'voy'),
  },
  venir: {
    group: 'Irregular · 3rd group',
    aux: 'être',
    pp: 'venu',
    present: ['viens', 'viens', 'vient', 'venons', 'venez', 'viennent'],
    imperfectStem: 'ven',
    futureStem: 'viendr',
    subjunctive: buildSubjFromStems('vienn', 'ven'),
  },
  devenir: {
    group: 'Irregular · 3rd group',
    aux: 'être',
    pp: 'devenu',
    present: ['deviens', 'deviens', 'devient', 'devenons', 'devenez', 'deviennent'],
    imperfectStem: 'deven',
    futureStem: 'deviendr',
    subjunctive: buildSubjFromStems('devienn', 'deven'),
  },
  tenir: {
    group: 'Irregular · 3rd group',
    pp: 'tenu',
    present: ['tiens', 'tiens', 'tient', 'tenons', 'tenez', 'tiennent'],
    imperfectStem: 'ten',
    futureStem: 'tiendr',
    subjunctive: buildSubjFromStems('tienn', 'ten'),
  },
  prendre: {
    group: 'Irregular · 3rd group',
    pp: 'pris',
    present: ['prends', 'prends', 'prend', 'prenons', 'prenez', 'prennent'],
    imperfectStem: 'pren',
    futureStem: 'prendr',
    subjunctive: buildSubjFromStems('prenn', 'pren'),
  },
  apprendre: {
    group: 'Irregular · 3rd group',
    pp: 'appris',
    present: ['apprends', 'apprends', 'apprend', 'apprenons', 'apprenez', 'apprennent'],
    imperfectStem: 'appren',
    futureStem: 'apprendr',
    subjunctive: buildSubjFromStems('apprenn', 'appren'),
  },
  comprendre: {
    group: 'Irregular · 3rd group',
    pp: 'compris',
    present: ['comprends', 'comprends', 'comprend', 'comprenons', 'comprenez', 'comprennent'],
    imperfectStem: 'compren',
    futureStem: 'comprendr',
    subjunctive: buildSubjFromStems('comprenn', 'compren'),
  },
  devoir: {
    group: 'Irregular · 3rd group',
    pp: 'dû',
    present: ['dois', 'dois', 'doit', 'devons', 'devez', 'doivent'],
    imperfectStem: 'dev',
    futureStem: 'devr',
    subjunctive: buildSubjFromStems('doiv', 'dev'),
  },
  croire: {
    group: 'Irregular · 3rd group',
    pp: 'cru',
    present: ['crois', 'crois', 'croit', 'croyons', 'croyez', 'croient'],
    imperfectStem: 'croy',
    futureStem: 'croir',
    subjunctive: buildSubjFromStems('croi', 'croy'),
  },
  mettre: {
    group: 'Irregular · 3rd group',
    pp: 'mis',
    present: ['mets', 'mets', 'met', 'mettons', 'mettez', 'mettent'],
    imperfectStem: 'mett',
    futureStem: 'mettr',
    subjunctive: fromStem('mett', FR_SUBJ_ENDS),
  },
  permettre: {
    group: 'Irregular · 3rd group',
    pp: 'permis',
    present: ['permets', 'permets', 'permet', 'permettons', 'permettez', 'permettent'],
    imperfectStem: 'permett',
    futureStem: 'permettr',
    subjunctive: fromStem('permett', FR_SUBJ_ENDS),
  },
  partir: {
    group: 'Irregular · 3rd group',
    aux: 'être',
    pp: 'parti',
    present: ['pars', 'pars', 'part', 'partons', 'partez', 'partent'],
    imperfectStem: 'part',
    futureStem: 'partir',
    subjunctive: fromStem('part', FR_SUBJ_ENDS),
  },
  sortir: {
    group: 'Irregular · 3rd group',
    aux: 'être',
    pp: 'sorti',
    present: ['sors', 'sors', 'sort', 'sortons', 'sortez', 'sortent'],
    imperfectStem: 'sort',
    futureStem: 'sortir',
    subjunctive: fromStem('sort', FR_SUBJ_ENDS),
  },
  dormir: {
    group: 'Irregular · 3rd group',
    pp: 'dormi',
    present: ['dors', 'dors', 'dort', 'dormons', 'dormez', 'dorment'],
    imperfectStem: 'dorm',
    futureStem: 'dormir',
    subjunctive: fromStem('dorm', FR_SUBJ_ENDS),
  },
  sentir: {
    group: 'Irregular · 3rd group',
    pp: 'senti',
    present: ['sens', 'sens', 'sent', 'sentons', 'sentez', 'sentent'],
    imperfectStem: 'sent',
    futureStem: 'sentir',
    subjunctive: fromStem('sent', FR_SUBJ_ENDS),
  },
  servir: {
    group: 'Irregular · 3rd group',
    pp: 'servi',
    present: ['sers', 'sers', 'sert', 'servons', 'servez', 'servent'],
    imperfectStem: 'serv',
    futureStem: 'servir',
    subjunctive: fromStem('serv', FR_SUBJ_ENDS),
  },
  mentir: {
    group: 'Irregular · 3rd group',
    pp: 'menti',
    present: ['mens', 'mens', 'ment', 'mentons', 'mentez', 'mentent'],
    imperfectStem: 'ment',
    futureStem: 'mentir',
    subjunctive: fromStem('ment', FR_SUBJ_ENDS),
  },
  ouvrir: {
    group: 'Irregular · 3rd group',
    pp: 'ouvert',
    present: ['ouvre', 'ouvres', 'ouvre', 'ouvrons', 'ouvrez', 'ouvrent'],
    imperfectStem: 'ouvr',
    futureStem: 'ouvrir',
    subjunctive: fromStem('ouvr', FR_SUBJ_ENDS),
  },
  offrir: {
    group: 'Irregular · 3rd group',
    pp: 'offert',
    present: ['offre', 'offres', 'offre', 'offrons', 'offrez', 'offrent'],
    imperfectStem: 'offr',
    futureStem: 'offrir',
    subjunctive: fromStem('offr', FR_SUBJ_ENDS),
  },
  lire: {
    group: 'Irregular · 3rd group',
    pp: 'lu',
    present: ['lis', 'lis', 'lit', 'lisons', 'lisez', 'lisent'],
    imperfectStem: 'lis',
    futureStem: 'lir',
    subjunctive: fromStem('lis', FR_SUBJ_ENDS),
  },
  écrire: {
    group: 'Irregular · 3rd group',
    pp: 'écrit',
    present: ['écris', 'écris', 'écrit', 'écrivons', 'écrivez', 'écrivent'],
    imperfectStem: 'écriv',
    futureStem: 'écrir',
    subjunctive: fromStem('écriv', FR_SUBJ_ENDS),
  },
  boire: {
    group: 'Irregular · 3rd group',
    pp: 'bu',
    present: ['bois', 'bois', 'boit', 'buvons', 'buvez', 'boivent'],
    imperfectStem: 'buv',
    futureStem: 'boir',
    subjunctive: buildSubjFromStems('boiv', 'buv'),
  },
  vivre: {
    group: 'Irregular · 3rd group',
    pp: 'vécu',
    present: ['vis', 'vis', 'vit', 'vivons', 'vivez', 'vivent'],
    imperfectStem: 'viv',
    futureStem: 'vivr',
    subjunctive: fromStem('viv', FR_SUBJ_ENDS),
  },
  suivre: {
    group: 'Irregular · 3rd group',
    pp: 'suivi',
    present: ['suis', 'suis', 'suit', 'suivons', 'suivez', 'suivent'],
    imperfectStem: 'suiv',
    futureStem: 'suivr',
    subjunctive: fromStem('suiv', FR_SUBJ_ENDS),
  },
  connaître: {
    group: 'Irregular · 3rd group',
    pp: 'connu',
    present: ['connais', 'connais', 'connaît', 'connaissons', 'connaissez', 'connaissent'],
    imperfectStem: 'connaiss',
    futureStem: 'connaîtr',
    subjunctive: fromStem('connaiss', FR_SUBJ_ENDS),
  },
  courir: {
    group: 'Irregular · 3rd group',
    pp: 'couru',
    present: ['cours', 'cours', 'court', 'courons', 'courez', 'courent'],
    imperfectStem: 'cour',
    futureStem: 'courr',
    subjunctive: fromStem('cour', FR_SUBJ_ENDS),
  },
  recevoir: {
    group: 'Irregular · 3rd group',
    pp: 'reçu',
    present: ['reçois', 'reçois', 'reçoit', 'recevons', 'recevez', 'reçoivent'],
    imperfectStem: 'recev',
    futureStem: 'recevr',
    subjunctive: buildSubjFromStems('reçoiv', 'recev'),
  },
  rire: {
    group: 'Irregular · 3rd group',
    pp: 'ri',
    present: ['ris', 'ris', 'rit', 'rions', 'riez', 'rient'],
    imperfectStem: 'ri',
    futureStem: 'rir',
    subjunctive: fromStem('ri', FR_SUBJ_ENDS),
  },
  sourire: {
    group: 'Irregular · 3rd group',
    pp: 'souri',
    present: ['souris', 'souris', 'sourit', 'sourions', 'souriez', 'sourient'],
    imperfectStem: 'souri',
    futureStem: 'sourir',
    subjunctive: fromStem('souri', FR_SUBJ_ENDS),
  },
  plaire: {
    group: 'Irregular · 3rd group',
    pp: 'plu',
    present: ['plais', 'plais', 'plaît', 'plaisons', 'plaisez', 'plaisent'],
    imperfectStem: 'plais',
    futureStem: 'plair',
    subjunctive: fromStem('plais', FR_SUBJ_ENDS),
  },
  conduire: {
    group: 'Irregular · 3rd group',
    pp: 'conduit',
    present: ['conduis', 'conduis', 'conduit', 'conduisons', 'conduisez', 'conduisent'],
    imperfectStem: 'conduis',
    futureStem: 'conduir',
    subjunctive: fromStem('conduis', FR_SUBJ_ENDS),
  },
  traduire: {
    group: 'Irregular · 3rd group',
    pp: 'traduit',
    present: ['traduis', 'traduis', 'traduit', 'traduisons', 'traduisez', 'traduisent'],
    imperfectStem: 'traduis',
    futureStem: 'traduir',
    subjunctive: fromStem('traduis', FR_SUBJ_ENDS),
  },
  produire: {
    group: 'Irregular · 3rd group',
    pp: 'produit',
    present: ['produis', 'produis', 'produit', 'produisons', 'produisez', 'produisent'],
    imperfectStem: 'produis',
    futureStem: 'produir',
    subjunctive: fromStem('produis', FR_SUBJ_ENDS),
  },
  construire: {
    group: 'Irregular · 3rd group',
    pp: 'construit',
    present: ['construis', 'construis', 'construit', 'construisons', 'construisez', 'construisent'],
    imperfectStem: 'construis',
    futureStem: 'construir',
    subjunctive: fromStem('construis', FR_SUBJ_ENDS),
  },
  détruire: {
    group: 'Irregular · 3rd group',
    pp: 'détruit',
    present: ['détruis', 'détruis', 'détruit', 'détruisons', 'détruisez', 'détruisent'],
    imperfectStem: 'détruis',
    futureStem: 'détruir',
    subjunctive: fromStem('détruis', FR_SUBJ_ENDS),
  },
  craindre: {
    group: 'Irregular · 3rd group',
    pp: 'craint',
    present: ['crains', 'crains', 'craint', 'craignons', 'craignez', 'craignent'],
    imperfectStem: 'craign',
    futureStem: 'craindr',
    subjunctive: fromStem('craign', FR_SUBJ_ENDS),
  },
  peindre: {
    group: 'Irregular · 3rd group',
    pp: 'peint',
    present: ['peins', 'peins', 'peint', 'peignons', 'peignez', 'peignent'],
    imperfectStem: 'peign',
    futureStem: 'peindr',
    subjunctive: fromStem('peign', FR_SUBJ_ENDS),
  },
  envoyer: {
    group: 'Irregular · 1st group',
    pp: 'envoyé',
    present: ['envoie', 'envoies', 'envoie', 'envoyons', 'envoyez', 'envoient'],
    imperfectStem: 'envoy',
    futureStem: 'enverr',
    subjunctive: buildSubjFromStems('envoi', 'envoy'),
  },
  mourir: {
    group: 'Irregular · 3rd group',
    aux: 'être',
    pp: 'mort',
    present: ['meurs', 'meurs', 'meurt', 'mourons', 'mourez', 'meurent'],
    imperfectStem: 'mour',
    futureStem: 'mourr',
    subjunctive: buildSubjFromStems('meur', 'mour'),
  },
  naître: {
    group: 'Irregular · 3rd group',
    aux: 'être',
    pp: 'né',
    present: ['nais', 'nais', 'naît', 'naissons', 'naissez', 'naissent'],
    imperfectStem: 'naiss',
    futureStem: 'naîtr',
    subjunctive: fromStem('naiss', FR_SUBJ_ENDS),
  },
  acheter: {
    group: 'Stem-changing · 1st group',
    pp: 'acheté',
    present: ['achète', 'achètes', 'achète', 'achetons', 'achetez', 'achètent'],
    imperfectStem: 'achet',
    futureStem: 'achèter',
    subjunctive: buildSubjFromStems('achèt', 'achet'),
  },
  appeler: {
    group: 'Stem-changing · 1st group',
    pp: 'appelé',
    present: ['appelle', 'appelles', 'appelle', 'appelons', 'appelez', 'appellent'],
    imperfectStem: 'appel',
    futureStem: 'appeller',
    subjunctive: buildSubjFromStems('appell', 'appel'),
  },
  espérer: {
    group: 'Stem-changing · 1st group',
    pp: 'espéré',
    present: ['espère', 'espères', 'espère', 'espérons', 'espérez', 'espèrent'],
    imperfectStem: 'espér',
    futureStem: 'espérer',
    subjunctive: buildSubjFromStems('espèr', 'espér'),
  },
  préférer: {
    group: 'Stem-changing · 1st group',
    pp: 'préféré',
    present: ['préfère', 'préfères', 'préfère', 'préférons', 'préférez', 'préfèrent'],
    imperfectStem: 'préfér',
    futureStem: 'préférer',
    subjunctive: buildSubjFromStems('préfèr', 'préfér'),
  },
  répéter: {
    group: 'Stem-changing · 1st group',
    pp: 'répété',
    present: ['répète', 'répètes', 'répète', 'répétons', 'répétez', 'répètent'],
    imperfectStem: 'répét',
    futureStem: 'répéter',
    subjunctive: buildSubjFromStems('répèt', 'répét'),
  },
  asseoir: {
    group: 'Irregular · 3rd group',
    pp: 'assis',
    present: ['assieds', 'assieds', 'assied', 'asseyons', 'asseyez', 'asseyent'],
    imperfectStem: 'assey',
    futureStem: 'assiér',
    subjunctive: fromStem('assey', FR_SUBJ_ENDS),
  },
};

const FR_ETRE_VERBS = new Set([
  'aller',
  'arriver',
  'entrer',
  'rentrer',
  'rester',
  'retourner',
  'tomber',
  'monter',
  'descendre',
  'partir',
  'sortir',
  'venir',
  'devenir',
  'revenir',
  'naître',
  'mourir',
]);

// Map accentless lookup back to accented canonical key
const FR_IRREG_PLAIN = new Map<string, string>();
for (const key of Object.keys(FR_IRREGULARS)) {
  FR_IRREG_PLAIN.set(stripAccents(key), key);
}

export function conjugateFrenchVerb(raw: string): VerbConjugationResult {
  const input = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  const reflexive = /^(se\s+|s')/.test(input);
  const rawBase = input.replace(/^(se\s+|s')/, '').trim();
  const canonicalKey = FR_IRREGULARS[rawBase]
    ? rawBase
    : FR_IRREG_PLAIN.get(stripAccents(rawBase)) ?? rawBase;
  const irr = FR_IRREGULARS[canonicalKey];

  let groupLabel = '1st group (-er)';
  let aux: 'avoir' | 'être' = reflexive || FR_ETRE_VERBS.has(canonicalKey) ? 'être' : 'avoir';
  let pp = '';
  let present: Tuple6;
  let imperfect: Tuple6;
  let futureStem = '';
  let subjunctive: Tuple6;
  let imperative: [string, string, string];

  if (irr) {
    groupLabel = irr.group ?? 'Irregular · 3rd group';
    if (reflexive) aux = 'être';
    else if (irr.aux) aux = irr.aux;
    pp = irr.pp;
    present = irr.present;
    imperfect = irr.imperfect ?? fromStem(irr.imperfectStem, FR_IMPERFECT_ENDS);
    futureStem = irr.futureStem;
    subjunctive = irr.subjunctive;
    imperative = irr.imperative ?? [present[1], present[3], present[4]];
  } else if (canonicalKey.endsWith('er')) {
    const stem = canonicalKey.slice(0, -2);
    const isGer = canonicalKey.endsWith('ger');
    const isCer = canonicalKey.endsWith('cer');
    const isOyerUyer = /(oyer|uyer)$/.test(canonicalKey);
    const nousStem = isGer ? `${stem}e` : isCer ? `${stem.slice(0, -1)}ç` : stem;
    const altStem = isOyerUyer ? `${stem.slice(0, -1)}i` : stem;

    groupLabel = reflexive ? 'Reflexive · 1st group (-er)' : 'Regular · 1st group (-er)';
    pp = `${stem}é`;
    present = [
      `${altStem}e`,
      `${altStem}es`,
      `${altStem}e`,
      `${nousStem}ons`,
      `${stem}ez`,
      `${altStem}ent`,
    ];
    imperfect = [
      `${nousStem}ais`,
      `${nousStem}ais`,
      `${nousStem}ait`,
      `${stem}ions`,
      `${stem}iez`,
      `${nousStem}aient`,
    ];
    futureStem = isOyerUyer ? `${altStem}er` : canonicalKey;
    subjunctive = buildSubjFromStems(altStem, stem);
    imperative = [present[0], present[3], present[4]];
  } else if (canonicalKey.endsWith('ir')) {
    const stem = canonicalKey.slice(0, -2);
    groupLabel = reflexive ? 'Reflexive · 2nd group (-ir)' : 'Regular · 2nd group (-ir)';
    pp = `${stem}i`;
    present = [
      `${stem}is`,
      `${stem}is`,
      `${stem}it`,
      `${stem}issons`,
      `${stem}issez`,
      `${stem}issent`,
    ];
    imperfect = fromStem(`${stem}iss`, FR_IMPERFECT_ENDS);
    futureStem = canonicalKey;
    subjunctive = fromStem(`${stem}iss`, FR_SUBJ_ENDS);
    imperative = [present[1], present[3], present[4]];
  } else if (canonicalKey.endsWith('re')) {
    const stem = canonicalKey.slice(0, -2);
    groupLabel = reflexive ? 'Reflexive · 3rd group (-re)' : 'Regular · 3rd group (-re)';
    pp = `${stem}u`;
    present = [
      `${stem}s`,
      `${stem}s`,
      stem.endsWith('d') ? stem : `${stem}t`,
      `${stem}ons`,
      `${stem}ez`,
      `${stem}ent`,
    ];
    imperfect = fromStem(stem, FR_IMPERFECT_ENDS);
    futureStem = canonicalKey.slice(0, -1);
    subjunctive = fromStem(stem, FR_SUBJ_ENDS);
    imperative = [present[1], present[3], present[4]];
  } else {
    // Fallback for uncommon input
    groupLabel = 'Unrecognized ending';
    pp = `${canonicalKey}é`;
    present = [`${canonicalKey}e`, `${canonicalKey}es`, `${canonicalKey}e`, `${canonicalKey}ons`, `${canonicalKey}ez`, `${canonicalKey}ent`];
    imperfect = fromStem(canonicalKey, FR_IMPERFECT_ENDS);
    futureStem = `${canonicalKey}er`;
    subjunctive = fromStem(canonicalKey, FR_SUBJ_ENDS);
    imperative = [present[0], present[3], present[4]];
  }

  const future = fromStem(futureStem, FR_FUTURE_ENDS);
  const conditional = fromStem(futureStem, FR_IMPERFECT_ENDS);
  const auxPres = aux === 'être' ? FR_ETRE_PRES : FR_AVOIR_PRES;
  const auxImp = aux === 'être' ? FR_ETRE_IMP : FR_AVOIR_IMP;

  const ppForIndex = (i: number) => {
    if (aux !== 'être') return pp;
    if (i === 3 || i === 5) return `${pp}s`;
    if (i === 4) return `${pp}(s)`;
    return pp;
  };

  const displayInf = reflexive
    ? startsWithFrenchVowelOrMuteH(canonicalKey)
      ? `s'${canonicalKey}`
      : `se ${canonicalKey}`
    : canonicalKey;

  const tenses: ConjugationTenseBlock[] = [
    {
      id: 'present',
      label: 'Present',
      nativeLabel: 'Présent',
      group: 'present',
      rows: FR_PRONOUNS.map((p, i) => ({
        pronoun: formatFrenchPronoun(p, present[i], reflexive).replace(/\s+[^ ]+$/, '').trim(),
        form: present[i],
      })),
    },
    {
      id: 'imperfect',
      label: 'Imperfect',
      nativeLabel: 'Imparfait',
      group: 'past',
      rows: FR_PRONOUNS.map((p, i) => ({
        pronoun: formatFrenchPronoun(p, imperfect[i], reflexive).replace(/\s+[^ ]+$/, '').trim(),
        form: imperfect[i],
      })),
    },
    {
      id: 'perfect',
      label: 'Compound Past',
      nativeLabel: 'Passé composé',
      group: 'perfect',
      rows: FR_PRONOUNS.map((p, i) => {
        const phrase = formatFrenchPronoun(p, `${auxPres[i]} ${ppForIndex(i)}`, reflexive);
        const firstSpace = phrase.lastIndexOf(auxPres[i]);
        return {
          pronoun: phrase.slice(0, firstSpace).trim(),
          form: `${auxPres[i]} ${ppForIndex(i)}`,
        };
      }),
    },
    {
      id: 'pluperfect',
      label: 'Pluperfect',
      nativeLabel: 'Plus-que-parfait',
      group: 'perfect',
      rows: FR_PRONOUNS.map((p, i) => {
        const phrase = formatFrenchPronoun(p, `${auxImp[i]} ${ppForIndex(i)}`, reflexive);
        const firstSpace = phrase.lastIndexOf(auxImp[i]);
        return {
          pronoun: phrase.slice(0, firstSpace).trim(),
          form: `${auxImp[i]} ${ppForIndex(i)}`,
        };
      }),
    },
    {
      id: 'future',
      label: 'Future',
      nativeLabel: 'Futur simple',
      group: 'future',
      rows: FR_PRONOUNS.map((p, i) => ({
        pronoun: formatFrenchPronoun(p, future[i], reflexive).replace(/\s+[^ ]+$/, '').trim(),
        form: future[i],
      })),
    },
    {
      id: 'conditional',
      label: 'Conditional',
      nativeLabel: 'Conditionnel',
      group: 'conditional',
      rows: FR_PRONOUNS.map((p, i) => ({
        pronoun: formatFrenchPronoun(p, conditional[i], reflexive).replace(/\s+[^ ]+$/, '').trim(),
        form: conditional[i],
      })),
    },
    {
      id: 'subjunctive',
      label: 'Subjunctive',
      nativeLabel: 'Subjonctif présent',
      group: 'subjunctive',
      rows: FR_PRONOUNS.map((p, i) => {
        const subjLine = formatFrenchPronoun(p, subjunctive[i], reflexive);
        const prefix = startsWithFrenchVowelOrMuteH(subjLine) ? "qu'" : 'que ';
        const formStart = subjLine.lastIndexOf(subjunctive[i]);
        return {
          pronoun: `${prefix}${subjLine.slice(0, formStart).trim()}`,
          form: subjunctive[i],
        };
      }),
    },
    {
      id: 'imperative',
      label: 'Imperative',
      nativeLabel: 'Impératif',
      group: 'imperative',
      rows: [
        { pronoun: '(tu)', form: imperative[0] },
        { pronoun: '(nous)', form: imperative[1] },
        { pronoun: '(vous)', form: imperative[2] },
      ],
    },
  ];

  // Clean up j' prefix formatting so pronoun shows "j'" instead of "j'form"
  for (const block of tenses) {
    if (block.id === 'present' || block.id === 'imperfect' || block.id === 'future' || block.id === 'conditional') {
      block.rows = FR_PRONOUNS.map((p, i) => {
        const fullForm =
          block.id === 'present'
            ? present[i]
            : block.id === 'imperfect'
              ? imperfect[i]
              : block.id === 'future'
                ? future[i]
                : conditional[i];
        const joined = formatFrenchPronoun(p, fullForm, reflexive);
        if (joined.startsWith(`j'${fullForm}`)) return { pronoun: "j'", form: fullForm };
        if (joined.startsWith(`je m'${fullForm}`)) return { pronoun: "je m'", form: fullForm };
        if (joined.startsWith(`tu t'${fullForm}`)) return { pronoun: "tu t'", form: fullForm };
        if (joined.startsWith(`il / elle s'${fullForm}`)) return { pronoun: "il / elle s'", form: fullForm };
        if (joined.startsWith(`ils / elles s'${fullForm}`)) return { pronoun: "ils / elles s'", form: fullForm };
        return {
          pronoun: joined.slice(0, joined.length - fullForm.length).trim(),
          form: fullForm,
        };
      });
    }
    if (block.id === 'subjunctive') {
      block.rows = FR_PRONOUNS.map((p, i) => {
        const fullForm = subjunctive[i];
        const joined = formatFrenchPronoun(p, fullForm, reflexive);
        let subjPronoun = joined.slice(0, joined.length - fullForm.length).trim();
        if (joined.startsWith(`j'${fullForm}`)) subjPronoun = "j'";
        else if (joined.startsWith(`je m'${fullForm}`)) subjPronoun = "je m'";
        else if (joined.startsWith(`tu t'${fullForm}`)) subjPronoun = "tu t'";
        else if (joined.startsWith(`il / elle s'${fullForm}`)) subjPronoun = "il / elle s'";
        else if (joined.startsWith(`ils / elles s'${fullForm}`)) subjPronoun = "ils / elles s'";
        const quePrefix = subjPronoun === 'il / elle' || subjPronoun === 'ils / elles' || subjPronoun.startsWith('il ') ? "qu'" : 'que ';
        return {
          pronoun: `${quePrefix}${subjPronoun}`,
          form: fullForm,
        };
      });
    }
  }

  return {
    language: 'fr',
    infinitive: displayInf,
    displayTitle: displayInf,
    partOfSpeech: 'Verbe',
    groupLabel,
    auxiliary: aux,
    pastParticiple: pp,
    source: 'offline',
    tenses,
  };
}

export function canConjugateOffline(langCode: string): langCode is 'en' | 'fr' {
  return langCode === 'en' || langCode === 'fr';
}

export function conjugateVerbOffline(
  langCode: 'en' | 'fr',
  verb: string,
): VerbConjugationResult {
  return langCode === 'en' ? conjugateEnglishVerb(verb) : conjugateFrenchVerb(verb);
}

export function formatConjugationAsText(result: VerbConjugationResult): string {
  const header = `${result.displayTitle} (${result.groupLabel}${result.auxiliary ? ` · aux: ${result.auxiliary}` : ''})`;
  const sections = result.tenses.map((t) => {
    const title = t.nativeLabel ? `${t.label} (${t.nativeLabel})` : t.label;
    const rows = t.rows.map((r) => `  ${r.pronoun}${r.pronoun.endsWith("'") ? '' : ' '}${r.form}`).join('\n');
    return `${title}\n${rows}`;
  });
  return `${header}\n\n${sections.join('\n\n')}`;
}
