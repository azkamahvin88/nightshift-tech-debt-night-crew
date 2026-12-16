# Tech Debt Night Crew 🌙

**Your SonarQube tech debt, cleared while you sleep — and nothing merges until the quality gate is green.**

Built for the WeMakeDevs **Night Shift** hackathon (17–23 Dec 2026):
https://www.wemakedevs.org/hackathons/nightshift

> Build it with **Tirion** (Sonar), run it on **Omega** (Future AGI).

Every team has a SonarQube backlog nobody wants to touch: unused imports,
duplicated literals, stale TODOs, small code smells that pile up for months.
Tech Debt Night Crew is a three-agent team that works that backlog overnight,
unattended, and leaves an honest morning report.

## The crew

| Agent | Job |
|---|---|
| **Scout** | Reads open SonarQube issues (real SonarQube Cloud API when configured), sorts safest-first, queues only what a night crew may touch. |
| **Fixer** | Hands each safe issue to **Tirion** headlessly (`tirion --prompt "..."`) for the smallest safe fix. Anything MAJOR or worse is **blocked for a human**, never attempted quietly. |
| **Gatekeeper** | Checks the SonarQube quality gate after every fix. Red gate = task marked `blocked`, not merged. No exceptions at 3 AM. |

Progress is checkpointed to `runs/state.json` **after every step** (atomic
tmp-file + rename). Kill the process mid-job, start it again, and the crew
resumes from the last saved step — finished work is never repeated. That is
the pull-the-plug test, and it is in the demo video.

## Run it

Requires Node.js >= 22.18.

```bash
npm install
npm test          # checkpoint/resume, ordering, blocker, gate + report tests
npm run demo      # one short shift over demo issues (dry-run, no keys needed)
npm start         # the real night shift: 60s ticks, runs until stopped
npm run omega     # crew agent spec on OmegaRuntime (@future-agi/omega-core)
npm run omega:workflow  # Scout->Fixer->Gatekeeper as Omega tool steps, checkpointed
```

Dry-run mode needs no API keys: Scout reads `data/tasks.json` (shaped like
SonarQube issues), Fixer writes fix proposals to the log instead of touching
code, Gatekeeper reports a dry-run gate. Connect the real tools below and the
exact same loop does real work.

Every run writes:

- `runs/<timestamp>-shift.log` — human-readable, timestamped (the >= 6 hour proof)
- `runs/<timestamp>-events.jsonl` — structured event per step
- `runs/state.json` — checkpoint, the source of truth for resume
- `runs/morning-report.md` — done / blocked / untouched, honestly

## Pull the plug

```bash
bash scripts/pull-the-plug.sh
```

Starts a shift, kills it mid-job, restarts it, and shows the `RESUME` line:
finished tasks are skipped, the interrupted one is picked back up.

## Connect the real tools

Copy `.env.example` to `.env`:

- `SONAR_TOKEN`, `SONAR_PROJECT_KEY` — Scout + Gatekeeper use the real
  SonarQube Cloud API (`/api/issues/search`, `/api/qualitygates/project_status`).
  SonarQube Cloud is free for public repos; this repo's scan runs in
  `.github/workflows/sonar.yml`, project config in `sonar-project.properties`.
- `TIRION_BIN` — path to the Tirion binary. Fixer then calls
  `tirion --prompt "Fix this SonarQube issue..."` per safe issue.
  Install: `curl -fsSL https://raw.githubusercontent.com/tirioncode/tirion/main/install.sh | sh`,
  then connect it to SonarQube with `/config vortex` so Tirion checks its own
  fixes against the quality gate.
- Omega: `npm i -g @future-agi/omega`, `omega setup` to connect a model.
  The crew spec is `omega.agent.json`; `src/omega-runner.mjs` registers
  Scout/Fixer/Gatekeeper as Omega tools on `@future-agi/omega-core`
  (with `@future-agi/omega-sdk` + `@future-agi/omega-memory` installed).
  The workflow (`src/omega-workflow.mjs`, cookbook-39 pattern) needs no
  model at all: Scout/Fixer/Gatekeeper are Omega tool steps, every
  superstep checkpoints to `runs/omega-checkpoint.json`, and a restart
  resumes without repeating finished nodes. The agent-spec runner uses
  Omega's built-in echo provider until a real model is connected.

## Why a real team would leave this running

- **Safe-first ordering**: INFO/MINOR before MAJOR, unsafe work blocked, not guessed.
- **Gate or it didn't happen**: a fix only counts when SonarQube says green.
- **Crash-safe**: checkpoint after every step; a 3 AM crash costs one step, not the night.
- **Honest morning report**: blocked work is named, with the reason. A report
  that admits what went wrong beats one that only shows wins.

## Tools used (full disclosure)

- **Tirion** (Sonar) — coding agent the Fixer hands every code change to;
  installed during the hackathon window.
- **Omega** (Future AGI) — `@future-agi/omega-core`, `@future-agi/omega-sdk`,
  `@future-agi/omega-memory` + the `omega` CLI; crew spec + tool registry.
- **SonarQube Cloud** — issue source + quality gate.
- Node.js standard library for the shift engine (zero runtime deps besides
  Omega, so a 6-hour run has almost nothing that can break).
- A small pre-hackathon scaffold (checkpoint/log/report skeleton) was prepared
  before the window; this public repo was started during the hackathon and
  the crew was built out inside it. AI assistance (Muse) was used for
  scaffolding and docs alongside Tirion.
