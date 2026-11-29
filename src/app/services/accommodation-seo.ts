import { ServiceListing } from '../core/models/service-listing';

const SITE_ORIGIN = 'https://cdm360.in';

export function accommodationPageMetadata(): { readonly title: string; readonly description: string } {
  return {
    title: 'Hotels in Chidambaram | சிதம்பரம் ஹோட்டல்கள் மற்றும் தங்குமிடம் | CDM 360',
    description: 'Browse published hotels, lodges and rooms in Chidambaram. சிதம்பரத்தில் ஹோட்டல்கள் மற்றும் தங்குமிடங்கள். Confirm rates, room types, availability and temple distance with providers; CDM 360 does not take bookings.',
  };
}

export function accommodationItemListSchema(listings: readonly ServiceListing[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Hotels and places to stay in Chidambaram | சிதம்பரம் தங்குமிடங்கள்',
    itemListElement: listings.map((listing, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: listing.title,
      url: listing.slug
        ? `${SITE_ORIGIN}/services/${listing.slug}`
        : `${SITE_ORIGIN}/providers/${listing.id}`,
    })),
  };
}
