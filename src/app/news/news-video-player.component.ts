import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { LanguageService } from '../core/services/language.service';
import { NewsVideo } from './news-video.models';
import { parseYouTubeUrl } from './news-video.utils';

@Component({
  selector: 'app-news-video-player',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="video-player" [class.playing]="playing()" [attr.aria-label]="video().title">
      @if (playing() && embedUrl()) {
        <iframe
          [src]="embedUrl()"
          [title]="video().title"
          allow="encrypted-media; picture-in-picture; fullscreen"
          allowfullscreen
          loading="eager"
          referrerpolicy="strict-origin-when-cross-origin"
        ></iframe>
      } @else {
        <button
          type="button"
          class="poster"
          [attr.aria-label]="watchLabel() + ': ' + video().title"
          (click)="play()"
        >
          <img [src]="thumbnail()" [alt]="''" loading="lazy" (error)="thumbnailFailed($event)" />
          <span class="play" aria-hidden="true">▶</span>
          <span class="sr-only">{{ watchLabel() }}: {{ video().title }}</span>
        </button>
      }
      <p class="fallback">
        {{
          ta()
            ? 'வீடியோ இயங்காவிட்டால் YouTube-ல் பார்க்கவும்.'
            : 'If playback is unavailable, watch on YouTube.'
        }}
        <a [href]="watchUrl()" target="_blank" rel="noopener noreferrer">
          {{ ta() ? 'YouTube-ல் திறக்கவும்' : 'Watch on YouTube' }}
        </a>
      </p>
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .video-player {
        min-width: 0;
      }
      .poster,
      iframe {
        display: block;
        width: 100%;
        aspect-ratio: 16 / 9;
        border: 0;
        border-radius: 12px;
        background: #102a43;
      }
      .poster {
        position: relative;
        overflow: hidden;
        padding: 0;
        cursor: pointer;
      }
      .poster img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .play {
        position: absolute;
        inset: 50% auto auto 50%;
        display: grid;
        width: 68px;
        height: 48px;
        place-items: center;
        border-radius: 14px;
        background: #d9232e;
        color: white;
        font-size: 1.5rem;
        transform: translate(-50%, -50%);
      }
      .poster:hover .play {
        background: #b91c26;
      }
      .poster:focus-visible {
        outline: 3px solid #147bba;
        outline-offset: 3px;
      }
      .fallback {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem 0.6rem;
        margin: 0.5rem 0 0;
        color: #52677a;
        font-size: 0.85rem;
      }
      .fallback a {
        color: #0755a2;
        font-weight: 700;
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
      @media (max-width: 520px) {
        .play {
          width: 56px;
          height: 40px;
        }
      }
    `,
  ],
})
export class NewsVideoPlayerComponent {
  readonly video = input.required<NewsVideo>();
  protected readonly playing = signal(false);
  protected readonly ta = computed(() => this.language.language() === 'ta');
  protected readonly watchLabel = computed(() => (this.ta() ? 'வீடியோவை இயக்கு' : 'Play video'));
  protected readonly watchUrl = computed(() => this.youtube().canonicalUrl);
  protected readonly thumbnail = computed(
    () => this.video().thumbnail_url || this.youtube().thumbnailUrl,
  );
  protected readonly embedUrl = computed<SafeResourceUrl | null>(() => {
    if (!this.playing()) return null;
    // Only the validated 11-character ID is used to build this URL; no raw input is trusted.
    const embed = `https://www.youtube-nocookie.com/embed/${this.youtube().videoId}`;
    return this.sanitizer.bypassSecurityTrustResourceUrl(embed);
  });
  private readonly youtube = computed(() => {
    const parsed = parseYouTubeUrl(this.video().video_url);
    if (!parsed || parsed.videoId !== this.video().video_id) {
      throw new Error('Invalid YouTube video data.');
    }
    return parsed;
  });

  constructor(
    private readonly sanitizer: DomSanitizer,
    private readonly language: LanguageService,
  ) {}

  protected play(): void {
    this.playing.set(true);
  }

  protected thumbnailFailed(event: Event): void {
    const image = event.target;
    if (!(image instanceof HTMLImageElement)) return;
    const fallback = `https://i.ytimg.com/vi/${this.youtube().videoId}/mqdefault.jpg`;
    if (image.src !== fallback) image.src = fallback;
  }
}
