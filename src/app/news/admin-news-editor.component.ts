import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { SupabaseService } from '../core/services/supabase.service';
import { NewsCategory, NewsStatus } from './news.models';
import { NewsStoryImportComponent, NewsImportApplyEvent } from './news-story-import.component';
import {
  NewsImportField,
  NewsImportValues,
  selectNewsImportPatch,
  snapshotNewsImportValues,
} from './news-story-import.service';
import { PUBLIC_BUCKET } from '../core/models/media.models';

interface NewsEditorPhoto {
  storagePath: string;
  publicUrl: string;
  altText: string;
  credit: string;
  rightsStatus: 'owned' | 'licensed' | 'public_domain' | 'permission_pending' | 'restricted';
  persistMetadata: boolean;
}

@Component({
  selector: 'app-admin-news-editor',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, NewsStoryImportComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main class="editor">
    <a routerLink="/admin/news">← Editorial desk</a>
    <h1>{{ articleId() ? 'Edit story' : 'New story' }}</h1>
    <p>Article text is stored as plain text. HTML is never rendered.</p>
    @if (error()) {
      <p role="alert">{{ error() }}</p>
    }
    <div class="editor-toolbar" aria-label="Story tools">
      <button
        class="preview-toggle"
        type="button"
        (click)="preview.set(!preview())"
        [attr.aria-expanded]="preview()"
      >
        {{ preview() ? 'Hide' : 'Show' }} story preview
      </button>
      @if (canImport()) {
        <button type="button" class="preview-toggle" (click)="importOpen.set(true)">
          Import Story
        </button>
      }
    </div>
    @if (importSuccess()) {
      <div class="editor-feedback" role="status">
        <span>{{ importSuccess() }}</span>
        @if (importSnapshot) {
          <button type="button" class="undo-button" (click)="undoImport()">Undo Import</button>
        }
      </div>
    }
    @if (importOpen()) {
      <app-news-story-import
        [categories]="categories()"
        [existing]="importValues()"
        [editing]="!!articleId()"
        [published]="status() === 'published'"
        (applyImport)="applyImport($event)"
        (dismissed)="importOpen.set(false)"
      />
    }
    @if (preview()) {
      <article class="preview" lang="ta">
        <p class="eyebrow">CHIDAMBARAM TODAY · PREVIEW</p>
        <h2>{{ form.controls.title_ta.value || 'Tamil headline preview' }}</h2>
        @if (form.controls.title_en.value) {
          <p lang="en">{{ form.controls.title_en.value }}</p>
        }
        <p>{{ form.controls.summary_ta.value }}</p>
        @for (paragraph of previewParagraphs(); track $index) {
          <p>{{ paragraph }}</p>
        }
        <p><strong>Source:</strong> {{ form.controls.source_name.value }}</p>
      </article>
    }
    <form [formGroup]="form" (ngSubmit)="save()">
      <label
        >Content type<select formControlName="content_type" (change)="contentTypeChanged()">
          <option value="manual">Write original news</option>
          <option value="external">External news link</option>
          <option value="hybrid">Original reporting with sources</option>
        </select></label
      >
      @if (form.controls.content_type.value === 'external') {
        <label
          >External article URL<input
            formControlName="source_url"
            type="url"
            placeholder="https://news-site.example/article"
            (input)="externalUrlChanged()"
            required
        /></label>
        <p class="external-note">
          This link is published immediately. The card uses a generated headline based on the URL
          and links readers to the source.
        </p>
      } @else {
        <label>Tamil headline<input formControlName="title_ta" maxlength="240" required /></label
        ><label
          >English headline (optional)<input formControlName="title_en" maxlength="240"
        /></label>
        <label
          >Tamil summary<textarea
            formControlName="summary_ta"
            maxlength="600"
            required
          ></textarea></label
        ><label
          >English summary<textarea formControlName="summary_en" maxlength="600"></textarea>
        </label>
        <label
          >Tamil article text<textarea
            class="body"
            formControlName="body_ta"
            required
          ></textarea></label
        ><label
          >English article text (optional)<textarea
            class="body"
            formControlName="body_en"
          ></textarea>
        </label>
        <label
          >Category<select formControlName="category_id" required>
            @for (c of categories(); track c.id) {
              <option [value]="c.id">{{ c.name_en }} · {{ c.name_ta }}</option>
            }
          </select></label
        ><label
          >Source / attribution<input
            formControlName="source_name"
            required
            maxlength="160"
            placeholder="Editorial desk or source organization" /></label
        ><label
          >Source URL (optional)<input
            formControlName="source_url"
            type="url"
            placeholder="https://" /></label
        ><label>Public byline<input formControlName="public_byline" maxlength="120" /></label
        ><label
          >Original source publication date (optional)<input
            formControlName="source_published_at"
            type="datetime-local"
        /></label>
        <section class="image-upload">
          <label for="featured-image">Story photos (JPG, PNG or WebP, up to 5 MB each)</label
          ><input
            id="featured-image"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            (change)="uploadStoryPhotos($event)"
            [disabled]="imageUploading()"
          />
          <p>
            The first photo is used as the story’s featured image. Add alt text and confirm image
            rights before publishing.
          </p>
          @if (imageUploading()) {
            <p role="status">Uploading image…</p>
          }
          @if (imageError()) {
            <p role="alert">{{ imageError() }}</p>
          }
          @for (photo of photos(); track photo.storagePath; let index = $index) {
            <article class="photo-card">
              <img
                [src]="photo.publicUrl"
                [alt]="photo.altText || 'News photo preview'"
                width="320"
              />
              <p>{{ index === 0 ? 'Featured photo' : 'Gallery photo' }}</p>
              <label
                >Image alt text<input
                  [value]="photo.altText"
                  (input)="updatePhoto(index, 'altText', $any($event.target).value)"
                  maxlength="300"
                  [attr.aria-invalid]="saveAttempted() && photo.altText.trim().length < 3"
                  [attr.aria-describedby]="
                    saveAttempted() && photo.altText.trim().length < 3
                      ? 'photo-alt-error-' + index
                      : null
                  "
              /></label>
              @if (saveAttempted() && photo.altText.trim().length < 3) {
                <p class="field-error" [id]="'photo-alt-error-' + index">
                  Add descriptive alt text (at least 3 characters) before saving.
                </p>
              }
              <label
                >Image credit<input
                  [value]="photo.credit"
                  (input)="updatePhoto(index, 'credit', $any($event.target).value)"
                  maxlength="160"
              /></label>
              <label
                >Image rights<select
                  [value]="photo.rightsStatus"
                  (change)="updatePhoto(index, 'rightsStatus', $any($event.target).value)"
                >
                  <option value="permission_pending">
                    Permission not confirmed (not shown publicly)
                  </option>
                  <option value="owned">Owned / created by us</option>
                  <option value="licensed">Licensed for publication</option>
                  <option value="public_domain">Public domain</option>
                  <option value="restricted">Restricted (not shown publicly)</option>
                </select></label
              >
              <button type="button" class="remove-photo" (click)="removePhoto(index)">
                Remove photo
              </button>
            </article>
          }
        </section>
      }
      <button
        type="submit"
        [disabled]="
          saving() ||
          form.invalid ||
          (form.controls.content_type.value === 'external' && !canPublish())
        "
      >
        {{
          form.controls.content_type.value === 'external'
            ? 'Publish link now'
            : articleId()
              ? 'Save changes'
              : 'Save draft'
        }}
      </button>
      @if (error()) {
        <p class="save-feedback error" role="alert">{{ error() }}</p>
      }
      @if (importSuccess()) {
        <p class="save-feedback success" role="status">{{ importSuccess() }}</p>
      }
      @if (form.controls.content_type.value === 'external' && !canPublish()) {
        <p role="status">
          Only district administrators and super administrators can publish external links
          immediately.
        </p>
      }
      @if (articleId() && form.controls.content_type.value !== 'external') {
        <div class="actions">
          @if (status() === 'draft') {
            <button type="button" (click)="submitForReview()" [disabled]="saving()">
              Submit for review
            </button>
          }
          @if (canReview() && status() === 'in_review') {
            <button type="button" (click)="editorial('approve')">Approve</button
            ><button type="button" (click)="editorial('request_changes')">Request changes</button>
          }
          @if (canPublish() && status() === 'approved') {
            <button type="button" (click)="editorial('publish')">Publish</button>
          }
          @if (canPublish() && status() === 'published') {
            <button type="button" class="danger" (click)="retract()">Retract</button>
          }
          @if (canPublish() && status() === 'retracted') {
            <button type="button" (click)="republish()">Republish story</button>
          }
        </div>
        <p>
          Current state: <strong>{{ status() }}</strong>
        </p>
        @if (history().length) {
          <section class="history" aria-labelledby="history-heading">
            <h2 id="history-heading">Revision history</h2>
            <ol>
              @for (revision of history(); track revision.revision_number) {
                <li>
                  <strong>Revision {{ revision.revision_number }}</strong> ·
                  {{ revision.created_at | date: 'medium' }}
                  <p>{{ revision.change_summary }}</p>
                </li>
              }
            </ol>
          </section>
        }
      }
      <section class="seo-assistant" aria-labelledby="seo-assistant-title">
        <h2 id="seo-assistant-title">SEO assistant</h2>
        <label
          >SEO title <span>{{ form.controls.seo_title.value.length }} / 60 recommended</span
          ><input formControlName="seo_title" maxlength="180" /></label
        ><button type="button" (click)="suggestSeoTitle()">Use headline as SEO title</button>
        @if (!form.controls.seo_title.value) {
          <p role="status">SEO title is empty. Add a concise title for search results.</p>
        }
        <label
          >SEO description
          <span>{{ form.controls.seo_description.value.length }} / 160 recommended</span
          ><textarea formControlName="seo_description" maxlength="300"></textarea></label
        ><button type="button" (click)="suggestSeoDescription()">Use summary as description</button>
        @if (!form.controls.seo_description.value) {
          <p role="status">SEO description is empty. Add a short summary.</p>
        }
        <p>Headline length: {{ form.controls.title_ta.value.length }} / 240 characters.</p>
        <div class="search-preview">
          <strong>Google search preview</strong>
          <h3>
            {{
              form.controls.seo_title.value ||
                form.controls.title_en.value ||
                form.controls.title_ta.value ||
                'Story headline'
            }}
          </h3>
          <p>
            {{
              form.controls.seo_description.value ||
                form.controls.summary_en.value ||
                form.controls.summary_ta.value ||
                'Story summary will appear here.'
            }}
          </p>
          <small>cdm360.in/news/…</small>
        </div>
      </section>
    </form>
  </main>`,
  styles: [
    `
      .editor {
        width: min(100% - 2rem, 820px);
        margin: auto;
        padding: 1.5rem 0 4rem;
        color: #12324c;
      }
      .editor form {
        display: grid;
        gap: 1rem;
      }
      .editor label {
        display: grid;
        gap: 0.35rem;
        font-weight: 700;
      }
      .editor input,
      .editor textarea,
      .editor select {
        box-sizing: border-box;
        width: 100%;
        min-width: 0;
        padding: 0.7rem;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        font: inherit;
      }
      .editor textarea {
        min-height: 90px;
      }
      .editor textarea.body {
        min-height: 300px;
        line-height: 1.7;
      }
      .preview-toggle,
      .actions button {
        min-height: 44px;
        padding: 0.65rem 0.9rem;
        border: 0;
        border-radius: 8px;
        background: #173b59;
        color: #fff;
        font-weight: 700;
      }
      .editor-toolbar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.65rem;
        margin: 0.75rem 0;
      }
      .editor-feedback {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.75rem;
        margin: 0.5rem 0 1rem;
        padding: 0.75rem 1rem;
        border: 1px solid #a7ddce;
        border-radius: 10px;
        background: #e9f7f3;
        color: #075c4c;
      }
      .undo-button {
        min-height: 40px;
        padding: 0.55rem 0.8rem;
        border: 1px solid #087c68;
        border-radius: 8px;
        background: #087c68;
        color: #fff;
        font: inherit;
        font-weight: 700;
        cursor: pointer;
      }
      .undo-button:focus-visible,
      .editor-toolbar button:focus-visible {
        outline: 3px solid #147bba;
        outline-offset: 2px;
      }
      .preview {
        margin: 1rem 0;
        padding: 1.25rem;
        border: 1px solid #cbd5e1;
        border-radius: 12px;
        background: #f8fafc;
        line-height: 1.8;
      }
      .preview h2 {
        font-size: 1.7rem;
      }
      .preview .eyebrow {
        color: #8a5b14;
        font-size: 0.75rem;
        font-weight: 800;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
      }
      .actions button:disabled {
        opacity: 0.6;
      }
      .actions .danger {
        background: #a12d2d;
      }
      .history {
        padding-top: 1rem;
        border-top: 1px solid #dce4ec;
      }
      .history li {
        margin: 0.5rem 0;
      }
      .history li p {
        margin: 0.2rem 0;
        color: #536779;
      }
      .external-note,
      .seo-assistant p {
        color: #52677a;
        line-height: 1.6;
      }
      .seo-assistant,
      .image-upload {
        display: grid;
        gap: 0.65rem;
        padding: 1rem;
        border: 1px solid #dce4ec;
        border-radius: 12px;
        background: #fff;
      }
      .seo-assistant h2 {
        margin: 0;
      }
      .seo-assistant label span {
        font-weight: 400;
        color: #52677a;
      }
      .search-preview {
        padding: 1rem;
        border: 1px solid #dce4ec;
        border-radius: 9px;
        background: #f8fafc;
      }
      .search-preview h3 {
        margin: 0.4rem 0;
        color: #1a0dab;
        font-size: 1.15rem;
      }
      .search-preview p {
        margin: 0.35rem 0;
        color: #4d5156;
      }
      .search-preview small {
        color: #188038;
      }
      .image-upload img {
        max-width: 100%;
        height: auto;
        object-fit: contain;
      }
      .photo-card {
        display: grid;
        gap: 0.65rem;
        padding: 1rem;
        border: 1px solid #dce4ec;
        border-radius: 10px;
      }
      .photo-card img {
        width: min(100%, 360px);
        max-height: 320px;
        object-fit: contain;
        object-position: left;
      }
      .remove-photo {
        justify-self: start;
      }
      .save-feedback {
        margin: 0;
        padding: 0.75rem 1rem;
        border-radius: 8px;
        font-weight: 700;
      }
      .save-feedback.error,
      .field-error {
        color: #8b1e16;
        background: #fff1f0;
      }
      .save-feedback.success {
        color: #075c4c;
        background: #e9f7f3;
      }
      .field-error {
        margin: 0;
        font-size: 0.9rem;
      }
    `,
  ],
})
export class AdminNewsEditorComponent {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly db = inject(SupabaseService);
  private readonly auth = inject(AuthService);
  protected readonly importOpen = signal(false);
  protected readonly importSuccess = signal('');
  protected importSnapshot: NewsImportValues | null = null;
  protected readonly imageUploading = signal(false);
  protected readonly imageError = signal('');
  protected readonly imagePreview = signal('');
  protected readonly imageAlt = signal('');
  protected readonly imageCredit = signal('');
  protected readonly photos = signal<NewsEditorPhoto[]>([]);
  private readonly removedPhotoPaths = signal<string[]>([]);
  private readonly uploadedImagePath = signal<string | null>(null);
  protected readonly articleId = signal<string | null>(this.route.snapshot.paramMap.get('id'));
  protected readonly categories = signal<NewsCategory[]>([]);
  protected readonly status = signal<NewsStatus>('draft');
  protected readonly saving = signal(false);
  protected readonly saveAttempted = signal(false);
  protected readonly error = signal('');
  protected readonly preview = signal(false);
  protected readonly history = signal<
    { revision_number: number; change_summary: string; created_at: string }[]
  >([]);
  protected readonly form = this.fb.nonNullable.group({
    content_type: ['manual' as 'manual' | 'external' | 'hybrid'],
    title_ta: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(240)]],
    title_en: [''],
    summary_ta: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(600)]],
    summary_en: [''],
    body_ta: ['', [Validators.required, Validators.minLength(20)]],
    body_en: [''],
    category_id: ['', Validators.required],
    source_name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(160)]],
    source_url: [''],
    source_published_at: [''],
    public_byline: ['Chidambaram Today Editorial Desk'],
    featured_image_path: [''],
    seo_title: [''],
    seo_description: [''],
  });
  constructor() {
    this.contentTypeChanged();
    void this.init();
  }
  protected canReview(): boolean {
    return this.auth
      .roles()
      .some((r) => ['moderator', 'district_admin', 'super_admin'].includes(r));
  }
  protected canImport(): boolean {
    return this.canReview();
  }
  protected canPublish(): boolean {
    return this.auth.roles().some((r) => ['district_admin', 'super_admin'].includes(r));
  }
  protected suggestSeoTitle(): void {
    const title = (this.form.controls.title_en.value || this.form.controls.title_ta.value)
      .trim()
      .slice(0, 60);
    this.form.controls.seo_title.setValue(title);
    this.form.controls.seo_title.markAsDirty();
  }
  protected suggestSeoDescription(): void {
    const summary = (this.form.controls.summary_en.value || this.form.controls.summary_ta.value)
      .trim()
      .slice(0, 160);
    this.form.controls.seo_description.setValue(summary);
    this.form.controls.seo_description.markAsDirty();
  }
  private async hasValidImageSignature(file: File): Promise<boolean> {
    const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (file.type === 'image/jpeg')
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if (file.type === 'image/png')
      return [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every(
        (value, index) => bytes[index] === value,
      );
    return (
      file.type === 'image/webp' &&
      String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
      String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
    );
  }
  protected importValues(): NewsImportValues {
    const value = this.form.getRawValue();
    return {
      content_type: value.content_type,
      title_ta: value.title_ta,
      title_en: value.title_en,
      summary_ta: value.summary_ta,
      summary_en: value.summary_en,
      body_ta: value.body_ta,
      body_en: value.body_en,
      category_id: value.category_id,
      source_name: value.source_name,
      source_url: value.source_url,
      public_byline: value.public_byline,
      source_published_at: value.source_published_at,
      featured_image_path: value.featured_image_path,
      seo_title: value.seo_title,
      seo_description: value.seo_description,
    };
  }
  protected applyImport(event: NewsImportApplyEvent): void {
    const current = this.importValues();
    this.importSnapshot = snapshotNewsImportValues(current);
    const patch = selectNewsImportPatch(
      current,
      event.values,
      event.fields,
      event.mode,
      this.status() === 'published',
    );
    this.form.patchValue(patch);
    for (const field of Object.keys(patch) as NewsImportField[]) {
      this.form.controls[field].markAsDirty();
      this.form.controls[field].markAsTouched();
    }
    if (patch.content_type) this.contentTypeChanged();
    if (patch.featured_image_path !== undefined)
      this.restoreImagePreview(patch.featured_image_path || null);
    this.importSuccess.set(
      `${Object.keys(patch).length} fields imported into the form. Review the story and save when ready.`,
    );
    this.importOpen.set(false);
  }
  protected undoImport(): void {
    if (!this.importSnapshot) return;
    this.form.reset(this.importSnapshot);
    this.importSnapshot = null;
    this.importSuccess.set('Import undone.');
    this.contentTypeChanged();
    this.restoreImagePreview(this.form.controls.featured_image_path.value || null);
  }
  protected async uploadStoryPhotos(event: Event): Promise<void> {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.files?.length) return;
    this.imageError.set('');
    this.imageUploading.set(true);
    try {
      const user = this.auth.user();
      if (!user) throw new Error('Sign in again before uploading an image.');
      const newPhotos: NewsEditorPhoto[] = [];
      for (const file of Array.from(input.files)) {
        if (
          !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
          !(await this.hasValidImageSignature(file))
        ) {
          throw new Error(`${file.name}: choose a valid JPG, PNG or WebP image.`);
        }
        if (file.size > 5 * 1024 * 1024) {
          throw new Error(`${file.name}: the image must be 5 MB or smaller.`);
        }
        const extension = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1];
        const objectPath = `announcements/${crypto.randomUUID()}/${crypto.randomUUID()}.${extension}`;
        const { error } = await this.db.client.storage
          .from(PUBLIC_BUCKET)
          .upload(objectPath, file, { upsert: false, contentType: file.type });
        if (error) throw error;
        const { data } = this.db.client.storage.from(PUBLIC_BUCKET).getPublicUrl(objectPath);
        newPhotos.push({
          storagePath: objectPath,
          publicUrl: data.publicUrl,
          altText: '',
          credit: '',
          rightsStatus: 'permission_pending',
          persistMetadata: true,
        });
      }
      this.photos.update((current) => [...current, ...newPhotos]);
      if (!this.form.controls.featured_image_path.value && newPhotos[0]) {
        this.form.controls.featured_image_path.setValue(
          `${PUBLIC_BUCKET}/${newPhotos[0].storagePath}`,
        );
        this.form.controls.featured_image_path.markAsDirty();
      }
      this.uploadedImagePath.set(newPhotos[0]?.storagePath ?? this.uploadedImagePath());
      this.importSuccess.set(
        `${newPhotos.length} photo${newPhotos.length === 1 ? '' : 's'} uploaded. Add alt text and save the story.`,
      );
    } catch (error) {
      const value = error as { message?: unknown };
      this.imageError.set(
        typeof value?.message === 'string'
          ? value.message
          : 'Image upload failed. Check your administrator storage access and retry.',
      );
    } finally {
      this.imageUploading.set(false);
      input.value = '';
    }
  }
  protected updatePhoto(
    index: number,
    field: 'altText' | 'credit' | 'rightsStatus',
    value: string,
  ): void {
    this.photos.update((current) =>
      current.map((photo, photoIndex) =>
        photoIndex === index
          ? ({ ...photo, [field]: value, persistMetadata: true } as NewsEditorPhoto)
          : photo,
      ),
    );
  }
  protected removePhoto(index: number): void {
    const removed = this.photos()[index];
    this.photos.update((current) => current.filter((_, photoIndex) => photoIndex !== index));
    if (removed && this.articleId()) {
      this.removedPhotoPaths.update((paths) => [...new Set([...paths, removed.storagePath])]);
    }
    if (
      removed &&
      this.form.controls.featured_image_path.value === `${PUBLIC_BUCKET}/${removed.storagePath}`
    ) {
      const next = this.photos()[0];
      this.form.controls.featured_image_path.setValue(
        next ? `${PUBLIC_BUCKET}/${next.storagePath}` : '',
      );
      this.form.controls.featured_image_path.markAsDirty();
    }
  }
  private restoreImagePreview(path: string | null): void {
    const prefix = `${PUBLIC_BUCKET}/`;
    if (!path?.startsWith(prefix)) return;
    const objectPath = path.slice(prefix.length);
    this.imagePreview.set(
      this.db.client.storage.from(PUBLIC_BUCKET).getPublicUrl(objectPath).data.publicUrl,
    );
    void this.loadNewsImageDetails(objectPath);
  }
  private async loadNewsImageDetails(objectPath: string): Promise<void> {
    const { data, error } = await this.db.client
      .from('news_media')
      .select('alt_text,credit')
      .eq('article_id', this.articleId()!)
      .eq('media_type', 'image')
      .eq('storage_path', objectPath)
      .maybeSingle();
    if (!error && data) {
      this.imageAlt.set(data.alt_text ?? '');
      this.imageCredit.set(data.credit ?? '');
    }
  }
  private async loadStoryPhotos(articleId: string, featuredPath: string | null): Promise<void> {
    const { data, error } = await this.db.client
      .from('news_media')
      .select('storage_path,alt_text,credit,rights_status')
      .eq('article_id', articleId)
      .eq('media_type', 'image')
      .order('sort_order')
      .order('created_at');
    if (error) {
      this.imageError.set(`Could not load the story photo gallery: ${error.message}`);
      return;
    }
    const loaded = (data ?? [])
      .map((photo) => ({
        storagePath: photo.storage_path ?? '',
        publicUrl: this.db.client.storage.from(PUBLIC_BUCKET).getPublicUrl(photo.storage_path ?? '')
          .data.publicUrl,
        altText: photo.alt_text ?? '',
        credit: photo.credit ?? '',
        rightsStatus: photo.rights_status as NewsEditorPhoto['rightsStatus'],
        persistMetadata: true,
      }))
      .filter((photo) => photo.storagePath);
    const featuredObjectPath = featuredPath?.startsWith(`${PUBLIC_BUCKET}/`)
      ? featuredPath.slice(`${PUBLIC_BUCKET}/`.length)
      : '';
    if (featuredObjectPath && !loaded.some((photo) => photo.storagePath === featuredObjectPath)) {
      loaded.unshift({
        storagePath: featuredObjectPath,
        publicUrl: this.db.client.storage.from(PUBLIC_BUCKET).getPublicUrl(featuredObjectPath).data
          .publicUrl,
        altText: '',
        credit: '',
        rightsStatus: 'permission_pending',
        persistMetadata: false,
      });
    }
    this.photos.set(loaded);
  }
  private async saveNewsImageMetadata(articleId: string): Promise<void> {
    for (const storagePath of this.removedPhotoPaths()) {
      const { error } = await this.db.client
        .from('news_media')
        .delete()
        .eq('article_id', articleId)
        .eq('media_type', 'image')
        .eq('storage_path', storagePath);
      if (error) throw error;
    }
    const photos = this.photos();
    for (const [index, photo] of photos.entries()) {
      if (!photo.persistMetadata) continue;
      const altText = photo.altText.trim();
      if (altText.length < 3 || altText.length > 300)
        throw new Error(`Add valid alt text (3–300 characters) for photo ${index + 1}.`);
      const { data, error } = await this.db.client
        .from('news_media')
        .select('id')
        .eq('article_id', articleId)
        .eq('media_type', 'image')
        .eq('storage_path', photo.storagePath)
        .maybeSingle();
      if (error) throw error;
      const row = {
        article_id: articleId,
        media_type: 'image',
        storage_path: photo.storagePath,
        title: index === 0 ? 'Featured news image' : `News gallery image ${index + 1}`,
        caption: '',
        alt_text: altText,
        credit: photo.credit.trim(),
        rights_status: photo.rightsStatus,
        sort_order: index,
      };
      const result = data?.id
        ? await this.db.client.from('news_media').update(row).eq('id', data.id)
        : await this.db.client.from('news_media').insert(row);
      if (result.error) throw result.error;
    }
    this.removedPhotoPaths.set([]);
    this.uploadedImagePath.set(null);
  }
  protected previewParagraphs(): string[] {
    return this.form.controls.body_ta.value
      .split(/\n\s*\n/)
      .map((text) => text.trim())
      .filter(Boolean);
  }
  protected contentTypeChanged(): void {
    const type = this.form.controls.content_type.value;
    const external = type === 'external';
    const body = this.form.controls.body_ta;
    const url = this.form.controls.source_url;
    if (external) {
      body.clearValidators();
      for (const control of [
        this.form.controls.title_ta,
        this.form.controls.summary_ta,
        this.form.controls.category_id,
        this.form.controls.source_name,
      ])
        control.clearValidators();
      if (!this.form.controls.category_id.value && this.categories().length)
        this.form.controls.category_id.setValue(this.categories()[0].id);
      this.externalUrlChanged();
    } else {
      body.setValidators([Validators.required, Validators.minLength(20)]);
      this.form.controls.title_ta.setValidators([
        Validators.required,
        Validators.minLength(3),
        Validators.maxLength(240),
      ]);
      this.form.controls.summary_ta.setValidators([
        Validators.required,
        Validators.minLength(10),
        Validators.maxLength(600),
      ]);
      this.form.controls.category_id.setValidators([Validators.required]);
      this.form.controls.source_name.setValidators([
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(160),
      ]);
    }
    body.updateValueAndValidity();
    for (const control of [
      this.form.controls.title_ta,
      this.form.controls.summary_ta,
      this.form.controls.category_id,
      this.form.controls.source_name,
    ])
      control.updateValueAndValidity();
    url.setValidators(
      external
        ? [Validators.required, Validators.pattern(/^https:\/\/[^\s]+$/i)]
        : type === 'hybrid'
          ? [Validators.required, Validators.pattern(/^https?:\/\/[^\s]+$/i)]
          : [Validators.pattern(/^$|^https?:\/\/[^\s]+$/i)],
    );
    url.updateValueAndValidity();
  }
  protected externalUrlChanged(): void {
    const value = this.form.controls.source_url.value.trim();
    if (!value) return;
    try {
      const url = new URL(value);
      if (!['https:', 'http:'].includes(url.protocol)) return;
      const host = url.hostname.replace(/^www\./, '');
      const title =
        url.pathname
          .split('/')
          .filter(Boolean)
          .pop()
          ?.replace(/\.[a-z0-9]+$/i, '')
          .replace(/[-_]+/g, ' ')
          .replace(/\b\w/g, (letter) => letter.toUpperCase()) || host;
      this.form.patchValue(
        {
          title_ta: 'வெளியூர் செய்தி',
          title_en: title.slice(0, 240),
          summary_ta: 'மூலச் செய்தியை அசல் வெளியீட்டில் படிக்கவும்.',
          summary_en: `Read the original report on ${host}.`,
          source_name: host,
          category_id: this.form.controls.category_id.value || this.categories()[0]?.id || '',
        },
        { emitEvent: false },
      );
    } catch {}
  }
  private async init(): Promise<void> {
    const { data, error } = await this.db.client
      .from('news_categories')
      .select('id,slug,name_ta,name_en,description_ta,description_en,sort_order')
      .order('sort_order');
    if (error) {
      this.error.set(error.message);
      return;
    }
    this.categories.set((data ?? []) as NewsCategory[]);
    if (!this.articleId()) {
      if (this.categories().length)
        this.form.controls.category_id.setValue(this.categories()[0].id);
      return;
    }
    const result = await this.db.client
      .from('news_articles')
      .select(
        'id,slug,content_type,source_published_at,public_byline,title_ta,title_en,summary_ta,summary_en,body_ta,body_en,category_id,source_name,source_url,featured_image_path,seo_title,seo_description,status',
      )
      .eq('id', this.articleId()!)
      .maybeSingle();
    if (result.error || !result.data) {
      this.error.set(result.error?.message ?? 'Article unavailable.');
      return;
    }
    const row = result.data;
    this.status.set(row.status as NewsStatus);
    this.form.patchValue({
      ...row,
      content_type: row.content_type ?? 'manual',
      title_en: row.title_en ?? '',
      summary_en: row.summary_en ?? '',
      body_ta: row.body_ta ?? '',
      body_en: row.body_en ?? '',
      source_url: row.source_url ?? '',
      source_published_at: row.source_published_at ?? '',
      public_byline: row.public_byline ?? 'Chidambaram Today Editorial Desk',
      featured_image_path: row.featured_image_path ?? '',
      seo_title: row.seo_title ?? '',
      seo_description: row.seo_description ?? '',
    });
    this.contentTypeChanged();
    this.restoreImagePreview(row.featured_image_path);
    await this.loadStoryPhotos(this.articleId()!, row.featured_image_path);
    const revisions = await this.db.client
      .from('news_article_revisions')
      .select('revision_number,change_summary,created_at')
      .eq('article_id', this.articleId()!)
      .order('revision_number', { ascending: false })
      .limit(20);
    if (!revisions.error) this.history.set(revisions.data ?? []);
  }
  protected async save(): Promise<void> {
    this.saveAttempted.set(true);
    this.error.set('');
    this.importSuccess.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set(
        'Check the highlighted required fields and correct any invalid values before saving.',
      );
      return;
    }
    if (this.photos().some((photo) => photo.altText.trim().length < 3)) {
      this.error.set('Add image alt text (at least 3 characters) for every photo before saving.');
      return;
    }
    if (this.imageUploading()) {
      this.error.set('Wait for the featured image upload to finish.');
      return;
    }
    const external = this.form.controls.content_type.value === 'external';
    if (external && !this.canPublish()) {
      this.error.set(
        'Only district administrators and super administrators can publish external links immediately.',
      );
      return;
    }
    this.saving.set(true);
    try {
      const raw = this.form.getRawValue();
      if (external) {
        const url = new URL(raw.source_url);
        const slug = `external-${crypto.randomUUID().slice(0, 12)}`;
        if (this.articleId()) {
          const { data, error } = await this.db.client
            .from('news_articles')
            .update({
              title_ta: raw.title_ta,
              title_en: raw.title_en || null,
              summary_ta: raw.summary_ta,
              summary_en: raw.summary_en || null,
              category_id: raw.category_id,
              source_name: raw.source_name,
              source_url: raw.source_url,
            })
            .eq('id', this.articleId()!)
            .select('id')
            .maybeSingle();
          if (error) throw error;
          if (!data)
            throw new Error(
              'The story was not updated. Your account may not have permission to edit this story.',
            );
        } else {
          const { data, error } = await this.db.client.rpc('news_publish_external_link', {
            _slug: slug,
            _title_ta: raw.title_ta,
            _title_en: raw.title_en,
            _summary_ta: raw.summary_ta,
            _summary_en: raw.summary_en,
            _category_id: raw.category_id,
            _source_name: url.hostname.replace(/^www\./, ''),
            _source_url: raw.source_url,
          });
          if (error) throw error;
          if (typeof data !== 'string') throw new Error('The news link could not be published.');
          this.articleId.set(data);
        }
        this.status.set('published');
        this.importSuccess.set('Story changes saved. The story remains published.');
        return;
      }
      const payload = {
        ...raw,
        slug: this.articleId()
          ? undefined
          : raw.title_ta
              .toLowerCase()
              .normalize('NFKD')
              .replace(/[^\x00-\x7F]/g, '')
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '') || `chidambaram-news-${crypto.randomUUID().slice(0, 8)}`,
        title_en: raw.title_en || null,
        summary_en: raw.summary_en || null,
        body_en: raw.body_en || null,
        source_url: raw.source_url || null,
        source_published_at: raw.source_published_at
          ? new Date(raw.source_published_at).toISOString()
          : null,
        public_byline: raw.public_byline || 'Chidambaram Today Editorial Desk',
        featured_image_path: raw.featured_image_path || null,
        seo_title: raw.seo_title || null,
        seo_description: raw.seo_description || null,
      };
      if (this.articleId()) {
        const { data, error } = await this.db.client
          .from('news_articles')
          .update(payload)
          .eq('id', this.articleId()!)
          .select('id')
          .maybeSingle();
        if (error) throw error;
        if (!data)
          throw new Error(
            'The story was not updated. Your account may not have permission to edit this story.',
          );
      } else {
        const { data, error } = await this.db.client
          .from('news_articles')
          .insert(payload)
          .select('id')
          .single();
        if (error) throw error;
        this.articleId.set(data.id);
        this.status.set('draft');
      }
      if ((this.photos().length || this.removedPhotoPaths().length) && this.articleId())
        await this.saveNewsImageMetadata(this.articleId()!);
      this.importSuccess.set(
        this.status() === 'published'
          ? 'Story changes saved. The story remains published.'
          : 'Draft saved successfully.',
      );
      this.importSnapshot = null;
    } catch (error) {
      const value = error as { message?: unknown };
      this.error.set(
        typeof value?.message === 'string' ? value.message : 'Unable to save article.',
      );
      this.importSuccess.set('');
    } finally {
      this.saving.set(false);
    }
  }
  protected async submitForReview(): Promise<void> {
    await this.save();
    if (!this.articleId() || this.error()) return;
    const { error } = await this.db.client.rpc('news_submit_for_review', {
      _article_id: this.articleId(),
    });
    if (error) this.error.set(error.message);
    else this.status.set('in_review');
  }
  protected async editorial(action: string, correction: string | null = null): Promise<void> {
    const note = action === 'request_changes' ? prompt('What changes are required?') : correction;
    const { error } = await this.db.client.rpc('news_editorial_action', {
      _article_id: this.articleId(),
      _action: action,
      _correction: note,
    });
    if (error) this.error.set(error.message);
    else
      this.status.set(
        action === 'approve'
          ? 'approved'
          : action === 'publish'
            ? 'published'
            : action === 'retract'
              ? 'retracted'
              : 'draft',
      );
  }
  protected async retract(): Promise<void> {
    const note = prompt('Enter the retraction or correction notice.');
    if (!note?.trim()) return;
    await this.editorial('retract', note);
  }
  protected async republish(): Promise<void> {
    if (!this.articleId() || !this.canPublish()) return;
    const confirmed = confirm(
      'Republish this retracted story? It will become publicly visible again and its retraction notice will be cleared.',
    );
    if (!confirmed) return;
    this.error.set('');
    this.importSuccess.set('');
    this.saving.set(true);
    try {
      const { error } = await this.db.client.rpc('news_republish_retracted_article', {
        _article_id: this.articleId()!,
      });
      if (error) throw error;
      this.status.set('published');
      this.importSuccess.set('Story republished successfully.');
    } catch (error) {
      const value = error as { message?: unknown };
      this.error.set(
        typeof value?.message === 'string' ? value.message : 'Unable to republish this story.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
