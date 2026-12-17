export type NewsVideoStatus = 'draft' | 'published' | 'archived';

export interface NewsVideo {
  readonly id: string;
  readonly title: string;
  readonly slug: string;
  readonly description: string | null;
  readonly category_id: string | null;
  readonly news_id: string | null;
  readonly video_provider: 'youtube';
  readonly video_id: string;
  readonly video_url: string;
  readonly thumbnail_url: string | null;
  readonly is_featured: boolean;
  readonly status: NewsVideoStatus;
  readonly published_at: string | null;
  readonly created_by: string | null;
  readonly created_at: string;
  readonly updated_at: string;
  readonly category?: {
    readonly slug: string;
    readonly name_ta: string;
    readonly name_en: string;
  } | null;
}

export interface ParsedYouTubeUrl {
  readonly videoId: string;
  readonly canonicalUrl: string;
  readonly embedUrl: string;
  readonly thumbnailUrl: string;
}
