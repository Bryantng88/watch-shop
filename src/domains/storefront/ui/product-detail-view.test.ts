import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { PublicWatchDetail } from '../contracts';
import ProductDetailView from './ProductDetailView';
import { StorefrontCartProvider } from './StorefrontCart';
import { watchQuickSpecs } from '../shared/watch-detail-presentation';

function watch(overrides: Partial<PublicWatchDetail> = {}): PublicWatchDetail {
  const image = {
    url: '/example.svg',
    alt: 'Published watch image',
    width: 800,
    height: 800,
  };
  return {
    productId: 'sample',
    slug: 'sample',
    title: 'Sample watch',
    brand: 'Sample',
    image,
    hoverImage: null,
    price: { mode: 'SHOW', amount: 4800000, currency: 'VND' },
    isCollectible: false,
    audience: 'UNISEX',
    tag: null,
    condition: null,
    availability: 'AVAILABLE',
    orderable: true,
    updatedAt: '2026-12-31T00:00:00Z',
    summary: null,
    gallery: [],
    specs: [],
    seo: { title: 'Sample watch', description: null },
    ...overrides,
  };
}
function render(
  value: PublicWatchDetail,
  priceLabel = '4.800.000 ₫',
  locale: 'vi' | 'en' = 'vi'
) {
  return renderToStaticMarkup(
    React.createElement(
      StorefrontCartProvider,
      null,
      React.createElement(ProductDetailView, {
        watch: value,
        locale,
        priceLabel,
        added: false,
      })
    )
  );
}

test('CONTACT never renders a supplied amount in either price location and cannot add to a request', () => {
  for (const locale of ['vi', 'en'] as const) {
    const html = render(
      watch({
        price: { mode: 'CONTACT', amount: null, currency: 'VND' },
        orderable: false,
      }),
      '987654321 ₫',
      locale
    );
    assert.ok(!html.includes('987654321'));
    assert.ok(!html.includes('<form'));
    assert.ok(html.includes(locale === 'en' ? 'Contact' : 'Liên hệ'));
  }
});
test('held and sold watches remain non-orderable even with an inconsistent orderable flag', () => {
  for (const availability of ['HOLD', 'SOLD'] as const) {
    const html = render(watch({ availability, orderable: true }));
    assert.ok(!html.includes('<form'));
    assert.ok(
      html.includes(availability === 'HOLD' ? 'Đang được giữ' : 'Hết hàng')
    );
  }
});
test('incomplete public data uses the existing image without invented specs, condition or story', () => {
  const html = render(watch());
  assert.ok(html.includes('/example.svg'));
  assert.ok(!html.includes('id="watch-specs"'));
  assert.ok(!html.includes('id="watch-story"'));
  assert.ok(!html.includes('Tình trạng đã công bố'));
});
test('published description is presented once and quick facts only use supplied public fields', () => {
  const html = render(
    watch({ summary: 'intro-appears-once\n\nbody-appears-once' })
  );
  assert.equal(html.split('intro-appears-once').length - 1, 1);
  assert.equal(html.split('body-appears-once').length - 1, 1);
  assert.deepEqual(watchQuickSpecs({ specs: [] }, 'vi'), []);
  const quick = watchQuickSpecs(
    {
      specs: [
        { key: 'strapMaterial', label: 'Chất liệu dây', value: 'Da nâu' },
      ],
    },
    'vi'
  );
  assert.equal(quick.length, 1);
  assert.equal(quick[0].value, 'Da nâu');
});
