export const COMPANY_NAME = 'ARMX ASTRA';

/** The intro pages shown on first launch. Short, plain words, no em dashes. */
export const INTRO_SLIDES = [
  {
    key: 'hello',
    icon: 'leaf',
    title: 'Welcome to NutriChat',
    body: 'Track calories and macros just by chatting. It knows desi food.',
    byline: `by ${COMPANY_NAME}`,
  },
  {
    key: 'log',
    icon: 'chatbubbles',
    title: 'Tell it what you ate',
    body: 'Type “2 roti with daal” or snap a photo of your plate. You get calories, protein, carbs, fat and fibre in seconds.',
  },
  {
    key: 'progress',
    icon: 'stats-chart',
    title: 'See how you are doing',
    body: 'Your day at a glance, water and weight, and a weekly report with simple tips.',
  },
  {
    key: 'private',
    icon: 'lock-closed',
    title: 'Yours and private',
    body: 'Everything stays on your phone. The AI runs on your own free Google Gemini key.',
  },
] as const;
