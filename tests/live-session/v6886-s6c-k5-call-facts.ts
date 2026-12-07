// v6.8.8.6 session 6C, item K5: what came back from a private-cloud call that did not answer, as the page receives it.
// Proves pccCallFactsOf (made-up data, no network): a good object keeps its numbers and codes, anything not an object is
// dropped, junk fields are clamped to null / 0 / 'error' and the strings are bounded.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { proves, finishEvidenceSuite } from '../support/evidence';
import { pccCallFactsOf } from '../../src/utils/tai/sessionProtocol';

const C = { claim: undefined as never };

proves({ ...C, id: 'v6886.s6c.k5_a_good_call_keeps_its_numbers_and_codes', evidence: 'production-behavior', sourceRef: 'sessionProtocol.ts pccCallFactsOf' }, () => {
  assert.deepEqual(pccCallFactsOf({ code: 'http-429', httpStatus: 429, finishReason: 'length', bytes: 87, ms: 412 }), { code: 'http-429', httpStatus: 429, finishReason: 'length', bytes: 87, ms: 412 });
  assert.deepEqual(pccCallFactsOf({ code: 'stream-ended-early', httpStatus: null, finishReason: null, bytes: 0, ms: null }), { code: 'stream-ended-early', httpStatus: null, finishReason: null, bytes: 0, ms: null });
  assert.deepEqual(pccCallFactsOf({ code: 'x', bytes: 12.6, ms: 3.4 }), { code: 'x', httpStatus: null, finishReason: null, bytes: 13, ms: 3 }, 'numbers are rounded; absent fields read as not known');
});

proves({ ...C, id: 'v6886.s6c.k5_anything_not_an_object_is_dropped', evidence: 'production-behavior', sourceRef: 'sessionProtocol.ts pccCallFactsOf' }, () => {
  for (const v of [undefined, null, 'http-429', 429, true]) assert.equal(pccCallFactsOf(v), undefined, `${String(v)} carries no call`);
});

proves({ ...C, id: 'v6886.s6c.k5_junk_is_clamped_and_strings_are_bounded', evidence: 'production-behavior', sourceRef: 'sessionProtocol.ts pccCallFactsOf' }, () => {
  const junk = pccCallFactsOf({ code: 42, httpStatus: '429', finishReason: 7, bytes: -5, ms: Number.NaN })!;
  assert.deepEqual(junk, { code: 'error', httpStatus: null, finishReason: null, bytes: 0, ms: null }, 'wrong types and negatives become the plain defaults');
  assert.equal(pccCallFactsOf({ bytes: Infinity, ms: Infinity })!.bytes, 0); assert.equal(pccCallFactsOf({ ms: -1 })!.ms, null);
  const long = pccCallFactsOf({ code: 'c'.repeat(500), finishReason: 'f'.repeat(500) })!;
  assert.equal(long.code.length, 40); assert.equal(long.finishReason!.length, 32);
  assert.deepEqual(Object.keys(pccCallFactsOf({ code: 'x', body: 'a long reply text', prompt: 'secret' }) ?? {}).sort(), ['bytes', 'code', 'finishReason', 'httpStatus', 'ms'], 'only the five facts are kept; no text rides along');
});

finishEvidenceSuite('v6886-s6c-k5-call-facts');
