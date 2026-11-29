import { accommodationItemListSchema, accommodationPageMetadata } from './accommodation-seo';
import { listing as createListing } from '../core/models/listing-test-fixtures';

describe('accommodationItemListSchema', () => {
  it('builds an ItemList from the supplied public listing records', () => {
    const listing = createListing({ slug: 'chidambaram-lodge-aaaaaaaa' });
    const schema = accommodationItemListSchema([listing]);
    expect(schema['@type']).toBe('ItemList');
    expect(schema['itemListElement']).toEqual([{
      '@type': 'ListItem',
      position: 1,
      name: listing.title,
      url: `https://cdm360.in/services/${listing.slug}`,
    }]);
  });

  it('does not invent items for an empty listing result', () => {
    expect(accommodationItemListSchema([])['itemListElement']).toEqual([]);
  });
});

describe('accommodationPageMetadata', () => {
  it('uses bilingual metadata on the single canonical language route', () => {
    const metadata = accommodationPageMetadata();
    expect(metadata.title).toContain('Hotels in Chidambaram');
    expect(metadata.title).toContain('சிதம்பரம் ஹோட்டல்கள்');
    expect(metadata.description).toContain('published hotels, lodges and rooms');
    expect(metadata.description).toContain('does not take bookings');
  });
});
