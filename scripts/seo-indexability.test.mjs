import assert from 'node:assert/strict';
import test from 'node:test';
import { canonicalServiceCategoryPath, isIndexablePublicListing, publicListingTitleKey } from './seo-indexability.mjs';

test('accepts a public listing with descriptive content', () => {
  assert.equal(isIndexablePublicListing({
    title: 'Lakshmi Villas',
    description: 'A locally published stay listing with useful details for visitors.',
    service_providers: { display_name: 'Lakshmi Villas' },
  }), true);
});

test('rejects placeholder or too-thin listing content from indexable inventory', () => {
  for (const title of ['asdas', 'Test', 'Sample']) {
    assert.equal(isIndexablePublicListing({
      title,
      description: 'Some description long enough to pass the length rule.',
      service_providers: { display_name: 'Local Business' },
    }), false);
  }
  assert.equal(isIndexablePublicListing({
    title: 'Local Electrician',
    description: 'Short description.',
    service_providers: { display_name: 'Local Business' },
  }), false);
});

test('recognizes same-category duplicate listing titles without using provider names', () => {
  const first = { category_id: 'category-1', title: 'Auto Rickshaw Service', service_providers: { display_name: 'Provider A' } };
  const duplicate = { category_id: 'category-1', title: '  AUTO   RICKSHAW SERVICE ', service_providers: { display_name: 'Provider B' } };
  const otherCategory = { ...duplicate, category_id: 'category-2' };

  assert.equal(publicListingTitleKey(first), publicListingTitleKey(duplicate));
  assert.notEqual(publicListingTitleKey(first), publicListingTitleKey(otherCategory));
});

test('uses one canonical route pattern for top-level and nested categories', () => {
  const root = { id: 'root', parent_id: null, slug: 'home-services' };
  const leaf = { id: 'leaf', parent_id: 'root', slug: 'electrician' };
  assert.equal(canonicalServiceCategoryPath(root), '/services/category/home-services');
  assert.equal(canonicalServiceCategoryPath(leaf, root), '/services/home-services/electrician');
  assert.equal(canonicalServiceCategoryPath(leaf, { ...root, slug: 'unsafe/path' }), null);
});
