# Demo video script (<= 3 minutes)

1. **0:00–0:25 — The chore.** SonarQube dashboard: open issues nobody touches.
   "This is the backlog. Tonight, the crew works it while I sleep."
2. **0:25–1:00 — Tirion build + SonarQube check.** Tirion session fixing an
   issue, `/config vortex` connected, quality gate PASS on main.
3. **1:00–1:50 — Agents at work.** `npm start` / Omega runner: Scout queues
   safe issues, Fixer hands one to `tirion --prompt`, Gatekeeper confirms
   green; a MAJOR issue gets blocked for a human, on camera.
4. **1:50–2:30 — Pull the plug.** Kill the process mid-job, restart:
   `RESUME` line, finished work skipped, interrupted task picked up.
5. **2:30–3:00 — Morning report.** Done / blocked / untouched, plus the
   6-hour timestamped log in `runs/`. End on the report, not a logo.
