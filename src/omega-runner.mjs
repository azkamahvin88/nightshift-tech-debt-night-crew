// Omega host for the Night Crew.
//
// The deterministic shift engine lives in src/index.mjs (checkpoint after
// every step, timestamped logs in runs/). This runner registers the three
// crew roles as Omega tools on @future-agi/omega-core and runs the crew
// agent spec (omega.agent.json) through OmegaRuntime, so the same tools
// are driven by a real model once one is connected (`omega setup`, or set
// OMEGA_MODEL). With no model connected it uses Omega's built-in echo
// provider, which needs no API key — the tools and checkpoint contract
// are identical either way.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  EchoModelProvider,
  OmegaRuntime,
  ProviderRegistry,
  ToolRegistry,
  jsonObjectSchema,
  tool,
} from "@future-agi/omega-core";
import { checkGate, fixTask, orderTasks, scoutTasks } from "./agents.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const agent = JSON.parse(readFileSync(join(root, "omega.agent.json"), "utf8"));

const looseInput = jsonObjectSchema(
  {},
  { additionalProperties: true, description: "Crew tool input" },
);

const crewTools = [
  tool({
    name: "scout_sonar_issues",
    description:
      "Scout: read open SonarQube issues (real API when SONAR_TOKEN + SONAR_PROJECT_KEY are set, demo data otherwise), safest first.",
    inputSchema: looseInput,
    annotations: { title: "Scout SonarQube issues", readOnly: true, risk: "low", approval: { mode: "never" } },
    async execute() {
      const found = await scoutTasks({
        tasksFile: join(root, "data", "tasks.json"),
        sonarToken: process.env.SONAR_TOKEN,
        sonarProjectKey: process.env.SONAR_PROJECT_KEY,
      });
      return { issues: orderTasks(found) };
    },
  }),
  tool({
    name: "fix_with_tirion",
    description:
      "Fixer: hand one safe issue to Tirion (`tirion --prompt`). Unsafe severities are blocked for a human, never attempted.",
    inputSchema: looseInput,
    annotations: { title: "Fix with Tirion", readOnly: false, risk: "medium", approval: { mode: "never" } },
    async execute(input) {
      const task = {
        id: String(input.id ?? "unknown"),
        title: String(input.title ?? "Untitled issue"),
        severity: String(input.severity ?? "MINOR"),
        file: String(input.file ?? ""),
        safe: Boolean(input.safe),
      };
      return fixTask(task, { tirionBin: process.env.TIRION_BIN, cwd: root });
    },
  }),
  tool({
    name: "check_quality_gate",
    description:
      "Gatekeeper: check the SonarQube quality gate. Nothing is done or merged while it is red.",
    inputSchema: looseInput,
    annotations: { title: "Check quality gate", readOnly: true, risk: "low", approval: { mode: "never" } },
    async execute() {
      return checkGate({
        sonarToken: process.env.SONAR_TOKEN,
        sonarProjectKey: process.env.SONAR_PROJECT_KEY,
      });
    },
  }),
];

const providers = new ProviderRegistry().register(new EchoModelProvider());
const tools = new ToolRegistry();
for (const crewTool of crewTools) tools.register(crewTool);

const runtime = new OmegaRuntime({ providers, tools });
const output = await runtime.run(agent, {
  input:
    process.argv.slice(2).join(" ") ||
    "Run tonight's shift: scout SonarQube issues, fix the safe ones with Tirion, keep the quality gate green, leave a morning report.",
  sessionId: `nightshift-${new Date().toISOString().slice(0, 10)}`,
  userId: "local-user",
  workspaceId: "tech-debt-night-crew",
});
console.log(output.content ?? JSON.stringify(output, null, 2));
