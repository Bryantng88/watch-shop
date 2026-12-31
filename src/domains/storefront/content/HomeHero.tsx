import React from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { EditorialPhoto, type DisplayImage } from './EditorialPhoto';
import type { HomeContent } from './contract';
export function HomeHero({
  hero,
  image,
  mobile,
  fallback,
}: {
  hero: HomeContent['hero'];
  image?: DisplayImage;
  mobile?: DisplayImage;
  fallback?: string;
}) {
  return (
    <section
      className={`vg-hero vg-hero--editorial${hero.theme === 'charcoal' ? ' vg-hero--charcoal' : ''}`}
      aria-label="Giới thiệu Vintic"
    >
      <div className="vg-hero-copy">
        <p className="vg-kicker">Vintage & pre-owned</p>
        <h1>{hero.title}</h1>
        <p className="vg-description">{hero.description}</p>
        <div className="vg-hero-actions">
          <Link className="vg-button" href={hero.href}>
            {hero.button}
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
          <a className="vg-link storefront-focus" href="#contact">
            Để Vintic gợi ý
          </a>
        </div>
        <p className="vg-hero-note">
          Thiết kế, tỷ lệ và cảm giác khi đeo. Bắt đầu từ điều bạn thích.
        </p>
      </div>
      <Link className="vg-hero-image" href={hero.href}>
        <EditorialPhoto
          image={image}
          mobile={mobile}
          fallback={fallback}
          eager
        />
        {hero.caption ? (
          <div className="vg-caption">
            <span>Vintic Selects</span>
            {hero.caption}
          </div>
        ) : null}
      </Link>
    </section>
  );
}
