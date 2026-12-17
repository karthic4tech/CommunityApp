import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SeoService } from '../core/services/seo.service';
import { NewsVideo } from './news-video.models';
import { NewsVideoPlayerComponent } from './news-video-player.component';
import { NewsVideoService } from './news-video.service';

@Component({
  selector: 'app-admin-news-video-preview',
  imports: [RouterLink, NewsVideoPlayerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="preview">
      <a routerLink="/admin/news/videos">← News Videos</a>
      @if (error()) {
        <p role="alert">{{ error() }}</p>
      }
      @if (video(); as item) {
        <p class="eyebrow">ADMIN PREVIEW · {{ item.status }}</p>
        <h1>{{ item.title }}</h1>
        <p>{{ item.description }}</p>
        <app-news-video-player [video]="item" />
      } @else if (loading()) {
        <p role="status">Loading preview…</p>
      }
    </main>
  `,
  styles: [
    `
      .preview {
        width: min(100% - 2rem, 900px);
        margin: auto;
        padding: 2rem 0 4rem;
        color: #102a43;
      }
      .preview h1 {
        font-size: clamp(2rem, 5vw, 3rem);
      }
      .eyebrow {
        margin-top: 1.5rem;
        color: #9a6416;
        font-size: 0.75rem;
        font-weight: 800;
        letter-spacing: 0.12em;
      }
    `,
  ],
})
export class AdminNewsVideoPreviewComponent {
  private readonly api = inject(NewsVideoService);
  private readonly route = inject(ActivatedRoute);
  protected readonly seo = inject(SeoService);
  protected readonly video = signal<NewsVideo | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  constructor() {
    this.seo.setNoIndex(this.route.snapshot.url.map((part) => part.path).join('/'));
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const id = this.route.snapshot.paramMap.get('id') ?? '';
      const video = await this.api.videoForAdmin(id);
      if (!video) throw new Error('Video not found or access denied.');
      this.video.set(video);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Unable to load preview.');
    } finally {
      this.loading.set(false);
    }
  }
}
