// v6.8.1 §8.2 / §35.10 — plan-ID → qualification-ID traceability. Reads the real claim delta through
// the canonical Bench parser and the real test sources, so dropping, renaming or merging a required
// claim fails here rather than disappearing silently. $0.
import "../support/setup";
import { strict as assert } from "node:assert";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { proves, finishEvidenceSuite } from "../support/evidence";
import { parseBuildPlanClaims } from "../../src/utils/bench/planClaims";

const DELTA = "docs/build-contract/V6_8_1_QUALIFICATION_CLAIM_DELTA.md";
/** The plan's own required identities, verbatim: §8.1's dotted ID and §35's 22 numbered items. */
export const V681_REQUIRED_PLAN_IDS = ["governor.production_authority.none", ...Array.from({ length: 22 }, (_, i) => `plan.35.${i + 1}`),
  /* v6.8.1 corrective addendum — §6.1–6.11 and §18 Cases A–E, verbatim numbering. */
  ...Array.from({ length: 11 }, (_, i) => `corrective.6.${i + 1}`), ...["a", "b", "c", "d", "e"].map((x) => `corrective.18.${x}`)];

proves({ claim: 'plan.35.10', id: "v681.trace.manifest", evidence: "source-static", sourceRef: `${DELTA} via planClaims.parseBuildPlanClaims; tests/** claim usage` }, () => {
  const md = readFileSync(DELTA, "utf8");
  const manifest = parseBuildPlanClaims(md);
  assert.equal(manifest.release, "6.8.1");
  const ids = manifest.claims.map((c) => c.id);
  for (const id of V681_REQUIRED_PLAN_IDS) {
    assert.equal(ids.filter((x) => x === id).length, 1, `${id} appears exactly once in the manifest (not renamed, merged or dropped)`);
    assert.ok(manifest.claims.find((c) => c.id === id)!.required, `${id} is required`);
  }
  assert.deepEqual(ids.filter((x) => !V681_REQUIRED_PLAN_IDS.includes(x)), [], "no substitute claim stands in for a plan ID");
  // Every required ID has a mapping row with a status.
  const rows = new Map<string, string>();
  for (const line of md.split("\n")) {
    const cells = line.split("|").map((c) => c.trim());
    if (cells.length >= 6 && /^(governor\.production_authority\.none|plan\.35\.\d+|corrective\.(6\.\d+|18\.[a-e]))$/.test(cells[3])) rows.set(cells[3], cells[4]);
  }
  for (const id of V681_REQUIRED_PLAN_IDS) assert.ok(["implemented", "pending"].includes(rows.get(id) ?? ""), `${id} has a mapping row and status`);
  // Implemented claims must have at least one assertion that names them; pending is allowed only before the bump.
  const tests: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(f)) tests.push(readFileSync(p, "utf8")); } };
  walk("tests");
  const named = (id: string) => tests.some((t) => new RegExp(`claim:\\s*(\\[[^\\]]*)?["']${id.replace(/\./g, "\\.")}["']`).test(t));
  for (const [id, status] of rows) if (status === "implemented") assert.ok(named(id), `${id} is marked implemented but no assertion claims it`);
  const version = JSON.parse(readFileSync("package.json", "utf8")).version as string;
  const pending = [...rows].filter(([, s]) => s === "pending").map(([id]) => id);
  if (version === "6.8.1") assert.deepEqual(pending, [], "a released 6.8.1 has no pending plan claims");
});

proves({claim:undefined as never,id:'v682.trace.verbatim_plan_claims',evidence:'source-static',sourceRef:'frozen v6.8.2 owner headings → canonical claim projection'},()=>{
 const plan=readFileSync('docs/build-contract/LocAI_v6_8_2_LABS_INTERACTION_PRICING_AND_SURFACE_CLOSURE_BUILD_PLAN_2026-10-08.md','utf8');
 const expected=[...new Set([...plan.matchAll(/`(v682\.[a-z0-9_.]+)`/g)].map(m=>m[1]))];
 const manifest=parseBuildPlanClaims(readFileSync('docs/build-contract/V6_8_2_QUALIFICATION_CLAIM_DELTA.md','utf8'));
 assert.equal(manifest.release,'6.8.2');assert.equal(expected.length,32);assert.deepEqual(manifest.claims.map(c=>c.id),expected);assert.ok(manifest.claims.every(c=>c.required));
});

finishEvidenceSuite("v6.8.1 claim traceability · canonical parser · $0");
