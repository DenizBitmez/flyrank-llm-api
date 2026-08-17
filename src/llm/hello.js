import OpenAI from "openai";

const client = new OpenAI({
  baseURL: process.env.LLM_BASE_URL || "https://openrouter.ai/api/v1",
  apiKey: process.env.LLM_API_KEY || "ollama",
});

async function main() {
  console.log(`Connecting to model: ${process.env.LLM_MODEL || "openrouter/free"} at ${process.env.LLM_BASE_URL}...`);
  try {
    const res = await client.chat.completions.create({
      model: process.env.LLM_MODEL || "openrouter/free",
      messages: [{ role: "user", content: "Reply with exactly the word: ready" }],
    });
    console.log("Model response:", res.choices[0]?.message?.content);
  } catch (err) {
    console.error("LLM Call Error:", err.message);
  }
}

main();
