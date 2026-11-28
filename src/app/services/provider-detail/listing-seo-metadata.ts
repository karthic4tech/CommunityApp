import { ServiceListing } from '../../core/models/service-listing';

export interface ListingSeoMetadata {
  readonly title: string;
  readonly description: string;
}

export function listingSeoMetadata(
  listing: ServiceListing,
  language: 'en' | 'ta',
  category: string,
): ListingSeoMetadata {
  const providerName = listing.service_providers.display_name.trim();
  const location = listing.listing_locations.find(({ locations }) => locations)?.locations;
  const locationName = language === 'ta'
    ? location?.name_ta?.trim() || 'சிதம்பரம்'
    : location?.name_en?.trim() || 'Chidambaram';

  if (language === 'ta') {
    return {
      title: `${listing.title} – ${providerName} | ${category}, ${locationName} | நம் சிதம்பரம்`,
      description: `${providerName} வழங்கும் ${listing.title} — ${locationName} பகுதியில். தற்போதைய சேவை விவரங்களை வழங்குநரிடம் உறுதிப்படுத்தவும்.`,
    };
  }

  return {
    title: `${listing.title} – ${providerName} | ${category} in ${locationName} | CDM 360`,
    description: listing.description.trim()
      || `${providerName} provides ${listing.title} in ${locationName}. Contact the provider to confirm current service details.`,
  };
}
