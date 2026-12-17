import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../core/services/supabase.service';
import { NewsArticle, NewsCategory } from './news.models';
import { PUBLIC_BUCKET } from '../core/models/media.models';

const FEED_FIELDS =
  'id,slug,title_ta,title_en,summary_ta,summary_en,category_id,featured_image_path,status,published_at,updated_at,created_at,source_name,source_url,is_featured,is_sponsored,correction_notice,seo_title,seo_description,content_type,source_published_at,public_byline,is_breaking,tags,category:news_categories(id,slug,name_ta,name_en,description_ta,description_en,sort_order)';
const DETAIL_FIELDS = `${FEED_FIELDS},body_ta,body_en`;

@Injectable({ providedIn: 'root' })
export class NewsService {
  private readonly db = inject(SupabaseService);

  photoUrl(storagePath: string): string {
    return this.db.client.storage.from(PUBLIC_BUCKET).getPublicUrl(storagePath).data.publicUrl;
  }

  async categories(): Promise<NewsCategory[]> {
    const { data, error } = await this.db.client
      .from('news_categories')
      .select('id,slug,name_ta,name_en,description_ta,description_en,sort_order')
      .eq('is_active', true)
      .order('sort_order')
      .order('name_en');
    if (error) throw error;
    return (data ?? []) as NewsCategory[];
  }

  async latest(
    options: { categoryId?: string; limit?: number; offset?: number; featuredOnly?: boolean } = {},
  ): Promise<NewsArticle[]> {
    const limit = Math.max(1, Math.min(50, Math.floor(options.limit ?? 12)));
    const offset = Math.max(0, Math.floor(options.offset ?? 0));
    let query = this.db.client
      .from('news_articles')
      .select(FEED_FIELDS)
      .eq('status', 'published')
      .lte('published_at', new Date().toISOString())
      .eq('category.is_active', true)
      .order('published_at', { ascending: false })
      .range(offset, offset + limit - 1);
    if (options.categoryId) query = query.eq('category_id', options.categoryId);
    if (options.featuredOnly) query = query.eq('is_featured', true);
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as unknown as NewsArticle[];
  }

  async category(slug: string): Promise<NewsCategory | null> {
    const { data, error } = await this.db.client
      .from('news_categories')
      .select('id,slug,name_ta,name_en,description_ta,description_en,sort_order')
      .eq('slug', slug)
      .eq('is_active', true)
      .maybeSingle();
    if (error) throw error;
    return data as NewsCategory | null;
  }

  async article(slug: string): Promise<NewsArticle | null> {
    const shareSlugMatch =
      /-([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.exec(slug);
    let query = this.db.client
      .from('news_articles')
      .select(DETAIL_FIELDS)
      .eq('status', 'published')
      .lte('published_at', new Date().toISOString())
      .neq('content_type', 'external')
      .eq('category.is_active', true);
    query = shareSlugMatch ? query.eq('id', shareSlugMatch[1]) : query.eq('slug', slug);
    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const { data: photos, error: photosError } = await this.db.client
      .from('news_media')
      .select('storage_path,external_url,alt_text,caption,credit,sort_order')
      .eq('article_id', data.id)
      .eq('media_type', 'image')
      .order('sort_order')
      .order('created_at');
    if (photosError) throw photosError;
    return { ...(data as unknown as NewsArticle), photos: photos ?? [] };
  }

  async search(term: string, limit = 20): Promise<NewsArticle[]> {
    limit = Math.max(1, Math.min(50, Math.floor(limit)));
    const value = term
      .trim()
      .replace(/[%,()]/g, ' ')
      .replace(/\s+/g, ' ')
      .slice(0, 80);
    if (value.length < 2) return [];
    // Separate indexed/limited headline searches; this avoids building raw PostgREST OR expressions.
    const [ta, en] = await Promise.all([
      this.db.client
        .from('news_articles')
        .select(FEED_FIELDS)
        .eq('status', 'published')
        .lte('published_at', new Date().toISOString())
        .eq('category.is_active', true)
        .ilike('title_ta', `%${value}%`)
        .order('published_at', { ascending: false })
        .limit(limit),
      this.db.client
        .from('news_articles')
        .select(FEED_FIELDS)
        .eq('status', 'published')
        .lte('published_at', new Date().toISOString())
        .eq('category.is_active', true)
        .ilike('title_en', `%${value}%`)
        .order('published_at', { ascending: false })
        .limit(limit),
    ]);
    if (ta.error) throw ta.error;
    if (en.error) throw en.error;
    const unique = new Map<string, NewsArticle>();
    for (const item of [...(ta.data ?? []), ...(en.data ?? [])] as unknown as NewsArticle[])
      unique.set(item.id, item);
    return [...unique.values()]
      .sort((a, b) => Date.parse(b.published_at ?? '') - Date.parse(a.published_at ?? ''))
      .slice(0, limit);
  }
}
