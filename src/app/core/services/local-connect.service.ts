import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AuthService } from '../auth/auth.service';

export interface ConnectCategory {
  id: string;
  parent_id: string | null;
  name_en: string;
  name_ta: string;
}

export interface ConnectLocation {
  id: string;
  name_en: string | null;
  name_ta: string;
}

export interface ServiceRequestRow {
  id: string;
  category_id: string;
  subcategory_id: string | null;
  locality_id: string;
  description: string;
  customer_phone?: string;
  urgency: 'asap' | 'today' | 'scheduled';
  status: string;
  assigned_provider_id: string | null;
  created_at: string;
}

export interface LocalOffer {
  id: string;
  business_id: string;
  category_id: string;
  locality_id: string | null;
  title_ta: string;
  title_en: string | null;
  description_ta: string;
  description_en: string | null;
  offer_type: string;
  original_price: number | null;
  offer_price: number | null;
  starts_at: string;
  ends_at: string;
  coupon_code: string | null;
  redemption_instructions: string;
  terms: string;
  status: string;
  created_at: string;
  service_providers: { display_name: string; verification_status: string } | null;
  service_categories: { name_en: string; name_ta: string } | null;
  locations: { name_en: string | null; name_ta: string } | null;
}

const OFFER_COLUMNS = 'id,business_id,category_id,locality_id,title_ta,title_en,description_ta,description_en,offer_type,original_price,offer_price,starts_at,ends_at,coupon_code,redemption_instructions,terms,status,created_at,service_providers(display_name,verification_status),service_categories(name_en,name_ta),locations(name_en,name_ta)';

@Injectable({ providedIn: 'root' })
export class LocalConnectService {
  private readonly supabase = inject(SupabaseService);
  private readonly auth = inject(AuthService);

  async categories(): Promise<ConnectCategory[]> {
    const { data, error } = await this.supabase.client.from('service_categories')
      .select('id,parent_id,name_en,name_ta').eq('is_active', true).order('sort_order');
    if (error) throw new Error('Unable to load service categories.');
    return (data ?? []) as ConnectCategory[];
  }

  async localities(): Promise<ConnectLocation[]> {
    const { data, error } = await this.supabase.client.from('locations')
      .select('id,name_en,name_ta').eq('is_active', true).in('location_type', ['locality', 'ward', 'town']).order('name_en');
    if (error) throw new Error('Unable to load localities.');
    return (data ?? []) as ConnectLocation[];
  }

  async createRequest(input: {
    categoryId: string; subcategoryId: string | null; localityId: string;
    description: string; contactPhone: string; urgency: 'asap' | 'today' | 'scheduled';
    preferredAt: string | null; budgetMin: number | null; budgetMax: number | null;
  }): Promise<string> {
    if (!this.auth.user()?.id) throw new Error('Sign in to submit a service request.');
    const { data, error } = await this.supabase.client.rpc('create_service_request', {
      _category_id: input.categoryId, _subcategory_id: input.subcategoryId,
      _locality_id: input.localityId, _description: input.description.trim(),
      _customer_phone: input.contactPhone,
      _urgency: input.urgency, _preferred_at: input.preferredAt,
      _budget_min: input.budgetMin, _budget_max: input.budgetMax,
      _contact_preference: 'phone', _idempotency_key: crypto.randomUUID(),
    });
    if (error) throw new Error(error.message.includes('Verify your phone') ? error.message : 'Unable to submit this request. Please check your details and try again.');
    const id = data as string;
    const dispatch = await this.supabase.client.rpc('dispatch_service_request', { _request_id: id, _batch_size: 3 });
    if (dispatch.error) console.warn('Initial request dispatch failed', { code: dispatch.error.code });
    return id;
  }

  async myRequests(): Promise<ServiceRequestRow[]> {
    const { data, error } = await this.supabase.client.from('service_requests')
      .select('id,category_id,subcategory_id,locality_id,description,urgency,status,assigned_provider_id,created_at')
      .order('created_at', { ascending: false }).limit(50);
    if (error) throw new Error('Unable to load your service requests.');
    return (data ?? []) as ServiceRequestRow[];
  }

  async cancelRequest(id: string): Promise<void> {
    const { error } = await this.supabase.client.rpc('customer_cancel_service_request', { _request_id: id });
    if (error) throw new Error(error.message || 'Unable to cancel this request.');
  }

  async acceptRequest(id: string): Promise<void> {
    const { error } = await this.supabase.client.rpc('accept_service_request', { _request_id: id });
    if (error) throw new Error('This request is no longer available to accept.');
  }

  async declineRequest(id: string): Promise<void> {
    const { error } = await this.supabase.client.rpc('decline_service_request', { _request_id: id });
    if (error) throw new Error('Unable to decline this request.');
  }

  async updateAssignedRequest(id: string, status: 'in_progress' | 'completed'): Promise<void> {
    const { error } = await this.supabase.client.rpc('provider_update_service_request', {
      _request_id: id, _next_status: status,
    });
    if (error) throw new Error('Unable to update this request status.');
  }

  async offers(filters: { categoryId?: string; localityId?: string; endingSoon?: boolean; page?: number } = {}): Promise<LocalOffer[]> {
    const { data, error } = await this.supabase.client.rpc('public_business_offers', {
      _category_id: filters.categoryId || null,
      _locality_id: filters.localityId || null,
      _ending_soon: filters.endingSoon ?? false,
    }).select(OFFER_COLUMNS).order('ends_at', { ascending: true })
      .range((filters.page ?? 0) * 12, (filters.page ?? 0) * 12 + 11);
    if (error) throw new Error('Unable to load local offers.');
    return (data ?? []) as unknown as LocalOffer[];
  }

  async myBusinessOffers(): Promise<LocalOffer[]> {
    const userId = this.auth.user()?.id;
    if (!userId) return [];
    const { data, error } = await this.supabase.client.from('business_offers').select(OFFER_COLUMNS)
      .eq('created_by', userId).order('created_at', { ascending: false }).limit(50);
    if (error) throw new Error('Unable to load your offers.');
    return (data ?? []) as unknown as LocalOffer[];
  }

  async offersForReview(): Promise<LocalOffer[]> {
    const { data, error } = await this.supabase.client.from('business_offers')
      .select(OFFER_COLUMNS).eq('status', 'pending_review')
      .order('created_at', { ascending: true }).limit(50);
    if (error) throw new Error('Unable to load offers awaiting review.');
    return (data ?? []) as unknown as LocalOffer[];
  }

  async createOffer(input: {
    businessId: string; categoryId: string; localityId: string | null;
    titleTa: string; titleEn: string; descriptionTa: string; descriptionEn: string;
    offerType: string; originalPrice: number | null; offerPrice: number | null;
    startAt: string; endAt: string; coupon: string; instructions: string; terms: string;
  }): Promise<void> {
    const userId = this.auth.user()?.id;
    if (!userId) throw new Error('Sign in to create a business offer.');
    const { error } = await this.supabase.client.from('business_offers').insert({
      business_id: input.businessId, created_by: userId, category_id: input.categoryId,
      locality_id: input.localityId, title_ta: input.titleTa.trim(), title_en: input.titleEn.trim() || null,
      description_ta: input.descriptionTa.trim(), description_en: input.descriptionEn.trim() || null,
      offer_type: input.offerType, original_price: input.originalPrice, offer_price: input.offerPrice,
      starts_at: input.startAt, ends_at: input.endAt, coupon_code: input.coupon.trim() || null,
      redemption_instructions: input.instructions.trim(), terms: input.terms.trim(), status: 'draft',
    });
    if (error) throw new Error('Unable to save your offer. Verify business ownership and required details.');
  }

  async submitOffer(id: string): Promise<void> {
    const { error } = await this.supabase.client.rpc('submit_business_offer', { _offer_id: id });
    if (error) throw new Error('Unable to submit this offer for review.');
  }

  async reviewOffer(id: string, decision: 'approve' | 'reject' | 'remove'): Promise<void> {
    const { error } = await this.supabase.client.rpc('admin_review_business_offer', { _offer_id: id, _decision: decision });
    if (error) throw new Error('Unable to update offer moderation status.');
  }

  async setOfferPaused(id: string, paused: boolean): Promise<void> {
    const { error } = await this.supabase.client.rpc('business_set_offer_pause', {
      _offer_id: id, _paused: paused,
    });
    if (error) throw new Error('Unable to update this offer.');
  }

  async reportOffer(id: string): Promise<void> {
    const { error } = await this.supabase.client.from('offer_reports')
      .insert({ offer_id: id, reason: 'other', details: 'Reported from the offer discovery page.' });
    if (error) throw new Error('Sign in to submit an offer report.');
  }
}
