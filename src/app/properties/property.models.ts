export type ListingPurpose = 'sale' | 'rent' | 'lease';
export type PropertyType =
  | 'independent_house'
  | 'apartment_flat'
  | 'residential_plot'
  | 'commercial_property'
  | 'pg_hostel'
  | 'agricultural_land';
export interface PropertyListing {
  id: string;
  title: string;
  slug: string;
  description: string;
  listing_purpose: ListingPurpose;
  property_type: PropertyType;
  price: number;
  deposit_amount: number | null;
  area_sqft: number;
  bhk: number | null;
  furnishing_status: string | null;
  location: string;
  google_maps_url: string | null;
  listed_by: 'owner' | 'agent';
  availability_status: string;
  approval_status?: 'pending' | 'approved' | 'rejected';
  created_at: string;
  property_images?: Array<{
    storage_path: string;
    sort_order: number;
    is_primary: boolean;
    display_url?: string | null;
  }>;
}

export interface PublicPropertyContact {
  contact_name: string;
  mobile_number: string;
  whatsapp_number: string | null;
}

export interface PropertyEditDetails {
  id: string;
  slug: string;
  title: string;
  description: string;
  listing_purpose: ListingPurpose;
  property_type: PropertyType;
  price: number;
  deposit_amount: number | null;
  area_sqft: number;
  bhk: number | null;
  furnishing_status: string | null;
  location: string;
  address: string | null;
  google_maps_url: string | null;
  contact_name: string;
  mobile_number: string;
  whatsapp_number: string | null;
  listed_by: 'owner' | 'agent';
}

export const PROPERTY_TYPES: ReadonlyArray<{ value: PropertyType; label: string }> = [
  { value: 'independent_house', label: 'Independent House' },
  { value: 'apartment_flat', label: 'Apartment / Flat' },
  { value: 'residential_plot', label: 'Residential Plot' },
  { value: 'commercial_property', label: 'Commercial Property' },
  { value: 'pg_hostel', label: 'PG / Hostel' },
  { value: 'agricultural_land', label: 'Agricultural Land' },
];
