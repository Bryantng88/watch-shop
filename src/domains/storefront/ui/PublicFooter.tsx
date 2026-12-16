import Link from "next/link";
import { Facebook, Instagram } from "lucide-react";
import { readHome } from "../content/service";
import type { HomeContent } from "../content/contract";
import { footerLinks } from "../shared/footer-links";
import { StorefrontPolicyStrip } from "./StorefrontPolicyStrip";
import styles from "./PublicFooter.module.css";

export default async function PublicFooter() {
  const { general } = await readHome();
  return <PublicFooterContent general={general} />;
}
export function PublicFooterContent({
  general,
}: {
  general: HomeContent["general"];
}) {
  const links = footerLinks(general.links);
  return (
    <>
      <StorefrontPolicyStrip />
      <footer id="contact" className={styles.footer}>
        <div className={styles.inner}>
          <div className={styles.grid}>
            <div className={styles.brand}>
              <p className={styles.logo}>Vintic</p>
              <p className={styles.tagline}>{general.tagline}</p>
            </div>
            <div>
              <h2 className={styles.heading}>Khám phá</h2>
              <nav className={styles.links}>
                <Link href="/products">Đồng hồ đang có</Link>
                <Link href="/stories">Chuyện đồng hồ</Link>
                <Link href="/#collections">Bộ sưu tập</Link>
                <Link href="/privacy-policy">Quyền riêng tư</Link>
                {links.other.map((link, i) => (
                  <a key={i} href={link.href}>
                    {link.label}
                  </a>
                ))}
              </nav>
            </div>
            <div>
              <h2 className={styles.heading}>Trò chuyện cùng Vintic</h2>
              <p className={styles.contact}>
                {general.contact ||
                  "Bạn đang để ý chiếc nào? Nhắn chúng mình nhé."}
              </p>
              <nav aria-label="Kênh liên hệ Vintic" className={styles.socials}>
                {links.social.map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {link.label === "Instagram" ? (
                      <Instagram aria-hidden="true" />
                    ) : (
                      <Facebook aria-hidden="true" />
                    )}
                    {link.label}
                  </a>
                ))}
              </nav>
            </div>
          </div>
          <div className={styles.bottom}>
            <span>© {new Date().getFullYear()} Vintic</span>
            <span>
              Giá và tình trạng được xác nhận lại khi tiếp nhận yêu cầu.
            </span>
          </div>
        </div>
      </footer>
    </>
  );
}
