import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../core/services/supabase.service';
import { PropertyListing, ListingPurpose } from './property.models';

const PUBLIC_FIELDS = 'id,title,slug,description,listing_purpose,property_type,price,deposit_amount,area_sqft,bhk,furnishing_status,location,google_maps_url,latitude,longitude,listed_by,availability_status,published_at,created_at';

@Injectable({ providedIn: 'root' })
export class PropertyService {
  private readonly supabase = inject(SupabaseService);

  async list(filters: { purpose?: ListingPurpose; location?: string; type?: string; min?: number; max?: number; bhk?: number; page?: number; sort?: string } = {}): Promise<PropertyListing[]> {
    let query = this.supabase.client.from('property_listings').select(`${PUBLIC_FIELDS},property_images(storage_path,sort_order,is_primary)`)
      .eq('approval_status', 'approved').eq('availability_status', 'available').not('published_at', 'is', null);
    if (filters.purpose) query = query.eq('listing_purpose', filters.purpose);
    if (filters.location?.trim()) query = query.ilike('location', `%${filters.location.trim()}%`);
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
    return (data ?? []) as unknown as PropertyListing[];
  }

  async bySlug(slug: string): Promise<PropertyListing | null> {
    const { data, error } = await this.supabase.client.from('property_listings').select(`${PUBLIC_FIELDS},property_images(storage_path,sort_order,is_primary)`).eq('slug', slug).maybeSingle();
    if (error) throw error;
    return data as unknown as PropertyListing | null;
  }

  async imageUrl(path: string): Promise<string> {
    const { data } = await this.supabase.client.storage.from('property-images').createSignedUrl(path, 900);
    return data?.signedUrl ?? '';
  }
}
