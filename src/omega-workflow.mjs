// The crew as a real Omega workflow (cookbook 39 pattern, keyless).
//
// Scout -> Fixer -> Gatekeeper are Omega tool steps on
// @future-agi/omega-core. No LLM provider is registered: the tools do
// the real work (SonarQube API, `tirion --prompt` subprocess, quality
// gate check), Omega is the workflow engine. Every superstep emits
// `workflow.checkpointed`; we persist it atomically, so killing this
// process mid-job and restarting resumes without repeating finished
// nodes (pull-the-plug, Omega edition). Fixer is idempotent per issue
// key: an in-flight node may re-run on resume, a finished one never does.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  AgentWorkflowRunner,
  OmegaRuntime,
  defineWorkflow,
  inputStep,
  outputStep,
  tool,
  toolStep,
} from "@future-agi/omega-core";
import { checkGate, fixTask, orderTasks, scoutTasks } from "./agents.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const checkpointPath = join(root, "runs", "omega-checkpoint.json");

const scout = tool({
  name: "scout_sonar_issues",
  description: "Scout: read open SonarQube issues, safest first.",
  inputSchema: { projectKey: "string" },
  execute: async () => {
    const found = await scoutTasks({
      tasksFile: join(root, "data", "tasks.json"),
      sonarToken: process.env.SONAR_TOKEN,
      sonarProjectKey: process.env.SONAR_PROJECT_KEY,
    });
    return { issues: orderTasks(found) };
  },
});

const fixer = tool({
  name: "fix_with_tirion",
  description: "Fixer: hand one safe issue to Tirion; unsafe severities are blocked.",
  inputSchema: { issueId: "string" },
  execute: async ({ issueId }) => {
    const found = await scoutTasks({
      tasksFile: join(root, "data", "tasks.json"),
      sonarToken: process.env.SONAR_TOKEN,
      sonarProjectKey: process.env.SONAR_PROJECT_KEY,
    });
    const task = found.find((t) => t.id === issueId) ?? found.find((t) => t.safe);
    if (!task) return { outcome: "blocked", detail: "no safe issue to fix" };
    return { issueId: task.id, ...(await fixTask(task, { tirionBin: process.env.TIRION_BIN, cwd: root })) };
  },
});

const gatekeeper = tool({
  name: "check_quality_gate",
  description: "Gatekeeper: SonarQube quality gate must be green before anything counts as done.",
  inputSchema: { projectKey: "string" },
  execute: async () =>
    checkGate({
      sonarToken: process.env.SONAR_TOKEN,
      sonarProjectKey: process.env.SONAR_PROJECT_KEY,
    }),
});

const definition = defineWorkflow({
  id: "tech-debt-night-crew",
  name: "Tech Debt Night Crew",
  steps: [
    inputStep(),
    toolStep("scout", scout, {
      arguments: { projectKey: "{{input.projectKey}}" },
      retry: { maxAttempts: 3, backoffMs: 1000 },
    }),
    toolStep("fix", fixer, { arguments: { issueId: "{{input.issueId}}" } }),
    toolStep("gate", gatekeeper, { arguments: { projectKey: "{{input.projectKey}}" } }),
    outputStep("final", { inputFrom: "nodes.gate.content" }),
  ],
});

function onEvent(event) {
  if (event.kind !== "workflow.checkpointed") return;
  mkdirSync(dirname(checkpointPath), { recursive: true });
  writeFileSync(`${checkpointPath}.tmp`, JSON.stringify({ checkpoint: event.checkpoint }));
  renameSync(`${checkpointPath}.tmp`, checkpointPath);
  console.log(`[${new Date().toISOString()}] [omega] checkpoint saved`);
}

const runtime = new OmegaRuntime();
for (const crewTool of definition.tools ?? [scout, fixer, gatekeeper]) {
  runtime.tools.register(crewTool);
}
const runner = new AgentWorkflowRunner({ runtime, onEvent });

const input = {
  projectKey: process.env.SONAR_PROJECT_KEY ?? "demo",
  issueId: process.argv[2] ?? "demo-1",
};

const result = existsSync(checkpointPath)
  ? await runner.resume(definition.workflow, { input }, {
      checkpoint: JSON.parse(readFileSync(checkpointPath, "utf8")).checkpoint,
    })
  : await runner.run(definition.workflow, { input });

console.log(`[${new Date().toISOString()}] [omega] workflow ${result.status}`);
console.log(JSON.stringify(result.output ?? result, null, 2));
