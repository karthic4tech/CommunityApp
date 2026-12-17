import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../core/services/supabase.service';
import { NewsCategory } from './news.models';
import { NewsVideo, NewsVideoStatus } from './news-video.models';
import { newsVideoSlug, parseYouTubeUrl } from './news-video.utils';

const VIDEO_SELECT =
  'id,title,slug,description,category_id,news_id,video_provider,video_id,video_url,thumbnail_url,is_featured,status,published_at,created_by,created_at,updated_at,category:news_categories(slug,name_ta,name_en)';
const PAGE_SIZE = 12;

@Injectable({ providedIn: 'root' })
export class NewsVideoService {
  private readonly db = inject(SupabaseService);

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

  async publicVideos(
    options: {
      categoryId?: string;
      search?: string;
      offset?: number;
      limit?: number;
    } = {},
  ): Promise<NewsVideo[]> {
    const limit = Math.max(1, Math.min(PAGE_SIZE, Math.floor(options.limit ?? PAGE_SIZE)));
    const offset = Math.max(0, Math.floor(options.offset ?? 0));
    let query = this.db.client
      .from('news_videos')
      .select(VIDEO_SELECT)
      .eq('status', 'published')
      .lte('published_at', new Date().toISOString())
      .order('is_featured', { ascending: false })
      .order('published_at', { ascending: false })
      .range(offset, offset + limit - 1);
    if (options.categoryId) query = query.eq('category_id', options.categoryId);
    const search = options.search
      ?.trim()
      .replace(/[%,()]/g, ' ')
      .slice(0, 80);
    if (search) query = query.ilike('title', `%${search}%`);
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as unknown as NewsVideo[];
  }

  async featured(): Promise<NewsVideo | null> {
    const { data, error } = await this.db.client
      .from('news_videos')
      .select(VIDEO_SELECT)
      .eq('status', 'published')
      .eq('is_featured', true)
      .lte('published_at', new Date().toISOString())
      .order('published_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data as unknown as NewsVideo | null;
  }

  async videoBySlug(slug: string): Promise<NewsVideo | null> {
    const { data, error } = await this.db.client
      .from('news_videos')
      .select(VIDEO_SELECT)
      .eq('slug', slug)
      .eq('status', 'published')
      .lte('published_at', new Date().toISOString())
      .maybeSingle();
    if (error) throw error;
    return data as unknown as NewsVideo | null;
  }

  async adminVideos(
    options: {
      status?: NewsVideoStatus | 'all';
      search?: string;
      offset?: number;
      limit?: number;
    } = {},
  ): Promise<{ rows: NewsVideo[]; count: number }> {
    const limit = Math.max(1, Math.min(50, Math.floor(options.limit ?? PAGE_SIZE)));
    const offset = Math.max(0, Math.floor(options.offset ?? 0));
    let query = this.db.client
      .from('news_videos')
      .select(VIDEO_SELECT, { count: 'exact' })
      .order('updated_at', { ascending: false })
      .range(offset, offset + limit - 1);
    if (options.status && options.status !== 'all') query = query.eq('status', options.status);
    const search = options.search
      ?.trim()
      .replace(/[%,()]/g, ' ')
      .slice(0, 80);
    if (search) query = query.ilike('title', `%${search}%`);
    const { data, error, count } = await query;
    if (error) throw error;
    return { rows: (data ?? []) as unknown as NewsVideo[], count: count ?? 0 };
  }

  async save(input: {
    id?: string;
    title: string;
    url: string;
    description: string;
    categoryId: string | null;
    thumbnailUrl: string | null;
    isFeatured: boolean;
    status: NewsVideoStatus;
    publishedAt: string | null;
    newsId?: string | null;
  }): Promise<string> {
    const parsed = parseYouTubeUrl(input.url);
    if (!parsed)
      throw new Error('Enter a supported YouTube watch, Shorts, live, embed, or short URL.');
    const title = input.title.trim();
    if (title.length < 3 || title.length > 240)
      throw new Error('Video title must be between 3 and 240 characters.');
    if (input.thumbnailUrl && !this.safeThumbnail(input.thumbnailUrl))
      throw new Error('Thumbnail override must use a secure YouTube thumbnail URL.');
    if (input.status === 'published' && !input.publishedAt)
      throw new Error('Choose a publication date and time.');

    const id = input.id ?? crypto.randomUUID();
    const record = {
      title,
      slug: input.id ? undefined : newsVideoSlug(title, id),
      description: input.description.trim() || null,
      category_id: input.categoryId || null,
      news_id: input.newsId || null,
      video_provider: 'youtube',
      video_id: parsed.videoId,
      video_url: parsed.canonicalUrl,
      thumbnail_url: input.thumbnailUrl?.trim() || parsed.thumbnailUrl,
      is_featured: input.isFeatured,
      status: input.status,
      published_at: input.status === 'published' ? input.publishedAt : null,
    };
    if (input.id) {
      const { data, error } = await this.db.client
        .from('news_videos')
        .update(record)
        .eq('id', input.id)
        .select('id')
        .maybeSingle();
      if (error) {
        if (error.code === '23505') throw new Error('This YouTube video is already registered.');
        throw error;
      }
      if (!data) throw new Error('Video not found or you do not have permission to edit it.');
      return data.id;
    }
    const user = (await this.db.client.auth.getUser()).data.user;
    const { data, error } = await this.db.client
      .from('news_videos')
      .insert({ id, ...record, created_by: user?.id ?? null })
      .select('id')
      .single();
    if (error) {
      if (error.code === '23505') throw new Error('This YouTube video is already registered.');
      throw error;
    }
    return data.id;
  }

  async videoForAdmin(id: string): Promise<NewsVideo | null> {
    const { data, error } = await this.db.client
      .from('news_videos')
      .select(VIDEO_SELECT)
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return data as unknown as NewsVideo | null;
  }

  async setStatus(id: string, status: NewsVideoStatus, publishedAt?: string | null): Promise<void> {
    const update = {
      status,
      published_at: status === 'published' ? (publishedAt ?? new Date().toISOString()) : null,
    };
    const { data, error } = await this.db.client
      .from('news_videos')
      .update(update)
      .eq('id', id)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('Video not found or you do not have permission to update it.');
  }

  private safeThumbnail(value: string): boolean {
    try {
      const url = new URL(value);
      return (
        url.protocol === 'https:' &&
        !url.username &&
        !url.password &&
        ['i.ytimg.com', 'img.youtube.com'].includes(url.hostname.toLowerCase())
      );
    } catch {
      return false;
    }
  }
}
