import { createLLMClient, getSystemPrompt } from "./client.js";

// Helper for sleep with jitter
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isRetryableError(error) {
  const status = error.status || error.statusCode;
  if (!status) {
    // Timeout or network error without status code
    return true;
  }
  // Do NOT retry bad requests (400), authentication errors (401), or forbidden (403)
  if (status === 400 || status === 401 || status === 403) {
    return false;
  }
  // Retry rate limits (429) and server errors (5xx)
  return status === 429 || status >= 500;
}

function getRetryAfterMs(error) {
  const headers = error.headers;
  if (!headers) return null;
  const retryAfter = headers["retry-after"] || headers["Retry-After"];
  if (!retryAfter) return null;

  // Check if Retry-After is seconds or HTTP Date
  const seconds = parseInt(retryAfter, 10);
  if (!isNaN(seconds)) {
    return seconds * 1000;
  }
  const dateMs = Date.parse(retryAfter);
  if (!isNaN(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return null;
}

// Executes an LLM chat completion with custom retries (timeouts, 429, 5xx with backoff & jitter)
export async function executeLLMCall(client, userText, customMessages = null) {
  const model = process.env.LLM_MODEL || "openrouter/free";
  const maxRetries = 2; // Up to 2 retries (3 attempts total)

  const messages = customMessages || [
    { role: "system", content: getSystemPrompt() },
    { role: "user", content: JSON.stringify({ text: userText }) },
  ];

  let attempt = 0;
  while (attempt <= maxRetries) {
    const startTime = Date.now();
    try {
      const response = await client.chat.completions.create({
        model,
        temperature: 0.2,
        messages,
      });

      const durationMs = Date.now() - startTime;
      const content = response.choices[0]?.message?.content || "";
      const usage = response.usage || { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };

      return {
        content,
        usage,
        durationMs,
      };
    } catch (error) {
      const durationMs = Date.now() - startTime;
      const status = error.status || error.statusCode;

      console.error(`[LLM Call Attempt ${attempt + 1}] Failed: ${error.message} (Status: ${status || "Timeout/Network"})`);

      // Check non-retryable errors (400, 401, 403)
      if (!isRetryableError(error)) {
        throw error; // Immediately surface 400/401/403 without retrying
      }

      attempt++;
      if (attempt > maxRetries) {
        throw error;
      }

      // Calculate backoff with jitter or obey Retry-After header
      const retryAfterMs = getRetryAfterMs(error);
      const baseDelay = Math.pow(2, attempt - 1) * 1000; // 1s, 2s
      const jitter = Math.random() * 500;
      const delayMs = retryAfterMs !== null ? retryAfterMs : baseDelay + jitter;

      console.log(`[LLM Retry] Waiting ${Math.round(delayMs)}ms before retry attempt ${attempt}...`);
      await sleep(delayMs);
    }
  }
}
