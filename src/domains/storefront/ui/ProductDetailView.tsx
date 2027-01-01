import { ArrowLeft, ArrowUpRight, MessageCircle, Ruler } from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import type { ReactNode } from 'react';
import type { PublicWatchDetail } from '../contracts';
import {
  watchDetailSpecs,
  watchQuickSpecs,
} from '../shared/watch-detail-presentation';
import AddToRequestButton from './AddToRequestButton';
import ProductGallery from './ProductGallery';

export type ProductDetailViewProps = {
  watch: PublicWatchDetail;
  locale: 'vi' | 'en';
  priceLabel: string;
  added: boolean;
  children?: ReactNode;
};

export default function ProductDetailView({
  watch,
  locale,
  priceLabel,
  added,
  children,
}: ProductDetailViewProps) {
  const en = locale === 'en';
  const specs = watchDetailSpecs(watch.specs, locale);
  const quickSpecs = watchQuickSpecs(watch, locale);
  const summary = watch.summary?.trim();
  const paragraphs = summary?.split(/\n\s*\n/).filter(Boolean) ?? [];
  const lead = paragraphs.length > 1 ? paragraphs[0] : null;
  const story = paragraphs.length > 1 ? paragraphs.slice(1) : paragraphs;
  const displayPrice =
    watch.price.mode === 'SHOW' ? priceLabel : en ? 'Contact' : 'Liên hệ';
  const condition = watch.condition?.trim();
  const available = watch.availability === 'AVAILABLE';
  const item = {
    productId: watch.productId,
    slug: watch.slug,
    title: watch.title,
    imageUrl: watch.image.url,
    priceAmount: watch.price.mode === 'SHOW' ? watch.price.amount : 0,
    priceMode: watch.price.mode,
    currency: 'VND' as const,
    isCollectible: watch.isCollectible,
  };
  const purchase = (
    <AddToRequestButton
      item={item}
      availability={watch.availability}
      orderable={watch.orderable}
      added={added}
      locale={locale}
    />
  );
  const gallery = watch.gallery.length ? watch.gallery : [watch.image];
  const storyImage = gallery.find((image) => image.url !== watch.image.url);
  return (
    <article className="vpd-page">
      <nav
        className="vpd-breadcrumb"
        aria-label={en ? 'Breadcrumb' : 'Đường dẫn'}
      >
        <Link className="storefront-focus" href="/products">
          <ArrowLeft size={13} /> {en ? 'Collection' : 'Bộ sưu tập'}
        </Link>
        <span>/</span>
        <span aria-current="page">{watch.title}</span>
      </nav>
      <section className="vpd-hero" aria-labelledby="watch-title">
        <header className="vpd-heading">
          <div className="vpd-heading-meta">
            <p>{watch.brand || 'Vintic Selects'}</p>
            <span>
              {watch.tag === 'VINTAGE'
                ? 'Vintage'
                : watch.tag === 'PRE_OWNED'
                  ? 'Pre-owned'
                  : watch.tag === 'NEW'
                    ? 'New'
                    : null}
            </span>
          </div>
          {!available && (
            <span className="vpd-availability">
              {watch.availability === 'HOLD'
                ? en
                  ? 'On hold'
                  : 'Đang được giữ'
                : en
                  ? 'Out of stock'
                  : 'Hết hàng'}
            </span>
          )}
          <h1
            id="watch-title"
            className={watch.title.length > 80 ? 'vpd-title--long' : undefined}
          >
            {watch.title}
          </h1>
        </header>
        <ProductGallery
          key={watch.productId}
          label={en ? 'Watch image' : 'Ảnh đồng hồ'}
          images={gallery}
          locale={locale}
        />
        <div className="vpd-summary">
          <p className="vpd-price">{displayPrice}</p>
          {lead && <p className="vpd-lead">{lead}</p>}
          {quickSpecs.length > 0 && (
            <dl className="vpd-quick-specs">
              {quickSpecs.map((spec) => (
                <div key={spec.key}>
                  <dt>{spec.label}</dt>
                  <dd>{spec.value}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="vpd-purchase">
            {purchase}
            {!available || watch.orderable ? (
              <a className="vpd-contact storefront-focus" href="#contact">
                {en ? 'Talk about this watch' : 'Trao đổi về chiếc này'}
                <MessageCircle size={16} />
              </a>
            ) : (
              <Link className="vpd-contact storefront-focus" href="/products">
                {en ? 'Explore the collection' : 'Xem thêm bộ sưu tập'}
                <ArrowUpRight size={16} />
              </Link>
            )}
          </div>
          <a className="vpd-size-link storefront-focus" href="#watch-fit">
            <Ruler size={16} />
            {en ? 'Will it fit my wrist?' : 'Chiếc này có vừa cổ tay mình?'}
            <ArrowUpRight size={14} />
          </a>
          <p className="vpd-reconfirmation">
            {en
              ? 'Condition, availability and price are reconfirmed when our team receives your request.'
              : 'Tình trạng, hàng có sẵn và giá được xác nhận lại khi Vintic tiếp nhận yêu cầu.'}
          </p>
        </div>
      </section>
      <nav
        className="vpd-section-nav"
        aria-label={en ? 'Watch details' : 'Khám phá chiếc đồng hồ'}
      >
        {summary && (
          <a className="storefront-focus" href="#watch-story">
            {en ? 'The watch' : 'Về chiếc đồng hồ'}
          </a>
        )}
        <a className="storefront-focus" href="#watch-condition">
          {en ? 'Condition' : 'Tình trạng'}
        </a>
        {specs.length > 0 && (
          <a className="storefront-focus" href="#watch-specs">
            {en ? 'Specifications' : 'Thông số'}
          </a>
        )}
        <a className="storefront-focus" href="#watch-fit">
          {en ? 'Before choosing' : 'Trước khi chọn'}
        </a>
      </nav>
      {summary && (
        <section
          className={`vpd-story vpd-section${storyImage ? '' : ' vpd-story--text'}`}
          id="watch-story"
          aria-labelledby="watch-story-title"
        >
          <div className="vpd-story-copy">
            <p className="vpd-kicker">
              {en ? '01 / A CLOSER LOOK' : '01 / CÂU CHUYỆN CỦA CHIẾC NÀY'}
            </p>
            <h2 id="watch-story-title">
              {en
                ? 'Small details.\nA character of its own.'
                : 'Những chi tiết nhỏ.\nMột cá tính riêng.'}
            </h2>
            {story.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
            <a href="#contact" className="vg-link storefront-focus">
              {en ? 'Ask about this watch' : 'Tìm hiểu cùng Vintic'}{' '}
              <ArrowUpRight size={14} />
            </a>
          </div>
          {storyImage && (
            <figure className="vpd-story-photo">
              <Image
                src={storyImage.url}
                alt={storyImage.alt}
                width={storyImage.width || 1200}
                height={storyImage.height || 1200}
                sizes="(max-width: 800px) 90vw, 45vw"
              />
              <figcaption>
                {en
                  ? 'A detail from this watch’s gallery'
                  : 'Một góc nhìn từ bộ ảnh của chiếc đồng hồ'}
              </figcaption>
            </figure>
          )}
        </section>
      )}
      <section
        className="vpd-section vpd-condition"
        id="watch-condition"
        aria-labelledby="watch-condition-title"
      >
        <div className="vpd-section-intro">
          <p className="vpd-kicker">
            {en
              ? '02 / KNOW WHAT YOU ARE CHOOSING'
              : '02 / NHÌN KỸ HƠN MỘT CHÚT'}
          </p>
          <h2 id="watch-condition-title">
            {en
              ? 'Time leaves its mark.\nLook a little closer.'
              : 'Đẹp ở dấu thời gian.\nRõ ở từng chi tiết.'}
          </h2>
        </div>
        <div className="vpd-condition-list">
          <article>
            <span className="vpd-item-number" aria-hidden="true">
              01
            </span>
            <div>
              <h3>
                {condition
                  ? en
                    ? 'Published condition'
                    : 'Tình trạng đã công bố'
                  : en
                    ? 'Appearance & details'
                    : 'Ngoại hình & chi tiết'}
              </h3>
              <p>
                {condition
                  ? condition.replaceAll('_', ' ')
                  : en
                    ? 'Ask Vintic about the dial, case, bracelet and any replaced parts. Look through the photos and ask for the views you want to see.'
                    : 'Trao đổi với Vintic về mặt số, vỏ, dây và những phần đã thay thế. Xem bộ ảnh và hỏi thêm góc bạn muốn nhìn rõ.'}
              </p>
              <a className="vg-link storefront-focus" href="#watch-title">
                {en ? 'Back to the gallery' : 'Xem lại bộ ảnh'}
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            </div>
          </article>
          <article>
            <span className="vpd-item-number" aria-hidden="true">
              02
            </span>
            <div>
              <h3>{en ? 'Movement & service' : 'Bộ máy & bảo dưỡng'}</h3>
              <p>
                {en
                  ? 'Photos show appearance. Movement performance, replaced components and service history need to be confirmed for the individual watch.'
                  : 'Ảnh giúp bạn xem ngoại hình. Hoạt động của máy, linh kiện đã thay thế và lịch sử bảo dưỡng cần được xác nhận trên từng chiếc thực tế.'}
              </p>
            </div>
          </article>
          <article>
            <span className="vpd-item-number" aria-hidden="true">
              03
            </span>
            <div>
              <h3>
                {en ? 'Ask before deciding' : 'Rõ hơn trước khi quyết định'}
              </h3>
              <p>
                {en
                  ? 'Confirm water resistance, accessories and applicable warranty terms with Vintic for this individual watch.'
                  : 'Xác nhận khả năng chống nước, phụ kiện đi kèm và điều kiện bảo hành áp dụng cho chiếc bạn đang xem cùng Vintic.'}
              </p>
              <a className="vg-link storefront-focus" href="#contact">
                {en ? 'Ask about this watch' : 'Hỏi thêm về chiếc này'}
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            </div>
          </article>
        </div>
      </section>
      {specs.length > 0 && (
        <section
          className="vpd-section vpd-specs"
          id="watch-specs"
          aria-labelledby="watch-specs-title"
        >
          <div className="vpd-section-intro">
            <p className="vpd-kicker">
              {en ? '03 / WATCH PROFILE' : '03 / HỒ SƠ CHI TIẾT'}
            </p>
            <h2 id="watch-specs-title">
              {en
                ? 'The numbers.\nA clearer picture.'
                : 'Những con số.\nMột cái nhìn rõ hơn.'}
            </h2>
            <p>
              {en
                ? 'Specifications help you compare. The feeling on your wrist is personal.'
                : 'Thông số giúp bạn hình dung và so sánh. Cảm giác trên cổ tay mới là điều riêng của bạn.'}
            </p>
          </div>
          <dl className="vpd-spec-table">
            {specs.map((spec) => (
              <div key={spec.key}>
                <dt>{spec.label}</dt>
                <dd>{spec.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <section
        className="vpd-section vpd-before"
        id="watch-fit"
        aria-labelledby="watch-fit-title"
      >
        <div className="vpd-section-intro">
          <p className="vpd-kicker">
            {en ? '04 / TAKE YOUR TIME' : '04 / CHỌN CHẬM MỘT CHÚT'}
          </p>
          <h2 id="watch-fit-title">
            {en
              ? 'Take your time.\nMake it personal.'
              : 'Chọn chậm.\nVà chọn hiểu rõ.'}
          </h2>
          <a className="vg-link storefront-focus" href="#contact">
            {en ? 'Let’s talk' : 'Mình muốn hỏi thêm'}{' '}
            <MessageCircle size={14} />
          </a>
        </div>
        <div className="vpd-faq">
          <details open>
            <summary>
              {en
                ? 'How do I choose the right size?'
                : 'Chọn kích thước thế nào cho vừa?'}
              <span aria-hidden>+</span>
            </summary>
            <p>
              {en
                ? 'Measure around your wrist where you normally wear a watch. Compare the case size and shape, and ask about the lug-to-lug length. Trying it on is the best way to judge the feel.'
                : 'Đo chu vi ở vị trí bạn thường đeo đồng hồ. So thêm đường kính, dáng vỏ và chiều dài hai càng. Thử trên tay vẫn là cách dễ cảm nhận nhất.'}
            </p>
          </details>
          <details>
            <summary>
              {en
                ? 'Can I see more photos?'
                : 'Mình có thể xem thêm ảnh không?'}
              <span aria-hidden>+</span>
            </summary>
            <p>
              {en
                ? 'Tell Vintic which details you would like to see: the dial, case back, movement or a photo on the wrist.'
                : 'Bạn có thể trao đổi với Vintic về những góc muốn nhìn rõ hơn: mặt số, nắp đáy, bộ máy hoặc ảnh trên cổ tay.'}
            </p>
          </details>
          <details>
            <summary>
              {en
                ? 'What should I confirm before buying?'
                : 'Cần xác nhận gì trước khi mua?'}
              <span aria-hidden>+</span>
            </summary>
            <p>
              {en
                ? 'Confirm the individual watch’s condition, available accessories, final price, warranty terms and delivery arrangements with Vintic. Sending a request does not reserve the watch or complete a payment.'
                : 'Xác nhận tình trạng, phụ kiện, giá, điều kiện bảo hành và cách giao nhận cùng Vintic cho chiếc bạn quan tâm. Gửi yêu cầu chưa phải là giữ hàng hay hoàn tất thanh toán.'}
            </p>
          </details>
        </div>
      </section>
      <div className="vpd-related">{children}</div>
      <section className="vpd-closing" aria-labelledby="watch-closing-title">
        <div>
          <p className="vpd-kicker">
            {en ? 'THERE IS NO NEED TO RUSH' : 'KHÔNG CẦN QUYẾT ĐỊNH NGAY'}
          </p>
          <h2 id="watch-closing-title">
            {en
              ? 'Still thinking it over?\nLet’s look together.'
              : 'Vẫn đang cân nhắc?\nMình cùng xem thêm.'}
          </h2>
        </div>
        <a className="storefront-focus" href="#contact">
          {en ? 'Talk about this watch' : 'Trò chuyện về chiếc này'}
          <MessageCircle size={18} aria-hidden="true" />
        </a>
      </section>
      <aside
        className="vpd-mobile-bar"
        aria-label={en ? 'Price and request' : 'Giá và yêu cầu'}
      >
        <div>
          <span>
            {available
              ? en
                ? 'Your selection'
                : 'Chiếc bạn đang xem'
              : watch.availability === 'HOLD'
                ? en
                  ? 'On hold'
                  : 'Đang được giữ'
                : en
                  ? 'Out of stock'
                  : 'Hết hàng'}
          </span>
          <strong>{displayPrice}</strong>
        </div>
        <div className="vpd-mobile-action">{purchase}</div>
      </aside>
    </article>
  );
}
