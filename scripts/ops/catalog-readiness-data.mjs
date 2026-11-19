/** FRAMEWISE M5.7a Prisma model adapter: read-only, scalar fields only. */
import { MODEL_FIELDS, REQUIRED_MODELS } from './catalog-readiness-core.mjs';

const CRITICAL_FIELDS = Object.freeze({
  Movie: ['id', 'title', 'slug'], Book: ['id', 'title', 'slug'],
  BookEdition: ['id', 'isbn13'], EditorialArticle: ['id', 'status'], EditorialMedia: ['id', 'url'],
});

export function getModelSchema(dmmf, modelName) {
  const model = dmmf?.datamodel?.models?.find((m) => m.name === modelName);
  if (!model) return null;
  const fields = new Set((model.fields ?? []).filter((f) => f.kind === 'scalar' || f.kind === 'enum').map((f) => f.name));
  return {
    fields: MODEL_FIELDS[modelName].filter((field) => fields.has(field)),
    hasId: fields.has('id'),
    meetsMinimum: (CRITICAL_FIELDS[modelName] ?? []).every((field) => fields.has(field)),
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
    const delegateName = modelName[0].toLowerCase() + modelName.slice(1);
    const delegate = client?.[delegateName];
    if (!schema || !delegate || typeof delegate.findMany !== 'function' || !schema.meetsMinimum || schema.fields.length === 0) {
      coverage[modelName] = { available: false, fields: schema?.fields ?? [], scanned: 0, truncated: false };
      records[modelName] = [];
      continue;
    }
    const rows = [];
    const select = Object.fromEntries(schema.fields.map((field) => [field, true]));
    // Cursor pagination by `id` is stable. Skip-offset fallback supports id-less models.
    let cursor;
    while (rows.length < maxPerModel) {
      const take = Math.min(batchSize, maxPerModel - rows.length);
      const args = { select, take };
      if (schema.hasId) {
        args.orderBy = { id: 'asc' };
        if (cursor != null) { args.cursor = { id: cursor }; args.skip = 1; }
      } else args.skip = rows.length;
      const page = await delegate.findMany(args);
      if (!Array.isArray(page)) throw new Error(`Unexpected ${modelName} query result`);
      if (page.length === 0) break;
      rows.push(...page);
      if (schema.hasId) cursor = page[page.length - 1]?.id;
      if (page.length < take) break;
    }
    let truncated = false;
    if (rows.length >= maxPerModel) {
      const args = { select, take: 1 };
      if (schema.hasId) { args.orderBy = { id: 'asc' }; args.cursor = { id: rows[rows.length - 1].id }; args.skip = 1; }
      else args.skip = rows.length;
      truncated = (await delegate.findMany(args)).length > 0;
    }
    coverage[modelName] = { available: true, fields: schema.fields, scanned: rows.length, truncated };
    records[modelName] = rows;
  }
  return { records, coverage };
}
