/**
 * FRAMEWISE M5.7a: read-only, deterministic catalogue quality analysis.
 * Pure module: no DB access, no network access, no filesystem writes.
 */
import { createHash } from 'node:crypto';

export const MODEL_FIELDS = Object.freeze({
  Movie: ['id', 'slug', 'title', 'releaseYear', 'director', 'synopsis', 'posterUrl', 'tmdbId', 'imdbId', 'genres'],
  Book: ['id', 'slug', 'title', 'workKey', 'authorNames', 'summary', 'coverId', 'genres'],
  BookEdition: ['id', 'bookId', 'isbn10', 'isbn13', 'publisher', 'publicationYear', 'language', 'format'],
  EditorialArticle: ['id', 'slug', 'title', 'summary', 'seoTitle', 'seoDescription', 'status', 'publishAt', 'publishedAt'],
  EditorialMedia: ['id', 'articleId', 'kind', 'url', 'altText', 'caption', 'credit'],
});

export const REQUIRED_MODELS = Object.freeze(Object.keys(MODEL_FIELDS));

export function normalizeText(input) {
  if (typeof input !== 'string') return '';
  return input.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}]+/gu, ' ').replace(/\s+/g, ' ').trim();
}

function nonblank(input) {
  return typeof input === 'string' && input.trim().length > 0;
}

function missing(input) {
  return !nonblank(input);
}

function missingAsset(value) {
  return value == null || value === '' || (typeof value === 'string' && !value.trim());
}

export function validISBN10(value) {
  if (typeof value !== 'string') return false;
  const v = value.replace(/[\s-]/g, '').toUpperCase();
  if (!/^\d{9}[\dX]$/.test(v)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += (10 - i) * (v[i] === 'X' ? 10 : Number(v[i]));
  return sum % 11 === 0;
}

export function validISBN13(value) {
  if (typeof value !== 'string') return false;
  const v = value.replace(/[\s-]/g, '');
  if (!/^\d{13}$/.test(v)) return false;
  let sum = 0;
  for (let i = 0; i < 13; i++) sum += Number(v[i]) * (i % 2 === 0 ? 1 : 3);
  return sum % 10 === 0;
}

function isbn10As13(value) {
  if (!validISBN10(value)) return null;
  const prefix = '978' + value.replace(/[\s-]/g, '').slice(0, 9);
  let sum = 0;
  for (let i = 0; i < prefix.length; i++) sum += Number(prefix[i]) * (i % 2 === 0 ? 1 : 3);
  return prefix + String((10 - sum % 10) % 10);
}

function safeId(value) {
  return typeof value === 'string' ? value.slice(0, 100) : String(value ?? '').slice(0, 100);
}

/** Hidden drafts are referenced only by ID; no unpublished content appears in reports. */
function fingerprint(value) {
  return createHash('sha256').update(value).digest('hex').slice(0, 16);
}

export function analyzeCatalogue({ records, coverage, now = new Date(), maxSamples = 20 }) {
  const findings = new Map();
  const limit = Math.max(0, Math.min(100, Math.trunc(maxSamples) || 0));
  const add = (severity, code, model, recordId, message) => {
    if (!findings.has(code)) findings.set(code, { code, severity, count: 0, samples: [], message });
    const item = findings.get(code);
    item.count++;
    if (item.samples.length < limit) item.samples.push({ model, id: safeId(recordId) });
  };
  const modelRecords = (name) => Array.isArray(records?.[name]) ? records[name] : [];
  const has = (name, field) => Array.isArray(coverage?.[name]?.fields) && coverage[name].fields.includes(field);
  const check = (model, row, field, severity = 'warning', code = null) => {
    if (has(model, field) && missing(row[field])) add(severity, code || `${model.toLowerCase()}-missing-${field.toLowerCase()}`, model, row.id, `Missing ${field} field`);
  };
  const mapDuplicate = (map, key, model, row, code, severity = 'review') => {
    if (!key) return;
    const previous = map.get(key);
    if (previous && previous !== row.id) add(severity, code, model, row.id, `Possible duplicated catalogue identity; fingerprint ${fingerprint(key)}. Manual confirmation required`);
    else map.set(key, row.id);
  };
  const movieNames = new Map(), bookNames = new Map(), tmdbIds = new Map(), imdbIds = new Map(), isbnIds = new Map();
  const stats = { postersNeedingRightsReview: 0, coversNeedingRightsReview: 0, editorialAssetsNeedingRightsReview: 0, scheduledEditorial: 0, potentiallyLiveEditorial: 0 };

  for (const row of modelRecords('Movie')) {
    check('Movie', row, 'title', 'blocker');
    check('Movie', row, 'slug', 'blocker');
    check('Movie', row, 'director');
    check('Movie', row, 'synopsis');
    if (has('Movie', 'genres') && (!Array.isArray(row.genres) || row.genres.length === 0)) add('warning', 'movie-no-genres', 'Movie', row.id, 'No film genres assigned');
    if (has('Movie', 'releaseYear') && (row.releaseYear == null || Number(row.releaseYear) < 1888 || Number(row.releaseYear) > now.getUTCFullYear() + 5)) add('warning', 'movie-year-review', 'Movie', row.id, 'Missing or questionable release year');
    if (has('Movie', 'posterUrl')) {
      if (missing(row.posterUrl)) add('warning', 'movie-no-poster', 'Movie', row.id, 'No film poster; check whether rights-cleared artwork is available');
      else stats.postersNeedingRightsReview++;
    }
    mapDuplicate(movieNames, nonblank(row.title) && row.releaseYear != null ? `${normalizeText(row.title)}|${row.releaseYear}` : '', 'Movie', row, 'movie-probable-duplicate');
    if (has('Movie', 'tmdbId')) mapDuplicate(tmdbIds, row.tmdbId == null ? '' : String(row.tmdbId), 'Movie', row, 'movie-duplicate-tmdb-id', 'blocker');
    if (has('Movie', 'imdbId')) mapDuplicate(imdbIds, nonblank(row.imdbId) ? row.imdbId.toLowerCase() : '', 'Movie', row, 'movie-duplicate-imdb-id', 'blocker');
  }

  for (const row of modelRecords('Book')) {
    check('Book', row, 'title', 'blocker');
    check('Book', row, 'slug', 'blocker');
    check('Book', row, 'summary');
    if (has('Book', 'genres') && (!Array.isArray(row.genres) || row.genres.length === 0)) add('warning', 'book-no-genres', 'Book', row.id, 'No book genres assigned');
    if (has('Book', 'authorNames') && (!Array.isArray(row.authorNames) || row.authorNames.every((x) => !nonblank(x)))) add('warning', 'book-no-authors', 'Book', row.id, 'Book author names are absent');
    if (has('Book', 'coverId')) {
      if (missingAsset(row.coverId)) add('warning', 'book-no-cover', 'Book', row.id, 'No book cover; use rights-cleared cover or placeholder');
      else stats.coversNeedingRightsReview++;
    }
    const names = Array.isArray(row.authorNames) ? row.authorNames.map(normalizeText).sort().join(',') : '';
    mapDuplicate(bookNames, nonblank(row.title) && names ? `${normalizeText(row.title)}|${names}` : '', 'Book', row, 'book-probable-duplicate');
  }

  for (const row of modelRecords('BookEdition')) {
    const isbn10 = typeof row.isbn10 === 'string' ? row.isbn10.trim() : '';
    const isbn13 = typeof row.isbn13 === 'string' ? row.isbn13.trim() : '';
    if (!isbn10 && !isbn13 && (has('BookEdition', 'isbn10') || has('BookEdition', 'isbn13'))) add('warning', 'edition-missing-isbn', 'BookEdition', row.id, 'Edition has no ISBN identifier');
    if (isbn10 && !validISBN10(isbn10)) add('blocker', 'edition-invalid-isbn10', 'BookEdition', row.id, 'ISBN-10 checksum or format is invalid');
    if (isbn13 && !validISBN13(isbn13)) add('blocker', 'edition-invalid-isbn13', 'BookEdition', row.id, 'ISBN-13 checksum or format is invalid');
    if (isbn10 && isbn13 && validISBN10(isbn10) && validISBN13(isbn13) && isbn13.startsWith('978') && isbn10As13(isbn10) !== isbn13.replace(/[\s-]/g, '')) add('blocker', 'edition-inconsistent-isbn-pair', 'BookEdition', row.id, 'ISBN-10 and 978 ISBN-13 on the same edition disagree');
    if (validISBN13(isbn13)) mapDuplicate(isbnIds, isbn13.replace(/[\s-]/g, ''), 'BookEdition', row, 'edition-duplicate-isbn13', 'blocker');
    else if (validISBN10(isbn10)) mapDuplicate(isbnIds, isbn10As13(isbn10), 'BookEdition', row, 'edition-duplicate-isbn', 'blocker');
  }

  for (const row of modelRecords('EditorialArticle')) {
    const status = typeof row.status === 'string' ? row.status.toUpperCase() : '';
    const live = status === 'PUBLISHED';
    const scheduled = ['APPROVED', 'SCHEDULED'].includes(status) && row.publishAt != null && new Date(row.publishAt).getTime() > now.getTime();
    if (scheduled) stats.scheduledEditorial++;
    if (live) stats.potentiallyLiveEditorial++;
    if (live || scheduled) {
      check('EditorialArticle', row, 'title', 'blocker', 'editorial-missing-title');
      check('EditorialArticle', row, 'slug', 'blocker', 'editorial-missing-slug');
      check('EditorialArticle', row, 'summary');
      check('EditorialArticle', row, 'seoTitle');
      check('EditorialArticle', row, 'seoDescription');
    }
    if (live && row.publishAt != null && new Date(row.publishAt).getTime() > now.getTime()) add('blocker', 'editorial-future-publication', 'EditorialArticle', row.id, 'PUBLISHED status carries a future publication date; inspect public visibility boundary');
  }
  for (const row of modelRecords('EditorialMedia')) {
    if (has('EditorialMedia', 'url') && missing(row.url)) add('warning', 'editorial-media-no-url', 'EditorialMedia', row.id, 'Editorial media lacks asset URL');
    else if (nonblank(row.url)) stats.editorialAssetsNeedingRightsReview++;
    if (has('EditorialMedia', 'altText') && missing(row.altText)) add('warning', 'editorial-media-no-alt', 'EditorialMedia', row.id, 'Editorial media missing alt text; decorative use requires explicit review');
    if (has('EditorialMedia', 'credit') && missing(row.credit)) add('review', 'editorial-media-credit-review', 'EditorialMedia', row.id, 'Asset credit/rights basis not recorded in credit field; verify ownership or exception');
  }

  const scan = {};
  let missingModels = 0;
  let truncatedModels = 0;
  for (const name of REQUIRED_MODELS) {
    const item = coverage?.[name] ?? { available: false, fields: [], scanned: 0, truncated: false };
    scan[name] = { available: Boolean(item.available), scanned: Number(item.scanned || 0), truncated: Boolean(item.truncated), fieldsChecked: Array.isArray(item.fields) ? item.fields.length : 0 };
    if (!item.available) missingModels++;
    if (item.truncated) truncatedModels++;
  }
  const issues = [...findings.values()].sort((a, b) => ({ blocker: 0, warning: 1, review: 2 })[a.severity] - ({ blocker: 0, warning: 1, review: 2 })[b.severity] || a.code.localeCompare(b.code));
  const issueCounts = Object.fromEntries(['blocker', 'warning', 'review'].map((level) => [level, issues.filter((x) => x.severity === level).reduce((sum, x) => sum + x.count, 0)]));
  const complete = missingModels === 0 && truncatedModels === 0;
  return {
    format: 'framewise-catalog-readiness-v1', asOf: now.toISOString(),
    assessment: !complete ? 'INCOMPLETE_SCAN' : issueCounts.blocker ? 'AUTOMATED_BLOCKERS' : 'REQUIRES_MANUAL_RIGHTS_AND_EDITORIAL_SIGNOFF',
    productionApproved: false, // Deliberately never inferred from a database scan.
    caveat: 'Metadata checks cannot prove copyright licences, source attribution, article-body quality, public rendering or editorial approval. Review source agreements and live pages manually.',
    scan, issueCounts, rightsReview: stats, issues,
  };
}

export function readinessMarkdown(report) {
  const out = [
    '# FRAMEWISE Catalogue & Content Readiness — Audit',
    '', `Generated (UTC): ${report.asOf}`, `Assessment: **${report.assessment}**`,
    'Production approved by this report: **No**', '',
    'This is a **read-only metadata inspection**, not a licensing or publication sign-off.', '',
    '## Coverage', '', '| Model | Rows scanned | Complete? |', '|---|---:|---|',
  ];
  for (const [name, info] of Object.entries(report.scan)) out.push(`| ${name} | ${info.scanned} | ${info.available && !info.truncated ? 'Yes' : 'No'} |`);
  out.push('', '## Findings', '', `- Blocking findings: ${report.issueCounts.blocker}`, `- Warnings: ${report.issueCounts.warning}`, `- Items for review: ${report.issueCounts.review}`, '', '| Severity | Rule | Count | Sample IDs (up to 20) |', '|---|---|---:|---|');
  for (const issue of report.issues) out.push(`| ${issue.severity} | ${issue.code} | ${issue.count} | ${issue.samples.map((s) => `${s.model}:${s.id.replace(/[|\n\r]/g, '')}`).join(', ')} |`);
  if (!report.issues.length) out.push('| — | No automated findings | 0 | — |');
  out.push('', '## Media rights review', '', `- Films with poster metadata: ${report.rightsReview.postersNeedingRightsReview}`, `- Books with cover references: ${report.rightsReview.coversNeedingRightsReview}`, `- Editorial media assets: ${report.rightsReview.editorialAssetsNeedingRightsReview}`, '', 'These counts identify rights-review scope, **not proof of a licence**.', '', '## Required human checks', '', '- [ ] Confirm TMDB/other film-provider attribution and image/display conditions.', '- [ ] Confirm book metadata and cover-image provider terms.', '- [ ] Confirm editorial media rights, credits and accessibility alternatives.', '- [ ] Inspect sample published/scheduled pages for privacy, publication timing and SEO.', '- [ ] Resolve duplicate candidates with an editor before changing identifiers.', '- [ ] Record an accountable editorial and legal release decision.', '', report.caveat, '');
  return out.join('\n');
}
