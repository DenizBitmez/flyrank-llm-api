import fs from "fs";
import path from "path";
import OpenAI from "openai";

const PROMPT_PATH = path.join(process.cwd(), "prompts", "triage-v1.md");

export const PROMPT_VERSION = "triage-v1";

// Cache system prompt in memory
let systemPromptCache = null;

export function getSystemPrompt() {
  if (!systemPromptCache) {
    systemPromptCache = fs.readFileSync(PROMPT_PATH, "utf-8");
  }
  return systemPromptCache;
}

export function createLLMClient() {
  const baseURL = process.env.LLM_BASE_URL || "https://openrouter.ai/api/v1";
  const apiKey = process.env.LLM_API_KEY || "ollama";
  const timeoutMs = 30000; // Explicit 30s timeout (SDK default is 10 minutes)

  return new OpenAI({
    baseURL,
    apiKey,
    timeout: timeoutMs,
    maxRetries: 0, // Disable automatic SDK retries so we handle retry logic explicitly
  });
}
