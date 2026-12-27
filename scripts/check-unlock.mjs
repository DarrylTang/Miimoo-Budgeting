// Exercises the PIN gate against a LOCAL Convex dev deployment (it locks out unlocking for 15 min).
// Run: node scripts/check-unlock.mjs http://127.0.0.1:3210 <MASTER_PIN>
import assert from 'node:assert/strict';
import { ConvexHttpClient } from 'convex/browser';
import { anyApi as api } from 'convex/server';

const [url, pin] = process.argv.slice(2);
assert(url?.startsWith('http://127.0.0.1'), 'Local deployments only');
const client = new ConvexHttpClient(url);
const token = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex');
const unauthorized = (e) => e.data === 'UNAUTHORIZED';
const wrong = pin === '000000' ? '000001' : '000000';

// No session: no reading, no writing
await assert.rejects(client.query(api.sync.pull, { token: token() }), unauthorized);
await assert.rejects(client.mutation(api.sync.push, { token: '', clientData: '{}', clientTimestamp: 0 }), unauthorized);

// Right PIN registers this token only; locking ends it
const mine = token();
assert.equal((await client.mutation(api.sync.unlock, { pin, token: mine })).status, 'OK');
await client.query(api.sync.pull, { token: mine });
const other = token();
assert.equal((await client.mutation(api.sync.unlock, { pin, token: other })).status, 'OK');
await client.mutation(api.sync.lock, { token: other });
await assert.rejects(client.query(api.sync.pull, { token: other }), unauthorized);
assert.equal((await client.mutation(api.sync.unlock, { pin, token: 'guessable' })).status, 'INVALID_PIN');

// 10 wrong PINs, even in parallel, block further unlocks but not devices already unlocked
const tries = await Promise.all(Array.from({ length: 14 }, () => client.mutation(api.sync.unlock, { pin: wrong, token: token() })));
assert.equal(tries.filter((t) => t.status === 'INVALID_PIN').length, 10);
assert.equal((await client.mutation(api.sync.unlock, { pin, token: token() })).status, 'LOCKED');
await client.query(api.sync.pull, { token: mine });
console.log('unlock checks ok');
