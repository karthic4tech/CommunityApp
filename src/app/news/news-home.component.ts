import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../core/services/language.service';
import { SeoService } from '../core/services/seo.service';
import { AnalyticsService } from '../core/services/analytics.service';
import { NewsArticle, NewsCategory } from './news.models';
import { NewsService } from './news.service';

@Component({
  selector: 'app-news-home',
  imports: [DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main class="news-page">
    <header class="masthead">
      <p class="eyebrow">CHIDAMBARAM TODAY</p>
      <h1>சிதம்பரம் இன்று</h1>
      <p class="tagline">Your Town. Your News. <span lang="ta">நம் ஊர். நம் செய்திகள்.</span></p>
      <time>{{ today | date: 'fullDate' }}</time>
    </header>
    <nav class="category-nav" aria-label="News categories">
      <a routerLink="/news" aria-current="page">{{ ta() ? 'முகப்பு' : 'Latest' }}</a
      ><a routerLink="/news/videos">{{ ta() ? 'காணொளிகள்' : 'Videos' }}</a>
      @for (c of categories(); track c.id) {
        <a [routerLink]="['/news/category', c.slug]" (click)="categoryClick(c)">{{
          ta() ? c.name_ta : c.name_en
        }}</a>
      }
    </nav>
    <section class="search" aria-label="News search">
      <label for="news-search">{{ ta() ? 'செய்திகளைத் தேடுங்கள்' : 'Search news' }}</label>
      <div>
        <input
          id="news-search"
          type="search"
          [value]="term()"
          (input)="onSearchInput($event)"
          (keydown.enter)="search()"
        /><button type="button" (click)="search()">{{ ta() ? 'தேடு' : 'Search' }}</button>
      </div>
    </section>
    @if (error()) {
      <section class="state error-state" role="alert">
        <p>
          {{
            ta()
              ? 'செய்திகளை ஏற்ற முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
              : 'Unable to load news. Please try again.'
          }}
        </p>
        <button type="button" (click)="retry()">{{ ta() ? 'மீண்டும் முயற்சி' : 'Retry' }}</button>
      </section>
    } @else if (loading()) {
      <section class="skeletons" aria-label="Loading news" role="status">
        <span class="sr-only">{{ ta() ? 'செய்திகள் ஏற்றப்படுகின்றன…' : 'Loading news…' }}</span>
        <div class="skeleton lead-skeleton"></div>
        <div class="skeleton-grid">
          @for (item of skeletonCards; track item) {
            <div class="skeleton card-skeleton"></div>
          }
        </div>
      </section>
    } @else {
      @if (featured(); as lead) {
        @if (lead.length) {
          <section class="lead" aria-label="Featured story">
            <div>
              <p class="label">
                {{ ta() ? lead[0].category?.name_ta : lead[0].category?.name_en }}
              </p>
              <h2>
                @if (lead[0].content_type === 'external' && lead[0].source_url) {
                  <a
                    [href]="lead[0].source_url"
                    target="_blank"
                    rel="noopener noreferrer"
                    (click)="externalClick(lead[0])"
                    >{{ ta() ? lead[0].title_ta : lead[0].title_en || lead[0].title_ta }}</a
                  >
                } @else {
                  <a [routerLink]="['/news', lead[0].slug]">{{
                    ta() ? lead[0].title_ta : lead[0].title_en || lead[0].title_ta
                  }}</a>
                }
              </h2>
              <p>{{ ta() ? lead[0].summary_ta : lead[0].summary_en || lead[0].summary_ta }}</p>
              <time>{{ lead[0].published_at | date: 'medium' }}</time>
            </div>
          </section>
        }
      }
      <section class="feed" aria-labelledby="latest-title">
        <div class="section-title">
          <p class="eyebrow">LOCAL DESK</p>
          <h2 id="latest-title">{{ ta() ? 'சமீபத்திய செய்திகள்' : 'Latest updates' }}</h2>
        </div>
        @if (results().length) {
          <div class="cards">
            @for (article of results(); track article.id) {
              <article class="card">
                <p class="label">
                  {{ ta() ? article.category?.name_ta : article.category?.name_en }} ·
                  {{ article.published_at | date: 'mediumDate' }}
                  @if (article.content_type === 'external') {
                    <span>· {{ ta() ? 'வெளி மூலம்' : 'External source' }}</span>
                  }
                </p>
                <h3>
                  @if (article.content_type === 'external' && article.source_url) {
                    <a
                      [href]="article.source_url"
                      target="_blank"
                      rel="noopener noreferrer"
                      (click)="externalClick(article)"
                      >{{ ta() ? article.title_ta : article.title_en || article.title_ta }}</a
                    >
                  } @else {
                    <a [routerLink]="['/news', article.slug]">{{
                      ta() ? article.title_ta : article.title_en || article.title_ta
                    }}</a>
                  }
                </h3>
                <p>{{ ta() ? article.summary_ta : article.summary_en || article.summary_ta }}</p>
                @if (article.is_sponsored) {
                  <span class="sponsored">{{
                    ta() ? 'விளம்பர உள்ளடக்கம்' : 'Sponsored content'
                  }}</span>
                }
                @if (article.content_type === 'external' && article.source_url) {
                  <a
                    class="read"
                    [href]="article.source_url"
                    target="_blank"
                    rel="noopener noreferrer"
                    (click)="externalClick(article)"
                    >{{ ta() ? 'அசல் செய்தியைப் படிக்க' : 'Read original article' }} ↗</a
                  >
                } @else {
                  <a class="read" [routerLink]="['/news', article.slug]"
                    >{{ ta() ? 'மேலும் படிக்க' : 'Read story' }} →</a
                  >
                }
              </article>
            }
          </div>
          <button class="load-more" type="button" [disabled]="loadingMore()" (click)="loadMore()">
            {{
              loadingMore()
                ? ta()
                  ? 'ஏற்றப்படுகிறது…'
                  : 'Loading…'
                : ta()
                  ? 'மேலும் செய்திகள்'
                  : 'Load more'
            }}
          </button>
        } @else {
          <p class="state">
            {{ ta() ? 'இன்னும் செய்திகள் வெளியிடப்படவில்லை.' : 'No news published yet.' }}
          </p>
        }
      </section>
    }
    <aside class="related">
      <h2>{{ ta() ? 'உள்ளூர் தகவல்கள்' : 'Explore CDM 360' }}</h2>
      <a routerLink="/services">{{ ta() ? 'உள்ளூர் வணிகங்கள்' : 'Local businesses' }}</a
      ><a routerLink="/jobs">{{ ta() ? 'வேலைவாய்ப்புகள்' : 'Jobs' }}</a
      ><a routerLink="/tourism">{{ ta() ? 'சுற்றுலா வழிகாட்டி' : 'Tourism guide' }}</a>
    </aside>
  </main>`,
  styles: [
    `
      .news-page {
        width: min(100% - 2rem, 1120px);
        margin: auto;
        padding: 1.25rem 0 4rem;
        color: #102a43;
      }
      .masthead {
        text-align: center;
        padding: 2rem 1rem 1.5rem;
        border-bottom: 3px double #173b59;
      }
      .eyebrow {
        margin: 0;
        color: #a46a17;
        font-size: 0.7rem;
        font-weight: 850;
        letter-spacing: 0.16em;
      }
      .masthead h1 {
        margin: 0.35rem 0;
        font-size: clamp(2rem, 6vw, 3.6rem);
        font-weight: 850;
        letter-spacing: -0.04em;
      }
      .tagline {
        display: flex;
        justify-content: center;
        flex-wrap: wrap;
        gap: 0.5rem;
        color: #56697a;
      }
      .masthead time {
        color: #64748b;
        font-size: 0.85rem;
      }
      .category-nav {
        display: flex;
        gap: 0.35rem;
        overflow: auto;
        padding: 0.8rem 0;
        border-bottom: 1px solid #e2e8f0;
        scrollbar-width: thin;
      }
      .category-nav a {
        flex: none;
        padding: 0.55rem 0.8rem;
        border-radius: 999px;
        color: #173b59;
        text-decoration: none;
        font-size: 0.82rem;
        font-weight: 700;
      }
      .category-nav a:hover,
      .category-nav a[aria-current='page'] {
        background: #eaf1f7;
      }
      .search {
        display: grid;
        grid-template-columns: 1fr;
        gap: 0.5rem;
        max-width: 580px;
        margin: 1rem auto;
      }
      .search label {
        font-size: 0.82rem;
        font-weight: 750;
      }
      .search > div {
        display: flex;
        gap: 0.5rem;
      }
      .search input {
        min-width: 0;
        flex: 1;
        padding: 0.7rem;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
      }
      .search button,
      .load-more,
      .error-state button {
        padding: 0.7rem 1rem;
        border: 0;
        border-radius: 8px;
        background: #173b59;
        color: white;
        font-weight: 750;
      }
      .lead {
        display: grid;
        align-items: end;
        min-height: 300px;
        margin: 1rem 0 2rem;
        padding: clamp(1.2rem, 4vw, 2.5rem);
        border-radius: 18px;
        background:
          linear-gradient(90deg, #102a43e8, #102a4366), linear-gradient(135deg, #d7c7a5, #69849a);
        color: white;
      }
      .lead h2 {
        max-width: 760px;
        margin: 0.35rem 0;
        font-size: clamp(1.65rem, 4vw, 2.8rem);
        line-height: 1.2;
      }
      .lead h2 a {
        color: inherit;
        text-decoration: none;
      }
      .lead p {
        max-width: 720px;
        line-height: 1.65;
      }
      .lead time {
        font-size: 0.8rem;
        color: #eef4f8;
      }
      .label {
        color: #a46a17;
        font-size: 0.75rem;
        font-weight: 800;
      }
      .lead .label {
        color: #ffe0a6;
      }
      .section-title {
        margin-bottom: 0.8rem;
      }
      .section-title h2,
      .related h2 {
        margin: 0.2rem 0;
        font-size: 1.5rem;
      }
      .cards,
      .skeleton-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 1rem;
      }
      .card {
        display: flex;
        flex-direction: column;
        min-width: 0;
        padding: 1rem;
        border: 1px solid #e0e7ef;
        border-radius: 14px;
        background: white;
        box-shadow: 0 5px 18px #173b590a;
      }
      .card h3 {
        margin: 0.2rem 0 0.5rem;
        font-size: 1.15rem;
        line-height: 1.4;
      }
      .card h3 a {
        color: #102a43;
        text-decoration: none;
      }
      .card p:not(.label) {
        color: #536779;
        line-height: 1.65;
      }
      .read {
        margin-top: auto;
        padding-top: 0.5rem;
        color: #0755a2;
        font-weight: 750;
        text-decoration: none;
      }
      .sponsored {
        align-self: start;
        padding: 0.25rem 0.5rem;
        border-radius: 5px;
        background: #fff4d6;
        color: #755313;
        font-size: 0.73rem;
      }
      .load-more {
        display: block;
        margin: 1.25rem auto 0;
      }
      .state {
        padding: 2rem;
        text-align: center;
        color: #52677a;
      }
      .error-state button {
        min-height: 44px;
      }
      .skeletons {
        padding: 1rem 0;
      }
      .skeleton {
        border-radius: 12px;
        background: linear-gradient(90deg, #eef2f6 25%, #f8fafc 38%, #eef2f6 65%);
        background-size: 400% 100%;
        animation: shimmer 1.3s ease infinite;
      }
      .lead-skeleton {
        height: 300px;
        margin-bottom: 1rem;
      }
      .card-skeleton {
        height: 190px;
      }
      .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
      }
      @keyframes shimmer {
        to {
          background-position: -100% 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .skeleton {
          animation: none;
        }
      }
      .related {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.8rem;
        margin-top: 2.5rem;
        padding: 1rem;
        border-top: 1px solid #e2e8f0;
      }
      .related h2 {
        flex-basis: 100%;
        font-size: 1.1rem;
      }
      .related a {
        color: #0755a2;
        font-weight: 700;
      }
      @media (max-width: 760px) {
        .cards,
        .skeleton-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }
      @media (max-width: 540px) {
        .news-page {
          width: calc(100% - 1.5rem);
        }
        .masthead {
          padding: 1.4rem 0.5rem;
        }
        .cards,
        .skeleton-grid {
          grid-template-columns: minmax(0, 1fr);
        }
        .lead,
        .lead-skeleton {
          min-height: 240px;
        }
        .category-nav {
          margin-inline: -0.4rem;
          padding-inline: 0.4rem;
        }
      }
    `,
  ],
})
export class NewsHomeComponent {
  private readonly api = inject(NewsService);
  private readonly seo = inject(SeoService);
  private readonly analytics = inject(AnalyticsService);
  protected readonly i18n = inject(LanguageService);
  protected readonly ta = () => this.i18n.language() === 'ta';
  protected readonly today = new Date();
  protected readonly categories = signal<NewsCategory[]>([]);
  protected readonly results = signal<NewsArticle[]>([]);
  protected readonly featured = signal<NewsArticle[]>([]);
  protected readonly term = signal('');
  protected readonly loading = signal(true);
  protected readonly loadingMore = signal(false);
  protected readonly error = signal(false);
  protected readonly skeletonCards = [1, 2, 3];
  private offset = 0;
  constructor() {
    this.seo.update({
      title: 'Chidambaram Today — சிதம்பரம் இன்று | Local News',
      description:
        'Trusted Tamil-first local news, public notices and community updates from Chidambaram.',
      path: '/news',
      structuredData: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Chidambaram Today — சிதம்பரம் இன்று',
        url: 'https://cdm360.in/news',
      },
    });
    void this.load();
  }
  protected retry(): void {
    void this.load();
  }
  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    this.categories.set([]);
    this.featured.set([]);
    this.results.set([]);
    this.offset = 0;
    try {
      const [categories, featured, latest] = await Promise.all([
        this.api.categories(),
        this.api.latest({ featuredOnly: true, limit: 1 }),
        this.api.latest({ limit: 12 }),
      ]);
      this.categories.set(categories);
      this.featured.set(featured);
      this.results.set(latest);
      this.offset = latest.length;
    } catch (error) {
      this.error.set(true);
      this.logFailure('initial-feed', error);
    } finally {
      this.loading.set(false);
    }
  }
  protected async loadMore(): Promise<void> {
    this.loadingMore.set(true);
    try {
      const rows = await this.api.latest({ offset: this.offset, limit: 12 });
      this.results.update((current) => [...current, ...rows]);
      this.offset += rows.length;
    } catch (error) {
      this.logFailure('load-more', error);
    } finally {
      this.loadingMore.set(false);
    }
  }
  protected onSearchInput(event: Event): void {
    if (event.target instanceof HTMLInputElement) this.term.set(event.target.value);
  }
  protected categoryClick(category: NewsCategory): void {
    this.analytics.track('news_category_select', {
      page_section: category.slug,
      content_language: this.i18n.language(),
    });
  }
  protected externalClick(article: NewsArticle): void {
    this.analytics.track('news_external_link_click', {
      page_section: article.slug,
      content_language: this.i18n.language(),
    });
  }
  protected async search(): Promise<void> {
    const term = this.term().trim();
    this.analytics.track('news_search', {
      page_section: 'news',
      content_language: this.i18n.language(),
    });
    try {
      if (term.length < 2) {
        this.results.set(await this.api.latest({ limit: 12 }));
        return;
      }
      const rows = await this.api.search(term);
      this.results.set(rows);
    } catch (error) {
      this.error.set(true);
      this.logFailure('search', error);
    }
  }
  private logFailure(operation: string, error: unknown): void {
    const value = error as { code?: unknown; status?: unknown; name?: unknown; message?: unknown };
    console.error('[Chidambaram Today] News request failed', {
      operation,
      code: typeof value?.code === 'string' ? value.code : undefined,
      httpStatus: typeof value?.status === 'number' ? value.status : undefined,
      errorName: typeof value?.name === 'string' ? value.name : undefined,
      message: typeof value?.message === 'string' ? value.message : undefined,
    });
  }
}
