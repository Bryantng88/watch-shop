import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { cache } from 'react';
import { cookies } from 'next/headers';

import {
  getPublicWatchBySlug,
  listRelatedPublicWatches,
} from '@/domains/storefront/server';
import { loadStorefrontCartItems } from '@/domains/storefront/server/request-cart.service';
import { getStorefrontUsdRate } from '@/domains/storefront/server/exchange-rate.service';
import { formatStorefrontWatchMoney } from '@/domains/storefront/shared/locale.utils';
import ProductDetailView from '@/domains/storefront/ui/ProductDetailView';
import RelatedWatchSuggestions from '@/domains/storefront/ui/RelatedWatchSuggestions';
import { StorefrontAnalyticsSignal } from '@/domains/analytics/storefront/StorefrontAnalytics';

export const dynamic = 'force-dynamic';

const getWatch = cache((slug: string) => getPublicWatchBySlug(slug));

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const watch = await getWatch(slug);
  if (!watch) return { title: 'Không tìm thấy đồng hồ' };
  return {
    title: watch.seo.title,
    description: watch.seo.description,
    robots: { index: false, follow: false },
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const watch = await getWatch(slug);
  if (!watch) notFound();
  if (slug !== watch.slug) permanentRedirect(`/products/${watch.slug}`);
  const [requestItems, cookieStore, rate, relatedWatches] = await Promise.all([
    loadStorefrontCartItems(),
    cookies(),
    getStorefrontUsdRate(),
    listRelatedPublicWatches([watch.productId]),
  ]);
  const locale = cookieStore.get('vintic-locale')?.value === 'en' ? 'en' : 'vi';

  const priceLabel =
    watch.price.mode === 'SHOW'
      ? formatStorefrontWatchMoney(
          watch.price.amount,
          locale,
          rate.vndPerUsd,
          watch.isCollectible
        )
      : locale === 'en'
        ? 'Contact'
        : 'Liên hệ';
  return (
    <>
      <StorefrontAnalyticsSignal
        eventName="product_viewed"
        productId={watch.productId}
      />
      <ProductDetailView
        watch={watch}
        locale={locale}
        priceLabel={priceLabel}
        added={requestItems.some((item) => item.productId === watch.productId)}
      >
        <RelatedWatchSuggestions
          watches={relatedWatches}
          selectedProductIds={[watch.productId]}
        />
      </ProductDetailView>
    </>
  );
}
