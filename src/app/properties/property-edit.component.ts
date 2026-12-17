import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PropertyService } from './property.service';
import {
  ListingPurpose,
  PROPERTY_TYPES,
  PropertyEditDetails,
  PropertyType,
  PropertyListing,
} from './property.models';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_SOURCE_IMAGE_SIZE = 20 * 1024 * 1024;
const MAX_COMPRESSED_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_PROPERTY_IMAGES = 5;

@Component({
  selector: 'app-property-edit',
  imports: [ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="editor">
      <a routerLink="/properties">← Properties</a>
      @if (loading()) {
        <p role="status">Loading property details…</p>
      } @else if (error() && !loaded()) {
        <h1>Unable to edit property</h1>
        <p class="error" role="alert">{{ error() }}</p>
      } @else {
        <h1>Edit property details</h1>
        <p>
          Update the listing information below. Changes to an approved property remain published.
        </p>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        @if (success()) {
          <p class="success" role="status">{{ success() }}</p>
        }
        <form [formGroup]="form" (ngSubmit)="save()">
          <label
            >Listing purpose
            <select formControlName="listing_purpose" required>
              <option value="sale">Sale</option>
              <option value="rent">Rent</option>
              <option value="lease">Lease</option>
            </select>
          </label>
          <label
            >Property type
            <select formControlName="property_type" required>
              @for (type of types; track type.value) {
                <option [value]="type.value">{{ type.label }}</option>
              }
            </select>
          </label>
          <label
            >Title<input formControlName="title" required minlength="3" maxlength="160"
          /></label>
          <label
            >Description<textarea
              formControlName="description"
              maxlength="10000"
              rows="4"
            ></textarea>
          </label>
          <label
            >Expected price (₹)<input type="number" formControlName="price" min="1" required
          /></label>
          @if (form.controls.listing_purpose.value === 'rent') {
            <label
              >Deposit (₹)<input type="number" formControlName="deposit_amount" min="0" required
            /></label>
          }
          <label
            >Area (sq ft)<input type="number" formControlName="area_sqft" min="1" required
          /></label>
          @if (hasBhk()) {
            <label
              >BHK<input type="number" formControlName="bhk" min="1" max="20" required
            /></label>
          }
          <label
            >Furnishing
            <select formControlName="furnishing_status">
              <option value="">Not specified</option>
              <option value="unfurnished">Unfurnished</option>
              <option value="semi_furnished">Semi-furnished</option>
              <option value="fully_furnished">Fully furnished</option>
            </select>
          </label>
          <label
            >Public location<input
              formControlName="location"
              required
              minlength="2"
              maxlength="160"
          /></label>
          <label>Exact address<textarea formControlName="address"></textarea></label>
          <label>Google Maps URL<input type="url" formControlName="google_maps_url" /></label>
          <label
            >Contact name<input formControlName="contact_name" required maxlength="120"
          /></label>
          <label>Mobile number<input type="tel" formControlName="mobile_number" required /></label>
          <label
            >WhatsApp number (optional)<input type="tel" formControlName="whatsapp_number"
          /></label>
          <label
            >Listed by
            <select formControlName="listed_by" required>
              <option value="owner">Owner</option>
              <option value="agent">Agent</option>
            </select>
          </label>
          <section class="photo-manager" aria-labelledby="photo-heading">
            <h2 id="photo-heading">Property photos</h2>
            <p class="note">
              Photos are resized and compressed to WebP before upload (up to 1600 px, max 5 MB).
              {{ remainingPhotoSlots() }} photo slot{{
                remainingPhotoSlots() === 1 ? '' : 's'
              }}
              remaining.
            </p>
            @if (existingImages().length) {
              <div class="photo-grid" aria-label="Current property photos">
                @for (image of existingImages(); track image.storage_path; let index = $index) {
                  <figure>
                    @if (image.display_url) {
                      <img
                        [src]="image.display_url"
                        [alt]="'Current property photo ' + (index + 1)"
                      />
                    } @else {
                      <div class="image-unavailable">Photo unavailable</div>
                    }
                    @if (image.is_primary) {
                      <figcaption>Primary photo</figcaption>
                    }
                  </figure>
                }
              </div>
            } @else {
              <p class="note">No photos have been added to this property yet.</p>
            }
            <label class="photo-picker">
              Add photos
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                [disabled]="remainingPhotoSlots() === 0 || compressingPhotos()"
                (change)="onPhotoSelection($event)"
              />
            </label>
            @if (compressingPhotos()) {
              <p role="status">Compressing photos to WebP…</p>
            }
            @if (photoError()) {
              <p class="error" role="alert">{{ photoError() }}</p>
            }
            @if (selectedPhotos().length) {
              <div class="photo-grid" aria-label="Photos ready to upload">
                @for (photo of selectedPhotos(); track photo.preview; let index = $index) {
                  <figure>
                    <img [src]="photo.preview" [alt]="'New compressed photo ' + (index + 1)" />
                    <figcaption>
                      {{ photo.file.name }} · {{ formatBytes(photo.file.size) }} · WebP
                    </figcaption>
                    <button type="button" class="remove-photo" (click)="removePhoto(index)">
                      Remove
                    </button>
                  </figure>
                }
              </div>
            }
          </section>
          <p class="note">Contact-publication consent can’t be changed from this form.</p>
          <div class="actions">
            <a class="cancel" [routerLink]="['/properties/details', slug()]">Cancel</a>
            <button type="submit" [disabled]="saving() || form.invalid || compressingPhotos()">
              {{
                saving()
                  ? 'Saving…'
                  : selectedPhotos().length
                    ? 'Save details and photos'
                    : 'Save changes'
              }}
            </button>
          </div>
        </form>
      }
    </main>
  `,
  styles: [
    `
      .editor {
        width: min(100% - 2rem, 900px);
        margin: auto;
        padding: 1.5rem 0 4rem;
        color: #12324c;
      }
      h1 {
        margin: 0.8rem 0 0.3rem;
        font-size: clamp(2rem, 5vw, 2.7rem);
      }
      form {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 1rem;
        margin-top: 1.2rem;
      }
      label {
        display: grid;
        align-content: start;
        gap: 0.35rem;
        font-weight: 700;
      }
      input,
      textarea,
      select {
        box-sizing: border-box;
        width: 100%;
        min-height: 44px;
        padding: 0.65rem 0.75rem;
        border: 1px solid #b8c7d5;
        border-radius: 8px;
        background: #fff;
        color: #12324c;
        font: inherit;
      }
      textarea {
        resize: vertical;
      }
      .note,
      .actions,
      .photo-manager {
        grid-column: 1/-1;
      }
      .note {
        color: #52677a;
        font-size: 0.9rem;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 0.7rem;
      }
      .photo-manager {
        display: grid;
        gap: 0.75rem;
        padding: 1rem;
        border: 1px solid #dce4ec;
        border-radius: 12px;
        background: #f8fafc;
      }
      .photo-manager h2 {
        margin: 0;
        font-size: 1.1rem;
      }
      .photo-manager .note {
        grid-column: auto;
        margin: 0;
      }
      .photo-picker {
        display: grid;
        gap: 0.4rem;
        max-width: 420px;
      }
      .photo-picker input {
        padding: 0.55rem;
      }
      .photo-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 0.7rem;
      }
      .photo-grid figure {
        min-width: 0;
        margin: 0;
        padding: 0.5rem;
        border: 1px solid #dce4ec;
        border-radius: 10px;
        background: #fff;
      }
      .photo-grid img,
      .image-unavailable {
        display: block;
        width: 100%;
        aspect-ratio: 4/3;
        object-fit: cover;
        border-radius: 6px;
        background: #e2e8f0;
      }
      .image-unavailable {
        display: grid;
        place-items: center;
        color: #52677a;
        font-size: 0.85rem;
      }
      figcaption {
        margin-top: 0.35rem;
        color: #52677a;
        font-size: 0.78rem;
        overflow-wrap: anywhere;
      }
      .remove-photo {
        min-height: 36px;
        margin-top: 0.4rem;
        padding: 0.35rem 0.6rem;
        border: 1px solid #a12d2d;
        border-radius: 6px;
        background: #fff;
        color: #8b1e16;
        font: inherit;
        font-weight: 700;
      }
      .actions button,
      .cancel {
        display: inline-flex;
        min-height: 44px;
        align-items: center;
        justify-content: center;
        padding: 0.65rem 1rem;
        border: 1px solid #087c68;
        border-radius: 8px;
        background: #087c68;
        color: #fff;
        font: inherit;
        font-weight: 750;
        text-decoration: none;
        cursor: pointer;
      }
      .cancel {
        border-color: #b8c7d5;
        background: #fff;
        color: #12324c;
      }
      button:disabled {
        opacity: 0.55;
        cursor: not-allowed;
      }
      .error {
        color: #8b1e16;
      }
      .success {
        padding: 0.75rem;
        border-radius: 8px;
        background: #e9f7f3;
        color: #075c4c;
      }
      :is(a, button, input, textarea, select):focus-visible {
        outline: 3px solid #147bba;
        outline-offset: 2px;
      }
      @media (max-width: 600px) {
        form {
          grid-template-columns: 1fr;
        }
        .note,
        .photo-manager,
        .actions {
          grid-column: auto;
        }
      }
    `,
  ],
})
export class PropertyEditComponent {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(PropertyService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly types = PROPERTY_TYPES;
  protected readonly id = this.route.snapshot.paramMap.get('id') ?? '';
  protected readonly slug = signal('');
  protected readonly loading = signal(true);
  protected readonly loaded = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly success = signal('');
  protected readonly existingImages = signal<NonNullable<PropertyListing['property_images']>>([]);
  protected readonly selectedPhotos = signal<{ file: File; preview: string }[]>([]);
  protected readonly photoError = signal('');
  protected readonly compressingPhotos = signal(false);
  protected readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(160)]],
    description: ['', Validators.maxLength(10000)],
    listing_purpose: ['sale' as ListingPurpose, Validators.required],
    property_type: ['independent_house' as PropertyType, Validators.required],
    price: [1, [Validators.required, Validators.min(1)]],
    deposit_amount: [0, Validators.min(0)],
    area_sqft: [1, [Validators.required, Validators.min(1)]],
    bhk: [1, [Validators.required, Validators.min(1), Validators.max(20)]],
    furnishing_status: [''],
    location: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(160)]],
    address: [''],
    google_maps_url: [''],
    contact_name: ['', [Validators.required, Validators.maxLength(120)]],
    mobile_number: ['', [Validators.required, Validators.pattern(/^[+]?[0-9 ()-]{7,20}$/)]],
    whatsapp_number: [''],
    listed_by: ['owner' as 'owner' | 'agent', Validators.required],
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.releasePhotoPreviews());
    void this.load();
  }

  protected remainingPhotoSlots(): number {
    return Math.max(
      0,
      MAX_PROPERTY_IMAGES - this.existingImages().length - this.selectedPhotos().length,
    );
  }

  protected formatBytes(bytes: number): string {
    return bytes < 1024 * 1024
      ? `${Math.max(1, Math.round(bytes / 1024))} KB`
      : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  protected async onPhotoSelection(event: Event): Promise<void> {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const files = Array.from(input.files ?? []);
    input.value = '';
    this.photoError.set('');
    if (files.length > this.remainingPhotoSlots()) {
      this.photoError.set(`You can add up to ${this.remainingPhotoSlots()} more photo(s).`);
      return;
    }
    const invalid = files.find((file) => !ALLOWED_IMAGE_TYPES.has(file.type));
    if (invalid) {
      this.photoError.set(`${invalid.name}: choose a JPEG, PNG or WebP image.`);
      return;
    }
    const tooLarge = files.find((file) => file.size > MAX_SOURCE_IMAGE_SIZE);
    if (tooLarge) {
      this.photoError.set(`${tooLarge.name}: source photos must be smaller than 20 MB.`);
      return;
    }

    this.compressingPhotos.set(true);
    try {
      const compressed = await Promise.all(files.map((file) => this.compressToWebp(file)));
      this.selectedPhotos.update((current) => [
        ...current,
        ...compressed.map((file) => ({ file, preview: URL.createObjectURL(file) })),
      ]);
    } catch (error) {
      this.photoError.set(
        error instanceof Error ? error.message : 'Unable to compress these photos.',
      );
    } finally {
      this.compressingPhotos.set(false);
    }
  }

  protected removePhoto(index: number): void {
    this.selectedPhotos.update((current) => {
      const removed = current[index];
      if (removed) URL.revokeObjectURL(removed.preview);
      return current.filter((_, itemIndex) => itemIndex !== index);
    });
  }

  protected hasBhk(): boolean {
    return ['independent_house', 'apartment_flat', 'pg_hostel'].includes(
      this.form.controls.property_type.value,
    );
  }

  protected async save(): Promise<void> {
    this.error.set('');
    this.success.set('');
    this.form.markAllAsTouched();
    if (!this.id || this.form.invalid) return;
    this.saving.set(true);
    try {
      const raw = this.form.getRawValue();
      await this.api.updateDetails(this.id, {
        ...raw,
        description: raw.description.trim(),
        location: raw.location.trim(),
        address: raw.address.trim() || null,
        google_maps_url: raw.google_maps_url.trim() || null,
        whatsapp_number: raw.whatsapp_number.trim() || null,
        furnishing_status: raw.furnishing_status || null,
        bhk: this.hasBhk() ? raw.bhk : null,
        deposit_amount: raw.listing_purpose === 'rent' ? raw.deposit_amount : null,
      });
      try {
        await this.api.addPropertyImages(
          this.id,
          this.selectedPhotos().map((photo) => photo.file),
        );
      } catch (error) {
        throw new Error(
          `Property details were saved, but the photos were not uploaded. ${
            error instanceof Error ? error.message : ''
          }`,
        );
      }
      this.success.set('Property details saved.');
      this.releasePhotoPreviews();
      await this.router.navigate(['/properties/details', this.slug()]);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Unable to save property details.');
    } finally {
      this.saving.set(false);
    }
  }

  private async load(): Promise<void> {
    if (!this.id) {
      this.error.set('Property ID is missing.');
      this.loading.set(false);
      return;
    }
    try {
      const [row, images] = await Promise.all([
        this.api.editableDetails(this.id),
        this.api.editableImages(this.id),
      ]);
      if (!row) throw new Error('You do not have permission to edit this property.');
      this.existingImages.set(images);
      this.slug.set(row.slug);
      this.form.patchValue({
        title: row.title,
        description: row.description,
        listing_purpose: row.listing_purpose,
        property_type: row.property_type,
        price: row.price,
        deposit_amount: row.deposit_amount ?? 0,
        area_sqft: row.area_sqft,
        bhk: row.bhk ?? 1,
        furnishing_status: row.furnishing_status ?? '',
        location: row.location,
        address: row.address ?? '',
        google_maps_url: row.google_maps_url ?? '',
        contact_name: row.contact_name,
        mobile_number: row.mobile_number,
        whatsapp_number: row.whatsapp_number ?? '',
        listed_by: row.listed_by,
      });
      this.loaded.set(true);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Unable to load property details.');
    } finally {
      this.loading.set(false);
    }
  }

  private async compressToWebp(source: File): Promise<File> {
    if (typeof createImageBitmap !== 'function') {
      throw new Error(
        'This browser cannot compress photos. Try a current version of Chrome, Edge, Firefox or Safari.',
      );
    }
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(source);
    } catch {
      throw new Error(`${source.name}: the image could not be decoded.`);
    }
    try {
      const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image compression is unavailable in this browser.');
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.82, 0.72, 0.62, 0.52]) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/webp', quality),
        );
        if (!blob || blob.type !== 'image/webp') {
          throw new Error('This browser could not encode WebP. Use a supported browser and retry.');
        }
        if (blob.size <= MAX_COMPRESSED_IMAGE_SIZE) {
          const baseName = source.name.replace(/\.[^.]+$/, '') || 'property-photo';
          return new File([blob], `${baseName}.webp`, {
            type: 'image/webp',
            lastModified: Date.now(),
          });
        }
      }
      throw new Error(`${source.name}: compressed photo is still over 5 MB.`);
    } finally {
      bitmap.close();
    }
  }

  private releasePhotoPreviews(): void {
    for (const photo of this.selectedPhotos()) URL.revokeObjectURL(photo.preview);
    this.selectedPhotos.set([]);
  }
}
