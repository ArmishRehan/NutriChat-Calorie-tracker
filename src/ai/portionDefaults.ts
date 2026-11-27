/**
 * Default portion sizes and calorie anchors for Pakistani / South Asian food.
 *
 * ✏️  EDIT FREELY — this table is pasted into the AI's instructions on every request, so changing
 * a number here changes how the AI estimates. Values assume typical *home cooking* in Pakistan
 * (generous oil/ghee) unless noted. Keep entries short: every line costs a few tokens.
 */
export interface PortionDefault {
  /** Words the user might type. */
  term: string;
  /** What that portion means in grams/ml. */
  portion: string;
  /** Approximate energy for that portion. */
  kcal: string;
  note?: string;
}

export const PORTION_DEFAULTS: PortionDefault[] = [
  // ── Measures ─────────────────────────────────────────────────────────────
  {
    term: 'katori / bowl (salan, daal, sabzi)',
    portion: '≈180 g (150–200 ml)',
    kcal: '—',
    note: 'small bowl',
  },
  {
    term: 'plate (rice dishes: biryani, pulao)',
    portion: '≈350 g cooked',
    kcal: '—',
    note: 'half plate ≈175 g',
  },
  { term: 'cup (chai)', portion: '≈150 ml', kcal: '—' },
  { term: 'glass (water, milk, lassi)', portion: '≈250 ml', kcal: '—' },
  { term: 'tsp oil / ghee', portion: '5 g', kcal: '45' },
  { term: 'tbsp oil / ghee', portion: '14 g', kcal: '125' },
  { term: 'tsp sugar', portion: '4 g', kcal: '16' },

  // ── Breads ───────────────────────────────────────────────────────────────
  {
    term: 'roti / chapati (medium, no ghee)',
    portion: '≈40 g atta, 60 g cooked',
    kcal: '120',
    note: '+45 per tsp ghee on top',
  },
  { term: 'phulka (small)', portion: '≈30 g atta', kcal: '90' },
  { term: 'plain paratha', portion: '≈90 g', kcal: '300', note: '≈1 tbsp ghee' },
  { term: 'aloo / anda paratha', portion: '≈130 g', kcal: '380' },
  { term: 'tandoori naan', portion: '≈110 g', kcal: '300', note: 'roghni/butter naan ≈380' },
  { term: 'puri', portion: '≈35 g, deep fried', kcal: '120' },
  { term: 'slice of bread', portion: '≈28 g', kcal: '75' },

  // ── Rice ────────────────────────────────────────────────────────────────
  { term: 'plain boiled rice, 1 cup', portion: '≈160 g', kcal: '210' },
  { term: 'chicken biryani, 1 plate', portion: '≈350 g', kcal: '650', note: 'beef/mutton ≈700' },
  { term: 'pulao, 1 plate', portion: '≈350 g', kcal: '560' },

  // ── Curries / daal / sabzi (per katori) ─────────────────────────────────
  { term: 'daal (masoor, mash, chana) with tarka', portion: '1 katori', kcal: '220' },
  { term: 'mixed sabzi / aloo sabzi', portion: '1 katori', kcal: '180' },
  { term: 'chicken salan', portion: '1 katori, 2 pieces', kcal: '280' },
  {
    term: 'chicken karahi',
    portion: '1 katori ≈200 g',
    kcal: '420',
    note: 'restaurant karahi is oilier',
  },
  { term: 'beef / mutton qorma', portion: '1 katori', kcal: '380' },
  { term: 'nihari', portion: '1 bowl ≈300 g', kcal: '550' },
  { term: 'haleem', portion: '1 bowl ≈250 g', kcal: '380' },
  { term: 'chana (cholay)', portion: '1 katori', kcal: '260' },
  { term: 'raita', portion: '1 katori', kcal: '100' },
  { term: 'salad (kachumber, no dressing)', portion: '1 small plate', kcal: '30' },

  // ── Snacks / street food ────────────────────────────────────────────────
  { term: 'samosa (aloo, fried)', portion: '1 piece ≈80 g', kcal: '250' },
  { term: 'pakora', portion: '1 piece ≈25 g', kcal: '60' },
  { term: 'seekh kebab', portion: '1 piece', kcal: '170' },
  { term: 'chapli kebab', portion: '1 piece', kcal: '330' },
  { term: 'chana chaat / dahi bhallay', portion: '1 plate', kcal: '300' },
  { term: 'egg, boiled', portion: '1 large', kcal: '75' },
  { term: 'egg, fried / omelette', portion: '1 egg + oil', kcal: '130' },

  // ── Drinks ──────────────────────────────────────────────────────────────
  {
    term: 'chai (doodh patti) with 1 tsp sugar',
    portion: '1 cup',
    kcal: '85',
    note: '+16 per extra tsp sugar; no sugar ≈70',
  },
  { term: 'milk (doodh), full fat', portion: '1 glass', kcal: '165', note: 'buffalo milk ≈240' },
  { term: 'sweet lassi', portion: '1 glass', kcal: '260', note: 'namkeen lassi ≈130' },
  { term: 'soft drink', portion: '1 can 330 ml', kcal: '140' },

  // ── Sweets ──────────────────────────────────────────────────────────────
  { term: 'gulab jamun', portion: '1 piece', kcal: '150' },
  { term: 'jalebi', portion: '100 g', kcal: '400' },
  { term: 'barfi / mithai', portion: '1 piece ≈35 g', kcal: '140' },
  { term: 'kheer', portion: '1 katori', kcal: '280' },
  { term: 'halwa (suji / gajar)', portion: '1 katori', kcal: '400' },
];

/** Compact text form for the system prompt. */
export function portionTableText(table: PortionDefault[] = PORTION_DEFAULTS): string {
  return table
    .map(
      (p) =>
        `- ${p.term}: ${p.portion}${p.kcal !== '—' ? `, ~${p.kcal} kcal` : ''}${p.note ? ` (${p.note})` : ''}`,
    )
    .join('\n');
}
