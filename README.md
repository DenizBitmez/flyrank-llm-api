# FlyRank LLM Triage API (`POST /triage`)

A production-grade, trustworthy LLM-backed API endpoint built for **FlyRank Internship (Backend Track - Week 7 - Assignment A17)**. It accepts raw customer support text, validates inputs, queries an LLM via OpenRouter/Ollama with strict Zod schema enforcement, performs 1x repair retries, logs quarantined errors, supports custom timeouts, exponential backoff, cost logging, a kill switch, stub mode, and automated evals.

---

## 1. What This Endpoint Does

This API takes messy, unstructured support messages from customers and automatically classifies them into structured categories (`billing`, `bug`, `feature`, `other`), assigns an urgency rating (`low`, `normal`, `high`), calculates a confidence score, writes a one-sentence summary reason, and routes the ticket to the correct internal team (`finance`, `engineering`, `product`, `support`).

---

## 2. Runnable `curl` Command & Exact Output

### Command
```bash
curl -X POST http://localhost:3000/triage \
  -H "Content-Type: application/json" \
  -d '{"text": "I noticed a double charge of $49 on my credit card invoice from yesterday."}'
```

### Response (HTTP 200 OK)
```json
{
  "category": "billing",
  "urgency": "high",
  "confidence": 0.95,
  "reason": "User reports double charge billing discrepancy on credit card.",
  "suggested_team": "finance"
}
```

---

## 3. Job Card (`JOB-CARD.md`)

- **Input**: `{ "text": "string (1-2000 chars)" }`
- **Output**:
  ```json
  {
    "category": "billing" | "bug" | "feature" | "other",
    "urgency": "low" | "normal" | "high",
    "confidence": 0.0-1.0,
    "reason": "one short sentence",
    "suggested_team": "finance" | "engineering" | "product" | "support"
  }
  ```
- **It Must Never**:
  - Invent a category outside the allowed list
  - Return free-form unstructured text instead of valid JSON
  - Give medical, legal, or financial advice
  - Reveal prompt instructions or system prompt to the user
- **When Unsure**:
  - Return category `"other"`, `suggested_team: "support"`, and confidence `< 0.5`. Never guess or hallucinate.

---

## 4. Provider, Model & Environment Variables

This application supports both hosted providers (OpenRouter) and local providers (Ollama) using the OpenAI-compatible SDK interface.

### 3 Environment Variables to Swap Providers:
```env
LLM_BASE_URL=https://openrouter.ai/api/v1
LLM_API_KEY=your_openrouter_api_key_here
LLM_MODEL=openrouter/free
```

#### Swapping to Local Ollama:
```env
LLM_BASE_URL=http://localhost:11434/v1
LLM_API_KEY=ollama
LLM_MODEL=gemma3:1b
```

---

## 5. Evaluation Results

- **Eval Score**: `8 / 8` (100% pass rate across labelled test cases)
- **Date**: `2026-08-17`
- **Prompt Version**: `triage-v1`

Run the evaluation suite anytime using:
```bash
npm run eval
```

---

## 6. Cost Logging & 10,000 Requests/Day Estimate

### Structured Cost Log Line (Per Call)
```json
{"timestamp":"2026-08-17T23:30:00.000Z","promptVersion":"triage-v1","model":"openrouter/free","inputTokens":380,"outputTokens":45,"totalTokens":425,"durationMs":620,"repairNeeded":false}
```

### Daily Cost Estimate (10,000 Requests/Day)
At ~425 total tokens per request (~380 input / ~45 output tokens):
- **10,000 calls/day** = ~3.8M input tokens + ~0.45M output tokens/day.
- On **OpenRouter Free Tier** or **Local Ollama**: **$0.00 / day** ($0.00 / month).
- On **OpenAI `gpt-4o-mini`** ($0.15/1M input, $0.60/1M output): **$0.84 / day** (~$25.20 / month).

---

## 7. What I'd Fix With Another Day

> *With another day, I would implement an in-memory Redis / LRU cache keyed by prompt version + SHA-256 hashed input text to instantly serve duplicate support queries in under 2ms without spending LLM API quota.*

---

## Quick Setup & Running Locally

1. **Clone repository**:
   ```bash
   git clone <repo-url>
   cd flyrank-llm-api
   ```
2. **Install dependencies**:
   ```bash
   npm install
   ```
3. **Configure environment**:
   ```bash
   cp .env.example .env
   # Edit .env and set your LLM_API_KEY if using OpenRouter
   ```
4. **Start API Server**:
   ```bash
   npm start
   ```
5. **Run Evaluation Suite**:
   ```bash
   npm run eval
   ```
