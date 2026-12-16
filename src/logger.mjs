import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

// Dua log append-only per run: manusiawi (.log) + terstruktur (.jsonl).
// Timestamp ISO di tiap baris = bukti run unattended >= 6 jam.

export function createLogger(runsDir, runId) {
  mkdirSync(runsDir, { recursive: true });
  const logPath = join(runsDir, `${runId}-shift.log`);
  const eventsPath = join(runsDir, `${runId}-events.jsonl`);

  function log(agent, message, data = {}) {
    const ts = new Date().toISOString();
    appendFileSync(logPath, `[${ts}] [${agent}] ${message}\n`);
    appendFileSync(eventsPath, `${JSON.stringify({ ts, agent, message, ...data })}\n`);
    console.log(`[${ts}] [${agent}] ${message}`);
  }

  return { log, logPath, eventsPath };
}

export function runIdNow(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, "-");
}
