// v6.8.8 Gate A (item 8) — a spoken reply is prose. Production code: speakable.ts (what LocAI Voice is given) and
// speechSegments.ts (how a streamed reply is cut into pieces), together as appleSpeechAdapter.ts uses them: each piece
// SpeechSegments emits goes through speakable on its own. The transcript keeps what the model wrote; the map from spoken
// to written characters never goes backwards. How the voice sounds on Ty's Mac is not claimed here. $0, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { speakable, heardAsWritten } from '../../src/utils/tai/speakable';
import { SpeechSegments, sentenceEndIn } from '../../src/utils/tai/speechSegments';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };
/** The spoken words, with the map checked: in range, never backwards, ending at the written length. */
const said = (written: string) => {
  const s = speakable(written);
  assert.equal(s.map.length, s.text.length + 1); assert.equal(s.map[s.text.length], written.length);
  for (let i = 1; i < s.map.length; i++) assert.ok(s.map[i] >= s.map[i - 1], `map goes backwards at ${i} in ${JSON.stringify(written)}`);
  return s;
};
/** A reply streamed in small deltas, cut as the adapter cuts it, each piece made speakable on its own. */
const streamed = (reply: string, delta = 7) => {
  const seg = new SpeechSegments(400, { firstBreakMinChars: 40 }), pieces: string[] = [];
  for (let i = 0; i < reply.length; i += delta) pieces.push(...seg.push(reply.slice(i, i + delta)));
  pieces.push(...seg.finish());
  assert.equal(pieces.join('').replace(/\s+/g, ''), reply.replace(/\s+/g, ''), 'every written character is in a piece, in order (a piece of blank lines alone is not sent)');
  return pieces.map(p => said(p).text);
};

// The shape of Ty's minor-key reply (a numbered markdown list with bold terms), shortened.
const MINOR_KEY = 'A minor key tends to sound sad for a few reasons:\n\n1. **The minor third**: it is narrower than the major third\n2. *Learned associations* — we hear minor keys in sad scenes\n3. **Tempo and timbre** often go with it.\n\n### In short\nIt is partly acoustic and mostly learned.';

proves({ ...C, id: 'v688.gate_a.a_list_is_spoken_as_sentences_in_order_and_nothing_is_dropped', evidence: 'production-behavior', sourceRef: 'speakable.ts markRanges + sentenceEdits (itemLines) → applyEdits' }, () => {
  const s = said(MINOR_KEY);
  assert.equal(s.text, 'A minor key tends to sound sad for a few reasons:\n\nThe minor third: it is narrower than the major third.\nLearned associations — we hear minor keys in sad scenes.\nTempo and timbre often go with it.\n\nIn short\nIt is partly acoustic and mostly learned.');
  assert.doesNotMatch(s.text, /[*#_`|]|^\s*\d+\./m, 'no mark and no list numeral is said');
  // Each item's words, in the order written.
  const order = ['The minor third', 'Learned associations', 'Tempo and timbre'].map(w => s.text.indexOf(w));
  assert.ok(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])));
  // Bulleted, and plain hyphen lists the same; an item that already ends a sentence gets no second stop.
  assert.equal(said('- one\n- two!\n• three').text, 'one.\ntwo!\nthree.');
  // What was heard still maps to the text as written (the added stop belongs to its item).
  assert.equal(heardAsWritten(s, s.text), MINOR_KEY);
  const firstItem = 'A minor key tends to sound sad for a few reasons:\n\nThe minor third: it is narrower than the major third.';
  assert.equal(heardAsWritten(s, firstItem), 'A minor key tends to sound sad for a few reasons:\n\n1. **The minor third**: it is narrower than the major third');
});

proves({ ...C, id: 'v688.gate_a.a_streamed_numbered_list_never_says_its_numerals', evidence: 'production-behavior', sourceRef: 'speechSegments.ts sentenceEndIn (LIST_NUMERAL) → SpeechSegments.push → speakable per piece (appleSpeechAdapter enqueue → speakSegment)' }, () => {
  // Cause shown: before, "1. " ended a sentence, so it was a piece of its own, and "1." alone is not a list mark.
  assert.equal(sentenceEndIn('1. The minor third is narrower.\n'), '1. The minor third is narrower.\n'.length);
  assert.equal(sentenceEndIn('It was 12. Then more.'), 'It was 12. '.length, 'a number ending a sentence still ends it');
  assert.equal(sentenceEndIn('| Small | $4. | ok |\nNext.'), '| Small | $4. | ok |\n'.length, 'a table row ends at its new line');
  for (const delta of [1, 3, 7, 50]) {
    const spoken = streamed(MINOR_KEY, delta);
    assert.ok(spoken.every(p => !/^\s*\d{1,2}[.)]\s*$/.test(p)), `no piece is a bare numeral (delta ${delta}): ${JSON.stringify(spoken)}`);
    assert.doesNotMatch(spoken.join(''), /\*|#|^\s*\d\.\s/m);
    for (const w of ['The minor third', 'Learned associations', 'Tempo and timbre', 'mostly learned']) assert.ok(spoken.join('').includes(w), `"${w}" is spoken (delta ${delta})`);
  }
});

proves({ ...C, id: 'v688.gate_a.tables_code_quotes_rules_and_link_addresses_are_never_said', evidence: 'production-behavior', sourceRef: 'speakable.ts TABLE_ROW sentenceEdits; FENCE_LINE, RULE_LINE, QUOTE_MARK, BACKTICKS; MD_LINK (any address), image "!"' }, () => {
  const table = '| Model | Input | Output |\n|---|:---:|---|\n| Large | $15 | $75 |\n| Small |  | $4. |\n';
  assert.equal(said(table).text, 'Model, Input, Output.\nLarge, $15, $75.\nSmall, $4.\n');
  // A row arriving as its own piece (as SpeechSegments cuts it) is a sentence too; the separator row says nothing.
  assert.equal(streamed(table, 5).join(''), 'Model, Input, Output.\nLarge, $15, $75.\nSmall, $4.\n');
  assert.equal(said('Run `npm test` first.\n```bash\nnpm run build\n```\n> A quoted line.\n---\n***\nDone.').text, 'Run npm test first.\nnpm run build\nA quoted line.\nDone.');
  assert.equal(said('Read [the guide](/docs/guide), [this](#top) and ![a cat](cat.png).').text, 'Read the guide, this and a cat.');
  // Prose with pipes, arrows, comparisons and numbers is left alone.
  for (const keep of ['Use a | b only in code.', 'If x > 3, stop.', 'It costs $3.50 — about 2.5 times more.', 'Steps 1 to 3 are done.']) assert.equal(said(keep).text, keep);
  // U3's rules hold (its own test keeps its exact-map check).
  assert.equal(said('## Steps\n1. Open the lid.\n2) Close it.\n- Rest.\n* Done.').text, 'Steps\nOpen the lid.\nClose it.\nRest.\nDone.');
});

finishEvidenceSuite('v6.8.8 Gate A — a spoken reply is prose');
