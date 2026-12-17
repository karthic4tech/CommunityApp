import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PropertyService } from './property.service';
import { PropertyListing, PublicPropertyContact } from './property.models';
import { SeoService } from '../core/services/seo.service';
import { AuthService } from '../core/auth/auth.service';

@Component({
  selector: 'app-property-details',
  imports: [CurrencyPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (property(); as item) {
      <main class="detail">
        <p><a routerLink="/properties">← Properties</a></p>
        <p class="badge">{{ item.listing_purpose }} · {{ item.listed_by }}</p>
        <h1>{{ item.title }}</h1>
        <strong class="price">{{ item.price | currency: 'INR' : 'symbol' : '1.0-0' }}</strong>
        @if (images().length) {
          <section class="gallery" aria-label="Property photos">
            <div class="gallery-stage">
              @if (activeImage(); as photo) {
                <button
                  class="photo-button"
                  type="button"
                  [attr.aria-label]="'Open photo ' + (activeIndex() + 1) + ' full screen'"
                  (click)="openViewer(activeIndex(), viewer)"
                >
                  <img
                    [src]="photo.display_url || ''"
                    [alt]="item.title + ' — photo ' + (activeIndex() + 1)"
                    fetchpriority="high"
                    (error)="hideBrokenImage($event)"
                  />
                </button>
                @if (images().length > 1) {
                  <button
                    class="gallery-arrow previous"
                    type="button"
                    aria-label="Previous photo"
                    (click)="showPrevious()"
                  >
                    ‹
                  </button>
                  <button
                    class="gallery-arrow next"
                    type="button"
                    aria-label="Next photo"
                    (click)="showNext()"
                  >
                    ›
                  </button>
                  <p class="gallery-count" aria-live="polite">
                    {{ activeIndex() + 1 }} / {{ images().length }}
                  </p>
                }
              }
            </div>
          </section>
          <dialog
            #viewer
            class="photo-viewer"
            aria-label="Property photo viewer"
            (click)="closeOnBackdrop($event, viewer)"
            (keydown)="viewerKeydown($event)"
          >
            <button
              class="viewer-close"
              type="button"
              aria-label="Close photo viewer"
              (click)="viewer.close()"
            >
              ×
            </button>
            @if (activeImage(); as photo) {
              <img
                class="viewer-photo"
                [src]="photo.display_url || ''"
                [alt]="item.title + ' — photo ' + (activeIndex() + 1)"
                [style.transform]="'scale(' + zoom() + ')'"
              />
            }
            @if (images().length > 1) {
              <button
                class="viewer-arrow previous"
                type="button"
                aria-label="Previous photo"
                (click)="showPrevious()"
              >
                ‹
              </button>
              <button
                class="viewer-arrow next"
                type="button"
                aria-label="Next photo"
                (click)="showNext()"
              >
                ›
              </button>
              <p class="viewer-count" aria-live="polite">
                {{ activeIndex() + 1 }} / {{ images().length }}
              </p>
            }
            <div class="viewer-tools" aria-label="Zoom controls">
              <button
                type="button"
                aria-label="Zoom in"
                [disabled]="zoom() >= 3"
                (click)="zoomBy(0.5)"
              >
                +
              </button>
              <button
                type="button"
                aria-label="Zoom out"
                [disabled]="zoom() <= 1"
                (click)="zoomBy(-0.25)"
              >
                −
              </button>
              <output class="zoom-level" aria-live="polite">{{ zoom() * 100 }}%</output>
              <button type="button" aria-label="Reset zoom" (click)="zoom.set(1)">↺</button>
            </div>
          </dialog>
        }
        <section class="specs" aria-label="Property details">
          <span>{{ item.location }}</span>
          <span>{{ item.area_sqft }} sq ft</span>
          @if (item.bhk) {
            <span>{{ item.bhk }} BHK</span>
          }
          <span>{{ item.property_type.replaceAll('_', ' ') }}</span>
        </section>
        @if (canEdit()) {
          <a class="edit-link" [routerLink]="['/properties/edit', item.id]"
            >Edit property details</a
          >
        }
        @if (item.description) {
          <p class="description">{{ item.description }}</p>
        }
        @if (item.google_maps_url) {
          <a
            class="map-link"
            [href]="item.google_maps_url"
            target="_blank"
            rel="noopener noreferrer"
            >Open map</a
          >
        }

        @if (contactLoading()) {
          <p class="contact-state" role="status">Loading owner contact options…</p>
        } @else if (contact(); as details) {
          <section class="contact-card" aria-label="Contact property owner">
            <p>Contact {{ details.contact_name }}</p>
            <div class="actions">
              <a class="call" [href]="'tel:' + phoneHref(details.mobile_number)">
                <span aria-hidden="true">☎</span> Call {{ item.listed_by }}
              </a>
              @if (whatsappNumber(details)) {
                <a
                  class="whatsapp"
                  [href]="whatsappUrl(item, details)"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span aria-hidden="true">◉</span> WhatsApp
                </a>
              }
            </div>
          </section>
        } @else {
          <p class="contact-state">
            {{ contactError() || 'Contact details are not publicly available.' }}
          </p>
        }
        <button class="share" type="button" (click)="share(item)">Share property</button>
      </main>
    } @else if (loading()) {
      <main class="detail"><p role="status">Loading property…</p></main>
    } @else {
      <main class="detail">
        <h1>Property unavailable</h1>
        <p>This listing may have been removed or is no longer available.</p>
      </main>
    }
  `,
  styles: [
    `
      .detail {
        max-width: 900px;
        margin: auto;
        padding: 2rem 1rem 4rem;
        color: var(--cdm-navy);
      }
      h1 {
        margin: 0.5rem 0;
        font-size: clamp(2rem, 5vw, 3rem);
      }
      .badge {
        color: #1756a9;
        text-transform: capitalize;
      }
      .price {
        display: block;
        margin: 1rem 0 1.5rem;
        font-size: 1.5rem;
      }
      .gallery {
        margin: 1.2rem 0;
      }
      .gallery-stage {
        position: relative;
        height: clamp(260px, 58vw, 540px);
        overflow: hidden;
        border-radius: 14px;
        background: #0b0b0b;
      }
      .photo-button {
        display: block;
        width: 100%;
        height: 100%;
        padding: 0;
        border: 0;
        background: none;
        cursor: zoom-in;
      }
      .photo-button img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .gallery-arrow,
      .viewer-arrow,
      .viewer-close,
      .viewer-tools button {
        display: grid;
        place-items: center;
        width: 48px;
        height: 48px;
        border: 0;
        border-radius: 50%;
        background: rgb(0 0 0 / 0.58);
        color: #fff;
        font-size: 1.6rem;
        cursor: pointer;
      }
      .gallery-arrow {
        position: absolute;
        top: 50%;
        transform: translateY(-50%);
      }
      .gallery-arrow.previous,
      .viewer-arrow.previous {
        left: 1rem;
      }
      .gallery-arrow.next,
      .viewer-arrow.next {
        right: 1rem;
      }
      .gallery-count,
      .viewer-count {
        position: absolute;
        left: 50%;
        bottom: 0.75rem;
        margin: 0;
        padding: 0.35rem 0.8rem;
        border-radius: 99px;
        background: rgb(0 0 0 / 0.6);
        color: #fff;
        transform: translateX(-50%);
      }
      .photo-viewer {
        position: fixed;
        inset: 0;
        box-sizing: border-box;
        width: auto;
        height: auto;
        max-width: none;
        max-height: none;
        margin: 0;
        padding: 0;
        overflow: hidden;
        border: 0;
        background: #000;
        color: #fff;
      }
      .photo-viewer[open] {
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .photo-viewer::backdrop {
        background: #000;
      }
      .viewer-photo {
        display: block;
        width: auto;
        height: auto;
        max-width: 100vw;
        max-height: 100dvh;
        object-fit: contain;
        transition: transform 0.15s ease;
      }
      .viewer-close {
        position: absolute;
        z-index: 1;
        top: 1rem;
        right: 1rem;
      }
      .viewer-arrow {
        position: absolute;
        top: 50%;
        z-index: 2;
        transform: translateY(-50%);
      }
      .viewer-count {
        z-index: 2;
        bottom: 1rem;
      }
      .viewer-tools {
        position: absolute;
        z-index: 3;
        right: 1rem;
        bottom: 1rem;
        display: grid;
        gap: 0.5rem;
        pointer-events: auto;
      }
      .viewer-tools button {
        width: 42px;
        height: 42px;
        font-size: 1rem;
      }
      .viewer-tools button:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }
      .zoom-level {
        padding: 0.3rem;
        border-radius: 6px;
        background: rgb(0 0 0 / 0.65);
        color: #fff;
        font-size: 0.75rem;
        text-align: center;
      }
      :is(
        .photo-button,
        .gallery-arrow,
        .viewer-arrow,
        .viewer-close,
        .viewer-tools button
      ):focus-visible {
        outline: 3px solid #fff;
        outline-offset: 3px;
      }
      .specs,
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        margin: 1.5rem 0;
      }
      .specs span {
        padding: 0.7rem 1rem;
        background: #f1f5f9;
        border-radius: 9px;
      }
      .description {
        white-space: pre-line;
        line-height: 1.7;
      }
      .map-link {
        display: inline-flex;
        min-height: 44px;
        align-items: center;
        color: #0755a2;
        font-weight: 700;
      }
      .contact-card {
        margin: 1.5rem 0;
        padding: 1rem;
        border: 1px solid #dce4ec;
        border-radius: 12px;
        background: #fff;
      }
      .contact-card p {
        margin: 0.2rem 0 0.7rem;
        font-weight: 700;
      }
      .actions {
        margin: 0.5rem 0 0;
      }
      .actions a,
      .share {
        display: inline-flex;
        min-height: 46px;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        padding: 0.7rem 1rem;
        border: 0;
        border-radius: 8px;
        color: #fff;
        font: inherit;
        font-weight: 750;
        text-decoration: none;
        cursor: pointer;
      }
      .call {
        background: #1756a9;
      }
      .whatsapp {
        background: #128c4a;
      }
      .share {
        background: #087c68;
      }
      .contact-state {
        color: #52677a;
      }
      :is(a, button):focus-visible {
        outline: 3px solid #147bba;
        outline-offset: 3px;
      }
      @media (max-width: 560px) {
        .gallery-stage {
          height: clamp(240px, 70vw, 420px);
        }
        .gallery-arrow,
        .viewer-arrow {
          width: 42px;
          height: 42px;
        }
        .gallery-arrow.previous,
        .viewer-arrow.previous {
          left: 0.5rem;
        }
        .gallery-arrow.next,
        .viewer-arrow.next {
          right: 0.5rem;
        }
        .edit-link {
          display: inline-flex;
          min-height: 44px;
          align-items: center;
          margin: 0.25rem 0 1rem;
          color: #0755a2;
          font-weight: 700;
        }
        .gallery .primary-image {
          grid-column: auto;
        }
      }
    `,
  ],
})
export class PropertyDetailsComponent {
  private readonly service = inject(PropertyService);
  private readonly route = inject(ActivatedRoute);
  private readonly seo = inject(SeoService);
  private readonly auth = inject(AuthService);

  protected readonly property = signal<PropertyListing | null>(null);
  protected readonly images = signal<NonNullable<PropertyListing['property_images']>>([]);
  protected readonly activeIndex = signal(0);
  protected readonly activeImage = computed(() => this.images()[this.activeIndex()] ?? null);
  protected readonly zoom = signal(1);
  protected readonly contact = signal<PublicPropertyContact | null>(null);
  protected readonly canEdit = signal(false);
  protected readonly loading = signal(true);
  protected readonly contactLoading = signal(false);
  protected readonly contactError = signal('');

  constructor() {
    const slug = this.route.snapshot.paramMap.get('slug');
    if (slug) void this.load(slug);
    else this.loading.set(false);
  }

  protected hideBrokenImage(event: Event): void {
    if (event.target instanceof HTMLImageElement) event.target.hidden = true;
  }

  protected showPrevious(): void {
    this.activeIndex.update((index) => (index - 1 + this.images().length) % this.images().length);
    this.zoom.set(1);
  }

  protected showNext(): void {
    this.activeIndex.update((index) => (index + 1) % this.images().length);
    this.zoom.set(1);
  }

  protected openViewer(index: number, dialog: HTMLDialogElement): void {
    this.activeIndex.set(index);
    this.zoom.set(1);
    dialog.showModal();
  }

  protected closeOnBackdrop(event: MouseEvent, dialog: HTMLDialogElement): void {
    if (event.target === dialog) dialog.close();
  }

  protected viewerKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft' && this.images().length > 1) {
      event.preventDefault();
      this.showPrevious();
    } else if (event.key === 'ArrowRight' && this.images().length > 1) {
      event.preventDefault();
      this.showNext();
    }
  }

  protected zoomBy(amount: number): void {
    this.zoom.update((value) => Math.min(3, Math.max(1, Number((value + amount).toFixed(2)))));
  }

  protected phoneHref(value: string): string {
    return value.replace(/[^\d+]/g, '');
  }

  protected whatsappNumber(contact: PublicPropertyContact): string {
    return (contact.whatsapp_number || contact.mobile_number).replace(/\D/g, '');
  }

  protected whatsappUrl(item: PropertyListing, details: PublicPropertyContact): string {
    const number = this.whatsappNumber(details);
    const text = `Hello, I am interested in ${item.title}: https://cdm360.in/properties/details/${item.slug}`;
    return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
  }

  protected async share(item: PropertyListing): Promise<void> {
    const url = globalThis.location?.href ?? `https://cdm360.in/properties/details/${item.slug}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      await navigator.share({ title: item.title, url });
    } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(url);
    }
  }

  private async load(slug: string): Promise<void> {
    this.loading.set(true);
    try {
      const row = await this.service.bySlug(slug);
      this.property.set(row);
      this.images.set(
        [...(row?.property_images ?? [])].sort(
          (left, right) =>
            Number(right.is_primary) - Number(left.is_primary) ||
            left.sort_order - right.sort_order,
        ),
      );
      if (!row) return;
      this.canEdit.set(this.auth.isAdmin());

      try {
        this.canEdit.set(this.auth.isAdmin() || (await this.service.canEdit(row.id)));
      } catch {
        this.canEdit.set(false);
      }

      this.seo.update({
        title: `${row.title} | CDM360 Properties`,
        description: `${row.listing_purpose} property in ${row.location} · ${row.area_sqft} sq ft.`,
        path: `/properties/details/${row.slug}`,
        structuredData: {
          '@context': 'https://schema.org',
          '@type': 'RealEstateListing',
          name: row.title,
          description: row.description,
          url: `https://cdm360.in/properties/details/${row.slug}`,
          offers: { '@type': 'Offer', price: row.price, priceCurrency: 'INR' },
        },
      });

      this.contactLoading.set(true);
      try {
        this.contact.set(await this.service.publicContact(row.id));
      } catch {
        this.contactError.set(
          'Contact options are temporarily unavailable. Please try again later.',
        );
      } finally {
        this.contactLoading.set(false);
      }
    } finally {
      this.loading.set(false);
    }
  }
}
