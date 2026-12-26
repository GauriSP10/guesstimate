// Runs the full validation pipeline on every bank entry and prints the
// reference answers that code computes. Exits non-zero if any entry fails.
import bank from "../src/data/bank.json";
import { formatNumber } from "../src/core/format";
import { validateQuestion } from "../src/core/validate";

const entries = bank as unknown[];
let failures = 0;

for (const entry of entries) {
  const id = (entry as { id?: string }).id ?? "(no id)";
  const result = validateQuestion(entry);
  if (result.ok) {
    const { question, reference } = result.value;
    console.log(
      `OK    ${id.padEnd(30)} ${question.category.padEnd(18)} reference = ${formatNumber(reference)} ${question.targetUnit}`,
    );
  } else {
    failures++;
    console.log(`FAIL  ${id}`);
    for (const error of result.errors) console.log(`        - ${error}`);
  }
}

console.log(`\n${entries.length - failures} of ${entries.length} bank questions are valid.`);
// Throwing gives a non-zero exit code without needing Node type definitions.
if (failures > 0) throw new Error(`${failures} bank question(s) failed validation`);
