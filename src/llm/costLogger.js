import fs from "fs";
import path from "path";
import { ensureLogsDir } from "./repair.js";

const COST_LOG_PATH = path.join(process.cwd(), "logs", "cost.log");

export function logCost({ promptVersion, model, inputTokens, outputTokens, durationMs, repairNeeded }) {
  ensureLogsDir();
  const logLine = JSON.stringify({
    timestamp: new Date().toISOString(),
    promptVersion,
    model,
    inputTokens: inputTokens || 0,
    outputTokens: outputTokens || 0,
    totalTokens: (inputTokens || 0) + (outputTokens || 0),
    durationMs: Math.round(durationMs || 0),
    repairNeeded: Boolean(repairNeeded),
  });

  // Write structured log to stdout and append to logs/cost.log
  console.log(`[COST LOG] ${logLine}`);
  fs.appendFileSync(COST_LOG_PATH, logLine + "\n");
}
