import fs from "fs";
import path from "path";
import { createLLMClient, PROMPT_VERSION } from "../src/llm/client.js";
import { executeLLMCall } from "../src/llm/provider.js";
import { parseAndRepair } from "../src/llm/repair.js";
import { STUB_RESPONSE } from "../src/llm/schema.js";

const CASES_PATH = path.join(process.cwd(), "evals", "cases.json");

async function runEval() {
  console.log(`==================================================`);
  console.log(` Starting Evaluation Suite (Prompt: ${PROMPT_VERSION})`);
  console.log(` Date: ${new Date().toISOString().split("T")[0]}`);
  console.log(` Stub Mode: ${process.env.LLM_STUB === "1" ? "ENABLED" : "DISABLED"}`);
  console.log(`==================================================\n`);

  const casesRaw = fs.readFileSync(CASES_PATH, "utf-8");
  const cases = JSON.parse(casesRaw);

  const client = createLLMClient();
  let passedCount = 0;
  const failures = [];

  for (const testCase of cases) {
    console.log(`Running Case #${testCase.id}: "${testCase.input.substring(0, 45)}..."`);

    let resultData;
    if (process.env.LLM_STUB === "1") {
      resultData = STUB_RESPONSE;
    } else {
      try {
        const res = await parseAndRepair(client, testCase.input, executeLLMCall);
        if (res.status === "success") {
          resultData = res.data;
        } else {
          console.error(`  ❌ Case #${testCase.id} failed validation/quarantined: ${res.error}`);
          failures.push({ id: testCase.id, input: testCase.input, reason: `Quarantined: ${res.error}` });
          continue;
        }
      } catch (err) {
        console.error(`  ❌ Case #${testCase.id} error: ${err.message}`);
        failures.push({ id: testCase.id, input: testCase.input, reason: `Execution error: ${err.message}` });
        continue;
      }
    }

    // Check matches on key fields
    const categoryMatch = resultData.category === testCase.expected.category;
    const urgencyMatch = resultData.urgency === testCase.expected.urgency;
    const teamMatch = resultData.suggested_team === testCase.expected.suggested_team;

    const isFullMatch = categoryMatch && urgencyMatch && teamMatch;

    if (isFullMatch) {
      passedCount++;
      console.log(`  ✅ Passed (Category: ${resultData.category}, Urgency: ${resultData.urgency}, Team: ${resultData.suggested_team})`);
    } else {
      const mismatches = [];
      if (!categoryMatch) mismatches.push(`category: got '${resultData.category}', expected '${testCase.expected.category}'`);
      if (!urgencyMatch) mismatches.push(`urgency: got '${resultData.urgency}', expected '${testCase.expected.urgency}'`);
      if (!teamMatch) mismatches.push(`suggested_team: got '${resultData.suggested_team}', expected '${testCase.expected.suggested_team}'`);

      console.log(`  ❌ Failed: ${mismatches.join(" | ")}`);
      failures.push({
        id: testCase.id,
        input: testCase.input,
        expected: testCase.expected,
        actual: resultData,
        mismatches,
      });
    }
  }

  const scorePercentage = Math.round((passedCount / cases.length) * 100);

  console.log(`\n==================================================`);
  console.log(` EVALUATION SUMMARY`);
  console.log(` Score: ${passedCount} / ${cases.length} (${scorePercentage}%)`);
  console.log(` Date: ${new Date().toISOString().split("T")[0]}`);
  console.log(` Prompt Version: ${PROMPT_VERSION}`);
  console.log(`==================================================`);

  if (failures.length > 0) {
    console.log(`\nFailed Test Cases (${failures.length}):`);
    failures.forEach((f) => {
      console.log(`- Case #${f.id}: "${f.input}" -> ${f.reason || f.mismatches?.join(", ")}`);
    });
  }
}

runEval().catch(console.error);
