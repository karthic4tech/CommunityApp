import { describe, expect, it } from 'vitest';
import { ServiceListing } from '../../core/models/service-listing';
import { listingSeoMetadata } from './listing-seo-metadata';

function autoListing(provider: string, location: string, description: string): ServiceListing {
  return {
    id: provider,
    slug: `${provider.toLowerCase()}-auto-service-aaaaaaaa`,
    category_id: 'auto',
    title: 'Auto Rickshaw Service',
    description,
    status: 'published',
    service_providers: {
      id: provider,
      display_name: provider,
      provider_type: 'business',
      description: null,
      verification_status: 'verified',
      public_email: null,
      website_url: null,
    },
    service_categories: {
      id: 'auto',
      slug: 'auto-rickshaw-services',
      name_en: 'Auto Rickshaw Services',
      name_ta: 'ஆட்டோ ரிக்ஷா சேவை',
      is_active: true,
    },
    listing_locations: [{
      coverage_type: 'based_here',
      locations: {
        id: location,
        parent_id: null,
        name_en: location,
        name_ta: location === 'Chidambaram' ? 'சிதம்பரம்' : 'சேத்தியாத்தோப்பு',
        location_type: 'town',
      },
    }],
    listing_contacts: [],
    listing_media: [],
  };
}

describe('listingSeoMetadata', () => {
  const viji = autoListing(
    'Viji',
    'Chidambaram',
    'Auto service available near Draupadi Amman Koil, Chinna Kadai Street, Chidambaram.',
  );
  const satheesh = autoListing(
    'Satheesh',
    'Sethiathoppu',
    'Safe rides available from Anantheeswaran Koil Street, Chidambaram.',
  );

  it('keeps distinct verified providers indexable with unique English titles and descriptions', () => {
    const first = listingSeoMetadata(viji, 'en', 'Auto Rickshaw Services');
    const second = listingSeoMetadata(satheesh, 'en', 'Auto Rickshaw Services');

    expect(first.title).toContain('Viji');
    expect(second.title).toContain('Satheesh');
    expect(first.title).toContain('in Chidambaram');
    expect(first.title).not.toContain('Auto Rickshaw Service – Viji');
    expect(first.title).not.toBe(second.title);
    expect(first.description).not.toBe(second.description);
  });

  it('includes verified provider and location context in Tamil metadata', () => {
    const first = listingSeoMetadata(viji, 'ta', 'ஆட்டோ ரிக்ஷா சேவை');
    const second = listingSeoMetadata(satheesh, 'ta', 'ஆட்டோ ரிக்ஷா சேவை');

    expect(first.title).toContain('Viji');
    expect(second.title).toContain('Satheesh');
    expect(first.title).not.toBe(second.title);
    expect(first.description).toContain('சிதம்பரம்');
  });
});
