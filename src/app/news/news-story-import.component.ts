import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NewsCategory } from './news.models';
import {
  NewsImportField,
  NewsImportValues,
  NewsStoryImportResult,
  NewsStoryImportService,
  readStoryClipboard,
} from './news-story-import.service';

interface ImportFieldInfo {
  key: NewsImportField;
  label: string;
}

const IMPORT_FIELDS: readonly ImportFieldInfo[] = [
  { key: 'content_type', label: 'Content type' },
  { key: 'title_ta', label: 'Tamil headline' },
  { key: 'title_en', label: 'English headline' },
  { key: 'summary_ta', label: 'Tamil summary' },
  { key: 'summary_en', label: 'English summary' },
  { key: 'body_ta', label: 'Tamil article' },
  { key: 'body_en', label: 'English article' },
  { key: 'category_id', label: 'Category' },
  { key: 'source_name', label: 'Source attribution' },
  { key: 'source_url', label: 'Source URL' },
  { key: 'public_byline', label: 'Public byline' },
  { key: 'source_published_at', label: 'Source publication date' },
  { key: 'featured_image_path', label: 'Featured image path' },
  { key: 'seo_title', label: 'SEO title' },
  { key: 'seo_description', label: 'SEO description' },
];

export interface NewsImportApplyEvent {
  values: NewsImportValues;
  fields: NewsImportField[];
  mode: 'auto' | 'fill-empty' | 'replace-selected';
  importedFields: number;
}

@Component({
  selector: 'app-news-story-import',
  imports: [],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="backdrop">
      <section
        class="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-title"
        aria-describedby="import-help"
        tabindex="-1"
        (keydown)="trapFocus($event)"
      >
        <header>
          <div>
            <p class="eyebrow">EDITORIAL TOOLS</p>
            <h2 id="import-title">Import Story JSON</h2>
          </div>
          <button
            type="button"
            class="icon-button"
            aria-label="Close import dialog"
            (click)="cancel()"
          >
            ×
          </button>
        </header>
        <p id="import-help">
          Paste a story object in the supported JSON format. Imported content is treated as plain
          text.
        </p>
        <label for="story-json">Story JSON</label>
        <textarea
          id="story-json"
          #jsonInput
          rows="14"
          spellcheck="false"
          [value]="jsonText()"
          (input)="jsonText.set($any($event.target).value)"
          aria-describedby="import-help"
        ></textarea>
        <div class="toolbar">
          <button type="button" class="secondary" (click)="paste()">Paste from Clipboard</button>
          <button type="button" class="secondary" (click)="copyTemplate()">
            Copy JSON Template
          </button>
          <button type="button" class="secondary" (click)="copyPrompt()">
            Copy ChatGPT Prompt
          </button>
          <button type="button" class="secondary" (click)="validate()">Validate JSON</button>
          <button
            type="button"
            class="secondary"
            (click)="jsonText.set(''); result.set(null); notice.set('')"
          >
            Clear
          </button>
        </div>
        @if (notice()) {
          <p class="notice" role="status">{{ notice() }}</p>
        }
        @if (result(); as parsed) {
          @if (hasErrors()) {
            <section class="validation" role="alert" aria-labelledby="validation-title">
              <h3 id="validation-title">Fix these fields before importing</h3>
              <ul>
                @for (error of errorEntries(); track error.key) {
                  <li>
                    <strong>{{ label(error.key) }}:</strong> {{ error.message }}
                  </li>
                }
              </ul>
            </section>
          } @else {
            <p class="success" role="status">
              JSON is valid. {{ parsed.importedFields }} fields contain importable values.
            </p>
            @if (editing()) {
              <section class="comparison" aria-labelledby="compare-title">
                <h3 id="compare-title">Compare with existing story</h3>
                <p>Select which incoming fields may replace current values.</p>
                @for (field of changedFields(); track field.key) {
                  <label class="compare-row">
                    <input
                      type="checkbox"
                      [checked]="isSelected(field.key)"
                      (change)="toggle(field.key)"
                    />
                    <span
                      ><strong>{{ field.label }}</strong
                      ><small>Current: {{ display(existing()[field.key]) }}</small
                      ><small>Incoming: {{ display(parsed.values[field.key]) }}</small></span
                    >
                  </label>
                }
                @if (!changedFields().length) {
                  <p>No changed fields in this import.</p>
                }
              </section>
            }
          }
        }
        <footer>
          <button type="button" class="secondary" (click)="cancel()">Cancel</button>
          @if (result(); as parsed) {
            @if (!hasErrors()) {
              @if (!editing()) {
                <button type="button" class="primary" (click)="apply(false, true)">
                  Auto Fill Form
                </button>
              } @else {
                <button type="button" class="secondary" (click)="apply(true, false)">
                  Fill Empty Fields Only
                </button>
                <button
                  type="button"
                  class="primary"
                  (click)="apply(false, false)"
                  [disabled]="!selected().length"
                >
                  Replace Selected Fields
                </button>
              }
            }
          } @else {
            <button type="button" class="primary" (click)="validate()">Validate JSON</button>
          }
        </footer>
      </section>
    </div>
  `,
  styles: [
    `
      :host {
        position: fixed;
        inset: 0;
        z-index: 1100;
      }
      .backdrop {
        position: fixed;
        inset: 0;
        display: grid;
        place-items: center;
        padding: 1rem;
        background: #102a43a6;
      }
      .modal {
        position: relative;
        inset: auto;
        display: block;
        box-sizing: border-box;
        width: min(100%, 900px);
        max-height: min(92dvh, 1000px);
        overflow: auto;
        margin: 0;
        padding: clamp(1rem, 3vw, 1.5rem);
        border: 1px solid #d5e0ea;
        border-radius: 16px;
        background: #fff;
        color: #12324c;
        box-shadow: 0 24px 70px #071a2b55;
      }
      header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 1rem;
      }
      h2 {
        margin: 0.15rem 0 0.5rem;
        font-size: 1.55rem;
      }
      .eyebrow {
        margin: 0;
        color: #9a6416;
        font-size: 0.7rem;
        font-weight: 800;
        letter-spacing: 0.12em;
      }
      .icon-button {
        width: 44px;
        height: 44px;
        border: 1px solid #cbd5e1;
        border-radius: 50%;
        background: white;
        color: #12324c;
        font-size: 1.5rem;
      }
      label {
        display: block;
        margin: 0.75rem 0 0.35rem;
        font-weight: 700;
      }
      textarea {
        box-sizing: border-box;
        width: 100%;
        min-height: 260px;
        padding: 0.8rem;
        border: 1px solid #9aabbc;
        border-radius: 10px;
        font:
          0.9rem/1.5 ui-monospace,
          Consolas,
          monospace;
        resize: vertical;
      }
      button {
        min-height: 44px;
        padding: 0.65rem 0.85rem;
        border: 1px solid #b8c7d5;
        border-radius: 8px;
        background: white;
        color: #12324c;
        font: inherit;
        font-weight: 700;
        cursor: pointer;
      }
      button:focus-visible,
      textarea:focus-visible,
      input:focus-visible {
        outline: 3px solid #147bba;
        outline-offset: 2px;
      }
      .toolbar,
      footer {
        display: flex;
        flex-wrap: wrap;
        gap: 0.55rem;
        margin-top: 0.75rem;
      }
      .toolbar .secondary {
        font-size: 0.9rem;
      }
      footer {
        justify-content: flex-end;
        padding-top: 0.8rem;
        border-top: 1px solid #e1e8ef;
      }
      .primary {
        border-color: #0b9f8a;
        background: #0b9f8a;
        color: white;
      }
      .notice,
      .success {
        padding: 0.7rem 0.85rem;
        border-radius: 8px;
        background: #e9f7f3;
        color: #075c4c;
      }
      .validation {
        margin-top: 0.75rem;
        padding: 0.75rem 1rem;
        border: 1px solid #d92d20;
        border-radius: 9px;
        background: #fff7f6;
        color: #7a271a;
      }
      .validation h3,
      .comparison h3 {
        margin: 0.1rem 0 0.5rem;
        font-size: 1rem;
      }
      .comparison {
        max-height: 280px;
        overflow: auto;
        margin-top: 0.8rem;
        padding: 0.75rem;
        border: 1px solid #dce4ec;
        border-radius: 10px;
      }
      .compare-row {
        display: flex;
        gap: 0.7rem;
        padding: 0.55rem 0;
        border-bottom: 1px solid #e7edf2;
      }
      .compare-row:last-child {
        border: 0;
      }
      .compare-row input {
        width: 20px;
        height: 20px;
        flex: none;
      }
      .compare-row span {
        display: grid;
        gap: 0.2rem;
        min-width: 0;
      }
      .compare-row small {
        overflow-wrap: anywhere;
        color: #52677a;
        font-weight: 400;
      }
      @media (max-width: 600px) {
        .backdrop {
          padding: 0.35rem;
        }
        .modal {
          max-height: 96dvh;
          border-radius: 12px;
        }
        .toolbar > * {
          flex: 1 1 42%;
        }
        footer > * {
          flex: 1;
        }
        textarea {
          min-height: 200px;
        }
      }
    `,
  ],
})
export class NewsStoryImportComponent implements AfterViewInit {
  readonly categories = input.required<readonly NewsCategory[]>();
  readonly existing = input.required<NewsImportValues>();
  readonly editing = input(false);
  readonly published = input(false);
  readonly applyImport = output<NewsImportApplyEvent>();
  readonly dismissed = output<void>();

  private readonly importer = new NewsStoryImportService();
  protected readonly jsonText = signal('');
  protected readonly result = signal<NewsStoryImportResult | null>(null);
  protected readonly notice = signal('');
  protected readonly selected = signal<NewsImportField[]>([]);
  private readonly jsonInput = viewChild<ElementRef<HTMLTextAreaElement>>('jsonInput');
  protected readonly changedFields = computed(() => {
    const parsed = this.result();
    if (!parsed) return [];
    return IMPORT_FIELDS.filter(
      (field) =>
        parsed.values[field.key] !== '' && parsed.values[field.key] !== this.existing()[field.key],
    );
  });

  protected validate(): void {
    this.notice.set('');
    const parsed = this.importer.parse(this.jsonText(), this.categories());
    this.result.set(parsed);
    this.selected.set(
      this.changedFields()
        .filter((field) => field.key !== 'featured_image_path')
        .map((field) => field.key),
    );
  }

  ngAfterViewInit(): void {
    this.jsonInput()?.nativeElement.focus();
  }

  protected hasErrors(): boolean {
    return !!this.result() && Object.keys(this.result()!.errors).length > 0;
  }

  protected errorEntries(): { key: NewsImportField; message: string }[] {
    const errors = this.result()?.errors ?? {};
    return Object.entries(errors).map(([key, message]) => ({
      key: key as NewsImportField,
      message: message ?? '',
    }));
  }

  protected label(key: NewsImportField): string {
    return IMPORT_FIELDS.find((field) => field.key === key)?.label ?? key;
  }

  protected display(value: string): string {
    if (!value) return '(empty)';
    const category = this.categories().find((item) => item.id === value);
    return category ? `${category.name_en} · ${category.name_ta}` : value;
  }

  protected isSelected(key: NewsImportField): boolean {
    return this.selected().includes(key);
  }

  protected toggle(key: NewsImportField): void {
    this.selected.update((current) =>
      current.includes(key) ? current.filter((field) => field !== key) : [...current, key],
    );
  }

  protected apply(fillEmptyOnly: boolean, allFields: boolean): void {
    const parsed = this.result();
    if (!parsed || this.hasErrors()) return;
    if (this.published() && allFields) {
      this.notice.set(
        'Published content is protected. Choose fields explicitly to make form-only edits.',
      );
      return;
    }
    const fields = allFields ? IMPORT_FIELDS.map((field) => field.key) : [...this.selected()];
    this.applyImport.emit({
      values: parsed.values,
      fields,
      mode: allFields ? 'auto' : fillEmptyOnly ? 'fill-empty' : 'replace-selected',
      importedFields: fields.length,
    });
    this.notice.set(
      `${fields.length} fields applied to the form. Review changes and save manually.`,
    );
  }

  protected async paste(): Promise<void> {
    const text = await readStoryClipboard(() => navigator.clipboard.readText());
    if (text !== null) {
      this.jsonText.set(text);
      this.result.set(null);
      this.notice.set('Pasted from clipboard.');
    } else {
      this.notice.set(
        'Clipboard access was denied. Paste into the JSON box using Ctrl+V or Command+V.',
      );
    }
  }

  protected async copyTemplate(): Promise<void> {
    const category = this.categories()[0]?.slug ?? '';
    const template = JSON.stringify(
      {
        contentType: 'original_with_sources',
        headlineTa: '',
        headlineEn: '',
        summaryTa: '',
        summaryEn: '',
        articleTa: '',
        articleEn: '',
        category,
        sourceName: '',
        sourceUrl: '',
        publicByline: 'CDM360 News Desk',
        sourcePublishedAt: null,
        featuredImagePath: '',
        seoTitle: '',
        seoDescription: '',
      },
      null,
      2,
    );
    await this.copy(template, 'JSON template copied.');
  }

  protected async copyPrompt(): Promise<void> {
    const categories = this.categories()
      .map((category) => `- ${category.slug}: ${category.name_en} / ${category.name_ta}`)
      .join('\n');
    const prompt = `Create a fact-checked, bilingual local news story about Chidambaram. Do not invent facts, quotes, dates, sources, or attribution. If facts are missing, ask for them. Return only valid JSON using exactly this structure. Preserve Tamil Unicode and paragraph breaks. Use contentType "original_with_sources", "original", or "external". Use a category slug from this allowlist:\n${categories}\n\n${JSON.stringify(
      {
        contentType: 'original_with_sources',
        headlineTa: '',
        headlineEn: '',
        summaryTa: '',
        summaryEn: '',
        articleTa: '',
        articleEn: '',
        category: this.categories()[0]?.slug ?? '',
        sourceName: '',
        sourceUrl: '',
        publicByline: 'CDM360 News Desk',
        sourcePublishedAt: null,
        featuredImagePath: '',
        seoTitle: '',
        seoDescription: '',
      },
      null,
      2,
    )}`;
    await this.copy(prompt, 'ChatGPT prompt copied.');
  }

  protected cancel(): void {
    this.dismissed.emit();
  }

  protected trapFocus(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.cancel();
      return;
    }
    if (event.key !== 'Tab') return;
    const dialog = event.currentTarget as HTMLElement;
    const focusable = [
      ...dialog.querySelectorAll<HTMLElement>('button:not(:disabled),textarea,input'),
    ];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable.at(-1)!;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private async copy(text: string, success: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.notice.set(success);
    } catch {
      this.notice.set('Clipboard access was denied. Select and copy the text manually.');
    }
  }
}
