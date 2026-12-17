import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../core/services/supabase.service';
import {
  PropertyEditDetails,
  PropertyListing,
  ListingPurpose,
  PublicPropertyContact,
} from './property.models';

const PUBLIC_FIELDS =
  'id,title,slug,description,listing_purpose,property_type,price,deposit_amount,area_sqft,bhk,furnishing_status,location,google_maps_url,latitude,longitude,listed_by,availability_status,published_at,created_at';

@Injectable({ providedIn: 'root' })
export class PropertyService {
  private readonly supabase = inject(SupabaseService);

  async list(
    filters: {
      purpose?: ListingPurpose;
      location?: string;
      type?: string;
      min?: number;
      max?: number;
      bhk?: number;
      page?: number;
      sort?: string;
    } = {},
  ): Promise<PropertyListing[]> {
    let query = this.supabase.client
      .from('property_listings')
      .select(`${PUBLIC_FIELDS},property_images(storage_path,sort_order,is_primary)`)
      .eq('approval_status', 'approved')
      .eq('availability_status', 'available')
      .not('published_at', 'is', null);
    if (filters.purpose) query = query.eq('listing_purpose', filters.purpose);
    const searchLocation = filters.location?.trim();
    // This marketplace is for the Chidambaram area. Treat the town name as a
    // broad search, not a literal locality match (e.g. "Near Jeyam Cables").
    if (
      searchLocation &&
      searchLocation.localeCompare('Chidambaram', undefined, { sensitivity: 'accent' }) !== 0
    ) {
      query = query.ilike('location', `%${searchLocation}%`);
    }
    if (filters.type) query = query.eq('property_type', filters.type);
    if (filters.min != null) query = query.gte('price', filters.min);
    if (filters.max != null) query = query.lte('price', filters.max);
    if (filters.bhk) query = query.eq('bhk', filters.bhk);
    if (filters.sort === 'price-asc') query = query.order('price', { ascending: true });
    else if (filters.sort === 'price-desc') query = query.order('price', { ascending: false });
    else query = query.order('published_at', { ascending: false });
    const page = Math.max(filters.page ?? 0, 0);
    const { data, error } = await query.range(page * 12, page * 12 + 11);
    if (error) throw error;
    return Promise.all(
      ((data ?? []) as unknown as PropertyListing[]).map((row) => this.attachImageUrls(row)),
    );
  }

  async bySlug(slug: string): Promise<PropertyListing | null> {
    const { data, error } = await this.supabase.client
      .from('property_listings')
      .select(`${PUBLIC_FIELDS},property_images(storage_path,sort_order,is_primary)`)
      .eq('slug', slug)
      .maybeSingle();
    if (error) throw error;
    return data ? this.attachImageUrls(data as unknown as PropertyListing) : null;
  }

  async publicContact(propertyId: string): Promise<PublicPropertyContact | null> {
    const { data, error } = await this.supabase.client.rpc('get_public_property_contact', {
      _property_id: propertyId,
    });
    if (error) throw error;
    const contact = Array.isArray(data) ? data[0] : data;
    return (contact as PublicPropertyContact | null) ?? null;
  }

  async canEdit(propertyId: string): Promise<boolean> {
    const { data, error } = await this.supabase.client.rpc('can_edit_property_details', {
      _property_id: propertyId,
    });
    if (error) throw error;
    return data === true;
  }

  async editableDetails(propertyId: string): Promise<PropertyEditDetails | null> {
    const { data, error } = await this.supabase.client.rpc('get_property_edit_details', {
      _property_id: propertyId,
    });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    return (row as PropertyEditDetails | null) ?? null;
  }

  async editableImages(
    propertyId: string,
  ): Promise<NonNullable<PropertyListing['property_images']>> {
    const { data, error } = await this.supabase.client
      .from('property_images')
      .select('storage_path,sort_order,is_primary')
      .eq('property_id', propertyId)
      .order('sort_order');
    if (error) throw error;
    return Promise.all(
      (data ?? []).map(async (image) => ({
        ...image,
        display_url: await this.imageUrl(image.storage_path),
      })),
    );
  }

  async addPropertyImages(propertyId: string, files: readonly File[]): Promise<void> {
    if (!files.length) return;
    const {
      data: { user },
      error: authError,
    } = await this.supabase.client.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('Sign in to upload property photos.');

    const { data: existing, error: existingError } = await this.supabase.client
      .from('property_images')
      .select('storage_path,sort_order,is_primary')
      .eq('property_id', propertyId)
      .order('sort_order');
    if (existingError) throw existingError;
    const current = existing ?? [];
    if (current.length + files.length > 5)
      throw new Error('A property can have no more than five photos.');

    const uploadedPaths: string[] = [];
    const insertedPaths: string[] = [];
    try {
      for (const [index, file] of files.entries()) {
        if (file.type !== 'image/webp' || file.size > 5 * 1024 * 1024) {
          throw new Error('Property photos must be compressed WebP files under 5 MB.');
        }
        const path = `${user.id}/${propertyId}/${crypto.randomUUID()}.webp`;
        const { error: uploadError } = await this.supabase.client.storage
          .from('property-images')
          .upload(path, file, { contentType: 'image/webp', upsert: false });
        if (uploadError) throw uploadError;
        uploadedPaths.push(path);

        const { error: insertError } = await this.supabase.client.from('property_images').insert({
          property_id: propertyId,
          storage_path: path,
          sort_order: current.length + index,
          is_primary: current.length === 0 && index === 0,
        });
        if (insertError) throw insertError;
        insertedPaths.push(path);
      }
    } catch (error) {
      if (insertedPaths.length) {
        await this.supabase.client
          .from('property_images')
          .delete()
          .eq('property_id', propertyId)
          .in('storage_path', insertedPaths);
      }
      if (uploadedPaths.length) {
        await this.supabase.client.storage.from('property-images').remove(uploadedPaths);
      }
      throw error;
    }
  }

  async updateDetails(
    propertyId: string,
    details: Omit<PropertyEditDetails, 'id' | 'slug'>,
  ): Promise<void> {
    const { error } = await this.supabase.client.rpc('update_property_details', {
      _property_id: propertyId,
      _details: details,
    });
    if (error) throw error;
  }

  async imageUrl(path: string): Promise<string | null> {
    const { data, error } = await this.supabase.client.storage
      .from('property-images')
      .createSignedUrl(path, 900);
    if (error) return null;
    return data.signedUrl;
  }

  private async attachImageUrls(row: PropertyListing): Promise<PropertyListing> {
    const propertyImages = await Promise.all(
      (row.property_images ?? []).map(async (image) => ({
        ...image,
        display_url: await this.imageUrl(image.storage_path),
      })),
    );
    return { ...row, property_images: propertyImages };
  }
}
