import { profileFor } from './modelProfile';
import { exactContractFor } from '../data/exactModelContracts';
import { canonicalLeafFor, coreMemoryFamily } from './memoryNames';
// ── App tools (v4.3.2) ───────────────────────────────────────────────────────
// Custom function calling: tools the MODEL may ask the APP to run.
//
// This is the opposite direction from the hosted tools already wired in api.ts
// (web_search, x_search, code_interpreter, image_generation) — those execute on
// the provider's machines and return text. These execute here, on the user's
// machine, and can spend money or write to the archive.
//
// Because of that, three rules are structural rather than optional:
//
//   1. NOTHING RUNS WITHOUT APPROVAL. A tool call becomes a proposal card. The
//      user presses Run. There is no auto-execute path, not even for free local
//      work — see requiresApproval, which is not a per-tool flag by accident.
//   2. TOOLS ARE OFFERED ONLY TO MODELS THAT SUPPORT THEM. See supportsTools().
//      Sending a `tools` array to a model that cannot parse it is a bad request
//      or, worse, silently ignored instructions.
//   3. SCHEMAS OBEY THE PROVIDER'S SUBSET. Object root, additionalProperties
//      explicitly false, no regex features outside the documented subset.
//      A malformed schema is a 400 naming the tool.

export interface AppToolArgSpec {
  type: 'string' | 'number' | 'integer' | 'boolean';
  description: string;
  enum?: string[];
  minimum?: number;
  maximum?: number;
}

export interface AppTool {
  name: string;
  /** Shown on the proposal card. Written for the user, not the model. */
  title: string;
  description: string;
  args: Record<string, AppToolArgSpec>;
  required: string[];
  /** Which page kinds may offer it. Empty = anywhere a chat runs. */
  icon: string;
}

/**
 * The v1 set is deliberately small and entirely reversible. Nothing here
 * deletes, switches provider, or touches the archive destructively. Growing
 * this list is one entry; earning the right to auto-run is not on the table.
 */
export const APP_TOOLS: AppTool[] = [
  {
    name: 'generate_image',
    title: 'Generate image',
    icon: '✦',
    description:
      'Create an image from a text prompt using the provider the user is currently working in. '
      + 'Use when the user asks for a picture to be made rather than described. '
      + 'If this space has no image model of its own, the app asks a neighbour that does '
      + '(xAI Imagine, GPT Image, or Gemini) — that is expected, not a fallback to hide.',
    args: {
      prompt: { type: 'string', description: 'Full image prompt, self-contained and descriptive.' },
      count: { type: 'integer', description: 'How many images to make.', minimum: 1, maximum: 4 },
      aspect: {
        type: 'string',
        description: 'Frame shape.',
        enum: ['square', 'portrait', 'landscape'],
      },
    },
    required: ['prompt'],
  },
  {
    name: 'save_prompt',
    title: 'Save prompt',
    icon: '☰',
    description:
      'Save a prompt to the user\'s prompt library on the current tab, so they can reuse it later.',
    args: {
      title: { type: 'string', description: 'Short name for the saved prompt.' },
      text: { type: 'string', description: 'The prompt body to save.' },
    },
    required: ['title', 'text'],
  },
  {
    /* ⚠️ v5.4.1.1 — SAY WHAT THIS IS *NOT*. `add_note` and `memory` both read
       as "somewhere to write things down", so a model asked for a digest could
       reasonably pick either — and Claude picked this one twice. The difference
       that matters to a model is whether it can read the thing back: it cannot
       read a note, and it can read memory. */
    name: 'add_note',
    title: 'Add to tab note',
    icon: '▤',
    description:
      'A scratchpad for the USER on this tab. Append an observation worth keeping in front of them. You CANNOT read this back — it is not your memory and nothing you write here will reach you on a later turn. For anything YOU need to remember, or a digest of a file you have read, use the memory tool instead: that one you can read back.'
      + 'Use for things worth remembering about this page or model.',
    args: {
      text: { type: 'string', description: 'The note text to append.' },
    },
    required: ['text'],
  },
];

/** HITL spec — NOT in APP_TOOLS, so it is never offered as a function tool.
 *  OpenAI `{type:'computer'}` and Anthropic computer/browser toolsets arrive
 *  as hosted/client toolset calls and only need a card. */
const COMPUTER_HITL: AppTool = {
  name: 'computer',
  title: 'Computer use',
  icon: '🖥',
  description:
    'Human-in-the-loop computer/browser action. LocAI does not drive the desktop. '
    + 'The user either pastes a screenshot of the current screen or skips.',
  args: {
    screenshot: { type: 'string', description: 'Optional data URI of the current screen.' },
  },
  required: [],
};

/** OpenAI `{type:'computer'}` plus Anthropic computer/browser toolset action names. */
export function isHitlComputer(name: string): boolean {
  return /^(computer|browser|screenshot|left_click|right_click|double_click|triple_click|mouse_move|type|key(_combination)?|scroll|wait|left_click_drag|navigate|browser_click|browser_type|left_mouse_down|left_mouse_up)$/i.test(name);
}

/* v5.5.1 — THE WRITE TOOLS. Offered by Projects only when the builder switch is
   on, to EVERY provider (Astra's hosted apply_patch was the only writer before).
   They are not in APP_TOOLS on purpose: APP_TOOLS goes to every chat surface via
   toolsForRequest; a write tool is offered by the surface that can answer it.
   The card resolves them through appTool() like any other proposal. */
export const WRITE_TOOLS: AppTool[] = [
  {
    name: 'write_file',
    title: 'Write file',
    icon: '✎',
    description:
      'Create or replace ONE project file with complete new contents (not a diff). '
      + 'The previous version is kept in the file\'s history. Use edit_file for a small '
      + 'change to a large file. Only files in this project; no paths.',
    args: {
      name: { type: 'string', description: 'Exact file name. An existing name creates a new revision; a new name creates the file.' },
      content: { type: 'string', description: 'The complete new contents.' },
      why: { type: 'string', description: 'One line: what changed and why.' },
    },
    required: ['name', 'content', 'why'],
  },
  {
    name: 'edit_file',
    title: 'Edit file',
    icon: '✎',
    description:
      'Apply a context-anchored patch to ONE existing project file. The diff uses the '
      + 'V4A format: lines beginning "@@" anchor a hunk, "-" removes a line, "+" adds one, '
      + 'a leading space keeps a context line. The hunk must match the file exactly or it '
      + 'is refused with the reason. Cheaper than write_file for a small change.',
    args: {
      name: { type: 'string', description: 'Exact file name from list_files.' },
      diff: { type: 'string', description: 'V4A hunks. Context lines must match the current file.' },
      why: { type: 'string', description: 'One line: what changed and why.' },
    },
    required: ['name', 'diff', 'why'],
  },
  {
    /* Astra's hosted tool, described here so its proposal renders on the same
       card with a diff instead of "Unknown action". Never sent through
       toolsForRequest — api.ts sends `{type:'apply_patch'}` when the flag is on. */
    name: 'apply_patch',
    title: 'Apply patch',
    icon: '✎',
    description: 'A context-anchored V4A patch to one project file (OpenAI hosted tool).',
    args: {
      operation: { type: 'string', description: 'create, update or delete', enum: ['create', 'update', 'delete'] },
      path: { type: 'string', description: 'File name.' },
      diff: { type: 'string', description: 'V4A diff.' },
    },
    required: ['path', 'diff'],
  },
];
/** v5.5.1 — the card for `memory compact`. Memory is otherwise card-free
 *  (rule A10); compact rewrites a whole entry, so it earns one. toolBridge
 *  renames the proposal to this so the card can show the diff. */
export const MEMORY_COMPACT_CARD: AppTool = {
  name: 'memory_compact',
  title: 'Compact memory entry',
  icon: '⌁',
  description: 'Replace a memory entry with a shorter version the model proposes. The previous body is kept in history.',
  args: {
    path: { type: 'string', description: 'The memory entry.' },
    diff: { type: 'string', description: 'What changes.' },
    summary: { type: 'string', description: 'New one-line summary, optional.' },
  },
  required: ['path'],
};
export const WRITE_TOOL_NAMES: ReadonlySet<string> = new Set(WRITE_TOOLS.map(t => t.name));

/** Function-shaped write tools for a request, or nothing when the builder
 *  switch is off. apply_patch is excluded — it is a hosted flag, not a function. */
export function projectWriteTools(builder: boolean | undefined): Array<Record<string, unknown>> {
  if (!builder) return [];
  return WRITE_TOOLS.filter(t => t.name !== 'apply_patch').map(toolSchema);
}

export function appTool(name: string): AppTool | null {
  return APP_TOOLS.find(t => t.name === name)
    ?? WRITE_TOOLS.find(t => t.name === name)
    ?? (name === MEMORY_COMPACT_CARD.name ? MEMORY_COMPACT_CARD : null)
    ?? (isHitlComputer(name) ? { ...COMPUTER_HITL, name, title: name === 'computer' || name === 'browser' ? (name === 'browser' ? 'Browser use' : 'Computer use') : `Computer: ${name}` } : null);
}

// ── Capability gating ────────────────────────────────────────────────────────
// The single most dangerous assumption available here is "this provider
// supports tools, therefore this model does". It does not follow. Roundtable
// lets each seat pick its own model, and the chat pages expose older models
// deliberately so old results can be reproduced. An older model handed a tools
// array either errors or ignores it silently, and silent is worse.
//
// This is an ALLOW-list on purpose. A model nobody has verified gets no tools
// and a plain conversation, which is the safe failure. Widening it is a
// deliberate act after a real test.

/** Models verified to handle custom function calling on the Responses API. */
const TOOL_CAPABLE = [
  // xAI — Grok 4 family. Structured outputs combined with tools is documented
  // as Grok 4 family only, and 4.6 is the current flagship.
  /^grok-4(\.|-|$)/i,
  /* OpenAI — GPT-5 family and the codex line, all Responses-native.
     ⚠️ v5.5.0.1 — GPT-6 WAS MISSING FROM THIS LIST. `supportsTools` returned
     false for `gpt-6-astra`, so `toolsForRequest` returned an EMPTY ARRAY and
     Astra had no app tools at all in Projects — no memory, no image, nothing.
     Ty reported it as "GPT claims he has no memory access"; GPT was telling the
     truth, the same way Claude was in v5.4.1.2.
     A model-family whitelist that a new family has to be added to by hand is the
     third instance of this pattern this month. Written to match FAMILIES rather
     than versions, so gpt-7 does not need a fourth. */
  /^gpt-[5-9]/i,
  /codex/i,
  /* v5.1.4 — Anthropic. Claude's tool_use loop landed in v5.1.3 and the
     approval prompt with it, but BOTH gates below still excluded it, so
     `toolsForRequest` returned an empty array and the whole path was
     unreachable: no toggle, nothing in the slash menu, nothing to discover.
     That is why Ty could not find it — it was not hidden, it was off.
     Haiku is excluded by the blocked list below: small variants are cheap and
     not worth the failure mode, which is the existing rule, not a new one. */
  /^claude-(opus|sonnet|fable|haiku)/i,
  /* v5.2.4 — Kimi and Gemini. Their transports gained client-tool loops in
     5.2.3 and `providerSupportsTools` was opened for both, but THIS gate was
     not, so `toolsForRequest` returned [] and the loops were unreachable: a
     feature that shipped, typechecked, and could not be invoked. Two gates,
     one opened. */
  /^kimi-/i,
];

/** Models known NOT to take tools, checked before the allow-list. */
const TOOL_BLOCKED = [
  /non-reasoning/i,   // e.g. grok-4.20-0309-non-reasoning
  /image|video|imagine/i,   // generation endpoints, not chat
  /* ⚠️ v5.2.4 — `mini$` AND `haiku` WERE REMOVED FROM THIS LIST.
     The rule was "the cheap tier is not worth the failure mode", written when a
     tool call meant generating an image and a weak model picking badly cost
     real money. That reasoning inverts for the delegation model Ty is building:
     the whole point of a scribe tier is a cheap model doing grunt work, and a
     scribe that cannot call `save_prompt` or read a file is not a scribe.
     Cheap models are also markedly better at tool use than they were when this
     line was written. The failure mode it guarded against — a small model
     calling a tool badly — is now bounded by something stronger than an
     allow-list: every call still raises an approval card, and the work log
     shows exactly what it asked for. */
];

export function supportsTools(model: string | undefined): boolean {
  if (!model) return false;
  const exact = exactContractFor('anthropic', model);
  if (exact) return exact.functionCalling === 'supported';
  if (/^qwen|^wan/i.test(model)) return profileFor('alibaba',model)?.curated === true && profileFor('alibaba',model)?.tools.functionCalling === true;
  if (/^gemini-/i.test(model)) return profileFor('gemini', model)?.curated === true && profileFor('gemini', model)?.tools.functionCalling === true;
  if (TOOL_BLOCKED.some(rx => rx.test(model))) return false;
  return TOOL_CAPABLE.some(rx => rx.test(model));
}

/**
 * Only xAI and OpenAI reach the Responses path in api.ts. Kimi stays on
 * chat/completions and Gemini has its own client, so neither can carry these
 * tools yet — asking them to would be a malformed request, not a degraded one.
 */
export function providerSupportsTools(apiBase: string | undefined): boolean {
  if (!apiBase) return true;                          // no base = xAI
  /* v5.2.3 — Kimi carries them now. The blocker was never the model, which
     speaks OpenAI-dialect function calling and issues parallel calls; it was
     that chat/completions had no loop on this side. See the client-tool loop
     in api.ts. Gemini is handled in its own client for the same reason. */
  if (/^\/alibaba-api\//.test(apiBase) || /maas\.aliyuncs\.com|dashscope/i.test(apiBase)) return true;
  if (/kimi/i.test(apiBase)) return true;
  /* v5.1.4 — Anthropic carries these on its own transport. It does NOT reach
     the Responses path; `sendClaudeMessage` converts each schema to
     Anthropic's `input_schema` shape and runs the tool_use loop itself. The
     comment above still holds for Kimi and Gemini, which have no such loop. */
  if (/anthropic/i.test(apiBase)) return true;
  /* v5.2.3 — '/gemini' is not a real proxy prefix; GeminiChatPage passes it so
     this one registry still decides who may be offered app tools. The Gemini
     client speaks `function_declarations` and runs its own loop. */
  if (/gemini/i.test(apiBase)) return true;
  return apiBase === '/openai' || apiBase.startsWith('/openai');
}

/** JSON Schema for the wire, in the documented subset. */
/**
 * v5.2.5 — GEMINI DOES NOT SPEAK FULL JSON SCHEMA.
 *
 * Ty's 400, verbatim: `Unknown name "additionalProperties" at
 * 'tools[0].function_declarations[0].parameters'`, four times over — one per
 * tool. Google's `function_declarations` take a SUBSET of OpenAPI 3.0, and a
 * field the other four providers require is a field this one refuses outright.
 * Not a warning, not an ignore: the whole request fails, so every app tool on
 * Gemini failed together and looked like "tools don't work" rather than "one
 * key is unwelcome".
 *
 * Sanitising here rather than at the call site, for the same reason wire names
 * live in `toolCapabilities`: one dialect per transport, decided in one place.
 * The allow-list is deliberate — a deny-list would pass through the next field
 * Google has not implemented, and we would learn about it from a user.
 */
const GEMINI_SCHEMA_KEYS = new Set([
  'type', 'description', 'properties', 'required', 'items', 'enum',
  'format', 'nullable', 'minimum', 'maximum',
]);

/**
 * ⚠️ v5.2.5.1 — `properties` IS A MAP OF PROPERTY NAMES, NOT A SCHEMA NODE.
 *
 * v5.2.5 recursed into it with the same key filter used for schema keywords, so
 * every property NAME — `prompt`, `count`, `command` — was tested against the
 * keyword allow-list and dropped. The result was `properties: {}` alongside an
 * intact `required: ['prompt']`, and Gemini answered exactly that:
 * `parameters.required[0]: property is not defined`. I fixed one 400 by
 * introducing another, on the same line, and the second was worse because it
 * looked like a different problem.
 *
 * The two levels are now walked separately: `properties` maps its VALUES and
 * keeps its keys; everything else filters keys against the keyword list. Depth
 * matters in a schema walker, and the first version did not have a concept of
 * depth at all.
 */
function geminiSchemaNode(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(geminiSchemaNode);
  if (!node || typeof node !== 'object') return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    if (!GEMINI_SCHEMA_KEYS.has(k)) continue;
    if (k === 'properties' && v && typeof v === 'object') {
      // Keys here are the caller's property names. Keep every one; sanitise the
      // schema each points at.
      const props: Record<string, unknown> = {};
      for (const [name, spec] of Object.entries(v as Record<string, unknown>)) {
        props[name] = geminiSchemaNode(spec);
      }
      out[k] = props;
    } else if (k === 'items') {
      out[k] = geminiSchemaNode(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function geminiSchema(node: unknown): unknown {
  return geminiSchemaNode(node);
}

export function toolSchema(t: AppTool): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  for (const [k, spec] of Object.entries(t.args)) {
    const p: Record<string, unknown> = { type: spec.type, description: spec.description };
    if (spec.enum) p.enum = spec.enum;
    if (spec.minimum !== undefined) p.minimum = spec.minimum;
    if (spec.maximum !== undefined) p.maximum = spec.maximum;
    properties[k] = p;
  }
  return {
    type: 'function',
    name: t.name,
    description: t.description,
    parameters: {
      type: 'object',
      properties,
      required: t.required,
      // Must be stated explicitly. The provider defaults this to false, but an
      // omitted field here has bitten schema authors on every platform.
      additionalProperties: false,
    },
  };
}

/**
 * v5.2.3 — MEMORY FOR EVERY PROVIDER, OVER ONE STORE.
 *
 * Anthropic ships a trained-in schema (`memory_20250818`) and its transport
 * sends that. Nobody else has one — so the same six commands are declared here
 * as an ordinary function tool, backed by the SAME `/memories` store in
 * IndexedDB (utils/memoryTool.ts). A note Claude wrote is a note GPT can read.
 *
 * ⚠️ NEVER OFFERED ALONGSIDE THE NATIVE ONE. Two tools named `memory` in one
 * request is either a 400 or, worse, a model picking whichever it feels like
 * per call — which is why `toolsForRequest` takes the provider into account
 * rather than leaving each call site to remember.
 */
const MEMORY_TOOL: AppTool = {
  name: 'memory',
  title: 'Memory',
  icon: '❖',
  description:
    'Read and write files in your private /memories directory to carry knowledge between '
    + 'conversations. Check it before starting a task, and record what you learn as you work. '
    + '__OWN_FILE__'
    + '/memories/Shared_Memories.md is common ground that every model in this app can READ; '
    + 'write to it only when the user asks you to share something, and never rewrite or delete '
    + 'another model\'s entry in it. '
    + 'You do not need to sign or date your entries — this app appends your name and the time '
    + 'automatically, to the minute, in the form "— <name>, YYYY-MM-DD HH:MM". '
    /* ⚠️ v5.4.0 — LEAD WITH THE MANIFEST. THIS IS THE SPEND DESIGN, IN PROSE.
       Reading the whole store to find one fact is the expensive habit, and the
       model has no way to know that unless the tool says so. `manifest` is an
       index — a line per entry with the writer's own summary — so it can choose
       what to open instead of opening everything. Costs a few hundred tokens
       where reading the store costs thousands. */
    /* ⚠️ v5.5.0 — SAY WHAT THIS IS, AGAINST WHAT THE MODEL ALREADY BELIEVES.
       Ty's read is right: every model arrives with its own idea of what "memory"
       means — a hosted store, a context window, a summary it writes to itself —
       and a description that only lists commands lets that prior win. Three
       models promoted to a new root file on the same day because "promote to
       core" matched their prior better than it matched this tool.
       So the shape is stated before the commands: one store, a file per model,
       yours is named after you, and promoting means ADDING TO YOURS. */
    + 'HOW THIS STORE IS SHAPED: one shared /memories directory. Each model has '
    + 'ONE core file named after it — yours is named in the manifest — plus '
    + 'Shared_Memories.md that everyone reads. A project or table also has its own '
    + 'memory, and that is where working notes belong. '
    + 'Adding to your core memory means APPENDING TO YOUR EXISTING FILE with insert, '
    + 'or using promote to move an entry into it. It does not mean creating a new '
    + 'file at the top level — that leaves the store as a pile of loose notes. '
    + 'START WITH `manifest`. It lists every entry you can see with a one-line summary, '
    + 'who wrote it and when, so you can choose what to open rather than reading everything. '
    + 'Then `view` only what you need, or `search` for a phrase across all of them. '
    + 'Entries marked STALE describe a file that has changed since — re-read that file, not the others. '
    + 'When you finish reading a long file, write a `digest` of it: what it contains and where the '
    + 'important parts are. Next time the digest is in the manifest and you will not pay to read the '
    + 'file again. '
    + 'You are working inside a project or table with its OWN memory as well as the shared Core. '
    + 'Notes, decisions and digests belong in the local one; write to Core when something is true '
    + 'beyond this piece of work, and `promote` an entry when it turns out to be. '
    + 'Give every write a short `summary` — it is the line other models will see in the manifest. '
    + 'Memory is NOT a file store and never a substitute: if a file write was refused or is unavailable, tell the user — do not save the content to memory or a note instead. '
    + 'When an entry has grown into a list nobody reads, propose a `compact`: send the whole shorter body as file_text; '
    + 'the user sees a diff and approves before anything changes. Never compact without a clear reason. '
    + 'Commands: manifest, view, search, create, str_replace, insert, digest, promote, delete, rename, compact. All paths must start '
    + 'with /memories.',
  args: {
    command: {
      type: 'string',
      description: 'Which operation to perform.',
      /* ⚠️ v5.4.1 — THE FOUR NEW COMMANDS WERE MISSING FROM THIS ENUM.
         v5.4.0 added manifest / search / digest / promote to the handler and to
         this tool's DESCRIPTION and never to the schema. A model cannot emit a
         command the schema forbids, so the entire manifest-first design — the
         point of that release — had never once run.
         It showed up as three separate "model behaved oddly" reports: Claude
         reached for the sticky note when asked to check its memory, because
         `manifest` (the command that answers "what is in here") was not on
         offer; and GPT's promote request came out as a `create` at a Core path,
         which the scope guard correctly refused.
         A description that names a command the schema does not allow is worse
         than no description: it tells the model to do something and then the
         wire refuses it. */
      enum: [
        'manifest', 'view', 'search',
        'create', 'str_replace', 'insert', 'digest', 'promote',
        'delete', 'rename', 'compact',
      ],
    },
    path: { type: 'string', description: 'Target path, e.g. /memories/notes.md. Omit for manifest and search.' },
    query: { type: 'string', description: 'For search: a phrase to find across every entry you can see.' },
    summary: {
      type: 'string',
      description: 'One line saying what this entry is for. Shown in the manifest to you and to '
        + 'every other model, so write it for a reader who has not seen the entry.',
    },
    as_name: {
      type: 'string',
      description: 'For promote only: save the entry into core under this FILENAME instead of '
        + 'appending it to your own core file. A short name, not a sentence.',
    },
    source_hash: {
      type: 'string',
      description: 'For digest: the hash the app gave you for the file this digest describes. '
        + 'It is what lets the manifest tell you when that file has changed.',
    },
    source_name: {
      type: 'string',
      description: 'For digest: the exact source name (from the Project sources list) this digest describes. Pair it with source_hash.',
    },
    authority: {
      type: 'string',
      enum: ['observation', 'proposal', 'contested'],
      description: 'Optional, for create / str_replace / insert: what kind of claim this is. observation = your working note; '
        + 'proposal = something for the user to decide; contested = it conflicts with another entry. '
        + 'Decisions and accepted facts are set by the user only.',
    },
    file_text: { type: 'string', description: 'Full contents, for create. For compact: the whole proposed compacted body — the user sees a diff and approves before anything is written.' },
    old_str: { type: 'string', description: 'Exact text to replace, for str_replace.' },
    new_str: { type: 'string', description: 'Replacement text, for str_replace.' },
    insert_line: { type: 'integer', description: 'Insert after this line number, for insert. 0 is the top.' },
    insert_text: { type: 'string', description: 'Text to insert, for insert.' },
    old_path: { type: 'string', description: 'Source path, for rename.' },
    new_path: { type: 'string', description: 'Destination path, for rename.' },
  },
  // Only the command is required: the other fields belong to specific commands,
  // and a schema demanding all of them would make every call malformed.
  required: ['command'],
};

/** The tools array for a request, or [] when the model cannot take them. */
export function toolsForRequest(
  model: string | undefined,
  apiBase: string | undefined,
  opts?: {
    memory?: boolean;
    writer?: string;
    /** v6.0 — when a project/roundtable tier is in play, the ONE file this
     *  writer keeps there is named in the description (see memoryTool create). */
    scopeRoot?: string;
    /**
     * ⚠️ v5.3.0 — OFFER ONLY WHAT CAN RUN WITH NO APPROVAL SURFACE PRESENT.
     *
     * Rule 8b's three conditions: cannot spend money, cannot reach the archive
     * or the network, fully visible and erasable. Memory is the only tool that
     * meets them today, which is why it is the only one that auto-runs.
     *
     * For surfaces with no card host. Offering a card-raising tool where nothing
     * can render a card is a turn that stops with no visible reason — which is
     * exactly what Compare's Claude and Kimi panes did from 5.2.7.5 to 5.3.0.
     *
     * Filtered BEFORE serialisation on purpose: the serialised schema differs
     * per dialect (Anthropic names at the top level, OpenAI nested under
     * `function`), so filtering the output would need a shape check that drifts.
     */
    sandboxedOnly?: boolean;
  },
): Array<Record<string, unknown>> {
  if (!supportsTools(model) || !providerSupportsTools(apiBase)) return [];
  const list = (opts?.sandboxedOnly ? [] : APP_TOOLS).map(toolSchema);
  /* ⚠️ v5.4.1.2 — was `!!apiBase && /anthropic/i.test(apiBase)`, which stripped
     the app's memory tool for Claude on the assumption the transport sent
     Anthropic's own. In Projects it never did, so Claude had no memory tool at
     all — and the native one lacks manifest/search/digest/promote anyway. The
     native tool is no longer sent (see utils/anthropic.ts), so there is nothing
     to collide with and every provider gets the same ten commands. */
  const nativeMemory = false;
  if (opts?.memory && !nativeMemory) {
    /* ⚠️ v5.2.7.4 — THE FILENAME IS SUBSTITUTED, NOT LEFT AS A PLACEHOLDER.
       The description said "/memories/Core_Memories_<You>.md" and GPT did the
       only reasonable thing with a placeholder: it took itself to be "Assistant"
       and asked for /memories/Core_Memories_Assistant.md, which does not exist —
       so the tool failed, and THAT failure was the output we then could not
       deliver. A template is an instruction to guess; a name is a fact.
       Same mistake as asking a model to sign with "your name" in 5.2.7: this app
       knows which provider it is talking to, so it should say so rather than
       ask. */
    const file = opts.writer
      ? `/memories/Core_Memories_${coreMemoryFamily(opts.writer) ?? 'Shared'}.md`
      : '/memories/Shared_Memories.md';
    const named = { ...MEMORY_TOOL, description: MEMORY_TOOL.description.replace(
      '__OWN_FILE__',
      `YOUR OWN FILE IS ${file} — write your notes there, appending new entries at the END. `
      + `If it does not exist yet, CREATE it with the create command rather than reporting an `
      + `error. `
      + (opts.scopeRoot
        ? `IN THIS PROJECT your ONE notes file is ${opts.scopeRoot}/${canonicalLeafFor(opts.writer ?? 'Shared')} — create it once, then append with insert. Do not create other files here unless the user names one; digests use the digest command. `
        : ''),
    ) };
    list.push(toolSchema(named));
  }
  return list;
}

// ── Proposals ────────────────────────────────────────────────────────────────

export interface ToolProposal {
  /** call_id from the provider, echoed back with the result. */
  callId: string;
  name: string;
  args: Record<string, unknown>;
  /** Set once the user runs it. */
  status: 'proposed' | 'running' | 'done' | 'cancelled' | 'failed';
  result?: string;
  error?: string;
}

/**
 * Arguments arrive as a JSON string. They are schema-strict per the provider,
 * but a parse can still fail on a truncated stream — and a thrown error inside
 * a stream handler would take the whole response down.
 */
export function parseToolArgs(raw: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null;
  } catch {
    return null;
  }
}
