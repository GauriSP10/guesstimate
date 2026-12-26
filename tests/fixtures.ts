import type { Question } from "../src/core/types";

/** A known-good question: 2.7M people * 0.02 pianos/person * 1 tuning/piano/year / 1000 tunings/tuner/year = 54 tuners. */
export const pianoTuners: Question = {
  id: "test-piano-tuners",
  category: "Places & Cities",
  prompt: "How many piano tuners work in a city of 2.7 million people?",
  targetUnit: "tuners",
  assumptions: [
    { name: "city population", value: 2_700_000, unit: "people", op: "multiply", why: "Given in the question." },
    { name: "pianos per person", value: 0.02, unit: "pianos/person", op: "multiply", why: "About 1 in 50 people has a piano nearby." },
    { name: "tunings per piano per year", value: 1, unit: "tunings/piano/year", op: "multiply", why: "Pianos are tuned about once a year." },
    { name: "tunings one tuner does per year", value: 1000, unit: "tunings/tuner/year", op: "divide", why: "About 4 tunings a working day." },
  ],
  hints: [
    "Estimate the tunings needed per year, then how many one tuner can do.",
    "A tuner can finish about 3 to 5 pianos in a working day.",
    "If the city has 54,000 pianos tuned yearly and a tuner does 1,000, you need about 54 tuners.",
  ],
  sanityCheck: "About one tuner per 50,000 people feels plausible for a niche trade.",
  source: "bank",
};
