// v6.7.9.1 §0B.6 — a provider answered (the request was sent and may be
// billed) but its body could not be read under the adapter's wire contract.
// Two distinct, typed conditions; neither is a transport failure:
//   provider-response  — the body/stream frames are not parseable JSON;
//   provider-contract  — parseable JSON, but not the provider's documented
//                        response envelope (no recognizable choice/output).
// Never carries the raw body: it may echo prompts or secrets.
export type ProviderResponseFailureClass = 'provider-response' | 'provider-contract';
export class ProviderResponseError extends Error {
  readonly requestSent = true;
  constructor(public readonly failureClass: ProviderResponseFailureClass, public readonly provider: string, detail: string) {
    super(failureClass === 'provider-response'
      ? `Malformed provider response from ${provider}: ${detail}`
      : `Provider response contract violation from ${provider}: ${detail}`);
    this.name = 'ProviderResponseError';
  }
}
