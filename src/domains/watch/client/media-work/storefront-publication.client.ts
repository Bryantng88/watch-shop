export type StorefrontPublication = { published: boolean; hasCover: boolean };

const endpoint = (productId: string) => `/api/admin/watches/${encodeURIComponent(productId)}/storefront-publish`;

export async function readStorefrontPublication(productId: string): Promise<StorefrontPublication> {
  const response = await fetch(endpoint(productId), { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  const json = await response.json().catch(() => null);
  if (!response.ok || typeof json?.data?.published !== "boolean" || typeof json?.data?.hasCover !== "boolean") {
    throw new Error(json?.error || "Chưa kiểm tra được trạng thái hiển thị storefront.");
  }
  return { published: json.data.published, hasCover: json.data.hasCover };
}

export async function writeStorefrontPublication(productId: string, published: boolean): Promise<boolean> {
  const response = await fetch(endpoint(productId), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ published }), signal: AbortSignal.timeout(30_000),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || json?.ok !== true || !json.data || !("publishedAt" in json.data)) {
    throw new Error(json?.error || "Chưa xác nhận được thay đổi hiển thị storefront. Hãy kiểm tra lại trước khi thử tiếp.");
  }
  const confirmed = Boolean(json.data.publishedAt);
  if (confirmed !== published) throw new Error("Chưa xác nhận được thay đổi hiển thị storefront.");
  return confirmed;
}
