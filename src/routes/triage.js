import { Router } from "express";
import { triageInputSchema, STUB_RESPONSE } from "../llm/schema.js";
import { createLLMClient, PROMPT_VERSION } from "../llm/client.js";
import { executeLLMCall } from "../provider.js";
import { parseAndRepair } from "../llm/repair.js";
import { logCost } from "../llm/costLogger.js";

const router = Router();

router.post("/triage", async (req, res) => {
  // 1. Validate Input before anything else
  const validationResult = triageInputSchema.safeParse(req.body);
  if (!validationResult.success) {
    const issue = validationResult.error.issues[0];
    const fieldName = issue?.path?.join(".") || "unknown_field";
    return res.status(400).json({
      error: "Invalid input",
      field: fieldName,
      message: issue?.message || "Input validation failed",
    });
  }

  const { text } = validationResult.data;

  // 2. Kill switch check (LLM_ENABLED=false)
  if (process.env.LLM_ENABLED === "false") {
    return res.status(503).json({
      error: "Service Unavailable",
      message: "LLM processing is currently disabled via kill switch (LLM_ENABLED=false).",
    });
  }

  // 3. Stub Mode (LLM_STUB=1)
  if (process.env.LLM_STUB === "1") {
    return res.status(200).json(STUB_RESPONSE);
  }

  // 4. Real Model Processing with Parse, Repair Retry, Cost Logging & Timeout handling
  try {
    const client = createLLMClient();
    const result = await parseAndRepair(client, text, executeLLMCall);

    if (result.status === "success") {
      // Structured cost log for every successful call
      logCost({
        promptVersion: PROMPT_VERSION,
        model: process.env.LLM_MODEL || "openrouter/free",
        inputTokens: result.usage?.prompt_tokens,
        outputTokens: result.usage?.completion_tokens,
        durationMs: result.durationMs,
        repairNeeded: result.repairNeeded,
      });

      return res.status(200).json(result.data);
    }

    if (result.status === "quarantined") {
      return res.status(422).json({
        error: "Unprocessable Entity",
        message: "Model response failed schema validation after 1x repair attempt.",
        details: result.error,
      });
    }
  } catch (error) {
    const status = error.status || error.statusCode;

    // Timeout (30s) -> 504 Gateway Timeout
    if (error.name === "APIConnectionTimeoutError" || error.code === "ETIMEDOUT" || status === 504) {
      return res.status(504).json({
        error: "Gateway Timeout",
        message: "The downstream LLM provider took longer than 30 seconds to respond.",
      });
    }

    // Auth / Key errors (401, 403)
    if (status === 401 || status === 403) {
      return res.status(status).json({
        error: status === 401 ? "Unauthorized" : "Forbidden",
        message: `API Key error (${status}): Check your LLM_API_KEY setting in .env`,
      });
    }

    // Generic LLM / Server error -> 502 / 500
    console.error("[Route Error]", error);
    return res.status(502).json({
      error: "Bad Gateway",
      message: `LLM service error: ${error.message}`,
    });
  }
});

export default router;
