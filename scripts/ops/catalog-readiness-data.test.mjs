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

test('films stored as Work + FilmDetails are read back as Movie records, films only', async () => {
  const scalar = (name) => ({ name, kind: 'scalar' });
  const dmmf = { datamodel: { models: [
    { name: 'Work', fields: ['id', 'slug', 'title', 'summary', 'releaseYear', 'imageUrl', 'genres', 'searchText'].map(scalar).concat({ name: 'mediaType', kind: 'enum' }) },
    { name: 'FilmDetails', fields: ['workId', 'director', 'tmdbId'].map(scalar) },
  ] } };
  const works = [
    { id: 'w1', mediaType: 'FILM', slug: 'arrival-2016', title: 'Arrival', summary: 'Linguist.', releaseYear: 2016, imageUrl: null, genres: ['Drama'], film: { director: 'Denis Villeneuve', tmdbId: 329865 } },
    { id: 'w2', mediaType: 'FILM', slug: 'no-details', title: 'No Details', summary: 'x', releaseYear: 2020, imageUrl: null, genres: [], film: null },
  ];
  const calls = [];
  const client = { work: { findMany: async (args) => {
    calls.push(args);
    const index = args.cursor ? works.findIndex((w) => w.id === args.cursor.id) + (args.skip ?? 0) : (args.skip ?? 0);
    return works.filter((w) => w.mediaType === args.where?.mediaType).slice(index, index + args.take);
  } } };
  const schema = getModelSchema(dmmf, 'Movie');
  assert.deepEqual(schema.fields, ['id', 'slug', 'title', 'releaseYear', 'director', 'synopsis', 'posterUrl', 'tmdbId', 'genres']);
  assert.equal(schema.meetsMinimum, true);
  const { records, coverage } = await loadReadOnlyCatalogue(client, dmmf, { maxPerModel: 10, batchSize: 1 });
  assert.equal(coverage.Movie.available, true);
  assert.equal(coverage.Movie.scanned, 2);
  assert.deepEqual(records.Movie[0], { id: 'w1', slug: 'arrival-2016', title: 'Arrival', releaseYear: 2016, director: 'Denis Villeneuve', synopsis: 'Linguist.', posterUrl: null, tmdbId: 329865, genres: ['Drama'] });
  assert.equal(records.Movie[1].director, null);
  assert.ok(calls.every((args) => args.where.mediaType === 'FILM' && !('searchText' in args.select)));
});
