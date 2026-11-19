import test from 'node:test';
import assert from 'node:assert/strict';
import { loadReadOnlyCatalogue, getModelSchema } from './catalog-readiness-data.mjs';
import { REQUIRED_MODELS } from './catalog-readiness-core.mjs';

function mockClient(rowsByModel = {}, modelList = REQUIRED_MODELS) {
  const calls = [];
  const models = modelList.map((name) => ({ name, fields: [
    { name: 'id', kind: 'scalar' }, { name: 'title', kind: 'scalar' }, { name: 'slug', kind: 'scalar' },
    { name: 'isbn13', kind: 'scalar' }, { name: 'status', kind: 'enum' }, { name: 'url', kind: 'scalar' },
    { name: 'email', kind: 'scalar' }, // should never be selected
  ] }));
  const client = {};
  for (const name of modelList) {
    const key = name[0].toLowerCase() + name.slice(1);
    client[key] = { findMany: async (args) => {
      calls.push({ model: name, args });
      const rows = rowsByModel[name] ?? [];
      const index = args.cursor ? rows.findIndex((r) => r.id === args.cursor.id) + (args.skip ?? 0) : (args.skip ?? 0);
      return rows.slice(index, index + args.take).map((row) => Object.fromEntries(Object.keys(args.select).map((f) => [f, row[f]])));
    } };
  }
  return { client, dmmf: { datamodel: { models } }, calls };
}

test('introspection selects only whitelisted scalar fields, never email or relations', () => {
  const m = mockClient();
  const schema = getModelSchema(m.dmmf, 'Movie');
  assert.deepEqual(schema.fields, ['id', 'slug', 'title']);
  assert.equal(schema.hasId, true);
  assert.equal(getModelSchema(m.dmmf, 'User'), null);
});

test('bounded paginated scans select only allowlisted fields and detect truncation', async () => {
  const rows = Array.from({ length: 6 }, (_, i) => ({ id: `m${i}`, title: `Film ${i}`, email: `secret${i}@example.org` }));
  const m = mockClient({ Movie: rows });
  const { records, coverage } = await loadReadOnlyCatalogue(m.client, m.dmmf, { maxPerModel: 5, batchSize: 2 });
  assert.equal(records.Movie.length, 5);
  assert.equal(coverage.Movie.truncated, true);
  assert.ok(m.calls.filter((x) => x.model === 'Movie').length >= 3);
  assert.ok(m.calls.every((x) => !('email' in x.args.select)));
  assert.ok(!JSON.stringify(records).includes('secret0'));
});

test('a model missing from Prisma schema makes coverage incomplete, not a false pass', async () => {
  const m = mockClient({}, ['Movie', 'Book']);
  const { coverage } = await loadReadOnlyCatalogue(m.client, m.dmmf, { maxPerModel: 2, batchSize: 2 });
  assert.equal(coverage.BookEdition.available, false);
  assert.equal(coverage.EditorialArticle.available, false);
});

test('invalid limits are rejected before querying the database', async () => {
  const m = mockClient();
  await assert.rejects(loadReadOnlyCatalogue(m.client, m.dmmf, { maxPerModel: 0 }), /maxPerModel/);
  await assert.rejects(loadReadOnlyCatalogue(m.client, m.dmmf, { batchSize: 1001 }), /batchSize/);
});
