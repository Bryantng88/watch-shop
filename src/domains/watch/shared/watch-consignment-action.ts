type Document = {acquisitionId?: unknown; consignmentDirection?: unknown; consignmentStatus?: unknown};
/** Navigation hint only. The consignment command still validates rights and inventory under lock. */
export function watchConsignmentAction(input: {productId: string; sale: string; stock: string; consignment: string; documents: Document[]; canRead: boolean; canCreate: boolean}) {
  const existing=input.documents.find(row=>typeof row.acquisitionId==="string" && ["IN","OUT"].includes(String(row.consignmentDirection)) && ["DRAFT","ACTIVE","SOLD"].includes(String(row.consignmentStatus)));
  if(existing) return input.canRead ? {label:"Xem phiếu ký gửi",href:`/admin/consignments?id=${encodeURIComponent(String(existing.acquisitionId))}`} : null;
  // An inconsistent legacy status must not offer creation of a duplicate live document.
  if(input.consignment!=="NONE" || !input.canCreate || input.stock!=="IN_STOCK" || ["SOLD","HOLD","CONSIGNED_TO","CONSIGNED_FROM"].includes(input.sale))return null;
  return {label:"Gửi ký gửi đối tác",href:`/admin/consignments/new?productId=${encodeURIComponent(input.productId)}`};
}
