export type NewsStatus =
  'draft' | 'in_review' | 'approved' | 'published' | 'retracted' | 'archived';

export interface NewsCategory {
  readonly id: string;
  readonly slug: string;
  readonly name_ta: string;
  readonly name_en: string;
  readonly description_ta: string;
  readonly description_en: string;
  readonly sort_order: number;
  readonly is_active?: boolean;
}

export interface NewsArticle {
  readonly id: string;
  readonly slug: string;
  readonly title_ta: string;
  readonly title_en: string | null;
  readonly summary_ta: string;
  readonly summary_en: string | null;
  readonly body_ta: string | null;
  readonly body_en: string | null;
  readonly category_id: string;
  readonly featured_image_path: string | null;
  readonly status: NewsStatus;
  readonly published_at: string | null;
  readonly updated_at: string;
  readonly created_at: string;
  readonly source_name: string;
  readonly source_url: string | null;
  readonly is_featured: boolean;
  readonly is_sponsored: boolean;
  readonly correction_notice: string | null;
  readonly seo_title: string | null;
  readonly seo_description: string | null;
  readonly content_type?: 'manual' | 'external' | 'hybrid';
  readonly source_published_at?: string | null;
  readonly public_byline?: string;
  readonly is_breaking?: boolean;
  readonly tags?: readonly string[];
  readonly category?: NewsCategory;
  readonly photos?: readonly NewsArticlePhoto[];
}

export interface NewsArticlePhoto {
  readonly storage_path: string;
  readonly external_url: string | null;
  readonly alt_text: string;
  readonly caption: string;
  readonly credit: string;
  readonly sort_order: number;
}
