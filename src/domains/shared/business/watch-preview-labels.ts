import type { BusinessEntityFact } from "./business-entity.types";
const statusLabels: Record<string, string> = {
  SOLD: "Đã bán", HOLD: "Giữ hàng", READY: "Sẵn sàng bán", PROCESSING: "Đang chuẩn bị", DRAFT: "Bản nháp",
  AVAILABLE: "Chưa bán", IN_SERVICE: "Đang làm kỹ thuật", IN_STOCK: "Còn hàng", OUT_OF_STOCK: "Đã xuất kho",
  RESERVED: "Đang giữ", CONSIGNED_FROM: "Nhận ký gửi", CONSIGNED_TO: "Gửi ký gửi",
};
export function watchPreviewStatus(value: string | number | null | undefined) {
  const text = String(value ?? "");
  return statusLabels[text] || text;
}
export function watchPreviewFacts(facts: BusinessEntityFact[] = [], status?: string | null) {
  const labels: Record<string,string> = {Brand:"Thương hiệu", "Product status":"Sản phẩm", "Sale stage":"Bán hàng", "Stock stage":"Tồn kho"};
  return facts.filter(fact => !(status && (fact.label === "Sale stage" || fact.label === "Product status") && String(fact.value) === status))
    .map(fact => ({ ...fact, label: labels[fact.label] || fact.label, value: fact.label === "Brand" || fact.value === null ? fact.value : watchPreviewStatus(fact.value) }));
}
