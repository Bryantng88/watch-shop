import assert from "node:assert/strict";
import { prisma } from "../../src/server/db/client";
import { createAcquisitionWithItemApplication as create } from "../../src/domains/acquisition/application/create-acquisition.application";
import { postAcquisitionApplication as post } from "../../src/domains/acquisition/application/post-acquisition.application";
import { getCustomerAcquisitions } from "../../src/domains/acquisition/server/customer-acquisitions.service";
import { getAcquisitionEditDetail } from "../../src/domains/acquisition/server/acquisition-edit.service";
import { getWatchTradeHistory } from "../../src/domains/watch/server/detail/watch-detail.repo";
import { PERMISSIONS as P } from "../../src/constants/permissions";
async function main() {
  const url = new URL(process.env.DATABASE_URL || "http://invalid");
  if (
    !["localhost", "127.0.0.1"].includes(url.hostname) ||
    url.pathname !== "/buyback_test"
  )
    throw Error("Requires disposable localhost buyback_test database");
  const suffix = String(Date.now()).slice(-7),
    phone = `090${suffix}`,
    name = `Buyback fixture ${suffix}`;

  const item = {
    id: "fixture",
    title: "Seiko fixture",
    productType: "WATCH" as const,
    quantity: 1,
    unitCost: 2500000,
  };
  const options = {
    deferConsumers: () => {
      /* Pending consumers are not run in this isolated integration. */
    },
  };
  let vendorId: string | undefined;
  try {
    const result = await create(
      {
        type: "BUY_BACK",
        newCustomer: { name, phone, address: "Fixture address" },
        items: [item],
      },
      options,
    );
    const receipt = await prisma.acquisition.findUniqueOrThrow({
      where: { id: result.id },
    });
    assert.equal(receipt.vendorId, null);
    assert(receipt.customerId);
    assert.deepEqual(receipt.sellerSnapshot, {
      name,
      phone,
      address: "Fixture address",
    });
    await prisma.customer.update({
      where: { id: receipt.customerId },
      data: { name: "Updated profile", address: "Updated address" },
    });
    const detail = await getAcquisitionEditDetail(result.id, false, true);
    assert.equal(detail?.sellerSnapshot?.name, name);
    assert.equal(detail?.sellerSnapshot?.address, "Fixture address");
    const redacted = await getAcquisitionEditDetail(result.id, false, false);
    assert.equal(redacted?.sellerSnapshot, null);
    assert.equal(redacted?.customerId, null);
    const existing = await create(
      { type: "BUY_BACK", customerId: receipt.customerId, items: [item] },
      options,
    );
    assert.equal(
      (
        await prisma.acquisition.findUniqueOrThrow({
          where: { id: existing.id },
        })
      ).sellerSnapshot &&
        (await getAcquisitionEditDetail(existing.id, false, true))
          ?.sellerSnapshot?.name,
      "Updated profile",
    );
    await assert.rejects(
      create(
        {
          type: "BUY_BACK",
          newCustomer: { name, phone: `+84 ${phone.slice(1)}` },
          items: [item],
        },
        options,
      ),
      /Số điện thoại đã có hồ sơ/,
    );
    assert.equal(await prisma.customer.count({ where: { phone } }), 1);
    const rollbackPhone = `091${suffix}`;
    await assert.rejects(
      create(
        {
          type: "BUY_BACK",
          newCustomer: { name, phone: rollbackPhone },
          items: [{ ...item, unitCost: 1e99 }],
        },
        options,
      ),
    );
    assert.equal(
      await prisma.customer.count({ where: { phone: rollbackPhone } }),
      0,
      "failed receipt must roll back new customer",
    );
    const vendor = await prisma.vendor.create({ data: { name } });
    vendorId = vendor.id;
    const vendorReceipt = await create(
      { type: "PURCHASE", vendorId, items: [item] },
      options,
    );
    assert.equal(
      (
        await prisma.acquisition.findUniqueOrThrow({
          where: { id: vendorReceipt.id },
        })
      ).customerId,
      null,
    );
    await assert.rejects(
      create(
        {
          type: "BUY_BACK",
          vendorId,
          customerId: receipt.customerId,
          items: [item],
        },
        options,
      ),
      /không dùng vendor/,
    );
    await assert.rejects(
      create(
        { type: "PURCHASE", customerId: receipt.customerId, items: [item] },
        options,
      ),
      /không dùng vendor/,
    );
    await post({
      acquisitionId: result.id,
      deferConsumers: options.deferConsumers,
    });
    const posted = await prisma.acquisition.findUniqueOrThrow({
      where: { id: result.id },
      include: { acquisitionItem: true },
    });
    assert.equal(posted.accquisitionStt, "POSTED");
    for (const line of posted.acquisitionItem) {
      assert(line.productId);
      assert.equal(
        (
          await prisma.product.findUniqueOrThrow({
            where: { id: line.productId },
          })
        ).vendorId,
        null,
      );
    }
    const trade = await getWatchTradeHistory(
      prisma,
      posted.acquisitionItem[0].productId!,
    );
    assert.equal(
      trade.acquisitions[0].customerName,
      name,
      "watch history preserves the seller identity at acquisition time",
    );
    assert.equal(trade.acquisitions[0].acquisitionId, result.id);
    const racePhone = `092${suffix}`;
    const attempts = await Promise.allSettled(
      [1, 2].map(() =>
        create(
          {
            type: "BUY_BACK",
            newCustomer: { name, phone: racePhone },
            items: [item],
          },
          options,
        ),
      ),
    );
    assert.equal(
      attempts.filter((attempt) => attempt.status === "fulfilled").length,
      1,
    );
    assert.equal(
      await prisma.customer.count({ where: { phone: racePhone } }),
      1,
      "concurrent submissions must not duplicate the customer profile",
    );
    const history = await getCustomerAcquisitions(receipt.customerId, 1, [
      P.WATCH_ACQUISITION_VIEW,
    ]);
    assert.equal(history.total, 2);
    assert(history.items.every((row) => row.totalAmount === null));
    const priced = await getCustomerAcquisitions(receipt.customerId, 1, [
      P.WATCH_ACQUISITION_VIEW,
      P.PRODUCT_COST_VIEW,
      P.ACQUISITION_PAYMENT_VIEW,
    ]);
    assert.equal(priced.items[0].totalAmount, 2500000);
    const accessory = await getCustomerAcquisitions(receipt.customerId, 1, [
      P.ACCESSORY_ACQUISITION_VIEW,
    ]);
    assert.equal(accessory.total, 0);
    console.log(
      "PASS customer buyback: atomic identity/snapshot, duplicate and rollback handling, vendor compatibility, posting, product traceability and scoped history",
    );
  } finally {
    await prisma.$disconnect();
  }
}
void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
