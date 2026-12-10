/** FRAMEWISE M5.7a Prisma model adapter: read-only, scalar fields only. */
import { MODEL_FIELDS, REQUIRED_MODELS } from './catalog-readiness-core.mjs';

const CRITICAL_FIELDS = Object.freeze({
  Movie: ['id', 'title', 'slug'], Book: ['id', 'title', 'slug'],
  BookEdition: ['id', 'isbn13'], EditorialArticle: ['id', 'status'], EditorialMedia: ['id', 'url'],
});

/**
 * Since M6.1 films are stored as a shared `Work` row (mediaType FILM) plus its 1:1
 * `FilmDetails` row. The report still speaks of "Movie"; this maps its fields to columns.
 */
const FILM_VIEW = Object.freeze({
  work: Object.freeze({ id: 'id', slug: 'slug', title: 'title', releaseYear: 'releaseYear', synopsis: 'summary', posterUrl: 'imageUrl', genres: 'genres' }),
  details: Object.freeze({ director: 'director', tmdbId: 'tmdbId', imdbId: 'imdbId' }),
});

function scalarNames(dmmf, modelName) {
  const model = dmmf?.datamodel?.models?.find((m) => m.name === modelName);
  if (!model) return null;
  return new Set((model.fields ?? []).filter((f) => f.kind === 'scalar' || f.kind === 'enum').map((f) => f.name));
}

function filmViewFields(dmmf) {
  const work = scalarNames(dmmf, 'Work');
  const details = scalarNames(dmmf, 'FilmDetails');
  if (!work || !details || !work.has('mediaType')) return null;
  return new Set([
    ...Object.entries(FILM_VIEW.work).filter(([, column]) => work.has(column)).map(([field]) => field),
    ...Object.entries(FILM_VIEW.details).filter(([, column]) => details.has(column)).map(([field]) => field),
  ]);
}

export function getModelSchema(dmmf, modelName) {
  let fields = scalarNames(dmmf, modelName);
  const filmView = !fields && modelName === 'Movie';
  if (filmView) fields = filmViewFields(dmmf);
  if (!fields) return null;
  return {
    fields: MODEL_FIELDS[modelName].filter((field) => fields.has(field)),
    hasId: fields.has('id'),
    meetsMinimum: (CRITICAL_FIELDS[modelName] ?? []).every((field) => fields.has(field)),
    ...(filmView && { view: 'film' }),
  };
}

function filmQuery(fields) {
  const workSelect = {}, detailSelect = {};
  for (const field of fields) {
    if (FILM_VIEW.work[field]) workSelect[FILM_VIEW.work[field]] = true;
    else if (FILM_VIEW.details[field]) detailSelect[FILM_VIEW.details[field]] = true;
  }
  return {
    where: { mediaType: 'FILM' },
    // The 1:1 film details are part of the same catalogue record, still scalar fields only.
    select: { ...workSelect, ...(Object.keys(detailSelect).length && { film: { select: detailSelect } }) },
    toRecord: (row) => Object.fromEntries(fields.map((field) => [
      field,
      FILM_VIEW.work[field] ? row[FILM_VIEW.work[field]] : row.film?.[FILM_VIEW.details[field]] ?? null,
    ])),
  };
}

/**
 * The scanner never fetches relations, account details, private member activity,
 * or entire record bodies of unpublished authors (only whitelisted scalar fields).
 * Capped batches prevent memory exhaustion and flag incomplete scans.
 */
export async function loadReadOnlyCatalogue(client, dmmf, { maxPerModel = 10000, batchSize = 250 } = {}) {
  if (!Number.isSafeInteger(maxPerModel) || maxPerModel < 1 || maxPerModel > 100000) throw new Error('maxPerModel must be 1–100000');
  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 1000) throw new Error('batchSize must be 1–1000');
  const records = {}, coverage = {};
  for (const modelName of REQUIRED_MODELS) {
    const schema = getModelSchema(dmmf, modelName);
    const film = schema?.view === 'film' ? filmQuery(schema.fields) : null;
    const delegateName = film ? 'work' : modelName[0].toLowerCase() + modelName.slice(1);
    const delegate = client?.[delegateName];
    if (!schema || !delegate || typeof delegate.findMany !== 'function' || !schema.meetsMinimum || schema.fields.length === 0) {
      coverage[modelName] = { available: false, fields: schema?.fields ?? [], scanned: 0, truncated: false };
      records[modelName] = [];
      continue;
    }
    const rows = [];
    const select = film ? film.select : Object.fromEntries(schema.fields.map((field) => [field, true]));
    const where = film ? { where: film.where } : {};
    // Cursor pagination by `id` is stable. Skip-offset fallback supports id-less models.
    let cursor;
    while (rows.length < maxPerModel) {
      const take = Math.min(batchSize, maxPerModel - rows.length);
      const args = { select, take, ...where };
      if (schema.hasId) {
        args.orderBy = { id: 'asc' };
        if (cursor != null) { args.cursor = { id: cursor }; args.skip = 1; }
      } else args.skip = rows.length;
      const page = await delegate.findMany(args);
      if (!Array.isArray(page)) throw new Error(`Unexpected ${modelName} query result`);
      if (page.length === 0) break;
      rows.push(...(film ? page.map(film.toRecord) : page));
      if (schema.hasId) cursor = page[page.length - 1]?.id;
      if (page.length < take) break;
    }
    let truncated = false;
    if (rows.length >= maxPerModel) {
      const args = { select, take: 1, ...where };
      if (schema.hasId) { args.orderBy = { id: 'asc' }; args.cursor = { id: rows[rows.length - 1].id }; args.skip = 1; }
      else args.skip = rows.length;
      truncated = (await delegate.findMany(args)).length > 0;
    }
    coverage[modelName] = { available: true, fields: schema.fields, scanned: rows.length, truncated };
    records[modelName] = rows;
  }
  return { records, coverage };
}
