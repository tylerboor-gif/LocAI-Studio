import { hubModelContract } from "../../src/utils/hubModelContract";
hubModelContract("openai", "gpt-6.1-sol");
import type { ProviderConnection } from "../../src/utils/providerConnections";
import type { QuestionSet } from "../../src/utils/governor/protocol";
export const governorContext = {
  catalogs: { openai: [{ id: "gpt-6.1-sol", label: "GPT-6.1" }] },
  connections: [
    {
      id: "openai",
      name: "OpenAI",
      connected: true,
      locked: false,
      credentialPresent: true,
      configComplete: true,
      configValues: {},
      configSummary: "",
      models: "",
      placeholder: "",
      accent: "",
      capabilities: [],
    },
  ] as ProviderConnection[],
};
/** Provider-shaped deterministic Decisions receipt; never used as UI production data. */
export function decisionFixture(set: QuestionSet, output = 17) {
  return {
    answers: set.questions
      .filter((q) => q.kind !== "unsupported")
      .map((q) =>
        q.kind === "boolean"
          ? { type: "predicate", name: q.id, probability: 0.8 }
          : q.kind === "categorical"
            ? {
                type: "choice",
                name: q.id,
                choice: q.choices[0],
                confidence: 0.8,
                distribution: q.choices
                  .map((value, i) => ({
                    value,
                    probability:
                      i === 0 ? 0.8 : q.choices.length > 1 ? 0.2 / (q.choices.length - 1) : 0,
                  }))
                  .map((d, _, all) => (all.length === 1 ? { ...d, probability: 1 } : d)),
              }
            : {
                type: "score",
                name: q.id,
                score: 1,
                confidence: 0.6,
                distribution:
                  q.kind === "ordinal"
                    ? q.levels.map((_, i) => ({ score: i, probability: i === 1 ? 0.6 : 0.2 }))
                    : [],
              },
      ),
    usage: {
      input_tokens: 100,
      output_tokens: output,
      input_tokens_details: { cached_tokens: 20, cache_write_tokens: 5 },
      output_tokens_details: { reasoning_tokens: 3 },
      total_tokens: 100 + output,
      compute_units: 2,
    },
    service_tier: "default",
  };
}
