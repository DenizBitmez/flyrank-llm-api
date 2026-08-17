import { Router } from "express";
import { triageInputSchema, STUB_RESPONSE } from "../llm/schema.js";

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
      message: "LLM processing is currently disabled via kill switch.",
    });
  }

  // 3. Stub Mode (LLM_STUB=1)
  if (process.env.LLM_STUB === "1") {
    return res.status(200).json(STUB_RESPONSE);
  }

  // Placeholder for real model call (to be added in Stage 2/3)
  return res.status(200).json(STUB_RESPONSE);
});

export default router;
