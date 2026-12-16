import styles from "./PublicFooter.module.css";
function PolicyIcon({ type }: { type: "authentic" | "warranty" | "shipping" }) {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {type === "authentic" ? (
        <>
          <path
            d="m16 3 3.2 1.5 3.6.3 2 3 3 2-.3 3.6L29 16l-1.5 3.2-.3 3.6-3 2-2 3-3.6-.3L16 29l-3.2-1.5-3.6-.3-2-3-3-2 .3-3.6L3 16l1.5-3.2.3-3.6 3-2 2-3 3.6.3Z"
            fill="currentColor"
            fillOpacity=".07"
          />
          <path d="m11.5 16 3 3 6-6" strokeWidth="1.8" />
        </>
      ) : type === "warranty" ? (
        <>
          <path
            d="M16 3.5c3.2 2.3 6.5 3.4 10 3.8v8c0 6-4.1 10.2-10 13-5.9-2.8-10-7-10-13v-8c3.5-.4 6.8-1.5 10-3.8Z"
            fill="currentColor"
            fillOpacity=".07"
          />
          <path d="m11.5 15.8 3 3 6-6" strokeWidth="1.8" />
        </>
      ) : (
        <>
          <path
            d="m5 15 8.2-2.1L21.5 5c1.5-1.4 3.1-1.6 4-.6.9 1 .6 2.5-.7 3.9l-7.5 8.5L15 25l-2.8 2 .1-8.1L5 18Z"
            fill="currentColor"
            fillOpacity=".07"
          />
          <path d="M4 26h4M3 22h3M22 25h5" opacity=".5" />
        </>
      )}
    </svg>
  );
}
export function StorefrontPolicyStrip() {
  return (
    <section aria-label="Chính sách bán hàng" className={styles.policies}>
      <div className={styles.policyInner}>
        {(
          [
            {
              type: "authentic",
              title: "100% chính hãng",
              description: "Authentic — đồng hồ chính hãng.",
            },
            {
              type: "warranty",
              title: "Bảo hành 1 năm",
              description: "Yên tâm hơn khi chọn đồng hồ tại Vintic.",
            },
            {
              type: "shipping",
              title: "Giao hàng toàn thế giới",
              description: "Worldwide shipping.",
            },
          ] as const
        ).map((policy) => (
          <div className={styles.policy} key={policy.type}>
            <PolicyIcon type={policy.type} />
            <div>
              <strong>{policy.title}</strong>
              <p>{policy.description}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
