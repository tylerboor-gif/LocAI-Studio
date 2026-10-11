// ── utils/systemPrompts.ts (v5.2.7.1) ────────────────────────────────────────
//
// EVERY LINE OF SYSTEM TEXT THIS APP SENDS, IN ONE PLACE, VISIBLE AND EDITABLE.
//
// Ty, reading a console dump of a failed GPT request: "I noticed context being
// sent to GPT that is not captured anywhere in the UI. If this is being
// included in API calls, the user needs to be able to view and edit these."
//
// He is right, and the principle is bigger than the bug. This is a local-first
// app whose whole claim is that you can see what leaves your machine. A default
// system prompt compiled into a page is text you are paying for on every single
// turn, that shapes every answer you read, and that you had to find in a stack
// trace. That is the same class of fault as an unpriced Gallery entry or a
// silently-dropped tool: the app knowing something about your session that it
// does not tell you.
//
// ── WHAT LIVES HERE ─────────────────────────────────────────────────────────
// The BASE texts — the ones this app injects on your behalf when you have not
// written a system prompt of your own. What does NOT live here is the text the
// app composes per turn from live facts (who else is at the roundtable, which
// seat is the builder, which files are attached): that is derived, it changes
// every turn, and making it editable would mean editing a template that gets
// overwritten. Those are shown read-only, with their source named, so the
// account page accounts for ALL of it rather than the convenient half.

export type PromptSurface = 'chat' | 'roundtable';

export interface SystemPromptDef {
  id: string;
  /** Shown as the heading. */
  label: string;
  /** Where it is injected, in plain language. */
  where: string;
  /** The value shipped with the app. */
  fallback: string;
  /** Composed per turn from live facts, so shown but not editable. */
  derived?: string;
  /** v5.3.2.2 — the transport ignores any override; show but do not offer to edit. */
  readOnly?: boolean;
}

const STORE_KEY = 'locai-system-prompts';

/** The chat default, formerly `DEFAULT_SYSTEM` in Chat.tsx. */
export const CHAT_DEFAULT =
  'You are a helpful AI assistant. Be concise and accurate. '
  + 'This client renders html, svg and xml code blocks live and interactively, so when asked '
  + 'for something visual return a complete self-contained document in a fenced block of that '
  + 'language rather than explaining how to save and open it.';

/**
 * v5.4.1.1 — exported so `buildSystemPrompt` sends the same string this page
 * shows. It was inline in the defs, which is how it ended up displayed and
 * editable but never transmitted.
 */
export const PROJECTS_DEFAULT =
  'You are working inside a project. The user has attached source material and may have '
        + 'written an instruction for this project; both arrive with every turn. '
        + 'This project has a memory of its own, separate from the shared store. '
        + 'Start by calling memory with command "manifest" — it lists what has already been '
        + 'recorded here, with a one-line summary of each, so you can tell what you already know '
        + 'before paying to read anything. '
        + 'When you do read a long file, write a digest of it afterwards: what it contains and '
        + 'where the important parts are. The manifest will tell you when that file has changed '
        + 'and the digest needs refreshing, so you never read the same unchanged file twice. '
        + 'Record findings, decisions and lessons here as you work; they belong to this project. '
        + 'Answer from the attached material where it is relevant, say plainly when it does not '
        + 'cover something, and use read_file rather than guessing at a file you have only seen '
        + 'indexed.';

export const ROUNDTABLE_DEFAULT =
  'You are in a roundtable with other AI models. Read what the others have said, '
  + 'disagree where you disagree, and do not repeat a point that has already been made.';

/**
 * Canonical global surface definitions. Legacy provider chat overrides remain
 * readable until the owner saves or resets the shared Chat & Code authority.
 */
/**
 * ⚠️ v5.2.8 — THE ROUNDTABLE STANCES ARE SYSTEM TEXT TOO, AND THEY OUTRANK THE
 * BASE.
 *
 * Ty asked the card to be verified against ALL the preloaded templates, not the
 * two I happened to name. Doing that surfaced something the card was quietly
 * getting wrong: `systemFor` reads
 *   `cfg.systemPrompt.trim() || systemPromptFor('roundtable', …)`
 * so a stance REPLACES the editable base rather than composing with it — and
 * the panel ships with a stance selected by default. The card was showing you
 * text that, in normal use, is never sent.
 *
 * Listed here read-only, each with the precedence stated. They are presets the
 * panel selects; making them editable here would create a second source of
 * truth for text the panel already owns, which is the fault this file exists to
 * remove.
 */
export const ROUNDTABLE_STANCE_IDS = [
  'design-sprint', 'panel', 'devils-advocate', 'bad-friends', 'jury',
] as const;

export function systemPromptDefs(_provider: string): SystemPromptDef[] {
  const defs: SystemPromptDef[] = [
    {
      id: 'chat',
      label: 'Chat & Code',
      where: 'Sent as the system message on every chat and code turn, unless you have '
        + 'written your own system prompt in the settings rail — that replaces this entirely.',
      fallback: CHAT_DEFAULT,
    },
    {
      id: 'roundtable',
      label: 'Roundtable',
      where: 'Prepended to every seat\u2019s system message at the table.',
      fallback: ROUNDTABLE_DEFAULT,
      derived: 'ONLY WHEN NO STANCE IS SELECTED. The panel ships with a stance, and a stance '
        + 'REPLACES this text rather than adding to it \u2014 so in normal use the table is run '
        + 'by one of the five presets (Design sprint, Panel of experts, Devil\u2019s advocate, '
        + 'Bad friends, Jury), each of which you pick and read in the Roundtable panel itself. '
        + 'Each seat then also receives, composed fresh per turn: its own name, who else is '
        + 'seated, which seat may write files, and whether reviewers may propose edits. Those '
        + 'come from the roster, so changing the roster is how you change them.',
    },
    {
      /* ⚠️ v5.3.0 — PROJECTS WAS MISSING FROM THIS PAGE ENTIRELY.
         Ty's original complaint was context reaching a provider that the UI
         never showed him. Chat and Roundtable were listed; Projects composes a
         system instruction on every turn from the project's own instruction plus
         the attached files, and none of it appeared here. That is the same fault
         this file exists to remove, in the one surface where the text is longest.
         Read-only and derived, on purpose: the project's instruction is edited in
         the project, and the file list comes from the file picker. An editable
         copy here would be a second source of truth for text another panel
         already owns — which is exactly what the roundtable-stance note below
         explains. */
      id: 'projects',
      label: 'Projects',
      where: 'Sent as the system message on every turn inside a project that has no instruction of its own.',
      /* v5.3.2.2 — was an empty string, so the card rendered a blank editable box
         that looked broken. This is the app's default project instruction: it
         applies when a project has not written its own, and a project's own
         instruction replaces it entirely. */
      /* ⚠️ v5.4.1 — THIS AGREES WITH THE MEMORY TOOL NOW, AND DID NOT.
         v5.4.0 rewrote the memory tool's description around a manifest-first,
         digest-once workflow and left this prompt telling the model to read
         files. Three texts reach a project turn — this, the project's own
         instruction, and the tool description — and NONE of them "wins": they
         are all sent and the model picks. Two of them disagreeing is not a
         precedence question, it is a bug.
         Rule now in CONTRACTS: when a tool's description changes how a model
         should work, every system prompt that describes that work changes in the
         same build. */
      fallback: PROJECTS_DEFAULT,
      derived: 'COMPOSED PER TURN, AND EDITED IN THE PROJECT ITSELF. Each turn is sent the '
        + 'project\u2019s own instruction, followed by whichever attached files the file mode '
        + 'selects \u2014 in full for a small project, or as a name-and-summary index for a '
        + 'large one, with the file contents then reachable through the read_file tool. '
        + 'Change the instruction in the project\u2019s settings and the file selection in its '
        + 'file list; both readouts there show the resulting character count before you send.',
    },
    {
      id: 'compare',
      label: 'Compare',
      where: 'Side by side and Relay.',
      /* ⚠️ v5.3.2.2 — READ-ONLY, because editing it does nothing.
         v5.3.2 added this entry with an editable field. Compare hardcodes
         `systemPrompt: ''` in its request builder, so anything typed here was
         never sent — an editable field the transport does not read, which is the
         exact failure this page exists to prevent. Compare's real control is the
         optional system prompt in its own composer, which is sent to all five.
         Kept and locked rather than deleted: "Compare sends nothing" is worth
         stating, and a locked field states it honestly. */
      readOnly: true,
      fallback: '',
      derived: 'NOTHING. Compare deliberately sends an EMPTY system message to every '
        + 'panes, so what you are reading is each model\u2019s own default behaviour rather '
        + 'than this app\u2019s framing of it \u2014 which is the only way the comparison is '
        + 'fair. Listed here so that "no system prompt" is a stated fact rather than an '
        + 'absence you have to infer from this page not mentioning it.',
    },
  ];
  return defs;
}

type Overrides = Record<string, string>;

function read(): Overrides {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as Overrides) : {};
  } catch {
    return {};
  }
}

export function legacyChatPrompts(): Array<{ provider: string; text: string; active: boolean }> {
  const all = read();
  const active = !Object.prototype.hasOwnProperty.call(all, 'chat');
  return Object.entries(all).filter(([id, text]) => id.startsWith('chat:') && typeof text === 'string' && !!text.trim())
    .map(([id, text]) => ({ provider: id.slice(5), text, active }));
}

const listeners = new Set<() => void>();

export function subscribeSystemPrompts(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** The text actually sent for a surface. Falls back to the shipped value. */
export function systemPromptFor(id: string, fallback: string): string {
  const all = read();
  // An explicit empty shared value resets legacy overrides to the default too.
  const v = (id === 'chat' || id.startsWith('chat:')) && Object.prototype.hasOwnProperty.call(all, 'chat') ? all.chat : all[id];
  return typeof v === 'string' && v.trim() ? v : fallback;
}

export function setSystemPrompt(id: string, value: string): void {
  const all = read();
  if (!value.trim() && id !== 'chat') delete all[id];
  else all[id] = value;
  try { localStorage.setItem(STORE_KEY, JSON.stringify(all)); } catch { /* private mode */ }
  for (const fn of [...listeners]) {
    try { fn(); } catch { /* one bad subscriber must not stop the others */ }
  }
}

export function isOverridden(id: string): boolean {
  const value = read()[id];
  return typeof value === 'string' && !!value.trim();
}

/** The chat system message for a provider: the user's own, or the (possibly
 *  edited) default. One resolver, so no page can quietly use a different one. */
export function chatSystemFor(provider: string, userPrompt?: string): string {
  if (userPrompt && userPrompt.trim()) return userPrompt;
  return systemPromptFor(`chat:${provider}`, CHAT_DEFAULT);
}


/**
 * ⚠️ v5.4.1.1 — ONE RESOLVER FOR "WHICH PROMPT PRESETS DOES THIS PROVIDER HAVE".
 *
 * `App.tsx` passed a set per mount by hand, and got it wrong three ways: Gemini
 * and Kimi projects were handed `SYSTEM_PRESETS`, which is xAI's list, so two
 * providers were offering a third provider's prompts. And GPT's projects showed
 * only the chat set while its Code tab shows a different one, so the same space
 * disagreed with itself.
 *
 * A project spans chat and code work, so it gets both sets for its own provider.
 * Where a provider has no list of its own the generic set is used and SAID to be
 * generic, rather than quietly borrowing a competitor's voice.
 */
export interface PromptPreset { label: string; prompt: string }

export function presetsFor(
  provider: string,
  surface: 'chat' | 'code' | 'project',
  sets: {
    generic: PromptPreset[];
    openaiChat: PromptPreset[];
    openaiCode: PromptPreset[];
    claude: PromptPreset[];
  },
): PromptPreset[] {
  const key = provider === 'gpt' ? 'openai' : provider === 'claude' ? 'anthropic' : provider;
  if (key === 'openai') {
    if (surface === 'code') return sets.openaiCode;
    if (surface === 'project') {
      const seen = new Set<string>();
      return [...sets.openaiChat, ...sets.openaiCode].filter(p => {
        if (seen.has(p.label)) return false;
        seen.add(p.label);
        return true;
      });
    }
    return sets.openaiChat;
  }
  if (key === 'anthropic') return sets.claude;
  // xAI, Gemini and Kimi share the generic list today. That is a real gap, not a
  // design: each should get its own voice, and until it does nothing pretends
  // otherwise by labelling one provider's prompts as another's.
  return sets.generic;
}
