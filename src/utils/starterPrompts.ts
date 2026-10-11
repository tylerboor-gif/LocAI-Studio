import type { SavedSystemPrompt } from '../types';

// ── Starter chat prompts (v4.6.1) ────────────────────────────────────────────
// The pre-populated prompts that used to sit in the tips panel as plain text,
// now carried as SavedSystemPrompt records so they behave like anything the
// user saves themselves: they appear in the composer shelf, they load into the
// box, and the ones that want a form bring their answer shape with them.
//
// These are CHAT prompts. System prompts are a different list and live in the
// settings rail — v4.6 fed the shelf the wrong one, which is why Ty saw
// "chill guy" and "Verb cerd" where starters belonged.
//
// The ids are prefixed `chat:` so user-saved chat prompts can be told apart
// from system prompts in the same store without a second collection.

export const STARTER_CHAT_PROMPTS: SavedSystemPrompt[] = [
  {
    id: 'chat:budget',
    name: 'Make me a budget',
    savedAt: 0,
    content:
      'Build me a monthly budget. Ask me for anything you need that I have not given you, '
      + 'then return the plan.',
    schemaDraft: {
      name: 'budget',
      fields: [
        { name: 'monthly_income', type: 'number', required: true, description: 'Total take-home per month, after tax.' },
        { name: 'categories', type: 'string[]', required: true, description: 'Each line as "Name: amount" — rent, food, transport, and so on.' },
        { name: 'total_spend', type: 'number', required: true, description: 'The categories added up.' },
        { name: 'left_over', type: 'number', required: true, description: 'Income minus total spend. Negative is fine — say so plainly.' },
        { name: 'biggest_risk', type: 'string', required: true, description: 'The one line item most likely to break this budget, and why.' },
      ],
    },
  },
  {
    id: 'chat:app',
    name: 'Make me an app',
    savedAt: 0,
    content:
      'I want to build a small app. Scope it honestly — tell me what it needs, what it does not, '
      + 'and where it will be harder than it looks.',
    schemaDraft: {
      name: 'app_plan',
      fields: [
        { name: 'summary', type: 'string', required: true, description: 'What the app does, in two sentences a non-developer would understand.' },
        { name: 'core_features', type: 'string[]', required: true, description: 'The features without which it is pointless. Be strict.' },
        { name: 'later', type: 'string[]', required: false, description: 'Good ideas that are not needed for a first version.' },
        { name: 'stack', type: 'string', required: true, description: 'What to build it with, and why that choice over the obvious alternative.' },
        { name: 'hardest_part', type: 'string', required: true, description: 'The part most likely to take three times longer than estimated.' },
        { name: 'effort', type: 'enum', required: true, options: ['a weekend', 'a week', 'a month', 'longer'], description: 'Honest estimate for a first working version.' },
      ],
    },
  },
  {
    id: 'chat:compare',
    name: 'Compare my options',
    savedAt: 0,
    content: 'Compare the options below on the criteria that actually matter, and commit to a recommendation.',
    schemaDraft: {
      name: 'comparison',
      fields: [
        { name: 'options', type: 'string[]', required: true, description: 'Each option as "Name — the strongest thing about it, the weakest thing about it".' },
        { name: 'deciding_factor', type: 'string', required: true, description: 'The one criterion that actually settles this, and why the others matter less.' },
        { name: 'recommendation', type: 'string', required: true, description: 'Pick one. No hedging.' },
        { name: 'confidence', type: 'enum', required: true, options: ['low', 'medium', 'high'], description: 'How sure you are.' },
        { name: 'what_would_change_my_mind', type: 'string', required: true, description: 'The fact that would flip this recommendation.' },
      ],
    },
  },
  {
    id: 'chat:explain',
    name: 'Explain this to me',
    savedAt: 0,
    content: 'Explain the following as if I am smart but completely new to it. No jargon without a definition.',
    schemaDraft: {
      name: 'explainer',
      fields: [
        { name: 'one_line', type: 'string', required: true, description: 'The whole idea in a single sentence.' },
        { name: 'how_it_works', type: 'string', required: true, description: 'The mechanism, in plain language, three or four sentences.' },
        { name: 'analogy', type: 'string', required: true, description: 'A comparison to something ordinary. It should be honest, not just neat.' },
        { name: 'common_mistake', type: 'string', required: true, description: 'What people usually get wrong about this.' },
        { name: 'jargon', type: 'string[]', required: false, description: 'Terms worth knowing, each as "term — meaning".' },
      ],
    },
  },
  {
    id: 'chat:review',
    name: 'Review my work',
    savedAt: 0,
    content:
      'Review what follows. Be specific and be willing to say it is wrong — I would rather hear it now. '
      + 'Point at lines, not vibes.',
    schemaDraft: {
      name: 'review',
      fields: [
        { name: 'verdict', type: 'enum', required: true, options: ['ship it', 'ship with changes', 'needs rework'], description: 'Your overall call.' },
        { name: 'works_well', type: 'string[]', required: true, description: 'Specific things that are genuinely good. Not filler.' },
        { name: 'problems', type: 'string[]', required: true, description: 'Each as "what is wrong — why it matters — what to do".' },
        { name: 'biggest_problem', type: 'string', required: true, description: 'If only one thing gets fixed, this is it.' },
      ],
    },
  },
];
