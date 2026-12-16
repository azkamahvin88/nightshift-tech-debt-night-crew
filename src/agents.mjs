import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

// --- Scout: kumpulkan tugas ---------------------------------------------
// Asli: SonarQube Cloud API (butuh SONAR_TOKEN + SONAR_PROJECT_KEY).
// Lokal/dry-run: data/tasks.json, bentuknya meniru issue SonarQube.
export async function scoutTasks({ tasksFile, sonarToken, sonarProjectKey, fetchImpl = fetch }) {
  if (sonarToken && sonarProjectKey) {
    const url =
      "https://sonarcloud.io/api/issues/search?resolved=false&ps=50" +
      `&componentKeys=${encodeURIComponent(sonarProjectKey)}`;
    const res = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${sonarToken}` },
    });
    if (!res.ok) throw new Error(`SonarQube issues API HTTP ${res.status}`);
    const body = await res.json();
    return (body.issues ?? []).map((issue) => ({
      id: issue.key,
      title: issue.message,
      severity: issue.severity ?? "MINOR",
      file: issue.component ?? "",
      safe: ["MINOR", "INFO"].includes(issue.severity),
    }));
  }
  return JSON.parse(readFileSync(tasksFile, "utf8"));
}

// Yang aman dulu, yang parah belakangan — crew malam tidak boleh
// mengacak-acak kode kritis tanpa manusia bangun.
export function orderTasks(tasks) {
  const rank = { INFO: 0, MINOR: 1, MAJOR: 2, CRITICAL: 3, BLOCKER: 4 };
  return [...tasks].sort(
    (a, b) => Number(b.safe) - Number(a.safe) || (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9),
  );
}

// --- Fixer: serahkan ke Tirion -------------------------------------------
// Asli: `tirion --prompt "..."` (mode headless resmi untuk agent worker).
// Tanpa TIRION_BIN: dry-run, hanya proposal — tidak menyentuh kode.
export async function fixTask(task, { tirionBin, cwd }) {
  if (!task.safe) {
    return { outcome: "blocked", detail: `severity ${task.severity} needs human review` };
  }
  if (!tirionBin) {
    return { outcome: "done", detail: `dry-run fix proposal for ${task.file || task.id}` };
  }
  const prompt =
    `Fix this SonarQube issue and keep the quality gate green. ` +
    `Issue: ${task.title} (${task.severity}) in ${task.file}. ` +
    `Make the smallest safe change, run tests, do not merge.`;
  const { stdout } = await execFileAsync(tirionBin, ["--prompt", prompt], {
    cwd,
    timeout: 30 * 60 * 1000,
  });
  return { outcome: "done", detail: stdout.trim().slice(-500) || "tirion finished with no output" };
}

// --- Gatekeeper: tidak ada yang beres sebelum gate hijau -----------------
export async function checkGate({ sonarToken, sonarProjectKey, fetchImpl = fetch }) {
  if (sonarToken && sonarProjectKey) {
    const url =
      "https://sonarcloud.io/api/qualitygates/project_status" +
      `?projectKey=${encodeURIComponent(sonarProjectKey)}`;
    const res = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${sonarToken}` },
    });
    if (!res.ok) return { green: false, detail: `SonarQube gate API HTTP ${res.status}` };
    const body = await res.json();
    const status = body.projectStatus?.status ?? "UNKNOWN";
    return { green: status === "OK", detail: `quality gate ${status}` };
  }
  return { green: true, detail: "dry-run gate (SonarQube not configured yet)" };
}
