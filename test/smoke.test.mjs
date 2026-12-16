import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { checkGate, fixTask, orderTasks } from "../src/agents.mjs";
import { loadState, saveState, setTask, summarize } from "../src/checkpoint.mjs";
import { buildMorningReport } from "../src/morning-report.mjs";

test("checkpoint resume: kerja selesai tidak hilang setelah restart", () => {
  const path = join(mkdtempSync(join(tmpdir(), "nightshift-")), "state.json");
  const state = loadState(path);
  state.startedAt = "2026-12-19T15:00:00.000Z";
  setTask(state, "a", { status: "done", title: "A" });
  setTask(state, "b", { status: "in_progress", title: "B" });
  saveState(path, state);

  const resumed = loadState(path); // simulasi proses baru setelah pull-the-plug
  assert.equal(resumed.tasks.a.status, "done");
  assert.equal(resumed.tasks.b.status, "in_progress");
  assert.deepEqual(summarize(resumed), { done: 1, blocked: 0, inProgress: 1, pending: 0 });
});

test("scout order: yang aman dikerjakan dulu", () => {
  const ordered = orderTasks([
    { id: "x", severity: "BLOCKER", safe: false },
    { id: "y", severity: "MINOR", safe: true },
    { id: "z", severity: "INFO", safe: true },
  ]);
  assert.deepEqual(ordered.map((t) => t.id), ["z", "y", "x"]);
});

test("fixer: tugas tidak aman di-block, bukan dikerjakan diam-diam", async () => {
  const result = await fixTask(
    { id: "x", title: "Risky", severity: "CRITICAL", file: "a.js", safe: false },
    {},
  );
  assert.equal(result.outcome, "blocked");
});

test("gatekeeper dry-run hijau, morning report jujur soal blocked", async () => {
  const gate = await checkGate({});
  assert.equal(gate.green, true);

  const state = { startedAt: "2026-12-19T15:00:00.000Z", cycles: 1, tasks: {} };
  setTask(state, "a", { status: "done", title: "Done one", detail: "ok" });
  setTask(state, "b", { status: "blocked", title: "Nyangkut", detail: "butuh manusia" });
  const report = buildMorningReport(state);
  assert.match(report, /Done: 1/);
  assert.match(report, /Nyangkut/);
});
