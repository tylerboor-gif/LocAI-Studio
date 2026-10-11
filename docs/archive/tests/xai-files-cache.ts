import assert from 'node:assert/strict';
import {
  listAllFiles, normalizeFileExpiry, reconcileRemoteMembers,
  REFERENCE_CACHE_TTL_SECONDS, uploadFile,
} from '../src/utils/files.js';

const now = 2_000_000_000_000;
assert.equal(normalizeFileExpiry(2_000_000_000), now);
assert.equal(normalizeFileExpiry(String(2_000_000_000)), now);
assert.equal(normalizeFileExpiry(new Date(now).toISOString()), now);

const reconciled = reconcileRemoteMembers<Array<{ entryId: string; fileId?: string; uploadedAt?: number; fileExpiresAt?: number }>[number]>([
  { entryId: 'local-a', fileId: 'file-a' },
  { entryId: 'local-b', fileId: 'file-b', uploadedAt: 1 },
  { entryId: 'local-c', fileId: 'file-c', uploadedAt: 1 },
], [
  { id: 'file-a', expires_at: (now + 86_400_000) / 1000 },
  { id: 'file-c', expires_at: (now + 60_000) / 1000 },
], now);
assert.equal(reconciled.changed, true);
assert.deepEqual(reconciled.missing, ['file-b']);
assert.deepEqual(reconciled.expired, ['file-c']);
assert.equal(reconciled.members[0].fileExpiresAt, now + 86_400_000);
assert.equal(reconciled.members[1].fileId, undefined);
assert.equal(reconciled.members[1].entryId, 'local-b', 'Reconciliation must never remove the Gallery identity.');

let uploadFields: string[] = [];
globalThis.fetch = async (_input, init) => {
  uploadFields = Array.from((init?.body as FormData).keys());
  return Response.json({ id: 'file-uploaded', expires_at: 2_000_086_400 });
};
const uploaded = await uploadFile('key', new File(['image'], 'reference.jpg', { type: 'image/jpeg' }), {
  purpose: 'assistants', expiresAfter: REFERENCE_CACHE_TTL_SECONDS,
});
assert.equal(uploaded.id, 'file-uploaded');
assert.deepEqual(uploadFields, ['expires_after', 'purpose', 'file'], 'xAI requires expires_after before the file multipart field.');

const urls: string[] = [];
let page = 0;
globalThis.fetch = async input => {
  urls.push(String(input));
  if (page++ === 0) return Response.json({
    data: Array.from({ length: 100 }, (_, i) => ({ id: `file-${i}` })), pagination_token: 'next-token',
  });
  return Response.json({ data: [{ id: 'file-100' }], pagination_token: 'done' });
};
const all = await listAllFiles('key');
assert.equal(all.length, 101);
assert.equal(urls.length, 2);
assert.match(urls[1], /pagination_token=next-token/);

console.log('xAI Files cache: TTL order, expiry normalization, reconciliation, and pagination passed ($0, mocked network).');
