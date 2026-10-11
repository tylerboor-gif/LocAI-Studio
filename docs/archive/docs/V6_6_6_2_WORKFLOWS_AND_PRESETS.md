# Hub Workflows and Job Presets — v6.6.6.2

## Two loops

| Workflow | Scope authority | Entry | Source safety | Completion |
|---|---|---|---|---|
| Self-Building | External Build Plan | `Build LocAI from Plan` or generic Build From Plan | Registered root/ZIP copied into a contained workspace | Required claims qualified and candidate packaged |
| Self-Healing | Owner-confirmed Work Queue tickets | Work Queue → `Repair with Hub` | Selected root copied into a unique contained job workspace | Deterministic evidence → ticket Review → owner acceptance |

Shared staging, Planner, worker tools, Build Ledger and Test Bench do not make these the same workflow. A release-sized repair bundle should become a proper Build Plan; Self-Heal never grows its own scope.

`Repair with Hub` carries an explicit `self-heal` workflow identity; a generic
`Mission Control draft` remains generic even though both routes target Hub with
build intent. The Repair Bundle is the scope authority: its Navigate/Edit
action updates the underlying ticket, and approval is blocked unless every
selected ticket has at least one mapped task. Completion is equally bounded:
only tickets with passed mapped-task verification enter Review, resolve on
artifact Accept, or reopen on Request revision.

## Portable preset contract

A job preset may keep a goal template, crew role names, output intent, review policy, parallelism, ceilings, Build Crew preferences, generic source policy and workflow requirements. It cannot keep audio payloads, a frozen Build Plan, contained-source identity, ticket/repair context, candidate identity, job IDs or exact instance files.

Custom presets from older releases are migrated through the same allowlist used by Save. Removed fields are displayed as migration notes. A retired live-repository output migrates to `job workspace`.

Requirements are provider-neutral facts: Repository, Build Plan, Ticket Bundle, Audio, Qualification and optional artifact kind. They gate Create with an explicit explanation.
