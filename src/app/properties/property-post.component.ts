import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SupabaseService } from '../core/services/supabase.service';
import { PROPERTY_TYPES } from './property.models';

const REQUIRED = ' <span class="required" aria-hidden="true">*</span>';
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

function messageFrom(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = error.message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  return 'Unable to submit property. Please try again.';
}

@Component({
  selector: 'app-property-post',
  imports: [ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="form-page">
      <h1>Post a property</h1>
      <p>Listings are reviewed before publication.</p>
      <p class="required-note">
        <span class="required" aria-hidden="true">*</span> Required fields
      </p>
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <label
          ><span [innerHTML]="'Listing purpose' + requiredMark"></span>
          <select formControlName="listing_purpose" required>
            <option value="sale">Sale</option>
            <option value="rent">Rent</option>
            <option value="lease">Lease</option>
          </select>
        </label>
        <label
          ><span [innerHTML]="'Property type' + requiredMark"></span>
          <select formControlName="property_type" required>
            @for (type of types; track type.value) {
              <option [value]="type.value">{{ type.label }}</option>
            }
          </select>
        </label>
        <label
          ><span [innerHTML]="'Title' + requiredMark"></span>
          <input formControlName="title" required maxlength="160" autocomplete="off" />
        </label>
        <label
          >Description<textarea formControlName="description" maxlength="10000"></textarea>
        </label>
        <label
          ><span [innerHTML]="'Expected price (₹)' + requiredMark"></span>
          <input type="number" formControlName="price" min="1" required />
        </label>
        @if (form.controls.listing_purpose.value === 'rent') {
          <label
            ><span [innerHTML]="'Deposit (₹)' + requiredMark"></span>
            <input type="number" formControlName="deposit_amount" min="0" required />
          </label>
        }
        <label
          ><span [innerHTML]="'Area (sq ft)' + requiredMark"></span>
          <input type="number" formControlName="area_sqft" min="1" required />
        </label>
        @if (hasBhk()) {
          <label
            ><span [innerHTML]="'BHK' + requiredMark"></span>
            <input type="number" formControlName="bhk" min="1" max="20" required />
          </label>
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
          ><span [innerHTML]="'Public location' + requiredMark"></span>
          <input formControlName="location" required maxlength="160" />
        </label>
        <label>Exact address<textarea formControlName="address"></textarea></label>
        <label>Google Maps URL<input type="url" formControlName="google_maps_url" /></label>
        <label
          ><span [innerHTML]="'Contact name' + requiredMark"></span>
          <input formControlName="contact_name" required maxlength="120" autocomplete="name" />
        </label>
        <label
          ><span [innerHTML]="'Mobile number' + requiredMark"></span>
          <input type="tel" formControlName="mobile_number" required autocomplete="tel" />
        </label>
        <label>WhatsApp (optional)<input type="tel" formControlName="whatsapp_number" /></label>
        <label
          ><span [innerHTML]="'Listed by' + requiredMark"></span>
          <select formControlName="listed_by" required>
            <option value="owner">Owner</option>
            <option value="agent">Agent</option>
          </select>
        </label>
        <label class="photos"
          >Photos (optional, max 5)
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            (change)="onFilesChange($event)"
          />
        </label>
        <label class="consent">
          <input type="checkbox" formControlName="contact_publish_consent" required />
          <span
            [innerHTML]="'I consent to publishing my contact information.' + requiredMark"
          ></span>
        </label>
        <button type="submit" [disabled]="form.invalid || saving()">
          {{ saving() ? 'Submitting…' : 'Submit for approval' }}
        </button>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        @if (done()) {
          <p class="success" role="status">
            Your property was submitted successfully and is awaiting review.
            <a routerLink="/properties">View available properties</a>.
          </p>
        }
      </form>
    </main>
  `,
  styles: [
    `
      .form-page {
        max-width: 760px;
        margin: auto;
        padding: 2rem 1rem 4rem;
        color: #12324c;
      }
      h1 {
        margin: 0 0 0.35rem;
        font-size: clamp(2rem, 5vw, 2.5rem);
      }
      .required-note {
        margin: 0.7rem 0 1rem;
        color: #52677a;
        font-size: 0.9rem;
      }
      .required {
        color: #b42318;
        font-weight: 800;
      }
      form {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 1rem;
      }
      label {
        display: grid;
        align-content: start;
        gap: 0.35rem;
        font-weight: 650;
      }
      input,
      textarea,
      select {
        box-sizing: border-box;
        width: 100%;
        min-height: 44px;
        padding: 0.7rem;
        border: 1px solid #aebdcd;
        border-radius: 8px;
        background: #fff;
        color: #102a43;
        font: inherit;
      }
      textarea {
        min-height: 74px;
        resize: vertical;
      }
      .photos,
      .consent,
      form > button,
      .error,
      .success {
        grid-column: 1/-1;
      }
      .consent {
        display: flex;
        align-items: center;
        gap: 0.55rem;
        min-height: 44px;
      }
      .consent input {
        width: 20px;
        height: 20px;
        flex: 0 0 auto;
      }
      button {
        min-height: 48px;
        padding: 0.85rem;
        background: #087c68;
        color: #fff;
        border: 0;
        border-radius: 8px;
        font: inherit;
        font-weight: 750;
        cursor: pointer;
      }
      button:disabled {
        opacity: 0.65;
        cursor: wait;
      }
      .error {
        margin: 0;
        color: #8b1e16;
      }
      .success {
        margin: 0;
        color: #075c4c;
      }
      input:focus-visible,
      textarea:focus-visible,
      select:focus-visible,
      button:focus-visible {
        outline: 3px solid #147bba;
        outline-offset: 2px;
      }
      @media (max-width: 600px) {
        form {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class PropertyPostComponent {
  private readonly fb = inject(FormBuilder);
  private readonly supabase = inject(SupabaseService);

  readonly types = PROPERTY_TYPES;
  readonly requiredMark = REQUIRED;
  readonly saving = signal(false);
  readonly done = signal(false);
  readonly error = signal('');
  readonly files = signal<readonly File[]>([]);

  readonly form = this.fb.nonNullable.group({
    listing_purpose: ['sale', Validators.required],
    property_type: ['independent_house', Validators.required],
    title: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(160)]],
    description: ['', Validators.maxLength(10000)],
    price: [0, [Validators.required, Validators.min(1)]],
    deposit_amount: [0, Validators.min(0)],
    area_sqft: [0, [Validators.required, Validators.min(1)]],
    bhk: [1, [Validators.required, Validators.min(1), Validators.max(20)]],
    furnishing_status: [''],
    location: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(160)]],
    address: [''],
    google_maps_url: [''],
    contact_name: ['', [Validators.required, Validators.maxLength(120)]],
    mobile_number: ['', [Validators.required, Validators.pattern(/^[+]?[0-9 ()-]{7,20}$/)]],
    whatsapp_number: [''],
    listed_by: ['owner', Validators.required],
    contact_publish_consent: [false, Validators.requiredTrue],
  });

  protected hasBhk(): boolean {
    return ['independent_house', 'apartment_flat', 'pg_hostel'].includes(
      this.form.controls.property_type.value,
    );
  }

  protected onFilesChange(event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) return;
    const files = Array.from(event.target.files ?? []);
    this.files.set(files);
    this.error.set('');
    if (files.length > 5) this.error.set('Please select no more than five photographs.');
  }

  async submit(): Promise<void> {
    this.error.set('');
    this.done.set(false);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.error.set('Complete the required fields and consent before submitting.');
      return;
    }

    const files = this.files();
    if (files.length > 5) {
      this.error.set('Please select no more than five photographs.');
      return;
    }
    const invalidFile = files.find(
      (file) => !IMAGE_TYPES.has(file.type) || file.size > MAX_IMAGE_SIZE,
    );
    if (invalidFile) {
      this.error.set('Use JPEG, PNG or WebP images under 5 MB each.');
      return;
    }

    this.saving.set(true);
    try {
      const client = this.supabase.client;
      const {
        data: { user },
        error: authError,
      } = await client.auth.getUser();
      if (authError) throw authError;
      if (!user) throw new Error('Sign in to submit a property.');

      const value = this.form.getRawValue();
      const slugTitle = value.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const slug = `${slugTitle || 'property'}-${crypto.randomUUID().slice(0, 8)}`;
      const payload = {
        ...value,
        user_id: user.id,
        slug,
        furnishing_status: value.furnishing_status || null,
        google_maps_url: value.google_maps_url.trim() || null,
        whatsapp_number: value.whatsapp_number.trim() || null,
        address: value.address.trim() || null,
        bhk: this.hasBhk() ? value.bhk : null,
        deposit_amount: value.listing_purpose === 'rent' ? value.deposit_amount : null,
      };
      const { data, error: insertError } = await client
        .from('property_listings')
        .insert(payload)
        .select('id')
        .single();
      if (insertError) throw insertError;

      for (const [index, file] of files.entries()) {
        const extension = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1];
        const path = `${user.id}/${data.id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await client.storage
          .from('property-images')
          .upload(path, file, { contentType: file.type, upsert: false });
        if (uploadError) throw uploadError;

        const { error: imageError } = await client.from('property_images').insert({
          property_id: data.id,
          storage_path: path,
          sort_order: index,
          is_primary: index === 0,
        });
        if (imageError) throw imageError;
      }

      this.done.set(true);
      this.form.reset({
        listing_purpose: 'sale',
        property_type: 'independent_house',
        title: '',
        description: '',
        price: 0,
        deposit_amount: 0,
        area_sqft: 0,
        bhk: 1,
        furnishing_status: '',
        location: '',
        address: '',
        google_maps_url: '',
        contact_name: '',
        mobile_number: '',
        whatsapp_number: '',
        listed_by: 'owner',
        contact_publish_consent: false,
      });
      this.files.set([]);
    } catch (error) {
      console.error('[CDM 360 properties] Submission failed', error);
      this.error.set(messageFrom(error));
    } finally {
      this.saving.set(false);
    }
  }
}
