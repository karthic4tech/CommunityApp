import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { NewsCategory } from './news.models';
import { NewsVideo, NewsVideoStatus } from './news-video.models';
import { NewsVideoPlayerComponent } from './news-video-player.component';
import { NewsVideoService } from './news-video.service';
import { parseYouTubeUrl } from './news-video.utils';

function localDateTime(value: string | null): string {
  const date = value ? new Date(value) : new Date();
  if (!Number.isFinite(date.getTime())) return '';
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

@Component({
  selector: 'app-admin-news-video-editor',
  imports: [ReactiveFormsModule, RouterLink,  NewsVideoPlayerCompoonent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="editor">
      <a routerLink="/admin/news/videos">← News Videos</a>
      <h1>{{ videoId() ? 'Edit video' : 'Add news video' }}</h1>
      <p>
        Paste a supported YouTube link. CDM360 stores only the link and metadata, never the video
        file.
      </p>
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
      @if (success()) {
        <p class="success" role="status">{{ success() }}</p>
      }
      @if (loading()) {
        <p role="status">Loading video…</p>
      } @else {
        <form [formGroup]="form" (ngSubmit)="save()">
          <label>Video title<input formControlName="title" maxlength="240" required /></label>
          <label
            >YouTube URL
            <input
              formControlName="videoUrl"
              type="url"
              placeholder="https://www.youtube.com/watch?v=…"
              (input)="onUrlChange()"
              required
            />
          </label>
          @if (videoIdValue()) {
            <p class="hint">
              Video ID: <code>{{ videoIdValue() }}</code
              >. Playback uses the privacy-enhanced YouTube player.
            </p>
          }
          @if (urlError()) {
            <p class="field-error" role="alert">{{ urlError() }}</p>
          }
          <label
            >Description (optional)<textarea
              formControlName="description"
              maxlength="5000"
              rows="5"
            ></textarea>
          </label>
          <label
            >Category
            <select formControlName="categoryId">
              <option value="">No category</option>
              @for (category of categories(); track category.id) {
                <option [value]="category.id">
                  {{ category.name_en }} · {{ category.name_ta }}
                </option>
              }
            </select>
          </label>
          <label
            >Thumbnail URL override (optional)
            <input
              formControlName="thumbnailUrl"
              type="url"
              placeholder="Automatically resolved from YouTube"
              (input)="onThumbnailChange()"
            />
          </label>
          <p class="hint">
            Default thumbnail is resolved from YouTube. Overrides must use i.ytimg.com or
            img.youtube.com over HTTPS.
          </p>
          @if (previewVideo(); as item) {
            <section class="preview" aria-labelledby="preview-heading">
              <h2 id="preview-heading">Preview</h2>
              <p>{{ item.title }}</p>
              <app-news-video-player [video]="item" />
              <p class="hint">
                YouTube may block playback for private, restricted, or non-embeddable videos. The
                player always provides a Watch on YouTube fallback.
              </p>
            </section>
          }
          <label class="check"
            ><input type="checkbox" formControlName="isFeatured" /> Featured video</label
          >
          <label
            >Publication status
            <select formControlName="status">
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              @if (videoId()) {
                <option value="archived">Archived</option>
              }
            </select>
          </label>
          <label
            >Publication date and time
            <input type="datetime-local" formControlName="publishedAt" />
          </label>
          <p class="hint">
            A published video scheduled for a future time stays hidden until that time.
          </p>
          <div class="actions">
            <button type="button" class="secondary" routerLink="/admin/news/videos">Cancel</button>
            <button type="submit" [disabled]="saving() || !form.valid">
              {{ saving() ? 'Saving…' : videoId() ? 'Save changes' : 'Save video' }}
            </button>
          </div>
        </form>
      }
    </main>
  `,
  styles: [
    `
      .editor {
        width: min(100% - 2rem, 820px);
        margin: auto;
        padding: 1.5rem 0 4rem;
        color: #12324c;
      }
      h1 {
        font-size: 2rem;
      }
      form {
        display: grid;
        gap: 0.9rem;
      }
      label {
        display: grid;
        gap: 0.35rem;
        font-weight: 700;
      }
      input:not([type='checkbox']),
      textarea,
      select {
        box-sizing: border-box;
        width: 100%;
        min-height: 44px;
        padding: 0.7rem;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        background: white;
        color: #12324c;
        font: inherit;
      }
      textarea {
        resize: vertical;
      }
      .check {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        min-height: 44px;
      }
      .check input {
        width: 20px;
        height: 20px;
      }
      .hint {
        margin: 0;
        color: #52677a;
        font-size: 0.9rem;
        line-height: 1.5;
      }
      .field-error,
      .error {
        color: #8b1e16;
      }
      .success {
        padding: 0.7rem 1rem;
        border-radius: 8px;
        background: #e9f7f3;
        color: #075c4c;
      }
      .preview {
        display: grid;
        gap: 0.6rem;
        padding: 1rem;
        border: 1px solid #dce4ec;
        border-radius: 12px;
        background: #f8fafc;
      }
      .preview h2 {
        margin: 0;
        font-size: 1.2rem;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 0.6rem;
        margin-top: 0.5rem;
      }
      button {
        min-height: 44px;
        padding: 0.65rem 0.9rem;
        border: 1px solid #087c68;
        border-radius: 8px;
        background: #087c68;
        color: white;
        font: inherit;
        font-weight: 700;
        cursor: pointer;
      }
      button.secondary {
        border-color: #b8c7d5;
        background: white;
        color: #12324c;
      }
      button:disabled {
        opacity: 0.55;
        cursor: not-allowed;
      }
      a:focus-visible,
      button:focus-visible,
      input:focus-visible,
      textarea:focus-visible,
      select:focus-visible {
        outline: 3px solid #147bba;
        outline-offset: 2px;
      }
    `,
  ],
})
export class AdminNewsVideoEditorComponent {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(NewsVideoService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly videoId = signal<string | null>(this.route.snapshot.paramMap.get('id'));
  protected readonly categories = signal<NewsCategory[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly success = signal('');
  protected readonly urlError = signal('');
  protected readonly videoIdValue = signal('');
  protected readonly previewVisible = signal(true);
  private thumbnailManuallySet = false;
  protected readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(240)]],
    videoUrl: ['', Validators.required],
    description: ['', Validators.maxLength(5000)],
    categoryId: [''],
    thumbnailUrl: [''],
    isFeatured: [false],
    status: ['draft' as NewsVideoStatus],
    publishedAt: [localDateTime(null), Validators.required],
  });
  protected previewVideo(): NewsVideo | null {
    if (!this.previewVisible()) return null;
    const raw = this.form.getRawValue();
    const parsed = parseYouTubeUrl(raw.videoUrl);
    if (!parsed) return null;
    const id = this.videoId() ?? '00000000-0000-4000-8000-000000000001';
    return {
      id,
      title: raw.title.trim() || 'Video preview',
      slug: 'video-preview',
      description: raw.description,
      category_id: raw.categoryId || null,
      news_id: null,
      video_provider: 'youtube',
      video_id: parsed.videoId,
      video_url: parsed.canonicalUrl,
      thumbnail_url: raw.thumbnailUrl || parsed.thumbnailUrl,
      is_featured: raw.isFeatured,
      status: raw.status,
      published_at: new Date(raw.publishedAt).toISOString(),
      created_by: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  }

  constructor() {
    void this.load();
  }

  protected onUrlChange(): void {
    this.urlError.set('');
    const parsed = parseYouTubeUrl(this.form.controls.videoUrl.value);
    if (!parsed) {
      this.videoIdValue.set('');
      return;
    }
    this.form.controls.videoUrl.setValue(parsed.canonicalUrl, { emitEvent: false });
    this.videoIdValue.set(parsed.videoId);
    if (!this.thumbnailManuallySet) this.form.controls.thumbnailUrl.setValue(parsed.thumbnailUrl);
    this.previewVisible.set(true);
  }
  protected onThumbnailChange(): void {
    this.thumbnailManuallySet = true;
  }

  protected async save(): Promise<void> {
    this.error.set('');
    this.success.set('');
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.saving.set(true);
    try {
      const raw = this.form.getRawValue();
      const id = await this.api.save({
        id: this.videoId() ?? undefined,
        title: raw.title,
        url: raw.videoUrl,
        description: raw.description,
        categoryId: raw.categoryId || null,
        thumbnailUrl: raw.thumbnailUrl || null,
        isFeatured: raw.isFeatured,
        status: raw.status,
        publishedAt: raw.status === 'published' ? new Date(raw.publishedAt).toISOString() : null,
      });
      this.videoId.set(id);
      this.success.set(
        raw.status === 'published'
          ? 'Video saved. It is visible now or at its scheduled time.'
          : 'Video saved as a draft.',
      );
      if (!this.route.snapshot.paramMap.get('id')) {
        await this.router.navigate(['/admin/news/videos', id, 'edit'], { replaceUrl: true });
      }
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Unable to save video.');
    } finally {
      this.saving.set(false);
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.categories.set(await this.api.categories());
      const id = this.videoId();
      if (!id) return;
      const video = await this.api.videoForAdmin(id);
      if (!video) throw new Error('Video not found or access denied.');
      this.form.patchValue({
        title: video.title,
        videoUrl: video.video_url,
        description: video.description ?? '',
        categoryId: video.category_id ?? '',
        thumbnailUrl: video.thumbnail_url ?? '',
        isFeatured: video.is_featured,
        status: video.status,
        publishedAt: localDateTime(video.published_at),
      });
      this.videoIdValue.set(video.video_id);
      this.thumbnailManuallySet = false;
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Unable to load video.');
    } finally {
      this.loading.set(false);
    }
  }
}
