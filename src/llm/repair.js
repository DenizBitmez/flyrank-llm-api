import fs from "fs";
import path from "path";
import { triageOutputSchema } from "./schema.js";
import { getSystemPrompt, PROMPT_VERSION } from "./client.js";

const QUARANTINE_LOG_PATH = path.join(process.cwd(), "logs", "quarantine.jsonl");

// Ensure logs directory exists
export function ensureLogsDir() {
  const dir = path.dirname(QUARANTINE_LOG_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

// Strip markdown code fences (e.g. ```json ... ```)
export function cleanRawOutput(rawText) {
  if (!rawText) return "";
  let cleaned = rawText.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "");
    cleaned = cleaned.replace(/\s*```$/, "");
  }
  return cleaned.trim();
}

// Log failed responses to logs/quarantine.jsonl
export function logToQuarantine({ input, promptVersion, rawOutput, error }) {
  ensureLogsDir();
  const entry = {
    timestamp: new Date().toISOString(),
    promptVersion,
    input,
    error,
    rawOutput,
  };
  fs.appendFileSync(QUARANTINE_LOG_PATH, JSON.stringify(entry) + "\n");
}

// Core parse + validate logic
export function parseAndValidate(rawText) {
  const cleaned = cleanRawOutput(rawText);
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    return {
      success: false,
      error: `JSON syntax error: ${err.message}`,
      raw: rawText,
    };
  }

  const validation = triageOutputSchema.safeParse(parsed);
  if (!validation.success) {
    const issue = validation.error.issues[0];
    const field = issue?.path?.join(".") || "schema";
    return {
      success: false,
      error: `Schema validation failed on field '${field}': ${issue?.message}`,
      raw: rawText,
    };
  }

  return {
    success: true,
    data: validation.data,
    raw: rawText,
  };
}

// Complete LLM invocation with 1x Repair Retry
export function parseAndRepair(client, userText, llmCallFn) {
  // Call LLM with primary attempt
  return llmCallFn(client, userText).then((attempt1) => {
    const parseResult1 = parseAndValidate(attempt1.content);

    if (parseResult1.success) {
      return {
        status: "success",
        data: parseResult1.data,
        repairNeeded: false,
        usage: attempt1.usage,
        durationMs: attempt1.durationMs,
      };
    }

    console.warn(`[LLM Repair] Primary response validation failed: ${parseResult1.error}. Initiating 1x repair retry...`);

    // 1x Repair Retry: send system prompt + broken response + error message
    const repairMessages = [
      { role: "system", content: getSystemPrompt() },
      { role: "user", content: JSON.stringify({ text: userText }) },
      { role: "assistant", content: attempt1.content || "" },
      {
        role: "user",
        content: `Your previous answer was rejected for this reason: ${parseResult1.error}. Return only corrected JSON matching the schema.`,
      },
    ];

    return llmCallFn(client, userText, repairMessages).then((attempt2) => {
      const parseResult2 = parseAndValidate(attempt2.content);

      if (parseResult2.success) {
        return {
          status: "success",
          data: parseResult2.data,
          repairNeeded: true,
          usage: {
            prompt_tokens: (attempt1.usage?.prompt_tokens || 0) + (attempt2.usage?.prompt_tokens || 0),
            completion_tokens: (attempt1.usage?.completion_tokens || 0) + (attempt2.usage?.completion_tokens || 0),
            total_tokens: (attempt1.usage?.total_tokens || 0) + (attempt2.usage?.total_tokens || 0),
          },
          durationMs: attempt1.durationMs + attempt2.durationMs,
        };
      }

      // 2nd attempt failed -> Quarantine cleanly
      console.error(`[LLM Quarantine] Repair retry failed: ${parseResult2.error}. Logging to quarantine.`);
      logToQuarantine({
        input: userText,
        promptVersion: PROMPT_VERSION,
        rawOutput: attempt2.content,
        error: parseResult2.error,
      });

      return {
        status: "quarantined",
        error: parseResult2.error,
        repairNeeded: true,
        durationMs: attempt1.durationMs + attempt2.durationMs,
      };
    });
  });
}
