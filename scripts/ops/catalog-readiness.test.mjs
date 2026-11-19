import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs, validateDatabaseTarget, run } from './catalog-readiness.mjs';
import { REQUIRED_MODELS } from './catalog-readiness-core.mjs';

test('CLI parses bounded parameters and rejects extra arguments', () => {
  assert.deepEqual(parseArgs(['--max-per-model', '10', '--batch-size', '5']).maxPerModel, 10);
  assert.throws(() => parseArgs(['--max-per-model', '0']), /max-per-model/);
  assert.throws(() => parseArgs(['--batch-size', '1001']), /batch-size/);
  assert.throws(() => parseArgs(['--bogus']), /Unknown option/);
});

test('non-local DB denied by default and DB secrets never returned by target validator', () => {
  assert.deepEqual(validateDatabaseTarget('postgresql://someone:supersecret@127.0.0.1:55432/framewise'), { host: '127.0.0.1', database: 'framewise' });
  assert.throws(() => validateDatabaseTarget('postgresql://u:p@external.example.com/prod'), /Non-local/);
  assert.deepEqual(validateDatabaseTarget('postgresql://u:p@external.example.com/prod', true), { host: 'external.example.com', database: 'prod' });
  assert.throws(() => validateDatabaseTarget('notadb'), /not a valid/);
});

test('CLI generates private JSON and Markdown reports without database mutations', async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'framewise-audit-test-'));
  const calls = { findMany: 0, disconnected: 0 };
  const dmmf = { datamodel: { models: REQUIRED_MODELS.map((name) => ({ name, fields: [ { name: 'id', kind: 'scalar' }, { name: 'slug', kind: 'scalar' },
    { name: 'title', kind: 'scalar' }, { name: 'isbn13', kind: 'scalar' },
    { name: 'status', kind: 'enum' }, { name: 'url', kind: 'scalar' } ] })) } };
  class Client {
    constructor() {
      for (const name of REQUIRED_MODELS) this[name[0].toLowerCase() + name.slice(1)] = {
        findMany: async () => { calls.findMany++; return []; },
      };
    }
    async $disconnect() { calls.disconnected++; }
  }
  try {
    const result = await run({ ...parseArgs([]), output: tmp }, {
      dbUrl: 'postgresql://user:password@localhost:55432/framewise',
      importPrisma: async () => ({ Prisma: { dmmf }, PrismaClient: Client }),
    });
    const json = JSON.parse(await readFile(result.jsonPath, 'utf8'));
    const markdown = await readFile(result.mdPath, 'utf8');
    assert.equal(json.productionApproved, false);
    assert.equal(json.target.database, 'framewise');
    assert.equal(calls.disconnected, 1);
    assert.equal(calls.findMany, 5);
    assert.match(markdown, /Not a|not a|read-only metadata inspection/i);
    assert.doesNotMatch(JSON.stringify(json), /password/);
  } finally { await rm(tmp, { recursive: true, force: true }); }
});
