import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LanguageService } from '../core/services/language.service';
import { SeoService } from '../core/services/seo.service';
import { NewsVideo } from './news-video.models';
import { NewsVideoPlayerComponent } from './news-video-player.component';
import { NewsVideoService } from './news-video.service';

@Component({
  selector: 'app-news-video-detail',
  imports: [DatePipe, RouterLink, NewsVideoPlayerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (video(); as item) {
      <main class="detail">
        <nav aria-label="Breadcrumb">
          <a routerLink="/news">{{ ta() ? 'செய்திகள்' : 'News' }}</a> ›
          <a routerLink="/news/videos">{{ ta() ? 'காணொளிகள்' : 'Videos' }}</a>
        </nav>
        <article>
          <p class="category">{{ ta() ? item.category?.name_ta : item.category?.name_en }}</p>
          <h1>{{ item.title }}</h1>
          <p class="description">{{ item.description }}</p>
          <p class="date">{{ item.published_at | date: 'medium' }}</p>
          <app-news-video-player [video]="item" />
          <div class="actions">
            <button type="button" (click)="share(item)">
              {{ ta() ? 'WhatsApp-ல் பகிர்' : 'Share on WhatsApp' }}
            </button>
          </div>
        </article>
      </main>
    } @else if (loading()) {
      <main class="detail">
        <p role="status">{{ ta() ? 'காணொளி ஏற்றப்படுகிறது…' : 'Loading video…' }}</p>
      </main>
    } @else {
      <main class="detail">
        <h1>{{ ta() ? 'காணொளி கிடைக்கவில்லை' : 'Video unavailable' }}</h1>
        <a routerLink="/news/videos">{{ ta() ? 'காணொளிகளுக்குத் திரும்பு' : 'Back to videos' }}</a>
      </main>
    }
  `,
  styles: [
    `
      .detail {
        width: min(100% - 2rem, 1000px);
        margin: auto;
        padding: 1.5rem 0 4rem;
        color: #102a43;
      }
      nav {
        margin-bottom: 1.3rem;
        color: #52677a;
      }
      nav a,
      .actions a {
        color: #0755a2;
        font-weight: 700;
      }
      article {
        max-width: 900px;
        margin: auto;
      }
      h1 {
        margin: 0.35rem 0 0.75rem;
        font-size: clamp(2rem, 5vw, 3.5rem);
        line-height: 1.2;
      }
      .category {
        color: #9a6416;
        font-weight: 800;
      }
      .description {
        color: #52677a;
        font-size: 1.1rem;
        line-height: 1.7;
        white-space: pre-wrap;
      }
      .date {
        color: #64748b;
        font-size: 0.9rem;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.8rem;
        margin-top: 1rem;
        align-items: center;
      }
      .actions button {
        min-height: 44px;
        padding: 0.65rem 0.9rem;
        border: 0;
        border-radius: 8px;
        background: #087c68;
        color: #fff;
        font: inherit;
        font-weight: 700;
      }
      button:focus-visible,
      a:focus-visible {
        outline: 3px solid #147bba;
        outline-offset: 2px;
      }
    `,
  ],
})
export class NewsVideoDetailComponent {
  private readonly api = inject(NewsVideoService);
  private readonly seo = inject(SeoService);
  private readonly route = inject(ActivatedRoute);
  private readonly language = inject(LanguageService);
  protected readonly ta = () => this.language.language() === 'ta';
  protected readonly video = signal<NewsVideo | null>(null);
  protected readonly loading = signal(true);

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe((params) => {
      void this.load(params.get('slug') ?? '');
    });
  }

  protected share(item: NewsVideo): void {
    const url = `https://cdm360.in/news/videos/${encodeURIComponent(item.slug)}`;
    const shareUrl = `https://wa.me/?text=${encodeURIComponent(`${item.title} ${url}`)}`;
    globalThis.open?.(shareUrl, '_blank', 'noopener,noreferrer');
  }

  private async load(slug: string): Promise<void> {
    this.loading.set(true);
    this.video.set(null);
    try {
      const item = await this.api.videoBySlug(slug);
      this.video.set(item);
      if (!item) {
        this.seo.setNoIndex(`/news/videos/${slug}`);
        return;
      }
      const path = `/news/videos/${item.slug}`;
      const description =
        item.description?.trim().slice(0, 300) || `Watch ${item.title} from Chidambaram Today.`;
      const thumbnail =
        item.thumbnail_url || `https://i.ytimg.com/vi/${item.video_id}/hqdefault.jpg`;
      this.seo.update({
        title: `${item.title} | Chidambaram Today Videos`,
        description,
        path,
        image: thumbnail,
        openGraphType: 'article',
        language: this.ta() ? 'ta' : 'en',
        structuredData: {
          '@context': 'https://schema.org',
          '@type': 'VideoObject',
          name: item.title,
          description,
          thumbnailUrl: [thumbnail],
          uploadDate: item.published_at,
          embedUrl: `https://www.youtube-nocookie.com/embed/${item.video_id}`,
          contentUrl: item.video_url,
          publisher: { '@type': 'Organization', name: 'CDM 360', url: 'https://cdm360.in/' },
        },
      });
    } catch {
      this.video.set(null);
      this.seo.setNoIndex(`/news/videos/${slug}`);
    } finally {
      this.loading.set(false);
    }
  }
}
