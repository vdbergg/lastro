const EDGE_BEFORE = '(?<![\\p{L}\\p{N}])';
const EDGE_AFTER = '(?![\\p{L}\\p{N}])';

const DATE = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b|\b(\d{4})-(\d{2})-(\d{2})\b/g;
const DAY_MONTH = /\b(\d{1,2})\/(\d{1,2})\b(?!\/)/g;
const NUMBER = /\d+(?:[.,]\d+)*/g;

const NUMBER_WORDS: Record<string, number> = {
  dois: 2, duas: 2, três: 3, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10,
  onze: 11, doze: 12, treze: 13, catorze: 14, quatorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19,
  vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, mil: 1000,
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, sixty: 60, hundred: 100, thousand: 1000,
};

const ONE_UNIT = /(?<![\p{L}\p{N}])(?:um|uma|one|an?)\s+(?:dia|hora|semana|mês|day|hour|week|month)(?![\p{L}\p{N}])/giu;

const SPANS = ['semana', 'semanas', 'mês', 'meses', 'ano', 'anos', 'quinzena', 'week', 'weeks', 'month', 'months', 'year', 'years', 'fortnight'];

const ADVICE = [
  'recomend(?:o|amos|aria|ariam|aríamos|ável|áveis)|recomenda-se',
  'aconselh(?:o|amos|aria|ável|áveis)|aconselha-se',
  'sugiro|sugerimos|sugeriria|sugere-se',
  'indicad[oa]s?\\s+(?:\\p{L}+\\s+){0,2}investir',
  'deveria(?:m)?\\s+(?:\\p{L}+\\s+){0,2}investir|deve\\s+investir',
  'vale\\s+a\\s+pena',
  'invista(?:m)?|compre(?:m)?|venda(?:m)?\\s+agora',
  '(?:bom|boa|ótimo|ótima|melhor)\\s+(?:investimento|escolha)',
  'garant\\p{L}*\\s+(?:\\p{L}+\\s+){0,3}(?:retorno|rendimento|lucro|rentabilidade|ganho)',
  '(?:retorno|rendimento|lucro|rentabilidade|ganho)\\s+(?:\\p{L}+\\s+|\\d+\\S*\\s+){0,3}garantid[oa]',
  'sem\\s+risco|não\\s+(?:tem|há|existe|oferece)\\s+(?:nenhum\\s+)?risco',
  'I\\s+(?:would\\s+)?(?:recommend|suggest|advise)|we\\s+(?:recommend|suggest|advise)|recommended|advisable',
  'should\\s+(?:\\p{L}+\\s+){0,1}(?:invest|buy|sell)\\p{L}*',
  'invest\\s+now|buy\\s+now|sell\\s+now',
  'worth\\s+(?:it|investing)',
  'good\\s+investment|risk-free|no\\s+risk',
  'guarantee\\p{L}*\\s+(?:\\p{L}+\\s+){0,2}(?:return|profit|gain)s?',
].map((pattern) => new RegExp(`${EDGE_BEFORE}(?:${pattern})${EDGE_AFTER}`, 'giu'));

const NEGATION = /^(?:não|nem|sem|nunca|jamais|not|no|never|don't|doesn't|cannot|can't)$/iu;
const CONTRAST = /^(?:mas|porém|contudo|entretanto|but|however|yet)$/iu;

export function datesIn(text: string): string[] {
  return [...text.matchAll(DATE)].map((match) =>
    match[1] ? `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}` : `${match[4]}-${match[5]}-${match[6]}`,
  );
}

function dayMonthsIn(text: string): string[] {
  return [...text.replace(DATE, ' ').matchAll(DAY_MONTH)].map(([, day, month]) => `${month.padStart(2, '0')}-${day.padStart(2, '0')}`);
}

function parseNumber(raw: string): number[] {
  const separators = raw.match(/[.,]/g) ?? [];
  const groups = raw.split(/[.,]/);
  if (separators.length === 0) return [Number(raw)];
  if (new Set(separators).size === 2) {
    const last = Math.max(raw.lastIndexOf('.'), raw.lastIndexOf(','));
    return [Number(`${raw.slice(0, last).replace(/[.,]/g, '')}.${raw.slice(last + 1)}`)];
  }
  if (groups.slice(1).every((group) => group.length === 3)) return [Number(groups.join(''))];
  if (separators.length === 1) return [Number(raw.replace(',', '.'))];
  return groups.map(Number);
}

export function numbersIn(text: string): number[] {
  const withoutDates = text.replace(DATE, ' ').replace(DAY_MONTH, ' ');
  const digits = [...withoutDates.matchAll(NUMBER)].flatMap(([raw]) => parseNumber(raw));
  const words = (withoutDates.toLowerCase().match(/\p{L}+/gu) ?? []).flatMap((word) => (word in NUMBER_WORDS ? [NUMBER_WORDS[word]] : []));
  const single = [...withoutDates.matchAll(ONE_UNIT)].map(() => 1);
  return [...digits, ...words, ...single].filter(Number.isFinite);
}

function spansIn(text: string): string[] {
  return (text.toLowerCase().match(/\p{L}+/gu) ?? []).filter((word) => SPANS.includes(word));
}

const key = (value: number) => value.toFixed(6);

const TWO_STEP_LIMIT = 12;

function pairs(values: number[]): number[] {
  return values.flatMap((a, i) => values.flatMap((b, j) => (i === j ? [] : [a + b, a - b, a * b, ...(b !== 0 ? [a / b] : [])])));
}

export interface NumberSources {
  literal: string[];
  operands: string[];
}

export function unsupported(answer: string, { literal, operands }: NumberSources): string[] {
  if (datesIn(answer).length === 0 && dayMonthsIn(answer).length === 0 && numbersIn(answer).length === 0 && spansIn(answer).length === 0) return [];
  const shown = [...literal, ...operands];
  const knownDates = new Set(shown.flatMap(datesIn));
  const knownSpans = new Set(shown.flatMap(spansIn));
  const knownDayMonths = new Set([...[...knownDates].map((date) => date.slice(5)), ...shown.flatMap(dayMonthsIn)]);
  const years = [...knownDates].map((date) => Number(date.slice(0, 4)));
  const direct = new Set([...shown.flatMap(numbersIn), ...years].map(key));
  const known = operands.flatMap(numbersIn);
  const once = new Set(pairs(known).map(key));
  const twice = new Set(
    (known.length > TWO_STEP_LIMIT ? [] : known).flatMap((c, k) =>
      known
        .filter((_, index) => index !== k)
        .flatMap((a, i) => known.filter((_, j) => j !== i && j !== k).flatMap((b) => pairs([a, b]).flatMap((x) => pairs([x, c])))),
    ).map(key),
  );
  const reachable = (value: number) => direct.has(key(value)) || once.has(key(value)) || twice.has(key(value));
  return [
    ...datesIn(answer).filter((date) => !knownDates.has(date)),
    ...dayMonthsIn(answer).filter((dayMonth) => !knownDayMonths.has(dayMonth)),
    ...numbersIn(answer).filter((value) => !reachable(value)).map(String),
    ...spansIn(answer).filter((span) => !knownSpans.has(span)),
  ];
}

export function soundsLikeAdvice(text: string): boolean {
  return ADVICE.some((pattern) =>
    [...text.matchAll(pattern)].some((match) => {
      const before = (text.slice(0, match.index).toLowerCase().match(/[\p{L}']+/gu) ?? []).slice(-2);
      const negated = before.some((word) => NEGATION.test(word)) && !before.some((word) => CONTRAST.test(word));
      return !negated;
    }),
  );
}
