import { idbGetStrict, idbAtomicUpdate } from "../idb";
/** v6.8.3 — visible Test Lab experiments. The Universal Composer now lives INSIDE the TAI Companion.
 *  v6.8.8 Gate A item 9 (Ty's ruling, 11-22): the tab reads "TIA Companion". The id, and the saved proposal's title and
 *  file name below, keep "TAI" (no data migration). */
export const EXPERIMENTS = [
  {
    id: "tai-companion",
    name: "TIA Companion",
    description:
      "TIA with one surface to type or speak: the Composer's slash navigation, a Live Session (fixture, local Apple or Grok voice) and a visualization that reacts only to real events. No send, spend or tool authority.",
  },
] as const;
/** Retired experiments whose saved records and plans stay readable. Never shown as a tab; never rewritten. */
export const LEGACY_EXPERIMENTS = [
  {id:"radial-send-to",name:"Radial Send To",description:"Graduated to production Gallery; retained evaluation records.",retiredIn:"6.8.3.4",mergedInto:"gallery"},
  { id: "universal-composer", name: "Universal Composer", description: "Retired in v6.8.3: merged into the TAI Companion.", retiredIn: "6.8.3", mergedInto: "tai-companion" },
] as const;
export type ExperimentId = (typeof EXPERIMENTS)[number]["id"] | (typeof LEGACY_EXPERIMENTS)[number]["id"];
const KNOWN_IDS: readonly string[] = [...EXPERIMENTS.map((e) => e.id), ...LEGACY_EXPERIMENTS.map((e) => e.id)];
export type ExperimentStatus = "experiment" | "owner-tested" | "promotion-plan" | "archived";
export interface ExperimentRecord {
  id: string;
  status: ExperimentStatus;
  note: string;
  updatedAt: number;
  priorStatus?: ExperimentStatus;
  plan?: string;
}
const KEY = "test-lab:experiments:v1";
function decode(raw: unknown): ExperimentRecord[] {
  if (raw === undefined)
    return EXPERIMENTS.map((e) => ({ id: e.id, status: "experiment" as const, note: "", updatedAt: 0 }));
  if (typeof raw !== "string") throw new Error("Experiment record is unreadable.");
  const list = JSON.parse(raw) as ExperimentRecord[];
  if (
    !Array.isArray(list) ||
    new Set(list.map((e) => e?.id)).size !== list.length ||
    list.some(
      (e) =>
        !e ||
        !Number.isFinite(e.updatedAt) ||
        !KNOWN_IDS.includes(e.id) ||
        !["experiment", "owner-tested", "promotion-plan", "archived"].includes(e.status) ||
        typeof e.note !== "string",
    )
  )
    throw new Error("Experiment record is invalid. Previous data was kept.");
  /* v6.8.3 read-time migration: visible experiments first (in tab order), then any legacy record exactly as stored.
     A legacy record is carried through every save unchanged, so retiring a tab never deletes owner notes or plans. */
  return [
    ...EXPERIMENTS.map((e) => list.find((r) => r.id === e.id) ?? { id: e.id, status: "experiment" as const, note: "", updatedAt: 0 }),
    ...list.filter((r) => LEGACY_EXPERIMENTS.some((l) => l.id === r.id)),
  ];
}
/** The retired Composer's stored evaluation, if the owner ever recorded one (read-only). */
export function legacyComposerRecord(records: ExperimentRecord[] | null): ExperimentRecord | null {
  const r = records?.find((x) => x.id === "universal-composer");
  return r && (r.note || r.plan || r.status !== "experiment") ? r : null;
}
export async function loadExperiments(): Promise<ExperimentRecord[]> {
  return decode(await idbGetStrict(KEY));
}
/** v6.8.1 — each experiment owns its proposal text; promoting TAI must not emit the Composer's plan. */
const PROPOSALS: Record<ExperimentId, { title: string; scope: string; acceptance: string }> = {
  "universal-composer": {
    title: "Universal Composer",
    scope:
      "Choose which production surfaces receive the composer. Preserve current navigation and unsent drafts. Reuse the Test Lab command registry and exact entity resolution. Commands navigate/prefill only; sending stays an explicit owner action. Resolve duplicate names with a chooser. Keep provider destinations capability-derived.",
    acceptance:
      "Mounted production routing/prefill, keyboard autocomplete, malformed commands, duplicate/no-match names, existing draft preservation and zero auto-send must pass. Owner light/dark/narrow visual acceptance and live smoke remain required.",
  },
  "radial-send-to": { title:"Radial Send To", scope:"Evaluate image-first provider navigation against the canonical Generate routes and capability profiles. Preserve explicit Send/Generate after arrival.", acceptance:"Provider/destination derivation, image import, keyboard/touch/linear fallback and zero auto-send must pass. Owner visual acceptance is required." },
  "tai-companion": {
    title: "TAI Companion",
    scope:
      "Decide where (if anywhere) the companion may appear outside Test Lab and which real runtime events it may visualize. It stays presentation-only: no navigation, send, spend, selection or tool authority. Reuse the Test Lab scene, quality tiers, reduced-motion behavior and event-to-reaction mapping; every new event source must be a real fact, never simulated activity.",
    acceptance:
      "Mode transitions (full / expanded / minimized / restore / close), keyboard and reduced-motion behavior, paused rendering when hidden, WebGL fallback, frame-budget step-down and zero production side effects must pass. Owner visual acceptance on wide/narrow and light/dark remains required.",
  },
};
export function promotionPlan(record: ExperimentRecord): string {
  const p = PROPOSALS[record.id as ExperimentId] ?? { title: record.id, scope: "Define the production scope.", acceptance: "Define acceptance." };
  return `# ${p.title} — production implementation proposal\n\nStatus: proposed, not approved or promoted.\n\n## Owner evaluation\n${record.note || "No owner notes recorded."}\n\n## Scope to approve\n${p.scope}\n\n## Acceptance\n${p.acceptance}\n\n## Promotion boundary\nThis document grants no production authority. A separately approved build implements any graduation.\n`;
}
export const proposalFileName = (id: string) =>
  `${(PROPOSALS[id as ExperimentId]?.title ?? id).replace(/[^A-Za-z0-9]+/g, "-")}-production-proposal.md`;
export async function saveExperiment(
  record: ExperimentRecord,
  status: ExperimentStatus,
): Promise<ExperimentRecord> {
  const next = {
    ...record,
    status,
    updatedAt: Date.now(),
    ...(status === "archived" ? { priorStatus: record.status } : {}),
  };
  if (status === "promotion-plan") next.plan = promotionPlan(record);
  await idbAtomicUpdate([KEY], (values) => {
    const records = decode(values[KEY]);
    return { [KEY]: JSON.stringify([...records.filter((r) => r.id !== next.id), next]) };
  });
  return next;
}

/** Local planning metadata; never changes an experiment lifecycle or production authority. */
export interface TestPlan { id:string; title:string; purpose:string; experimentIds:ExperimentId[]; notes:string; status:'draft'|'testing'|'complete'|'archived'; createdAt:number; updatedAt:number }
const PLANS_KEY='test-lab:plans:v1';
function decodePlans(raw:unknown):TestPlan[] {
 if(raw===undefined)return [];
 if(typeof raw!=='string')throw new Error('Test Plans are unreadable; saved data was kept.');
 const plans=JSON.parse(raw);
 if(!Array.isArray(plans)||new Set(plans.map(p=>p?.id)).size!==plans.length||plans.some(p=>!p||typeof p.id!=='string'||!p.id||typeof p.title!=='string'||!p.title.trim()||typeof p.purpose!=='string'||typeof p.notes!=='string'||!Number.isFinite(p.createdAt)||!Number.isFinite(p.updatedAt)||!['draft','testing','complete','archived'].includes(p.status)||!Array.isArray(p.experimentIds)||!p.experimentIds.length||new Set(p.experimentIds).size!==p.experimentIds.length||p.experimentIds.some((id:string)=>!KNOWN_IDS.includes(id))))throw new Error('Invalid Test Plan; saved data was kept.');
 return plans;
}
export async function loadTestPlans(){return decodePlans(await idbGetStrict(PLANS_KEY));}
export async function saveTestPlan(plan:TestPlan){
 const next={...plan,updatedAt:Date.now()};decodePlans(JSON.stringify([next]));
 await idbAtomicUpdate([PLANS_KEY],values=>({[PLANS_KEY]:JSON.stringify([...decodePlans(values[PLANS_KEY]).filter(p=>p.id!==next.id),next])}));
 return next;
}
