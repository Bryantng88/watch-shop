import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';
import { EditorialPhoto, type DisplayImage } from './EditorialPhoto';
import type { HomeContent } from './contract';
import type { PublicWatchCard } from '../contracts';
export function HomeHero({
  hero,
  image,
  mobile,
  fallback,
  spotlight,
}: {
  hero: HomeContent['hero'];
  image?: DisplayImage;
  mobile?: DisplayImage;
  fallback?: string;
  spotlight?: PublicWatchCard;
}) {
  return (
    <section
      className={`vg-hero vg-hero--editorial${hero.theme === 'charcoal' ? ' vg-hero--charcoal' : ''}`}
      aria-label="Giới thiệu Vintic"
    >
      <div className="vg-hero-copy">
        <p className="vg-kicker vg-hero-eyebrow">
          <span aria-hidden="true" />
          VINTAGE & PRE-OWNED · VINTIC SELECTS
        </p>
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
      <div className="vg-hero-visual">
        <Link
          className="vg-hero-image storefront-focus"
          href={hero.href}
          aria-label={hero.button}
        >
          <EditorialPhoto
            image={image}
            mobile={mobile}
            fallback={fallback}
            eager
          />
          <div className="vg-hero-photo-label" aria-hidden="true">
            <span>THE VINTIC EDIT</span>
            <span>VINTAGE & PRE-OWNED</span>
          </div>
        </Link>
        {spotlight ? (
          <Link
            className="vg-hero-spotlight storefront-focus"
            href={`/products/${spotlight.slug}`}
          >
            <span className="vg-hero-spotlight-photo">
              <Image src={spotlight.image.url} alt="" fill sizes="72px" />
            </span>
            <span className="vg-hero-spotlight-copy">
              <span>MỘT CHIẾC ĐÁNG DỪNG LẠI</span>
              <strong>{spotlight.title}</strong>
              {hero.caption && <span>{hero.caption}</span>}
            </span>
            <ArrowUpRight size={20} aria-hidden="true" />
          </Link>
        ) : hero.caption ? (
          <div className="vg-hero-photo-caption">{hero.caption}</div>
        ) : null}
      </div>
    </section>
  );
}
