import { describe, expect, it } from 'vitest';
import { NewsCategory } from './news.models';
import {
  NewsImportValues,
  NewsStoryImportService,
  readStoryClipboard,
  selectNewsImportPatch,
  snapshotNewsImportValues,
} from './news-story-import.service';

const categories: NewsCategory[] = [
  {
    id: 'category-temple-id',
    slug: 'temple-festivals',
    name_ta: 'கோவில்',
    name_en: 'Temple & Festivals',
    description_ta: '',
    description_en: '',
    sort_order: 1,
  },
];
const valid = {
  contentType: 'original_with_sources',
  headlineTa: 'சிதம்பரம் திருவிழா செய்தி',
  headlineEn: 'Chidambaram festival update',
  summaryTa: 'சிதம்பரத்தில் நடைபெறும் திருவிழா பற்றிய செய்தி.',
  summaryEn: 'A verified update about the festival in Chidambaram.',
  articleTa: 'முதல் பத்தி.\n\nஇரண்டாவது பத்தி.',
  articleEn: 'First paragraph.\n\nSecond paragraph.',
  category: 'temple-festivals',
  sourceName: 'CDM360 News Desk',
  sourceUrl: 'https://example.test/story',
  publicByline: 'CDM360 News Desk',
  sourcePublishedAt: '2026-12-17T08:30:00Z',
  featuredImagePath: '',
  seoTitle: '',
  seoDescription: '',
};

describe('NewsStoryImportService', () => {
  const service = new NewsStoryImportService();

  it('validates and maps the standard JSON fields to actual form controls/category id', () => {
    const result = service.parse(JSON.stringify(valid), categories);
    expect(result.errors).toEqual({});
    expect(result.values.content_type).toBe('hybrid');
    expect(result.values.category_id).toBe('category-temple-id');
    expect(result.values.title_ta).toBe(valid.headlineTa);
  });

  it('rejects malformed JSON without applying any imported fields', () => {
    const result = service.parse('{ nope', categories);
    expect(result.importedFields).toBe(0);
    expect(result.errors.title_ta).toContain('valid JSON');
    expect(result.values.title_ta).toBe('');
  });

  it('preserves Tamil Unicode and multiline paragraph breaks', () => {
    const result = service.parse(JSON.stringify(valid), categories);
    expect(result.values.title_ta).toBe('சிதம்பரம் திருவிழா செய்தி');
    expect(result.values.body_ta).toContain('\n\n');
  });

  it('accepts JSON wrapped in Markdown fences', () => {
    const result = service.parse(`\`\`\`json\n${JSON.stringify(valid)}\n\`\`\``, categories);
    expect(result.errors).toEqual({});
  });

  it('rejects unknown categories and unsupported content types', () => {
    const result = service.parse(
      JSON.stringify({ ...valid, category: 'not-a-category', contentType: 'unknown' }),
      categories,
    );
    expect(result.errors.category_id).toContain('not available');
    expect(result.errors.content_type).toContain('supported');
  });

  it('reports missing Tamil headline, summary, and original article text', () => {
    const result = service.parse(
      JSON.stringify({ ...valid, headlineTa: '', summaryTa: '', articleTa: '' }),
      categories,
    );
    expect(result.errors.title_ta).toBeTruthy();
    expect(result.errors.summary_ta).toBeTruthy();
    expect(result.errors.body_ta).toBeTruthy();
  });

  it('validates URLs, dates, attribution, and field lengths', () => {
    const result = service.parse(
      JSON.stringify({
        ...valid,
        sourceUrl: 'javascript:alert(1)',
        sourcePublishedAt: 'yesterday',
        sourceName: '',
        headlineEn: 'x'.repeat(241),
      }),
      categories,
    );
    expect(result.errors.source_url).toBeTruthy();
    expect(result.errors.source_published_at).toBeTruthy();
    expect(result.errors.source_name).toBeTruthy();
    expect(result.errors.title_en).toContain('240');
  });

  it('ignores unexpected properties and keeps HTML as inert plain-text input', () => {
    const html = '<img src=x onerror=alert(1)>';
    const result = service.parse(
      JSON.stringify({
        ...valid,
        articleEn: html,
        isAdmin: true,
        status: 'published',
        slug: 'attack',
      }),
      categories,
    );
    expect(result.values.body_en).toBe(html);
    expect(result.values).not.toHaveProperty('status');
    expect(result.values).not.toHaveProperty('slug');
  });

  it('fills only empty fields and never automatically replaces published content', () => {
    const existing = {
      ...service.parse(JSON.stringify(valid), categories).values,
      title_ta: 'Existing published headline',
      summary_en: '',
    };
    const incoming = { ...existing, title_ta: 'Incoming headline', summary_en: 'New summary' };
    const keys = ['title_ta', 'summary_en'] as const;
    expect(selectNewsImportPatch(existing, incoming, keys, 'auto', true)).toEqual({});
    expect(selectNewsImportPatch(existing, incoming, keys, 'fill-empty', true)).toEqual({
      summary_en: 'New summary',
    });
    expect(selectNewsImportPatch(existing, incoming, keys, 'replace-selected', true)).toEqual({
      title_ta: 'Incoming headline',
      summary_en: 'New summary',
    });
  });

  it('preserves values for fields omitted from a partial import', () => {
    const existing: NewsImportValues = {
      ...service.parse(JSON.stringify(valid), categories).values,
      title_en: 'Keep me',
    };
    const incoming = service.parse(JSON.stringify({ ...valid, headlineEn: '' }), categories).values;
    const patch = selectNewsImportPatch(existing, incoming, ['title_en'], 'fill-empty', false);
    expect(patch).toEqual({});
  });

  it('restores the form snapshot for Undo Import', () => {
    const original = service.parse(JSON.stringify(valid), categories).values;
    const snapshot = snapshotNewsImportValues(original);
    const edited = { ...original, title_ta: 'Changed after import' };
    expect(
      selectNewsImportPatch(edited, original, ['title_ta'], 'replace-selected', false).title_ta,
    ).toBe(original.title_ta);
    expect(snapshot.title_ta).toBe(original.title_ta);
  });

  it('handles clipboard permission failure without throwing', async () => {
    await expect(
      readStoryClipboard(async () => {
        throw new Error('NotAllowedError');
      }),
    ).resolves.toBeNull();
  });
});
