import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../core/services/language.service';
import { SeoService } from '../core/services/seo.service';
import { NewsCategory } from './news.models';
import { NewsVideo } from './news-video.models';
import { NewsVideoPlayerComponent } from './news-video-player.component';
import { NewsVideoService } from './news-video.service';

@Component({
  selector: 'app-news-videos',
  imports: [DatePipe, RouterLink, NewsVideoPlayerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="videos-page">
      <nav class="crumb" aria-label="Breadcrumb">
        <a routerLink="/news">{{ ta() ? 'செய்திகள்' : 'News' }}</a>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{{ ta() ? 'காணொளிகள்' : 'Videos' }}</span>
      </nav>
      <header>
        <p class="eyebrow">CHIDAMBARAM TODAY</p>
        <h1>{{ ta() ? 'செய்தி காணொளிகள்' : 'News Videos' }}</h1>
        <p>
          {{
            ta()
              ? 'சிதம்பரம் மற்றும் சுற்றுப்புறங்களின் சமீபத்திய காணொளிகள்.'
              : 'The latest videos from Chidambaram and nearby communities.'
          }}
        </p>
      </header>
      <nav class="categories" aria-label="Video categories">
        <button type="button" [class.active]="!categoryId()" (click)="setCategory('')">
          {{ ta() ? 'அனைத்தும்' : 'All videos' }}
        </button>
        @for (category of categories(); track category.id) {
          <button
            type="button"
            [class.active]="categoryId() === category.id"
            (click)="setCategory(category.id)"
          >
            {{ ta() ? category.name_ta : category.name_en }}
          </button>
        }
      </nav>
      <form class="search" (submit)="$event.preventDefault(); search()">
        <label for="video-search">{{ ta() ? 'காணொளிகளைத் தேடுங்கள்' : 'Search videos' }}</label>
        <input id="video-search" type="search" [value]="term()" (input)="onSearch($event)" />
        <button type="submit">{{ ta() ? 'தேடு' : 'Search' }}</button>
      </form>
      @if (error()) {
        <section class="state error" role="alert">
          <p>{{ ta() ? 'காணொளிகளை ஏற்ற முடியவில்லை.' : 'Unable to load videos right now.' }}</p>
          <button type="button" (click)="load(true)">
            {{ ta() ? 'மீண்டும் முயற்சி' : 'Retry' }}
          </button>
        </section>
      } @else if (loading()) {
        <p class="state" role="status">
          {{ ta() ? 'காணொளிகள் ஏற்றப்படுகின்றன…' : 'Loading videos…' }}
        </p>
      } @else {
        @if (featured(); as lead) {
          @if (lead && !categoryId() && !term()) {
            <section class="featured">
              <div>
                <p class="eyebrow">{{ ta() ? 'சிறப்புக் காணொளி' : 'FEATURED VIDEO' }}</p>
                <h2>
                  <a [routerLink]="['/news/videos', lead.slug]">{{ lead.title }}</a>
                </h2>
                <p>{{ lead.description }}</p>
                <small>{{ lead.published_at | date: 'mediumDate' }}</small>
              </div>
              <app-news-video-player [video]="lead" />
            </section>
          }
        }
        @if (videos().length) {
          <section class="grid" aria-label="Latest videos">
            @for (video of videos(); track video.id) {
              <article class="card">
                <a
                  class="poster"
                  [routerLink]="['/news/videos', video.slug]"
                  [attr.aria-label]="
                    (ta() ? 'காணொளியைப் பார்க்க: ' : 'Watch video: ') + video.title
                  "
                >
                  <img
                    [src]="video.thumbnail_url || fallbackThumbnail(video)"
                    [alt]="''"
                    loading="lazy"
                    (error)="thumbnailFailed($event, video)"
                  />
                  <span aria-hidden="true">▶</span>
                </a>
                <p class="meta">
                  {{ categoryName(video) }} · {{ video.published_at | date: 'mediumDate' }}
                </p>
                <h2>
                  <a [routerLink]="['/news/videos', video.slug]">{{ video.title }}</a>
                </h2>
                @if (video.is_featured) {
                  <span class="featured-tag">{{ ta() ? 'சிறப்பு' : 'Featured' }}</span>
                }
              </article>
            }
          </section>
          @if (hasMore()) {
            <button class="load-more" type="button" [disabled]="loadingMore()" (click)="loadMore()">
              {{
                loadingMore()
                  ? ta()
                    ? 'ஏற்றப்படுகிறது…'
                    : 'Loading…'
                  : ta()
                    ? 'மேலும் காணொளிகள்'
                    : 'Load more videos'
              }}
            </button>
          }
        } @else {
          <p class="state">{{ ta() ? 'காணொளிகள் எதுவும் இல்லை.' : 'No videos found.' }}</p>
        }
      }
    </main>
  `,
  styles: [
    `
      .videos-page {
        width: min(100% - 2rem, 1120px);
        margin: auto;
        padding: 1.5rem 0 4rem;
        color: #102a43;
      }
      .crumb {
        display: flex;
        gap: 0.55rem;
        margin-bottom: 1.2rem;
        font-size: 0.9rem;
      }
      .crumb a,
      .card h2 a,
      .featured h2 a {
        color: #0755a2;
        font-weight: 700;
      }
      header {
        padding: 1rem 0;
      }
      header h1 {
        margin: 0.3rem 0;
        font-size: clamp(2rem, 5vw, 3rem);
      }
      .eyebrow {
        color: #9a6416;
        font-size: 0.75rem;
        font-weight: 850;
        letter-spacing: 0.12em;
      }
      header > p:last-child,
      .featured > div > p:not(.eyebrow) {
        color: #52677a;
        line-height: 1.65;
      }
      .categories {
        display: flex;
        gap: 0.5rem;
        overflow: auto;
        padding: 0.7rem 0;
      }
      .categories button,
      .search button,
      .load-more,
      .state button {
        min-height: 44px;
        padding: 0.6rem 0.9rem;
        border: 1px solid #b8c7d5;
        border-radius: 999px;
        background: white;
        color: #12324c;
        font: inherit;
        font-weight: 700;
        cursor: pointer;
      }
      .categories button.active,
      .search button,
      .load-more,
      .state button {
        background: #087c68;
        border-color: #087c68;
        color: #fff;
      }
      .search {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: 0.5rem;
        max-width: 600px;
        margin: 1rem 0 1.5rem;
      }
      .search label {
        grid-column: 1/-1;
        font-weight: 700;
      }
      .search input {
        min-width: 0;
        padding: 0.7rem;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        font: inherit;
      }
      .featured {
        display: grid;
        grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr);
        gap: 1.2rem;
        align-items: center;
        margin: 1rem 0 2rem;
        padding: clamp(1rem, 3vw, 1.5rem);
        border: 1px solid #dce4ec;
        border-radius: 16px;
        background: #fff;
      }
      .featured h2 {
        font-size: 1.5rem;
        line-height: 1.3;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 1rem;
      }
      .card {
        min-width: 0;
        padding: 0.8rem;
        border: 1px solid #dce4ec;
        border-radius: 14px;
        background: #fff;
      }
      .poster {
        position: relative;
        display: block;
        aspect-ratio: 16/9;
        overflow: hidden;
        border-radius: 9px;
        background: #102a43;
      }
      .poster img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .poster span {
        position: absolute;
        top: 50%;
        left: 50%;
        display: grid;
        width: 52px;
        height: 38px;
        place-items: center;
        border-radius: 12px;
        background: #d9232e;
        color: #fff;
        transform: translate(-50%, -50%);
      }
      .meta {
        margin: 0.7rem 0 0.25rem;
        color: #64748b;
        font-size: 0.8rem;
      }
      .card h2 {
        margin: 0.3rem 0;
        font-size: 1.1rem;
        line-height: 1.4;
      }
      .card h2 a {
        color: #102a43;
        text-decoration: none;
      }
      .featured-tag {
        display: inline-block;
        margin-top: 0.4rem;
        color: #78530d;
        font-size: 0.8rem;
        font-weight: 750;
      }
      .load-more {
        display: block;
        margin: 1.2rem auto;
        border-radius: 8px;
      }
      .load-more:disabled {
        opacity: 0.6;
        cursor: wait;
      }
      .state {
        padding: 2rem;
        color: #52677a;
        text-align: center;
      }
      .error {
        color: #8b1e16;
      }
      button:focus-visible,
      a:focus-visible,
      input:focus-visible {
        outline: 3px solid #147bba;
        outline-offset: 2px;
      }
      @media (max-width: 800px) {
        .grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }
      @media (max-width: 560px) {
        .grid,
        .featured {
          grid-template-columns: 1fr;
        }
        .videos-page {
          width: calc(100% - 1.5rem);
        }
      }
    `,
  ],
})
export class NewsVideosComponent {
  private readonly api = inject(NewsVideoService);
  private readonly seo = inject(SeoService);
  protected readonly language = inject(LanguageService);
  protected readonly ta = computed(() => this.language.language() === 'ta');
  protected readonly categories = signal<NewsCategory[]>([]);
  protected readonly featured = signal<NewsVideo | null>(null);
  protected readonly videos = signal<NewsVideo[]>([]);
  protected readonly categoryId = signal('');
  protected readonly term = signal('');
  protected readonly loading = signal(true);
  protected readonly loadingMore = signal(false);
  protected readonly error = signal(false);
  protected readonly hasMore = signal(false);
  private offset = 0;
  private readonly pageSize = 12;

  constructor() {
    this.seo.update({
      title: 'News Videos | Chidambaram Today',
      description: 'Watch local news, community updates and events from Chidambaram.',
      path: '/news/videos',
      structuredData: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'News Videos | Chidambaram Today',
        url: 'https://cdm360.in/news/videos',
      },
    });
    void this.load();
  }

  protected async load(reset = false): Promise<void> {
    if (!reset && !this.loading()) return;
    this.loading.set(true);
    this.error.set(false);
    this.offset = 0;
    try {
      const [categories, featured, videos] = await Promise.all([
        this.api.categories(),
        this.api.featured(),
        this.api.publicVideos({ limit: this.pageSize }),
      ]);
      this.categories.set(categories);
      this.featured.set(featured);
      this.videos.set(videos);
      this.offset = videos.length;
      this.hasMore.set(videos.length === this.pageSize);
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  protected async loadMore(): Promise<void> {
    if (this.loadingMore()) return;
    this.loadingMore.set(true);
    try {
      const rows = await this.api.publicVideos({
        categoryId: this.categoryId() || undefined,
        search: this.term() || undefined,
        offset: this.offset,
        limit: this.pageSize,
      });
      this.videos.update((current) => [...current, ...rows]);
      this.offset += rows.length;
      this.hasMore.set(rows.length === this.pageSize);
    } catch {
      this.error.set(true);
    } finally {
      this.loadingMore.set(false);
    }
  }

  protected setCategory(id: string): void {
    this.categoryId.set(id);
    void this.search();
  }

  protected onSearch(event: Event): void {
    if (event.target instanceof HTMLInputElement) this.term.set(event.target.value);
  }

  protected async search(): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    this.offset = 0;
    try {
      const rows = await this.api.publicVideos({
        categoryId: this.categoryId() || undefined,
        search: this.term() || undefined,
        limit: this.pageSize,
      });
      this.videos.set(rows);
      this.offset = rows.length;
      this.hasMore.set(rows.length === this.pageSize);
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  protected categoryName(video: NewsVideo): string {
    return this.ta() ? (video.category?.name_ta ?? 'செய்தி') : (video.category?.name_en ?? 'News');
  }

  protected fallbackThumbnail(video: NewsVideo): string {
    return `https://i.ytimg.com/vi/${video.video_id}/hqdefault.jpg`;
  }
  protected thumbnailFailed(event: Event, video: NewsVideo): void {
    const image = event.target;
    if (!(image instanceof HTMLImageElement)) return;
    const fallback = `https://i.ytimg.com/vi/${video.video_id}/mqdefault.jpg`;
    if (image.src !== fallback) image.src = fallback;
  }
}
