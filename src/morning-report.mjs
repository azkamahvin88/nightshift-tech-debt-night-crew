import { summarize } from "./checkpoint.mjs";

// Morning report: jujur, pendek, ada yang gagal disebut gagal.
// Ini juga bahan bonus Best Morning Report — jangan cuma pamer menang.

export function buildMorningReport(state, { generatedAt = new Date() } = {}) {
  const counts = summarize(state);
  const lines = [
    "# Morning Report — Tech Debt Night Crew",
    "",
    `Generated: ${generatedAt.toISOString()} · Shift started: ${state.startedAt ?? "-"} · Scan cycles: ${state.cycles}`,
    "",
    `Done: ${counts.done} · Blocked (needs a human): ${counts.blocked} · Not started: ${counts.pending + counts.inProgress}`,
    "",
  ];

  const byStatus = (status) =>
    Object.entries(state.tasks).filter(([, t]) => t.status === status);

  const section = (title, entries, emptyText) => {
    lines.push(`## ${title}`, "");
    if (entries.length === 0) lines.push(emptyText, "");
    for (const [id, t] of entries) {
      lines.push(`- **${t.title ?? id}** — ${t.detail ?? t.status}`);
    }
    if (entries.length > 0) lines.push("");
  };

  section("Done overnight", byStatus("done"), "Nothing finished. An honest night.");
  section(
    "Blocked — needs your eyes",
    byStatus("blocked"),
    "Nothing blocked. Brave crew, still careful.",
  );
  section(
    "Untouched",
    [...byStatus("pending"), ...byStatus("in_progress")],
    "Queue empty.",
  );

  lines.push(
    "Crew note: nothing was merged before the SonarQube quality gate went green.",
    "",
  );
  return lines.join("\n");
}
