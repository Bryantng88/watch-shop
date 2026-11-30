import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma, type DB, type Tx } from "@/server/db/client";
import { genRefNo } from "@/domains/shared/utils/AutoGenRef";
import { recordOrderMutation } from "../events/order-business-event.emitter";
import {
  recordBusinessEvent,
  type BusinessEventDispatchOptions,
} from "@/domains/event/server/business-event.service";
import type { ServiceFollowUpContext } from "../../shared/service-follow-up";
import {
  followUpCandidates,
  followUpItemSelect,
  readFollowUpIssue,
  type FollowUpIssue,
} from "./service-follow-up.repo";

export class ServiceFollowUpError extends Error {
  constructor(
    message: string,
    public status = 409,
  ) {
    super(message);
  }
}
export function followUpVersion(issue: FollowUpIssue) {
  return createHash("sha256").update(JSON.stringify(issue)).digest("hex");
}
export function includedIssue(issue: FollowUpIssue) {
  const sr = issue.serviceRequest,
    root = sr.orderItem;
  if (!root) return false;
  if (root.sourceTechnicalIssueId === issue.id) return true;
  // Legacy order intake has no explicit pointer. Require its exact initial title
  // and catalog, rather than assuming the first TI of any manually linked SR.
  return (
    !root.sourceTechnicalIssueId &&
    sr.technicalIssue[0]?.id === issue.id &&
    issue.summary === root.title &&
    issue.serviceCatalogId === root.serviceCatalogId
  );
}
export function followUpMode(
  order: {
    status: string;
    paymentStatus: string;
    depositPaid: unknown;
    hasShipment: boolean;
    _count: { Invoice: number; shipments: number };
  },
  paidCount = 0,
): ServiceFollowUpContext["mode"] {
  if (["CANCELLED", "RETURNING", "RETURNED"].includes(order.status))
    return "BLOCKED";
  return ["DRAFT", "RESERVED", "POSTED", "PROCESSING"].includes(order.status) &&
    order.paymentStatus === "UNPAID" &&
    Number(order.depositPaid ?? 0) === 0 &&
    !order.hasShipment &&
    !order._count.Invoice &&
    !order._count.shipments &&
    !paidCount
    ? "APPEND"
    : "SUPPLEMENT";
}
async function paymentCount(db: DB, orderId: string) {
  return db.payment.count({
    where: {
      order_id: orderId,
      status: { in: ["PAID", "COLLECTED", "REFUNDED"] },
    },
  });
}
export async function getServiceFollowUp(
  issueId: string,
  query = "",
  db: DB = prisma,
): Promise<ServiceFollowUpContext> {
  const issue = await readFollowUpIssue(db, issueId);
  if (!issue) throw new ServiceFollowUpError("Không tìm thấy TI.", 404);
  const root = issue.serviceRequest.orderItem;
  const candidates = root ? [] : await followUpCandidates(db, issue, query);
  const mode = root
    ? followUpMode(root.order, await paymentCount(db, root.order.id))
    : "BLOCKED";
  return {
    version: followUpVersion(issue),
    issue: {
      id: issue.id,
      title: issue.summary || issue.note || "Công việc kỹ thuật",
      status: issue.executionStatus,
      serviceRequestId: issue.serviceRequest.id,
      serviceRefNo: issue.serviceRequest.refNo,
      billing: includedIssue(issue)
        ? "INCLUDED"
        : issue.customerOrderItem
          ? "ADDED"
          : "PENDING",
      chargeOrderId: issue.customerOrderItem?.order.id ?? null,
      chargeOrderRef: issue.customerOrderItem?.order.refNo ?? null,
    },
    order: root
      ? {
          id: root.order.id,
          refNo: root.order.refNo,
          customerName: root.order.customerName,
          itemTitle: root.customerItemNote || root.title,
          itemId: root.id,
        }
      : null,
    charge: issue.customerOrderItem
      ? {
          orderId: issue.customerOrderItem.order.id,
          refNo: issue.customerOrderItem.order.refNo,
          price: Number(issue.customerOrderItem.unitPriceAgreed),
        }
      : null,
    mode,
    reason:
      mode === "SUPPLEMENT"
        ? "Đơn đã có thanh toán, hóa đơn, vận chuyển hoặc đã khóa. Phần thu thêm sẽ tạo đơn bổ sung dạng nháp; tiền đơn gốc giữ nguyên."
        : mode === "BLOCKED" && root
          ? "Đơn đã hủy hoặc trả hàng; không ghi thêm khoản thu."
          : null,
    candidates: candidates.map((i) => ({
      id: i.id,
      orderId: i.order.id,
      refNo: i.order.refNo,
      customerName: i.order.customerName,
      title: i.title,
      watchNote: i.customerItemNote,
    })),
    canLink: false,
    canCharge: false,
  };
}
export type FollowUpCommand =
  | { action: "LINK"; orderItemId: string; version: string }
  | { action: "CHARGE"; price: number; version: string; confirmed: true };
/** Source linkage and billing are explicit; no TI execution or cost is changed. */
export async function executeServiceFollowUpTx(
  tx: Tx,
  issueId: string,
  command: FollowUpCommand,
  actorUserId: string,
  runtime: BusinessEventDispatchOptions = {},
  allowSupplement = false,
) {
  const initial = await readFollowUpIssue(tx, issueId);
  if (!initial) throw new ServiceFollowUpError("Không tìm thấy TI.", 404);
  await tx.$queryRaw`SELECT "id" FROM "ServiceRequest" WHERE "id"=${initial.serviceRequest.id} FOR UPDATE`;
  await tx.$queryRaw`SELECT "id" FROM "TechnicalIssue" WHERE "id"=${issueId} FOR UPDATE`;
  let issue = (await readFollowUpIssue(tx, issueId))!;
  if (command.action === "CHARGE" && issue.customerOrderItem)
    return { orderId: issue.customerOrderItem.order.id, alreadyAdded: true };
  const orderId =
    command.action === "LINK"
      ? (
          await tx.orderItem.findUnique({
            where: { id: command.orderItemId },
            select: { orderId: true },
          })
        )?.orderId
      : issue.serviceRequest.orderItem?.order.id;
  if (!orderId)
    throw new ServiceFollowUpError("Chọn dòng đồng hồ của đơn hàng trước.");
  await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id"=${orderId} FOR UPDATE`;
  issue = (await readFollowUpIssue(tx, issueId))!;
  if (followUpVersion(issue) !== command.version)
    throw new ServiceFollowUpError(
      "Thông tin đã thay đổi. Tải lại trước khi xác nhận.",
    );
  if (command.action === "LINK") {
    const sr = issue.serviceRequest;
    if (sr.orderItemId)
      throw new ServiceFollowUpError(
        "Hồ sơ service đã có đơn gốc; không đổi liên kết ở đây.",
      );
    const target = await tx.orderItem.findUnique({
      where: { id: command.orderItemId },
      select: followUpItemSelect,
    });
    if (
      !target ||
      target.linkedOrderItemId ||
      target.quantity !== 1 ||
      !["SERVICE", "PRODUCT"].includes(target.kind) ||
      (target.kind === "SERVICE" && target.serviceScope !== "CUSTOMER_OWNED")
    )
      throw new ServiceFollowUpError("Dòng đồng hồ không phù hợp.");
    if (
      (sr.customerId && target.order.customerId !== sr.customerId) ||
      (sr.productId && target.productId && target.productId !== sr.productId) ||
      (target.kind === "PRODUCT" && target.productId !== sr.productId)
    )
      throw new ServiceFollowUpError(
        "Đơn không khớp khách hàng hoặc đồng hồ của hồ sơ service.",
      );
    await tx.serviceRequest.update({
      where: { id: sr.id },
      data: {
        orderItemId: target.id,
        ...(!sr.customerId ? { customerId: target.order.customerId } : {}),
      },
    });
    // Metadata-only TI event refreshes the existing SR/list projections; no
    // execution status, cost, maintenance or task completion is written.
    await recordBusinessEvent(
      tx,
      {
        eventKey: "technical_issue.updated",
        targetType: "TECHNICAL_ISSUE",
        targetId: issue.id,
        actorUserId,
        targetAliasIds: [sr.id, target.id, target.order.id],
        payload: {
          source: "ORDER_SERVICE_FOLLOW_UP",
          serviceRequestId: sr.id,
          orderId: target.order.id,
          orderItemId: target.id,
          executionStatus: issue.executionStatus,
        },
      },
      runtime,
    );
    await recordOrderMutation(
      tx,
      {
        eventKey: "order.updated",
        orderId: target.order.id,
        refNo: target.order.refNo,
        actorUserId,
        source: "ORDER_SERVICE_FOLLOW_UP",
        note: `Liên kết hồ sơ ${sr.refNo || sr.id}; giữ nguyên tiến độ TI và tiền đơn.`,
      },
      runtime,
    );
    return { orderId: target.order.id, alreadyAdded: false };
  }
  if (
    command.confirmed !== true ||
    !Number.isSafeInteger(command.price) ||
    command.price < 1 ||
    command.price > 9999999999
  )
    throw new ServiceFollowUpError(
      "Xác nhận giá thu khách hợp lệ trước khi thêm dịch vụ.",
      400,
    );
  if (includedIssue(issue))
    throw new ServiceFollowUpError(
      "TI ban đầu đã nằm trong dịch vụ của đơn; không thu trùng.",
    );
  if (issue.executionStatus === "CANCELED")
    throw new ServiceFollowUpError("TI đã hủy; không tạo khoản thu.");
  const root = issue.serviceRequest.orderItem!;
  const mode = followUpMode(root.order, await paymentCount(tx, root.order.id));
  if (mode === "BLOCKED")
    throw new ServiceFollowUpError(
      "Đơn đã hủy hoặc trả hàng; không ghi thêm khoản thu.",
    );
  const total = await tx.orderItem.aggregate({
    where: { orderId: root.order.id },
    _sum: { subtotal: true },
  });
  if (!root.order.subtotal.equals(total._sum.subtotal ?? 0))
    throw new ServiceFollowUpError(
      "Tổng đơn chưa khớp chi tiết. Kiểm tra đơn trước khi thêm dịch vụ.",
    );
  let destination = root.order.id;
  if (mode === "SUPPLEMENT") {
    if (!allowSupplement)
      throw new ServiceFollowUpError(
        "Bạn cần quyền tạo đơn hàng để lập đơn bổ sung.",
        403,
      );
    const refNo = await genRefNo(tx, {
      model: tx.order,
      prefix: "OD",
      field: "refNo",
      padding: 6,
    });
    const extra = await tx.order.create({
      data: {
        refNo,
        customerId: root.order.customerId,
        customerName: root.order.customerName,
        shipPhone: root.order.shipPhone,
        shipAddress: root.order.shipAddress,
        shipCity: root.order.shipCity,
        hasShipment: false,
        subtotal: command.price,
        status: "DRAFT",
        paymentStatus: "UNPAID",
        source: "ADMIN",
        notes: `Dịch vụ phát sinh từ ${root.order.refNo || root.order.id} · ${issue.serviceRequest.refNo || issue.serviceRequest.id}.`,
      },
      select: { id: true },
    });
    destination = extra.id;
  } else {
    const next = root.order.subtotal.plus(command.price);
    if (next.gt(9999999999))
      throw new ServiceFollowUpError("Tổng đơn vượt giới hạn hỗ trợ.");
    await tx.order.update({
      where: { id: destination },
      data: { subtotal: next },
    });
  }
  await tx.orderItem.create({
    data: {
      orderId: destination,
      kind: "SERVICE",
      title: issue.summary || issue.note || "Dịch vụ phát sinh",
      listPrice: command.price,
      unitPriceAgreed: command.price,
      quantity: 1,
      subtotal: command.price,
      serviceScope:
        root.kind === "PRODUCT" ? "WITH_PURCHASE" : "CUSTOMER_OWNED",
      serviceCatalogId: issue.serviceCatalogId,
      linkedOrderItemId: root.id,
      customerItemNote: root.customerItemNote || root.title,
      sourceTechnicalIssueId: issue.id,
    },
  });
  await recordOrderMutation(
    tx,
    {
      eventKey: mode === "SUPPLEMENT" ? "order.created" : "order.updated",
      orderId: destination,
      actorUserId,
      source: "ORDER_SERVICE_FOLLOW_UP",
      note: `Xác nhận thu thêm ${command.price} VND cho TI ${issue.id}; đơn gốc ${root.order.refNo || root.order.id}.`,
    },
    runtime,
  );
  if (destination !== root.order.id)
    await recordOrderMutation(
      tx,
      {
        eventKey: "order.updated",
        orderId: root.order.id,
        actorUserId,
        source: "ORDER_SERVICE_FOLLOW_UP",
        note: `Phát sinh TI ${issue.id} chuyển sang đơn bổ sung ${destination}; tiền đơn gốc giữ nguyên.`,
      },
      runtime,
    );
  return { orderId: destination, alreadyAdded: false };
}
export async function executeServiceFollowUp(
  issueId: string,
  command: FollowUpCommand,
  actorUserId: string,
  runtime: BusinessEventDispatchOptions = {},
  allowSupplement = false,
) {
  try {
    return await prisma.$transaction(
      (tx) =>
        executeServiceFollowUpTx(
          tx,
          issueId,
          command,
          actorUserId,
          runtime,
          allowSupplement,
        ),
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      ["P2034", "P2002"].includes(e.code)
    )
      throw new ServiceFollowUpError(
        "Dữ liệu vừa thay đổi. Tải lại để kiểm tra khoản phát sinh đã ghi nhận.",
      );
    throw e;
  }
}
