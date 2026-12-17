import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AnalyticsService } from '../core/services/analytics.service';
import { LanguageService } from '../core/services/language.service';
import { SeoService } from '../core/services/seo.service';
import { NewsArticle } from './news.models';
import { NewsService } from './news.service';

@Component({
  selector: 'app-news-article',
  imports: [DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (article(); as a) {
      <main class="article-page">
        <nav class="crumb" aria-label="Breadcrumb">
          <a routerLink="/news">{{ ta() ? 'செய்திகள்' : 'News' }}</a
          ><span aria-hidden="true">›</span
          ><a [routerLink]="['/news/category', a.category?.slug]">{{
            ta() ? a.category?.name_ta : a.category?.name_en
          }}</a>
        </nav>
        <article>
          <header>
            <p class="kicker">{{ ta() ? a.category?.name_ta : a.category?.name_en }}</p>
            <h1>{{ ta() ? a.title_ta : a.title_en || a.title_ta }}</h1>
            @if (a.title_en && ta()) {
              <p class="english-title" lang="en">{{ a.title_en }}</p>
            }
            <p class="summary">{{ ta() ? a.summary_ta : a.summary_en || a.summary_ta }}</p>
            <div class="byline">
              <span>{{
                a.public_byline ||
                  (ta() ? 'சிதம்பரம் இன்று ஆசிரியர் குழு' : 'Chidambaram Today Editorial Desk')
              }}</span
              ><time [attr.datetime]="a.published_at">{{ a.published_at | date: 'medium' }}</time
              ><span
                >{{ readingMinutes(ta() ? a.body_ta || '' : a.body_en || a.body_ta || '') }}
                {{ ta() ? 'நிமிட வாசிப்பு' : 'min read' }}</span
              >
              @if (a.updated_at !== a.created_at) {
                <span
                  >{{ ta() ? 'புதுப்பிக்கப்பட்டது' : 'Updated' }}
                  {{ a.updated_at | date: 'mediumDate' }}</span
                >
              }
            </div>
          </header>
          @if (a.correction_notice) {
            <aside class="correction" role="note">
              <strong>{{ ta() ? 'திருத்தக் குறிப்பு' : 'Correction notice' }}</strong>
              <p>{{ a.correction_notice }}</p>
            </aside>
          }
          @if (a.is_sponsored) {
            <p class="sponsored">{{ ta() ? 'விளம்பர உள்ளடக்கம்' : 'Sponsored content' }}</p>
          }
          @if (a.photos?.length) {
            <section
              class="photo-gallery"
              [attr.aria-label]="ta() ? 'செய்தி படங்கள்' : 'Story photos'"
            >
              @for (photo of a.photos; track photo.storage_path) {
                @if (photo.storage_path) {
                  <figure>
                    <img
                      [src]="photoUrl(photo.storage_path)"
                      [alt]="photo.alt_text"
                      loading="lazy"
                    />
                    @if (photo.caption || photo.credit) {
                      <figcaption>
                        {{ photo.caption }}
                        @if (photo.credit) {
                          <span>{{ photo.credit }}</span>
                        }
                      </figcaption>
                    }
                  </figure>
                }
              }
            </section>
          }
          <section class="story" [attr.lang]="ta() ? 'ta' : 'en'">
            @for (
              paragraph of paragraphs(ta() ? a.body_ta || '' : a.body_en || a.body_ta || '');
              track $index
            ) {
              <p>{{ paragraph }}</p>
            }
          </section>
          <div class="source">
            <strong>{{ ta() ? 'ஆதாரம்' : 'Source' }}:</strong>
            @if (a.source_url) {
              <a [href]="a.source_url" target="_blank" rel="noopener noreferrer">{{
                a.source_name
              }}</a>
            } @else {
              <span>{{ a.source_name }}</span>
            }
          </div>
          <div class="share">
            <button type="button" (click)="share(a, 'whatsapp')">
              <i class="bi bi-whatsapp" aria-hidden="true"></i>
              {{ ta() ? 'WhatsApp-ல் பகிர்' : 'Share on WhatsApp' }}</button
            ><button type="button" (click)="share(a, 'native')">
              {{ ta() ? 'பகிர் / இணைப்பை நகலெடு' : 'Share / copy link' }}
            </button>
          </div>
          @if (related().length) {
            <section class="related">
              <h2>{{ ta() ? 'தொடர்புடைய செய்திகள்' : 'Related stories' }}</h2>
              @for (item of related(); track item.id) {
                <a [routerLink]="['/news', item.slug]" (click)="relatedClick(item)">{{
                  ta() ? item.title_ta : item.title_en || item.title_ta
                }}</a>
              }
            </section>
          }
        </article>
      </main>
    } @else if (loading()) {
      <main class="article-page">
        <p role="status">{{ ta() ? 'செய்தி ஏற்றப்படுகிறது…' : 'Loading story…' }}</p>
      </main>
    } @else if (failed()) {
      <main class="article-page">
        <h1>{{ ta() ? 'செய்தியை ஏற்ற முடியவில்லை' : 'Story temporarily unavailable' }}</h1>
        <p>
          {{ ta() ? 'சிறிது நேரம் கழித்து மீண்டும் முயற்சிக்கவும்.' : 'Please try again shortly.' }}
        </p>
        <a routerLink="/news">{{ ta() ? 'செய்திகளுக்குத் திரும்பு' : 'Back to news' }}</a>
      </main>
    } @else {
      <main class="article-page">
        <h1>{{ ta() ? 'செய்தி கிடைக்கவில்லை' : 'Story not found' }}</h1>
        <p>
          {{
            ta() ? 'இந்த செய்தி தற்போது பொதுவில் கிடைக்கவில்லை.' : 'This story is not available.'
          }}
        </p>
        <a routerLink="/news">{{ ta() ? 'செய்திகளுக்குத் திரும்பு' : 'Back to news' }}</a>
      </main>
    }`,
  styles: [
    `
      .article-page {
        width: min(100% - 2rem, 920px);
        margin: auto;
        padding: 1.5rem 0 4rem;
        color: #172f45;
      }
      .crumb {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-bottom: 1.5rem;
        font-size: 0.83rem;
      }
      .crumb a,
      .source a {
        color: #0755a2;
        font-weight: 700;
      }
      .article-page article > header {
        padding-bottom: 1.35rem;
        border-bottom: 1px solid #dbe3ea;
      }
      .kicker {
        color: #9a6416;
        font-weight: 800;
        font-size: 0.78rem;
      }
      .article-page h1 {
        max-width: 850px;
        margin: 0.4rem 0;
        font-size: clamp(2rem, 5vw, 3.5rem);
        line-height: 1.2;
        letter-spacing: -0.035em;
      }
      .english-title {
        color: #627486;
        font-size: 1.05rem;
      }
      .summary {
        font-size: 1.15rem;
        line-height: 1.7;
        color: #52677a;
      }
      .byline {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem 1rem;
        color: #607387;
        font-size: 0.8rem;
      }
      .story {
        max-width: 700px;
        margin: 2rem auto;
        font-size: 1.12rem;
        line-height: 2;
      }
      .story p {
        margin: 0 0 1.25em;
        white-space: pre-wrap;
      }
      .story[lang='ta'] {
        font-size: 1.16rem;
        line-height: 2.05;
      }
      .photo-gallery {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
        gap: 1rem;
        margin: 2rem auto;
        max-width: 900px;
      }
      .photo-gallery figure {
        margin: 0;
      }
      .photo-gallery img {
        display: block;
        width: 100%;
        height: auto;
        max-height: 620px;
        object-fit: contain;
        border-radius: 10px;
        background: #f1f5f9;
      }
      .photo-gallery figcaption {
        display: grid;
        gap: 0.2rem;
        padding: 0.5rem 0.1rem;
        color: #52677a;
        font-size: 0.85rem;
      }
      .source {
        padding: 0.8rem 0;
        border-top: 1px solid #e2e8f0;
        font-size: 0.87rem;
      }
      .correction {
        margin: 1.2rem 0;
        padding: 1rem;
        border-left: 4px solid #b7791f;
        background: #fff7df;
      }
      .correction p {
        margin: 0.3rem 0;
      }
      .sponsored {
        font-size: 0.8rem;
        font-weight: 750;
        color: #79590e;
      }
      .share {
        display: flex;
        flex-wrap: wrap;
        gap: 0.6rem;
      }
      .share button {
        min-height: 44px;
        padding: 0.65rem 0.9rem;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        background: #fff;
        color: #173b59;
        font-weight: 700;
      }
      .share button:first-child {
        background: #117d63;
        color: #fff;
        border-color: #117d63;
      }
      .related {
        display: grid;
        gap: 0.55rem;
        margin-top: 2.5rem;
        padding-top: 1.2rem;
        border-top: 1px solid #dbe3ea;
      }
      .related h2 {
        font-size: 1.25rem;
      }
      .related a {
        color: #0755a2;
        font-weight: 700;
        line-height: 1.5;
      }
    `,
  ],
})
export class NewsArticleComponent {
  private readonly api = inject(NewsService);
  private readonly route = inject(ActivatedRoute);
  private readonly seo = inject(SeoService);
  private readonly analytics = inject(AnalyticsService);
  private readonly language = inject(LanguageService);
  protected readonly ta = () => this.language.language() === 'ta';
  protected readonly article = signal<NewsArticle | null>(null);
  protected readonly related = signal<NewsArticle[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  private loadGeneration = 0;
  constructor() {
    this.route.paramMap
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((params) => void this.load(params.get('slug') ?? ''));
  }
  protected photoUrl(storagePath: string): string {
    return this.api.photoUrl(storagePath);
  }
  protected paragraphs(body: string): string[] {
    return body
      .split(/\n\s*\n/)
      .map((part) => part.trim())
      .filter(Boolean);
  }
  protected readingMinutes(body: string): number {
    return Math.max(1, Math.ceil(body.trim().split(/\s+/).filter(Boolean).length / 180));
  }
  private async load(slug: string): Promise<void> {
    const generation = ++this.loadGeneration;
    this.loading.set(true);
    this.failed.set(false);
    this.article.set(null);
    this.related.set([]);
    try {
      const row = await this.api.article(slug);
      if (generation !== this.loadGeneration) return;
      this.article.set(row);
      if (!row) {
        this.seo.setNoIndex(`/news/${slug}`);
        return;
      }
      this.related.set(
        (await this.api.latest({ categoryId: row.category_id, limit: 4 }))
          .filter((item) => item.id !== row.id)
          .slice(0, 3),
      );
      if (generation !== this.loadGeneration) return;
      const title = row.seo_title || `${row.title_ta} | Chidambaram Today`;
      const description = row.seo_description || row.summary_ta;
      this.seo.update({
        title,
        description,
        path: `/news/${row.slug}`,
        language: 'ta',
        openGraphType: 'article',
        structuredData: {
          '@context': 'https://schema.org',
          '@type': 'NewsArticle',
          headline: row.title_ta,
          description: row.summary_ta,
          inLanguage: 'ta-IN',
          datePublished: row.published_at,
          dateModified: row.updated_at,
          articleSection: row.category?.name_ta,
          author: { '@type': 'Organization', name: 'Chidambaram Today Editorial Desk' },
          publisher: {
            '@type': 'Organization',
            name: 'CDM 360',
            url: 'https://cdm360.in/',
            logo: {
              '@type': 'ImageObject',
              url: 'https://cdm360.in/assets/images/cdm360-logo.jpeg',
            },
          },
          mainEntityOfPage: `https://cdm360.in/news/${row.slug}`,
        },
      });
      this.analytics.track('news_article_view', {
        page_section: row.slug,
        content_language: this.language.language(),
      });
    } catch {
      if (generation === this.loadGeneration) {
        this.article.set(null);
        this.failed.set(true);
        this.seo.setNoIndex(`/news/${slug}`);
      }
    } finally {
      if (generation === this.loadGeneration) this.loading.set(false);
    }
  }
  protected async share(article: NewsArticle, method: 'whatsapp' | 'native'): Promise<void> {
    const titleSlug = (article.title_en || article.title_ta)
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^\x00-\x7F]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80);
    const shareSlug = `${titleSlug || article.slug || 'news'}-${article.id}`;
    const url = `https://cdm360.in/news/${encodeURIComponent(shareSlug)}`;
    this.analytics.track('news_share', {
      page_section: method,
      content_language: this.language.language(),
    });
    if (method === 'whatsapp') {
      const wa = `https://wa.me/?text=${encodeURIComponent(`${article.title_ta} ${url}`)}`;
      globalThis.open?.(wa, '_blank', 'noopener,noreferrer');
      return;
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.share)
        await navigator.share({ title: article.title_ta, url });
      else if (typeof navigator !== 'undefined') await navigator.clipboard.writeText(url);
    } catch {
      /* User cancelled or clipboard permission was denied. */
    }
  }
  protected relatedClick(article: NewsArticle): void {
    this.analytics.track('news_related_article_click', {
      page_section: article.slug,
      content_language: this.language.language(),
    });
  }
}
