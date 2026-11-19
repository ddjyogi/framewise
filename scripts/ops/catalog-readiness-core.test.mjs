import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCatalogue, normalizeText, readinessMarkdown, validISBN10, validISBN13, MODEL_FIELDS } from './catalog-readiness-core.mjs';

const coverage = Object.fromEntries(Object.entries(MODEL_FIELDS).map(([name, fields]) => [name, { fields, available: true, scanned: 0, truncated: false }]));
const emptyRecords = () => Object.fromEntries(Object.keys(MODEL_FIELDS).map((name) => [name, []]));
const audit = (data, mods = {}, now = new Date('2026-11-16T12:00:00Z')) => analyzeCatalogue({ records: { ...emptyRecords(), ...data }, coverage: { ...coverage, ...mods }, now });
const count = (report, code) => report.issues.find((x) => x.code === code)?.count ?? 0;

test('valid ISBN-10 (including X) and ISBN-13 checksums', () => {
  assert.equal(validISBN10('0-306-40615-2'), true);
  assert.equal(validISBN13('978-0-306-40615-7'), true);
  assert.equal(validISBN10('080442957X'), true);
  assert.equal(validISBN10('030640615X'), false);
  assert.equal(validISBN13('9780306406158'), false);
  assert.equal(validISBN13('hello'), false);
});

test('metadata gaps are warnings or blockers, and legal sign-off is never automatic', () => {
  const report = audit({
    Movie: [{ id: 'm1', title: '', slug: 's1', director: '', synopsis: '', releaseYear: 1800, posterUrl: '', genres: [] }],
    Book: [{ id: 'b1', title: 'Book', slug: '', summary: '', authorNames: [], genres: [], coverId: null }],
  });
  assert.equal(count(report, 'movie-missing-title'), 1);
  assert.equal(count(report, 'book-missing-slug'), 1);
  assert.equal(count(report, 'movie-year-review'), 1);
  assert.equal(count(report, 'book-no-authors'), 1);
  assert.equal(count(report, 'movie-no-poster'), 1);
  assert.equal(report.assessment, 'AUTOMATED_BLOCKERS');
  assert.equal(report.productionApproved, false);
});

test('probable duplicate titles do not automatically merge works', () => {
  const report = audit({
    Movie: [
      { id: '1', title: 'The Film!', releaseYear: 2024, slug: 'f1', genres: [] },
      { id: '2', title: '  THE film  ', releaseYear: 2024, slug: 'f2', genres: [] },
    ],
    Book: [
      { id: '3', title: 'The Book', authorNames: ['A. Writer'], slug: 'b1' },
      { id: '4', title: 'the book', authorNames: ['A Writer'], slug: 'b2' },
    ],
  });
  assert.equal(count(report, 'movie-probable-duplicate'), 1);
  assert.equal(count(report, 'book-probable-duplicate'), 1); // normalization creates a candidate; humans must review
  assert.equal(normalizeText('  The FILM!  '), 'the film');
  assert.ok(report.issues.find((x) => x.code === 'movie-probable-duplicate').severity === 'review');
});

test('editions report invalid checksums and duplicate canonical ISBNs, without changing data', () => {
  const report = audit({ BookEdition: [
    { id: 'e1', isbn10: '0-306-40615-2', isbn13: '9780306406157' },
    { id: 'e2', isbn10: null, isbn13: '9780306406157' },
    { id: 'e3', isbn10: null, isbn13: '9780306406158' },
    { id: 'e4', isbn10: null, isbn13: null },
  ] });
  assert.equal(count(report, 'edition-duplicate-isbn13'), 1);
  assert.equal(count(report, 'edition-invalid-isbn13'), 1);
  assert.equal(count(report, 'edition-missing-isbn'), 1);
  assert.equal(count(report, 'edition-inconsistent-isbn-pair'), 0);
});

test('editorial workflow is examined without publishing drafts or leaking draft content', () => {
  const report = audit({ EditorialArticle: [
    { id: 'public', status: 'PUBLISHED', title: 'Article', slug: 'article', body: 'Published content', summary: '', seoTitle: '', seoDescription: '', publishAt: new Date('2026-12-01Z') },
    { id: 'secret', status: 'DRAFT', title: 'PRIVATE unreleased name', slug: 'private-slug', body: 'SECRET ART', summary: '', seoTitle: '', seoDescription: '' },
    { id: 'planned', status: 'APPROVED', title: 'Future', slug: 'future', body: 'Article body', summary: 'Summary', seoTitle: 'SEO', seoDescription: 'SEO', publishAt: new Date('2026-12-02Z') },
  ] });
  assert.equal(report.rightsReview.scheduledEditorial, 1);
  assert.equal(count(report, 'editorial-future-publication'), 1);
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE unreleased name|SECRET ART|private-slug/);
  assert.doesNotMatch(readinessMarkdown(report), /PRIVATE unreleased name|SECRET ART/);
});

test('editorial media needs rights review even when a URL is present', () => {
  const report = audit({ EditorialMedia: [{ id: 'img', url: 'https://example.org/a.jpg', altText: '', credit: '' }] });
  assert.equal(count(report, 'editorial-media-no-alt'), 1);
  assert.equal(count(report, 'editorial-media-credit-review'), 1);
  assert.equal(report.rightsReview.editorialAssetsNeedingRightsReview, 1);
  assert.equal(report.assessment, 'REQUIRES_MANUAL_RIGHTS_AND_EDITORIAL_SIGNOFF');
});

test('scan coverage is incomplete when a required model is missing or truncated', () => {
  const report = audit({}, {
    BookEdition: { available: false, fields: [], scanned: 0, truncated: false },
    Movie: { ...coverage.Movie, truncated: true, scanned: 10000 },
  });
  assert.equal(report.assessment, 'INCOMPLETE_SCAN');
  assert.equal(report.productionApproved, false);
  assert.match(readinessMarkdown(report), /BookEdition \| 0 \| No/);
});

test('all clean metadata still requires rights and editorial approval', () => {
  const report = audit({});
  assert.equal(report.issueCounts.blocker, 0);
  assert.equal(report.assessment, 'REQUIRES_MANUAL_RIGHTS_AND_EDITORIAL_SIGNOFF');
  assert.equal(report.productionApproved, false);
});
