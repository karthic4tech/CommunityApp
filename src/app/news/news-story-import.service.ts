import { Injectable } from '@angular/core';
import { NewsCategory } from './news.models';
import { PUBLIC_BUCKET } from '../core/models/media.models';

export type NewsImportContentType = 'manual' | 'external' | 'hybrid';
export type NewsImportField =
  | 'content_type'
  | 'title_ta'
  | 'title_en'
  | 'summary_ta'
  | 'summary_en'
  | 'body_ta'
  | 'body_en'
  | 'category_id'
  | 'source_name'
  | 'source_url'
  | 'public_byline'
  | 'source_published_at'
  | 'featured_image_path'
  | 'seo_title'
  | 'seo_description';

export type NewsImportValues = Record<Exclude<NewsImportField, 'content_type'>, string> & {
  content_type: NewsImportContentType;
};

export interface NewsStoryImportResult {
  values: NewsImportValues;
  errors: Partial<Record<NewsImportField, string>>;
  importedFields: number;
}

export function selectNewsImportPatch(
  existing: NewsImportValues,
  imported: NewsImportValues,
  fields: readonly NewsImportField[],
  mode: 'auto' | 'fill-empty' | 'replace-selected',
  storyIsPublished: boolean,
): Partial<NewsImportValues> {
  if (storyIsPublished && mode === 'auto') return {};
  const patch: Partial<NewsImportValues> = {};
  for (const field of fields) {
    if (imported[field] === '') continue;
    if (
      (mode === 'fill-empty' || (mode === 'auto' && storyIsPublished)) &&
      existing[field].trim() !== ''
    )
      continue;
    if (field === 'content_type') patch.content_type = imported.content_type;
    else Object.assign(patch, { [field]: imported[field] });
  }
  return patch;
}

export function snapshotNewsImportValues(values: NewsImportValues): NewsImportValues {
  return { ...values };
}

export async function readStoryClipboard(readText: () => Promise<string>): Promise<string | null> {
  try {
    return await readText();
  } catch {
    return null;
  }
}

interface ImportPayload {
  contentType?: unknown;
  headlineTa?: unknown;
  headlineEn?: unknown;
  summaryTa?: unknown;
  summaryEn?: unknown;
  articleTa?: unknown;
  articleEn?: unknown;
  category?: unknown;
  sourceName?: unknown;
  sourceUrl?: unknown;
  publicByline?: unknown;
  sourcePublishedAt?: unknown;
  featuredImagePath?: unknown;
  seoTitle?: unknown;
  seoDescription?: unknown;
}

const TEXT_LIMITS: Partial<Record<keyof ImportPayload, number>> = {
  headlineTa: 240,
  headlineEn: 240,
  summaryTa: 600,
  summaryEn: 600,
  articleTa: 100_000,
  articleEn: 100_000,
  sourceName: 160,
  publicByline: 120,
  featuredImagePath: 1_024,
  seoTitle: 180,
  seoDescription: 300,
};

const CONTENT_TYPES: Record<string, NewsImportContentType> = {
  manual: 'manual',
  original: 'manual',
  original_news: 'manual',
  original_with_sources: 'hybrid',
  hybrid: 'hybrid',
  external: 'external',
  external_link: 'external',
};

function emptyValues(): NewsImportValues {
  return {
    content_type: 'manual',
    title_ta: '',
    title_en: '',
    summary_ta: '',
    summary_en: '',
    body_ta: '',
    body_en: '',
    category_id: '',
    source_name: '',
    source_url: '',
    public_byline: 'CDM360 News Desk',
    source_published_at: '',
    featured_image_path: '',
    seo_title: '',
    seo_description: '',
  };
}

@Injectable({ providedIn: 'root' })
export class NewsStoryImportService {
  parse(jsonText: string, categories: readonly NewsCategory[]): NewsStoryImportResult {
    const values = emptyValues();
    const errors: NewsStoryImportResult['errors'] = {};
    if (jsonText.length > 500_000) {
      errors.title_ta = 'JSON input is too large. Keep it under 500 KB.';
      return { values, errors, importedFields: 0 };
    }
    const source = jsonText
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '');
    let payload: ImportPayload;

    try {
      const parsed: unknown = JSON.parse(source);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('The JSON root must be an object.');
      }
      payload = parsed as ImportPayload;
    } catch {
      errors.title_ta = 'Enter valid JSON containing one story object.';
      return { values, errors, importedFields: 0 };
    }

    const rawType =
      typeof payload.contentType === 'string' ? payload.contentType.trim().toLowerCase() : '';
    const type = CONTENT_TYPES[rawType];
    if (!type) errors.content_type = 'Choose a supported content type.';
    else values.content_type = type;

    const assignText = (key: keyof ImportPayload, field: NewsImportField): void => {
      const value = payload[key];
      if (value === undefined) return;
      if (value == null && key === 'sourcePublishedAt') return;
      if (typeof value !== 'string') {
        errors[field] = 'This value must be text.';
        return;
      }
      const max = TEXT_LIMITS[key];
      if (max && value.length > max) {
        errors[field] = `Must be ${max} characters or fewer.`;
        return;
      }
      (values as Record<NewsImportField, string>)[field] = value;
    };

    assignText('headlineTa', 'title_ta');
    assignText('headlineEn', 'title_en');
    assignText('summaryTa', 'summary_ta');
    assignText('summaryEn', 'summary_en');
    assignText('articleTa', 'body_ta');
    assignText('articleEn', 'body_en');
    assignText('sourceName', 'source_name');
    assignText('sourceUrl', 'source_url');
    assignText('publicByline', 'public_byline');
    assignText('featuredImagePath', 'featured_image_path');
    assignText('seoTitle', 'seo_title');
    assignText('seoDescription', 'seo_description');

    if (
      payload.sourcePublishedAt !== undefined &&
      payload.sourcePublishedAt !== null &&
      payload.sourcePublishedAt !== ''
    ) {
      if (
        typeof payload.sourcePublishedAt !== 'string' ||
        Number.isNaN(Date.parse(payload.sourcePublishedAt))
      ) {
        errors.source_published_at = 'Enter a valid publication date or null.';
      } else {
        values.source_published_at = toDateTimeLocal(payload.sourcePublishedAt);
      }
    }

    if (values.featured_image_path && !values.featured_image_path.startsWith(`${PUBLIC_BUCKET}/`)) {
      errors.featured_image_path = `Use a storage path from ${PUBLIC_BUCKET}.`;
    }

    if (typeof payload.category !== 'string' || !payload.category.trim()) {
      errors.category_id = 'Select a supported news category.';
    } else {
      const category = categories.find(
        (item) =>
          item.slug.toLowerCase() === payload.category!.toString().trim().toLowerCase() ||
          item.id === payload.category,
      );
      if (!category) errors.category_id = 'This category is not available.';
      else values.category_id = category.id;
    }

    if (values.title_ta.trim().length < 3)
      errors.title_ta = 'Tamil headline is required (at least 3 characters).';
    if (values.summary_ta.trim().length < 10)
      errors.summary_ta = 'Tamil summary is required (at least 10 characters).';
    if (type !== 'external' && values.body_ta.trim().length < 20) {
      errors.body_ta = 'Tamil article text is required (at least 20 characters).';
    }
    if (!values.source_name.trim()) {
      errors.source_name = 'Source attribution is required.';
    } else if (values.source_name && values.source_name.trim().length < 2) {
      errors.source_name = 'Source attribution must be at least 2 characters.';
    }
    if (values.public_byline && values.public_byline.trim().length < 2) {
      errors.public_byline = 'Byline must be at least 2 characters.';
    }
    if (values.source_url) {
      try {
        const url = new URL(values.source_url);
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
      } catch {
        errors.source_url = 'Enter a valid HTTP or HTTPS URL.';
      }
    } else if (type === 'external' || type === 'hybrid') {
      errors.source_url = 'A source URL is required for this content type.';
    }

    const importedFields = Object.values(values).filter((value) => value !== '').length;
    return { values, errors, importedFields };
  }
}

function toDateTimeLocal(value: string): string {
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}
