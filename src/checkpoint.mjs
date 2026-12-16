import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

// Checkpoint = sumber kebenaran shift. Ditulis atomik (tmp + rename)
// setelah setiap langkah, jadi kill di tengah job tidak merusak state
// dan restart lanjut dari langkah terakhir (pull-the-plug).

export function emptyState() {
  return { version: 1, startedAt: null, cycles: 0, tasks: {} };
}

export function loadState(path) {
  if (!existsSync(path)) return emptyState();
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    if (parsed && typeof parsed === "object" && parsed.tasks) return parsed;
  } catch {
    // State rusak -> mulai bersih, jangan crash semalaman.
  }
  return emptyState();
}

export function saveState(path, state) {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, JSON.stringify(state, null, 2));
  renameSync(tmp, path);
}

export function taskStatus(state, id) {
  return state.tasks[id]?.status ?? "pending";
}

export function setTask(state, id, patch) {
  state.tasks[id] = { ...state.tasks[id], ...patch, updatedAt: new Date().toISOString() };
  return state.tasks[id];
}

export function summarize(state) {
  const counts = { done: 0, blocked: 0, inProgress: 0, pending: 0 };
  for (const task of Object.values(state.tasks)) {
    if (task.status === "done") counts.done += 1;
    else if (task.status === "blocked") counts.blocked += 1;
    else if (task.status === "in_progress") counts.inProgress += 1;
    else counts.pending += 1;
  }
  return counts;
}
