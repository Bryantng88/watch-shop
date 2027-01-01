import { HomeHero } from './HomeHero';
import { EditorialPhoto, type DisplayImage } from './EditorialPhoto';
export { EditorialPhoto, type DisplayImage } from './EditorialPhoto';
import Link from 'next/link';
import { ArrowUpRight, Eye, MessageCircle, Ruler } from 'lucide-react';
import React from 'react';
import PublicWatchCardView from '../ui/PublicWatchCard';
import type { PublicWatchCard, PublicWatchImage } from '../contracts';
import type { HomeContent, ArticleContent } from './contract';

export function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/\n\s*\n/)
        .filter(Boolean)
        .map((p, i) => (
          <p key={i}>{p}</p>
        ))}
    </>
  );
}
export type HomeViewData = {
  content: HomeContent;
  images: Record<string, DisplayImage>;
  watches: (PublicWatchCard & { featuredImage?: PublicWatchImage })[];
  journal: { id: string; content: ArticleContent; image?: DisplayImage } | null;
};
export default function HomeView({
  content: c,
  images,
  watches,
  journal,
}: HomeViewData) {
  const blocks = {
    hero: (
      <>
        <HomeHero
          hero={c.hero}
          image={images.hero}
          mobile={images.mobile}
          fallback={watches[0]?.image.url}
          spotlight={watches[0]}
        />
        <div
          className="vg-discovery-strip"
          aria-label="Cách khám phá đồng hồ tại Vintic"
        >
          <span>
            <Eye size={18} aria-hidden="true" />
            Nhìn kỹ từng chi tiết
          </span>
          <span>
            <Ruler size={18} aria-hidden="true" />
            Chọn vừa cổ tay
          </span>
          <a className="storefront-focus" href="#contact">
            <MessageCircle size={18} aria-hidden="true" />
            Trao đổi trước khi quyết định
            <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </div>
      </>
    ),
    featured: watches.length ? (
      <section className="vg-section" id="selection">
        <div className="vg-section-head">
          <div>
            <p className="vg-kicker">THE VINTIC EDIT / TUYỂN CHỌN</p>
            <h2>{c.featured.title}</h2>
          </div>
          <Link className="vg-link" href={c.featured.href}>
            Xem tất cả đồng hồ <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>
        <nav className="vg-featured-explore" aria-label="Khám phá bộ sưu tập">
          <Link className="storefront-focus" href={c.featured.href}>
            Tất cả đồng hồ <ArrowUpRight size={12} aria-hidden="true" />
          </Link>
          {c.collections.map((collection) => (
            <Link
              className="storefront-focus"
              key={collection.id}
              href={collection.href}
            >
              {collection.title}
            </Link>
          ))}
          <a className="storefront-focus vg-featured-advice" href="#contact">
            Chưa biết chọn chiếc nào?
          </a>
        </nav>
        <div className="vg-products">
          {watches.map((watch) => (
            <PublicWatchCardView
              key={watch.productId}
              watch={watch}
              featuredImage={watch.featuredImage}
            />
          ))}
        </div>
        <div className="vg-selection-footer">
          <p>Mỗi lựa chọn bắt đầu từ một chi tiết bạn thích.</p>
          <a className="vg-link storefront-focus" href="#contact">
            Cùng Vintic tìm chiếc phù hợp
            <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </div>
      </section>
    ) : null,
    about: (
      <section
        className={`vg-about${images.about?.url ? '' : ' vg-about--text'}`}
        id="about"
      >
        {images.about?.url && (
          <div className="vg-about-image">
            <EditorialPhoto image={images.about} />
          </div>
        )}
        <div className="vg-about-copy">
          <p className="vg-kicker">KHÔNG CHỈ ĐỂ XEM GIỜ / VỀ VINTIC</p>
          <h2>{c.about.title}</h2>
          <Paragraphs text={c.about.body} />
          <a className="vg-link storefront-focus" href="#contact">
            Chia sẻ điều bạn đang tìm
            <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </div>
      </section>
    ),
    collections: c.collections.length ? (
      <section className="vg-section vg-collection-layout" id="collections">
        <div className="vg-section-head">
          <div>
            <p className="vg-kicker">MỘT ĐIỂM BẮT ĐẦU / BỘ SƯU TẬP</p>
            <h2>
              Chọn theo cách
              <br />
              bạn muốn đeo.
            </h2>
            <p>
              Một ngày đi làm, một dịp đặc biệt, hay đơn giản là một thiết kế
              khiến bạn muốn nhìn lại.
            </p>
            <Link className="vg-link storefront-focus" href={c.featured.href}>
              Khám phá tất cả
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>
        <div className="vg-collections">
          {c.collections.map((collection, i) => (
            <Link
              className={`vg-collection${images[`collection-${i}`]?.url ? '' : ' vg-collection--text'}`}
              key={collection.id}
              href={collection.href}
            >
              {images[`collection-${i}`]?.url && (
                <div className="vg-collection-image">
                  <EditorialPhoto image={images[`collection-${i}`]} />
                </div>
              )}
              <div className="vg-collection-copy">
                <span className="vg-collection-index" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <h3>{collection.title}</h3>
                <p>{collection.description}</p>
              </div>
              <ArrowUpRight
                className="vg-collection-arrow"
                size={20}
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>
      </section>
    ) : null,
    journal: journal ? (
      <section className="vg-journal" id="journal">
        <div className="vg-journal-copy">
          <p className="vg-kicker">{c.journal.title}</p>
          <h2>{journal.content.title}</h2>
          <p>{journal.content.excerpt}</p>
          <Link href={`/stories/${journal.content.slug}`} className="vg-link">
            Đọc câu chuyện <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>
        <Link
          className="vg-journal-image"
          href={`/stories/${journal.content.slug}`}
        >
          <EditorialPhoto image={journal.image} />
        </Link>
      </section>
    ) : null,
    closing: null,
  };
  return (
    <div className="vintic-gallery vg-home vg-home--editorial">
      {c.sections
        .filter((s) => s.enabled)
        .map((s) => (
          <div key={s.id}>{blocks[s.id]}</div>
        ))}
    </div>
  );
}
