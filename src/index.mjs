import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkGate, fixTask, orderTasks, scoutTasks } from "./agents.mjs";
import { loadState, saveState, setTask, summarize, taskStatus } from "./checkpoint.mjs";
import { createLogger, runIdNow } from "./logger.mjs";
import { buildMorningReport } from "./morning-report.mjs";

// Shift loop scaffold lokal. Di jendela hackathon loop ini dibungkus
// Omega (@future-agi/omega-*) sebagai runtime agent-nya; kontraknya
// sama: checkpoint per langkah, log timestamp, resume tanpa ulang kerja.

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const runsDir = join(root, "runs");
const statePath = join(runsDir, "state.json");
const tickMs = Number(process.env.NIGHTSHIFT_TICK_MS ?? 60_000);
const maxCycles = Number(process.env.NIGHTSHIFT_MAX_CYCLES ?? Infinity);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function runShift() {
  const { log } = createLogger(runsDir, runIdNow());
  const state = loadState(statePath);
  const before = summarize(state);

  if (state.startedAt && before.done + before.blocked > 0) {
    log(
      "crew",
      `RESUME from checkpoint: ${before.done} done + ${before.blocked} blocked skipped, not repeated`,
    );
  } else {
    state.startedAt = new Date().toISOString();
    log("crew", "Shift started. You sleep, the crew works.");
  }
  saveState(statePath, state);

  // cycles menghitung siklus yang SELESAI. Kalau proses dimatikan di
  // tengah siklus (pull-the-plug), siklus itu belum terhitung, jadi
  // restart mengerjakan sisa antreannya — bukan berhenti prematur.
  while (state.cycles < maxCycles) {
    const cycleNo = state.cycles + 1;
    const found = await scoutTasks({
      tasksFile: join(root, "data", "tasks.json"),
      sonarToken: process.env.SONAR_TOKEN,
      sonarProjectKey: process.env.SONAR_PROJECT_KEY,
    });
    const queue = orderTasks(found).filter(
      (t) => !["done", "blocked"].includes(taskStatus(state, t.id)),
    );
    log("scout", `Cycle ${cycleNo}: ${found.length} issues, ${queue.length} queued`);
    if (queue.length === 0) {
      log("crew", "Heartbeat: queue empty, crew stays on watch and rescans next cycle");
    }

    for (const task of queue) {
      setTask(state, task.id, { status: "in_progress", title: task.title });
      saveState(statePath, state);
      log("fixer", `Working on: ${task.title} (${task.severity})`);
      await sleep(tickMs); // jeda antar langkah; di sinilah pull-the-plug diuji

      const fix = await fixTask(task, { tirionBin: process.env.TIRION_BIN, cwd: root });
      if (fix.outcome === "blocked") {
        setTask(state, task.id, { status: "blocked", detail: fix.detail });
        saveState(statePath, state);
        log("fixer", `Blocked: ${task.title} — ${fix.detail}`);
        continue;
      }

      const gate = await checkGate({
        sonarToken: process.env.SONAR_TOKEN,
        sonarProjectKey: process.env.SONAR_PROJECT_KEY,
      });
      if (!gate.green) {
        setTask(state, task.id, { status: "blocked", detail: gate.detail });
        saveState(statePath, state);
        log("gatekeeper", `Gate red, not merging: ${task.title} — ${gate.detail}`);
        continue;
      }

      setTask(state, task.id, { status: "done", detail: `${fix.detail}; ${gate.detail}` });
      saveState(statePath, state);
      log("gatekeeper", `Done + gate green: ${task.title}`);
    }

    state.cycles = cycleNo;
    saveState(statePath, state);
    writeFileSync(join(runsDir, "morning-report.md"), buildMorningReport(state));
    log("crew", `Cycle ${cycleNo} finished, morning report updated`);
    if (state.cycles < maxCycles) await sleep(tickMs);
  }

  const counts = summarize(state);
  log("crew", `Shift finished: ${counts.done} done, ${counts.blocked} blocked. Good morning.`);
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    console.log(`[${new Date().toISOString()}] [crew] ${signal} received (pull-the-plug). Checkpoint is safe in runs/state.json; restart to resume.`);
    process.exit(0);
  });
}

runShift().catch((err) => {
  console.error(`[crew] FATAL: ${err.message}`);
  process.exitCode = 1;
});
