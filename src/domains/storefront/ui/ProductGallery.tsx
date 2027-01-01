'use client';

import Image from 'next/image';
import { useEffect, useId, useRef, useState, type MouseEvent } from 'react';
import { ArrowLeft, ArrowRight, Minus, Plus, X } from 'lucide-react';

type GalleryImage = {
  url: string;
  alt: string;
  width?: number | null;
  height?: number | null;
};

export default function ProductGallery({
  images,
  label,
  locale = 'vi',
}: {
  images: GalleryImage[];
  label: string;
  locale?: 'vi' | 'en';
}) {
  const [selected, setSelected] = useState(0);
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState(100);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const en = locale === 'en';
  const active = images[selected] ?? images[0];
  useEffect(() => {
    if (!open) return;
    const element = dialog.current;
    if (!element) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
      if (trigger.current?.isConnected)
        trigger.current.focus({ preventScroll: true });
    };
  }, [open]);
  function choose(index: number) {
    setSelected((index + images.length) % images.length);
    setZoom(100);
    stage.current?.scrollTo(0, 0);
  }
  function enlarge(event: MouseEvent<HTMLButtonElement>) {
    trigger.current = event.currentTarget;
    setZoom(100);
    setOpen(true);
  }
  if (!active) return null;

  return (
    <section className="vpd-gallery" aria-label={label}>
      <button
        type="button"
        className="vpd-gallery-main storefront-focus"
        onClick={enlarge}
        aria-label={en ? 'Enlarge watch photo' : 'Phóng to ảnh đồng hồ'}
      >
        <Image
          key={active.url}
          src={active.url}
          alt={active.alt}
          fill
          priority
          sizes="(max-width: 767px) 100vw, 55vw"
          className="vpd-gallery-image"
        />
        <span className="vpd-gallery-count" aria-hidden>
          {String(selected + 1).padStart(2, '0')} /{' '}
          {String(images.length).padStart(2, '0')}
        </span>
        <span className="vpd-gallery-enlarge" aria-hidden>
          <Plus size={18} />
        </span>
      </button>
      {images.length > 1 ? (
        <div
          className="vpd-gallery-thumbs"
          role="group"
          aria-label={en ? 'Choose a photo' : 'Chọn ảnh đồng hồ'}
        >
          {images.map((image, index) => (
            <button
              key={`${image.url}-${index}`}
              type="button"
              onClick={() => choose(index)}
              aria-label={`${label} ${index + 1}`}
              aria-pressed={selected === index}
              onKeyDown={(event) => {
                if (
                  ![
                    'ArrowLeft',
                    'ArrowRight',
                    'ArrowUp',
                    'ArrowDown',
                    'Home',
                    'End',
                  ].includes(event.key)
                )
                  return;
                event.preventDefault();
                const next =
                  event.key === 'Home'
                    ? 0
                    : event.key === 'End'
                      ? images.length - 1
                      : (index +
                          (event.key === 'ArrowRight' ||
                          event.key === 'ArrowDown'
                            ? 1
                            : -1) +
                          images.length) %
                        images.length;
                choose(next);
                const buttons =
                  event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
                    'button'
                  );
                buttons?.[next]?.focus();
              }}
              className="storefront-focus vpd-gallery-thumb"
            >
              <Image
                src={image.url}
                alt=""
                fill
                sizes="72px"
                className="object-cover"
              />
            </button>
          ))}
        </div>
      ) : null}
      <p className="vpd-gallery-note" role="status">
        {en
          ? `Photo ${selected + 1} of ${images.length}. Select a photo to see it closer.`
          : `Ảnh ${selected + 1} / ${images.length}. Chọn ảnh để nhìn gần hơn.`}
      </p>
      <dialog
        ref={dialog}
        className="vpd-lightbox"
        aria-labelledby={headingId}
        onCancel={(event) => {
          event.preventDefault();
          setOpen(false);
        }}
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < bounds.left ||
            event.clientX > bounds.right ||
            event.clientY < bounds.top ||
            event.clientY > bounds.bottom
          )
            setOpen(false);
        }}
      >
        <div className="vpd-lightbox-heading">
          <h2 id={headingId}>{en ? 'A closer look' : 'Nhìn gần hơn'}</h2>
          <button
            type="button"
            className="storefront-focus"
            onClick={() => setOpen(false)}
            aria-label={en ? 'Close photo' : 'Đóng ảnh'}
          >
            <X size={20} />
          </button>
        </div>
        <div className="vpd-lightbox-stage" ref={stage} data-zoom={zoom}>
          <div className="vpd-lightbox-surface">
            <Image
              src={active.url}
              alt={active.alt}
              width={active.width || 1600}
              height={active.height || 1600}
              unoptimized
              className="vpd-lightbox-image"
            />
          </div>
        </div>
        <div className="vpd-lightbox-controls">
          <div>
            <button
              type="button"
              className="storefront-focus"
              onClick={() => choose(selected - 1)}
              disabled={images.length < 2}
              aria-label={en ? 'Previous photo' : 'Ảnh trước'}
            >
              <ArrowLeft size={17} />
            </button>
            <span>
              {selected + 1} / {images.length}
            </span>
            <button
              type="button"
              className="storefront-focus"
              onClick={() => choose(selected + 1)}
              disabled={images.length < 2}
              aria-label={en ? 'Next photo' : 'Ảnh tiếp theo'}
            >
              <ArrowRight size={17} />
            </button>
          </div>
          <div>
            <button
              type="button"
              className="storefront-focus"
              disabled={zoom <= 100}
              onClick={() => setZoom((value) => Math.max(100, value - 50))}
              aria-label={en ? 'Zoom out' : 'Thu nhỏ'}
            >
              <Minus size={17} />
            </button>
            <output aria-live="polite">{zoom}%</output>
            <button
              type="button"
              className="storefront-focus"
              disabled={zoom >= 200}
              onClick={() => setZoom((value) => Math.min(200, value + 50))}
              aria-label={en ? 'Zoom in' : 'Phóng to'}
            >
              <Plus size={17} />
            </button>
          </div>
        </div>
      </dialog>
    </section>
  );
}
