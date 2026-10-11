# Owner checks — after final packaging only

# 15. OWNER SMOKE MATRIX — DO NOT RUN THIS FOR THE OWNER

Return this checklist with the package.

## Smoke 1 — legacy xAI Generate scroll
Generate/open a result tall enough to exceed the viewport.

PASS:
- central workspace scrolls;
- image/result panel itself does not;
- complete result is reachable;
- composer remains clear.

## Smoke 2 — Qwen or GLM Generate scroll
Repeat on one new provider.

PASS:
same contract as xAI.

## Smoke 3 — PDF Preview
Open known PDF → Original.

PASS:
- actual original PDF is visible;
- page inspection works;
- no sad-file canvas;
- close/resize works.

## Smoke 4 — DOCX Preview protection
Open known DOCX.

PASS:
- Original still renders;
- Jump-To still works;
- Deep Work state indicator reflects prior preparation without re-running it.

## Smoke 5 — new Interact rails
Open DeepSeek, GLM, Qwen.

PASS:
- no implementation comment rendered;
- Model → Parameters → System Prompt → Tools;
- Repository note is no longer between Parameters and System Prompt;
- provider accent preserved;
- defaults are model-correct.

## Smoke 6 — Roundtable Editorial Review + Launch
Select stance with a mixed panel.

PASS:
- proposed lenses visible;
- Launch Coach identified on a search-capable seat;
- Builder remains explicit;
- model defaults match Interact;
- Claude card is geometrically sane;
- spend shows adaptive precision.

## Smoke 7 — Projects geometry
PASS:
left Projects/chat column is not clipped and actions remain reachable.

## Smoke 8 — cheap Hub Mission Control job
Use Qwen/another cheap role.

PASS:
- job appears in list immediately;
- progress does not skip Team;
- Previous Job Context tooltip is clear;
- artifact may appear as candidate before acceptance;
- Review calls attention visibly;
- inspector does not collide with siderail;
- acceptance moves job to Complete;
- spend/ledger updates.

## Smoke 9 — Squad
PASS:
- Hub sidebar says Squad;
- model search/filter controls fit LocAI visual language;
- recommendation engine has elevated glass hierarchy;
- Kimi historical evidence is present if recorded;
- Qwen/Kimi ranking is evidence-driven, not call-count-driven.

## Smoke 10 — Release Notes
PASS:
- no Release Notes sidebar row in Projects, Compare/Roundtable, Hub;
- topbar version opens Release Notes;
- Welcome version opens Release Notes.

### Explicitly unnecessary owner re-smoke
Do **not** spend money proving the prepared-vs-raw retrieval selector again unless another change directly broke it. The v6.4.7 prepared DOCX + unprepared `SMOKE.md` pair already proved that seam.

---

