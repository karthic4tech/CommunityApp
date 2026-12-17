import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PropertyService } from './property.service';
import { PropertyListing, ListingPurpose } from './property.models';
import { AuthService } from '../core/auth/auth.service';

type SearchMode = 'sale' | 'rent' | 'lease' | 'commercial';

@Component({
  selector: 'app-property-list',
  imports: [CurrencyPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main class="page">
    <section class="hero" aria-labelledby="properties-title">
      <p class="eyebrow">CDM 360 · REAL ESTATE</p>
      <h1 id="properties-title">Find a place to call home</h1>
      <p class="intro">Buy, rent, lease, or find commercial properties directly in Chidambaram.</p>
      <a class="owner-cta" routerLink="/properties/post">List your property</a>
    </section>
    <section class="search-card" aria-label="Property search">
      <div class="tabs" role="group" aria-label="Search mode">
        @for (tab of tabs; track tab.value) {
          <button
            type="button"
            [class.selected]="mode() === tab.value"
            [attr.aria-pressed]="mode() === tab.value"
            (click)="setMode(tab.value)"
          >
            {{ tab.label }}
          </button>
        }
      </div>
      <form class="search-row" (submit)="$event.preventDefault(); load()">
        <label class="location"
          >City or locality<input
            [value]="location()"
            (input)="location.set($any($event.target).value)"
            placeholder="Chidambaram or locality"
            autocomplete="off"
        /></label>
        <label
          >Property type<select [value]="type()" (change)="type.set($any($event.target).value)">
            <option value="">All types</option>
            <option value="independent_house">Full house</option>
            <option value="apartment_flat">Flat / apartment</option>
            <option value="residential_plot">Land / plot</option>
            <option value="pg_hostel">PG / hostel</option>
            <option value="commercial_property">Commercial</option>
          </select></label
        >
        <button class="search" type="submit" [disabled]="loading()">
          <i class="bi bi-search" aria-hidden="true"></i>
          {{ loading() ? 'Searching…' : 'Search properties' }}
        </button>
      </form>
      <div class="quick-filters">
        <label
          >Minimum price<input
            type="number"
            min="0"
            [value]="min() ?? ''"
            (input)="min.set(+$any($event.target).value || null)"
        /></label>
        <label
          >Maximum price<input
            type="number"
            min="0"
            [value]="max() ?? ''"
            (input)="max.set(+$any($event.target).value || null)"
        /></label>
        @if (mode() === 'sale' || mode() === 'rent' || mode() === 'lease') {
          <label
            >BHK<select
              [value]="bhk() ?? ''"
              (change)="bhk.set(+$any($event.target).value || null)"
            >
              <option value="">Any BHK</option>
              <option value="1">1 BHK</option>
              <option value="2">2 BHK</option>
              <option value="3">3 BHK</option>
              <option value="4">4+ BHK</option>
            </select></label
          >
        }
        <button type="button" class="reset" (click)="reset()">Reset filters</button>
      </div>
    </section>
    <section class="owner-strip">
      <div>
        <strong>Are you a Property Owner?</strong>
        <p>Reach people looking for a home in your community.</p>
      </div>
      <a routerLink="/properties/post">Post a property</a>
    </section>
    <div class="results-layout">
      <aside class="sidebar">
        <h2>Refine results</h2>
        <button type="button" class="reset" (click)="reset()">Reset all</button
        ><label
          >Sort by<select [value]="sort()" (change)="sort.set($any($event.target).value); load()">
            <option value="newest">Newest</option>
            <option value="price-asc">Price: low to high</option>
            <option value="price-desc">Price: high to low</option>
          </select></label
        >
      </aside>
      <section class="results" aria-label="Property results" aria-live="polite">
        <div class="toolbar">
          <h2>
            {{ loading() ? 'Finding properties…' : properties().length + ' matching properties' }}
          </h2>
        </div>
        @if (error()) {
          <section class="empty error" role="alert">
            <h2>We couldn’t load properties</h2>
            <p>Please check your connection and try again.</p>
            <button type="button" (click)="load()">Try again</button>
          </section>
        } @else if (loading()) {
          <div class="skeleton" role="status" aria-label="Loading properties">
            <span></span><span></span><span></span>
          </div>
        } @else if (properties().length) {
          <div class="grid">
            @for (p of properties(); track p.id) {
              <article class="property-card">
                <div class="photo">
                  @if (primaryImage(p); as image) {
                    @if (image.display_url) {
                      <img
                        [src]="image.display_url"
                        [alt]="p.title"
                        loading="lazy"
                        (error)="hideBrokenImage($event)"
                      />
                    } @else {
                      <i class="bi bi-house-door" aria-hidden="true"></i>
                    }
                  } @else {
                    <i class="bi bi-house-door" aria-hidden="true"></i>
                  }
                </div>
                <div class="body">
                  <div class="card-heading">
                    <div>
                      <span class="badge"
                        >{{ p.listed_by === 'owner' ? 'Owner listed' : 'Agent listed' }} ·
                        {{ p.listing_purpose }}</span
                      >
                      <h3>{{ p.title }}</h3>
                      <p class="location-text">{{ p.location }}</p>
                    </div>
                    <button
                      class="share"
                      type="button"
                      [attr.aria-label]="'Share ' + p.title"
                      (click)="share(p)"
                    >
                      <i class="bi bi-share" aria-hidden="true"></i>
                    </button>
                  </div>
                  <div class="metrics">
                    <div>
                      <small>{{ p.listing_purpose === 'rent' ? 'Monthly rent' : 'Price' }}</small
                      ><strong>{{ p.price | currency: 'INR' : 'symbol' : '1.0-0' }}</strong>
                    </div>
                    <div>
                      <small>Built-up area</small><strong>{{ p.area_sqft }} sq ft</strong>
                    </div>
                    <div>
                      <small>Property</small><strong>{{ typeLabel(p) }}</strong>
                    </div>
                  </div>
                  <div class="specs">
                    <span>{{ p.bhk ? p.bhk + ' BHK' : 'Not specified' }}</span
                    ><span>{{ p.furnishing_status || 'Furnishing not specified' }}</span
                    ><span>{{
                      p.availability_status === 'available' ? 'Available' : 'Not specified'
                    }}</span>
                  </div>
                  <a class="details" [routerLink]="['/properties/details', p.slug]"
                    >View property details <i class="bi bi-arrow-right" aria-hidden="true"></i
                  ></a>
                  @if (canEdit(p.id)) {
                    <a class="edit-details" [routerLink]="['/properties/edit', p.id]">
                      <i class="bi bi-pencil-square" aria-hidden="true"></i>
                      Edit details
                    </a>
                  }
                </div>
              </article>
            }
          </div>
          <button class="more" type="button" (click)="next()">Load more properties</button>
        } @else {
          <section class="empty">
            <i class="bi bi-house-heart" aria-hidden="true"></i>
            <h2>No matching properties yet</h2>
            <p>
              Try another location or clear filters. New listings are added as they’re approved.
            </p>
            <button type="button" (click)="reset()">Reset all filters</button
            ><a routerLink="/properties/post">List your property</a>
            <div class="localities">
              <button type="button" (click)="chooseLocation('Chidambaram')">Chidambaram</button
              ><button type="button" (click)="chooseLocation('Annamalai Nagar')">
                Annamalai Nagar</button
              ><button type="button" (click)="chooseLocation('Bhuvanagiri')">Bhuvanagiri</button>
            </div>
          </section>
        }
      </section>
    </div>
  </main>`,
  styles: [
    `
      .page {
        max-width: 1200px;
        margin: auto;
        padding: 32px 24px 64px;
        color: #334155;
      }
      .hero {
        text-align: center;
        padding: 36px 20px 28px;
        background: linear-gradient(120deg, #e8f7f2, #eaf4ff);
        border-radius: 24px;
      }
      .eyebrow {
        color: #0d766e;
        font-weight: 800;
        letter-spacing: 0.12em;
        font-size: 0.8rem;
      }
      .hero h1 {
        color: #1d4e9e;
        font-size: clamp(2rem, 5vw, 3.3rem);
        font-weight: 800;
        margin: 8px 0;
      }
      .intro {
        color: #475569;
        font-size: 1.1rem;
        margin: 0 0 20px;
      }
      .owner-cta,
      .search,
      .details {
        background: #0d9488;
        color: white;
        text-decoration: none;
        border: 0;
        border-radius: 9px;
        padding: 12px 18px;
        font-weight: 750;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        min-height: 46px;
      }
      .search-card {
        position: relative;
        max-width: 960px;
        margin: -4px auto 24px;
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 16px;
        box-shadow: 0 12px 32px #1d4e9e16;
        padding: 0 20px 20px;
      }
      .tabs {
        display: flex;
        gap: 8px;
        border-bottom: 1px solid #e2e8f0;
        margin: 0 -4px 16px;
      }
      .tabs button {
        background: transparent;
        border: 0;
        border-bottom: 3px solid transparent;
        padding: 15px 20px;
        color: #475569;
        font-weight: 700;
      }
      .tabs button.selected {
        color: #fff;
        background: #14532d;
        border-color: #14532d;
        box-shadow: inset 0 -3px 0 #fbbf24;
      }
      .search-row {
        display: grid;
        grid-template-columns: minmax(200px, 1.5fr) minmax(160px, 1fr) auto;
        gap: 12px;
        align-items: end;
      }
      .search-row label,
      .quick-filters label,
      .sidebar label {
        display: grid;
        gap: 6px;
        font-weight: 650;
        font-size: 0.86rem;
      }
      .search-row input,
      .search-row select,
      .quick-filters input,
      .quick-filters select,
      .sidebar select {
        width: 100%;
        padding: 11px;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        background: white;
        color: #334155;
        min-height: 44px;
      }
      .quick-filters {
        display: flex;
        gap: 12px;
        align-items: end;
        margin-top: 14px;
        flex-wrap: wrap;
      }
      .quick-filters label {
        min-width: 145px;
      }
      .reset {
        border: 1px solid #1d4e9e;
        background: white;
        color: #1d4e9e;
        border-radius: 8px;
        padding: 10px 14px;
        min-height: 44px;
        font-weight: 700;
      }
      .owner-strip {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        padding: 18px 22px;
        border: 1px solid #ccede6;
        border-radius: 12px;
        background: #effaf7;
        margin: 24px 0;
      }
      .owner-strip strong {
        color: #1d4e9e;
        font-size: 1.08rem;
      }
      .owner-strip p {
        margin: 4px 0 0;
        color: #64748b;
      }
      .owner-strip a {
        border: 1px solid #1d4e9e;
        color: #1d4e9e;
        border-radius: 8px;
        padding: 10px 16px;
        text-decoration: none;
        font-weight: 700;
        white-space: nowrap;
      }
      .results-layout {
        display: grid;
        grid-template-columns: 240px minmax(0, 1fr);
        gap: 24px;
        margin-top: 28px;
      }
      .sidebar {
        align-self: start;
        position: sticky;
        top: 16px;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        background: white;
        padding: 18px;
        display: grid;
        gap: 14px;
      }
      .sidebar h2 {
        font-size: 1.1rem;
        margin: 0;
      }
      .toolbar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin: 0 0 14px;
      }
      .toolbar h2 {
        font-size: 1.15rem;
        margin: 0;
      }
      .grid {
        display: grid;
        gap: 16px;
      }
      .property-card {
        display: grid;
        grid-template-columns: 250px minmax(0, 1fr);
        border: 1px solid #e2e8f0;
        border-radius: 14px;
        background: #fff;
        overflow: hidden;
        box-shadow: 0 4px 16px #0f172a0a;
      }
      .photo {
        min-height: 220px;
        background: linear-gradient(135deg, #e2e8f0, #f1f5f9);
        display: grid;
        place-items: center;
        color: #94a3b8;
        font-size: 3.5rem;
      }
      .body {
        padding: 18px;
      }
      .card-heading {
        display: flex;
        justify-content: space-between;
        gap: 12px;
      }
      .badge {
        font-size: 0.78rem;
        color: #0f766e;
        font-weight: 750;
        text-transform: capitalize;
      }
      .body h3 {
        font-size: 1.2rem;
        color: #1d4e9e;
        margin: 5px 0;
      }
      .location-text {
        color: #64748b;
        margin: 0;
      }
      .share {
        width: 42px;
        height: 42px;
        border: 1px solid #e2e8f0;
        border-radius: 50%;
        background: #fff;
        color: #1d4e9e;
      }
      .metrics {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        margin: 18px 0;
        padding: 14px 0;
        border-block: 1px solid #e2e8f0;
        gap: 8px;
      }
      .metrics div {
        display: grid;
        gap: 5px;
      }
      .metrics small {
        color: #64748b;
      }
      .metrics strong {
        font-size: 0.94rem;
      }
      .specs {
        display: flex;
        gap: 8px 18px;
        flex-wrap: wrap;
        color: #475569;
        font-size: 0.9rem;
        margin-bottom: 16px;
      }
      .details {
        font-size: 0.9rem;
      }
      .edit-details {
        display: inline-flex;
        min-height: 44px;
        align-items: center;
        gap: 0.45rem;
        margin: 0.65rem 0 0 0.5rem;
        padding: 0.65rem 0.8rem;
        border: 1px solid #1756a9;
        border-radius: 8px;
        color: #1756a9;
        font-size: 0.9rem;
        font-weight: 750;
        text-decoration: none;
      }
      .empty {
        text-align: center;
        padding: 56px 16px;
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 14px;
      }
      .empty > i {
        font-size: 2.5rem;
        color: #0d9488;
      }
      .empty h2 {
        color: #1d4e9e;
      }
      .empty button,
      .empty a {
        display: inline-block;
        margin: 8px;
        padding: 10px 14px;
        border: 1px solid #1d4e9e;
        border-radius: 8px;
        background: white;
        color: #1d4e9e;
        text-decoration: none;
        font-weight: 700;
      }
      .localities {
        display: flex;
        justify-content: center;
        gap: 8px;
        flex-wrap: wrap;
        margin-top: 16px;
      }
      .localities button {
        border-radius: 20px;
      }
      .error {
        color: #7f1d1d;
      }
      .skeleton {
        display: grid;
        gap: 14px;
      }
      .skeleton span {
        height: 190px;
        border-radius: 12px;
        background: linear-gradient(90deg, #f1f5f9, #e2e8f0, #f1f5f9);
        animation: pulse 1.5s infinite;
      }
      @keyframes pulse {
        50% {
          opacity: 0.55;
        }
      }
      .more {
        display: block;
        margin: 18px auto;
        background: #1d4e9e;
        color: white;
        border: 0;
        border-radius: 8px;
        padding: 12px 18px;
        min-height: 44px;
      }
      @media (max-width: 760px) {
        .page {
          padding: 16px 14px 40px;
        }
        .hero {
          padding: 28px 16px;
        }
        .search-card {
          padding: 0 14px 14px;
          margin: 12px auto 20px;
        }
        .tabs {
          overflow-x: auto;
        }
        .tabs button {
          flex: 1;
          padding: 13px 10px;
        }
        .search-row {
          grid-template-columns: 1fr;
        }
        .search {
          width: 100%;
        }
        .quick-filters > * {
          flex: 1 1 42%;
        }
        .owner-strip {
          align-items: flex-start;
          flex-direction: column;
        }
        .owner-strip a {
          width: 100%;
          text-align: center;
        }
        .results-layout {
          grid-template-columns: 1fr;
        }
        .sidebar {
          position: static;
          grid-template-columns: 1fr 1fr;
        }
        .sidebar h2 {
          grid-column: 1/-1;
        }
        .property-card {
          grid-template-columns: 1fr;
        }
        .photo {
          min-height: 210px;
        }
        .metrics {
          gap: 4px;
        }
        .metrics strong {
          font-size: 0.84rem;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        *,
        *::before,
        *::after {
          animation-duration: 0.01ms !important;
          scroll-behavior: auto !important;
        }
      }
    `,
  ],
})
export class PropertyListComponent {
  private readonly service = inject(PropertyService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly tabs: { value: SearchMode; label: string }[] = [
    { value: 'sale', label: 'Buy' },
    { value: 'rent', label: 'Rent' },
    { value: 'lease', label: 'Lease' },
    { value: 'commercial', label: 'Commercial' },
  ];
  readonly mode = signal<SearchMode>('sale');
  readonly location = signal('');
  readonly type = signal('');
  readonly bhk = signal<number | null>(null);
  readonly min = signal<number | null>(null);
  readonly max = signal<number | null>(null);
  readonly sort = signal('newest');
  readonly page = signal(0);
  readonly properties = signal<PropertyListing[]>([]);
  private readonly editablePropertyIds = signal<ReadonlySet<string>>(new Set());
  readonly loading = signal(true);
  readonly error = signal(false);
  constructor() {
    this.route.queryParamMap.subscribe((params) => {
      const mode = params.get('mode');
      if (['sale', 'rent', 'lease', 'commercial'].includes(mode ?? ''))
        this.mode.set(mode as SearchMode);
      this.location.set(params.get('location') ?? '');
      this.type.set(params.get('type') ?? '');
      this.bhk.set(Number(params.get('bhk')) || null);
      this.min.set(Number(params.get('min')) || null);
      this.max.set(Number(params.get('max')) || null);
      this.sort.set(params.get('sort') ?? 'newest');
      void this.load(false);
    });
  }
  setMode(value: SearchMode): void {
    this.mode.set(value);
    this.type.set(value === 'commercial' ? 'commercial_property' : '');
    this.bhk.set(null);
    void this.load();
  }
  async load(sync = true): Promise<void> {
    if (sync)
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: {
          mode: this.mode(),
          location: this.location() || null,
          type: this.type() || null,
          bhk: this.bhk(),
          min: this.min(),
          max: this.max(),
          sort: this.sort(),
        },
        queryParamsHandling: 'merge',
      });
    this.loading.set(true);
    this.error.set(false);
    try {
      this.properties.set(
        await this.service.list({
          purpose: this.mode() === 'commercial' ? undefined : (this.mode() as ListingPurpose),
          location: this.location(),
          type: this.type(),
          min: this.min() ?? undefined,
          max: this.max() ?? undefined,
          bhk: this.bhk() ?? undefined,
          sort: this.sort(),
          page: 0,
        }),
      );
      await this.loadEditPermissions(this.properties());
      this.page.set(0);
    } catch (error) {
      this.error.set(true);
      this.logFailure('list', error);
    } finally {
      this.loading.set(false);
    }
  }
  async next(): Promise<void> {
    const page = this.page() + 1;
    try {
      const rows = await this.service.list({
        purpose: this.mode() === 'commercial' ? undefined : (this.mode() as ListingPurpose),
        location: this.location(),
        type: this.type(),
        min: this.min() ?? undefined,
        max: this.max() ?? undefined,
        bhk: this.bhk() ?? undefined,
        sort: this.sort(),
        page,
      });
      this.properties.update((current) => [...current, ...rows]);
      await this.loadEditPermissions(rows);
      this.page.set(page);
    } catch (error) {
      this.error.set(true);
      this.logFailure('next-page', error);
    }
  }
  reset(): void {
    this.location.set('');
    this.type.set(this.mode() === 'commercial' ? 'commercial_property' : '');
    this.min.set(null);
    this.max.set(null);
    this.bhk.set(null);
    this.sort.set('newest');
    void this.load();
  }
  chooseLocation(location: string): void {
    this.location.set(location);
    void this.load();
  }
  typeLabel(p: PropertyListing): string {
    return p.property_type.replaceAll('_', ' ');
  }
  protected primaryImage(p: PropertyListing) {
    return p.property_images?.find((image) => image.is_primary) ?? p.property_images?.[0] ?? null;
  }
  protected hideBrokenImage(event: Event): void {
    if (event.target instanceof HTMLImageElement) event.target.hidden = true;
  }
  protected canEdit(propertyId: string): boolean {
    return this.auth.isAdmin() || this.editablePropertyIds().has(propertyId);
  }
  share(p: PropertyListing): void {
    void navigator.clipboard?.writeText(
      new URL(`/properties/details/${p.slug}`, location.origin).href,
    );
  }
  private logFailure(operation: string, error: unknown): void {
    const value = error as { code?: unknown; status?: unknown };
    console.error('[CDM 360 properties] Request failed', {
      operation,
      code: typeof value?.code === 'string' ? value.code : undefined,
      httpStatus: typeof value?.status === 'number' ? value.status : undefined,
    });
  }
  private async loadEditPermissions(rows: PropertyListing[]): Promise<void> {
    const results = await Promise.all(
      rows.map(async (row) => {
        try {
          return (await this.service.canEdit(row.id)) ? row.id : null;
        } catch {
          return null;
        }
      }),
    );
    this.editablePropertyIds.update((current) => {
      const next = new Set(current);
      for (const id of results) if (id) next.add(id);
      return next;
    });
  }
}
