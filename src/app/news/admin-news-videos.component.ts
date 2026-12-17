import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { NewsVideo, NewsVideoStatus } from './news-video.models';
import { NewsVideoService } from './news-video.service';

@Component({
  selector: 'app-admin-news-videos',
  imports: [DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="admin">
      <header>
        <div>
          <p class="eyebrow">EDITORIAL DESK</p>
          <h1>News Videos</h1>
          <p>Manage YouTube videos without uploading video files.</p>
        </div>
        <a class="primary" routerLink="/admin/news/videos/new">Add video</a>
      </header>
      <div class="filters">
        <label
          >Search videos<input
            type="search"
            [value]="term()"
            (input)="onSearch($event)"
            (keydown.enter)="search()"
        /></label>
        <label
          >Status<select [value]="status()" (change)="setStatus($event)">
            <option value="all">All statuses</option>
            <option value="draft">Draft</option>
            <option value="published">Published / scheduled</option>
            <option value="archived">Archived</option>
          </select></label
        >
        <button type="button" (click)="search()">Search</button>
      </div>
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
      @if (loading()) {
        <p role="status">Loading videos…</p>
      } @else if (!videos().length) {
        <section class="empty">
          <h2>No videos found</h2>
          <p>Add a YouTube link to create your first video.</p>
          <a routerLink="/admin/news/videos/new">Add video</a>
        </section>
      } @else {
        <section class="listing" aria-label="Managed news videos">
          @for (video of videos(); track video.id) {
            <article class="row">
              <img
                [src]="video.thumbnail_url || fallbackThumbnail(video)"
                [alt]="''"
                loading="lazy"
              />
              <div class="details">
                <div class="badges">
                  <span class="status">{{ displayStatus(video) }}</span>
                  @if (video.is_featured) {
                    <span class="featured">Featured</span>
                  }
                </div>
                <h2>{{ video.title }}</h2>
                <p>
                  {{ video.category?.name_en || 'Uncategorized' }} ·
                  {{ video.published_at | date: 'medium' }}
                </p>
                @if (video.created_by) {
                  <small>Created by {{ video.created_by }}</small>
                }
              </div>
              <div class="actions">
                <a [routerLink]="['/admin/news/videos', video.id, 'preview']">Preview</a>
                <a [routerLink]="['/admin/news/videos', video.id, 'edit']">Edit</a>
                @if (video.status !== 'published') {
                  <button type="button" (click)="changeStatus(video, 'published')">Publish</button>
                } @else {
                  <button type="button" class="secondary" (click)="changeStatus(video, 'draft')">
                    Unpublish
                  </button>
                }
                @if (video.status !== 'archived') {
                  <button type="button" class="danger" (click)="archive(video)">Archive</button>
                }
              </div>
            </article>
          }
        </section>
        <nav class="pagination" aria-label="Video pagination">
          <button type="button" [disabled]="page() <= 0 || loading()" (click)="goPage(page() - 1)">
            Previous
          </button>
          <span>Page {{ page() + 1 }} of {{ pageCount() }}</span>
          <button
            type="button"
            [disabled]="page() + 1 >= pageCount() || loading()"
            (click)="goPage(page() + 1)"
          >
            Next
          </button>
        </nav>
      }
    </main>
  `,
  styles: [
    `
      .admin {
        width: min(100% - 2rem, 1150px);
        margin: auto;
        padding: 2rem 0 4rem;
        color: #12324c;
      }
      header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 1rem;
        margin-bottom: 1.4rem;
      }
      h1 {
        margin: 0.2rem 0;
        font-size: 2rem;
      }
      .eyebrow {
        color: #9a6416;
        font-size: 0.7rem;
        font-weight: 850;
        letter-spacing: 0.13em;
      }
      .primary,
      .actions a,
      .actions button,
      .filters button,
      .pagination button,
      .empty a {
        display: inline-flex;
        min-height: 44px;
        align-items: center;
        justify-content: center;
        padding: 0.6rem 0.85rem;
        border: 1px solid #173b59;
        border-radius: 8px;
        background: #173b59;
        color: white;
        font: inherit;
        font-weight: 700;
        text-decoration: none;
        cursor: pointer;
      }
      .filters {
        display: flex;
        flex-wrap: wrap;
        align-items: end;
        gap: 0.75rem;
        padding: 1rem;
        border: 1px solid #dce4ec;
        border-radius: 12px;
      }
      .filters label {
        display: grid;
        min-width: 200px;
        gap: 0.3rem;
        font-weight: 700;
      }
      .filters input,
      .filters select {
        min-height: 44px;
        padding: 0.6rem;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        font: inherit;
      }
      .row {
        display: grid;
        grid-template-columns: minmax(150px, 220px) minmax(180px, 1fr) auto;
        gap: 1rem;
        align-items: center;
        padding: 1rem 0;
        border-bottom: 1px solid #e2e8f0;
      }
      .row > img {
        width: 100%;
        aspect-ratio: 16/9;
        object-fit: cover;
        border-radius: 9px;
        background: #102a43;
      }
      .details h2 {
        margin: 0.5rem 0;
        font-size: 1.2rem;
      }
      .details p,
      .details small {
        color: #64748b;
      }
      .badges,
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.45rem;
        align-items: center;
      }
      .status,
      .featured {
        padding: 0.3rem 0.55rem;
        border-radius: 999px;
        background: #edf3f8;
        font-size: 0.78rem;
        font-weight: 750;
        text-transform: capitalize;
      }
      .featured {
        background: #fff4d6;
        color: #78530d;
        text-transform: none;
      }
      .actions {
        justify-content: flex-end;
      }
      .actions a,
      .actions button {
        min-height: 40px;
        padding: 0.5rem 0.65rem;
        font-size: 0.86rem;
      }
      .actions .secondary {
        border-color: #52677a;
        background: white;
        color: #173b59;
      }
      .actions .danger {
        border-color: #a12d2d;
        background: #a12d2d;
      }
      .pagination {
        display: flex;
        justify-content: center;
        align-items: center;
        gap: 1rem;
        padding: 1.2rem;
      }
      .pagination button:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .empty {
        padding: 3rem 1rem;
        text-align: center;
        border: 1px dashed #b8c7d5;
        border-radius: 12px;
      }
      .error {
        color: #8b1e16;
      }
      a:focus-visible,
      button:focus-visible,
      input:focus-visible,
      select:focus-visible {
        outline: 3px solid #147bba;
        outline-offset: 2px;
      }
      @media (max-width: 800px) {
        .row {
          grid-template-columns: 140px minmax(0, 1fr);
        }
        .actions {
          grid-column: 1/-1;
          justify-content: flex-start;
        }
      }
      @media (max-width: 540px) {
        header,
        .row {
          align-items: flex-start;
          flex-direction: column;
        }
        .row {
          display: flex;
        }
        .row > img {
          max-width: 100%;
        }
        .filters label {
          flex: 1 1 100%;
        }
      }
    `,
  ],
})
export class AdminNewsVideosComponent {
  private readonly api = inject(NewsVideoService);
  protected readonly videos = signal<NewsVideo[]>([]);
  protected readonly term = signal('');
  protected readonly status = signal<NewsVideoStatus | 'all'>('all');
  protected readonly page = signal(0);
  protected readonly count = signal(0);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.count() / 12)));

  constructor() {
    void this.load();
  }

  protected onSearch(event: Event): void {
    if (event.target instanceof HTMLInputElement) this.term.set(event.target.value);
  }
  protected setStatus(event: Event): void {
    if (!(event.target instanceof HTMLSelectElement)) return;
    this.status.set(event.target.value as NewsVideoStatus | 'all');
    void this.search();
  }
  protected async search(): Promise<void> {
    this.page.set(0);
    await this.load();
  }
  protected async goPage(page: number): Promise<void> {
    this.page.set(page);
    await this.load();
  }
  protected fallbackThumbnail(video: NewsVideo): string {
    return `https://i.ytimg.com/vi/${video.video_id}/hqdefault.jpg`;
  }
  protected displayStatus(video: NewsVideo): string {
    return video.status === 'published' && Date.parse(video.published_at ?? '') > Date.now()
      ? 'scheduled'
      : video.status;
  }
  protected async changeStatus(video: NewsVideo, status: NewsVideoStatus): Promise<void> {
    const action = status === 'published' ? 'Publish' : 'Unpublish';
    if (!confirm(`${action} “${video.title}”?`)) return;
    try {
      const publishedAt = status === 'published' ? new Date().toISOString() : null;
      await this.api.setStatus(video.id, status, publishedAt);
      await this.load();
    } catch (error) {
      this.error.set(
        error instanceof Error ? error.message : `Unable to ${action.toLowerCase()} video.`,
      );
    }
  }
  protected async archive(video: NewsVideo): Promise<void> {
    if (!confirm(`Archive “${video.title}”? It will no longer appear publicly.`)) return;
    try {
      await this.api.setStatus(video.id, 'archived');
      await this.load();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Unable to archive video.');
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const result = await this.api.adminVideos({
        status: this.status(),
        search: this.term(),
        offset: this.page() * 12,
        limit: 12,
      });
      this.videos.set(result.rows);
      this.count.set(result.count);
    } catch (error) {
      this.videos.set([]);
      this.error.set(error instanceof Error ? error.message : 'Unable to load videos.');
    } finally {
      this.loading.set(false);
    }
  }
}
