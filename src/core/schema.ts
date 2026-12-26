import { CATEGORIES, type Category } from "../config";
import { cleanTopic } from "./topics";
import type { Assumption, Op, Question, Result } from "./types";

type Rec = Record<string, unknown>;

const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Shape check only (types and required fields). Rules about values, units and
 * hints live in validate.ts. Unknown extra fields are dropped.
 */
export function parseQuestion(input: unknown): Result<Question> {
  if (!isRec(input)) return { ok: false, errors: ["question must be an object"] };
  const errors: string[] = [];

  const str = (obj: Rec, key: string, path: string): string => {
    const v = obj[key];
    if (typeof v !== "string") {
      errors.push(`${path} must be a string`);
      return "";
    }
    return v;
  };

  const id = str(input, "id", "id");
  const prompt = str(input, "prompt", "prompt");
  const targetUnit = str(input, "targetUnit", "targetUnit");
  const sanityCheck = str(input, "sanityCheck", "sanityCheck");

  const category = input["category"];
  if (typeof category !== "string" || !(CATEGORIES as readonly string[]).includes(category)) {
    errors.push(`category must be one of: ${CATEGORIES.join(", ")}`);
  }

  const source = input["source"];
  if (source !== "bank" && source !== "ai") errors.push('source must be "bank" or "ai"');

  const assumptions: Assumption[] = [];
  const rawAssumptions = input["assumptions"];
  if (!Array.isArray(rawAssumptions)) {
    errors.push("assumptions must be an array");
  } else {
    rawAssumptions.forEach((raw: unknown, i) => {
      const path = `assumptions[${i}]`;
      if (!isRec(raw)) {
        errors.push(`${path} must be an object`);
        return;
      }
      const value = raw["value"];
      if (typeof value !== "number") errors.push(`${path}.value must be a number`);
      const op = raw["op"];
      if (op !== "multiply" && op !== "divide") errors.push(`${path}.op must be "multiply" or "divide"`);
      assumptions.push({
        name: str(raw, "name", `${path}.name`),
        value: typeof value === "number" ? value : NaN,
        unit: str(raw, "unit", `${path}.unit`),
        op: (op === "divide" ? "divide" : "multiply") satisfies Op,
        why: str(raw, "why", `${path}.why`),
      });
    });
  }

  const hints: string[] = [];
  const rawHints = input["hints"];
  if (!Array.isArray(rawHints)) {
    errors.push("hints must be an array");
  } else {
    rawHints.forEach((h: unknown, i) => {
      if (typeof h !== "string") errors.push(`hints[${i}] must be a string`);
      else hints.push(h);
    });
  }

  const question: Question = {
    id,
    category: category as Category,
    prompt,
    targetUnit,
    assumptions,
    hints,
    sanityCheck,
    source: source === "ai" ? "ai" : "bank",
  };

  for (const key of ["modelId", "promptVersion"] as const) {
    const v = input[key];
    if (v === undefined) continue;
    if (typeof v !== "string") errors.push(`${key} must be a string`);
    else question[key] = v;
  }

  const topic = input["topic"];
  if (topic !== undefined) {
    const cleaned = cleanTopic(topic);
    if (cleaned === null) errors.push("topic is not an acceptable topic");
    else question.topic = cleaned;
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: question };
}
