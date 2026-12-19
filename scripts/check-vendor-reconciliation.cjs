/* eslint-disable @typescript-eslint/no-require-imports -- Isolated SQL and access regression with synthetic data. */
const assert = require("node:assert/strict"),
  path = require("node:path"),
  Module = require("node:module");
const esbuild = require("esbuild");
const { PGlite } = require(
  process.env.PGLITE_MODULE_PATH || "@electric-sql/pglite",
);
async function load(file, ports = {}) {
  const built = await esbuild.build({
    entryPoints: [path.resolve(file)],
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
    packages: "external",
    plugins: [
      {
        name: "ports",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (a) =>
            Object.hasOwn(ports, a.path)
              ? { path: a.path, namespace: "port" }
              : undefined,
          );
          b.onLoad({ filter: /.*/, namespace: "port" }, (a) => ({
            contents: `module.exports=globalThis.__financePorts[${JSON.stringify(a.path)}]`,
          }));
        },
      },
    ],
  });
  globalThis.__financePorts = ports;
  const m = new Module(path.resolve(file), module);
  m.filename = path.resolve(file);
  m.paths = module.paths;
  m._compile(built.outputFiles[0].text, m.filename);
  delete globalThis.__financePorts;
  return m.exports;
}
(async () => {
  const pg = new PGlite();
  try {
    await pg.exec(`
 CREATE TABLE "VendorTechnicalAccount" ("userId" text PRIMARY KEY);
 CREATE TABLE "Customer" (id text PRIMARY KEY);
 CREATE TABLE "Vendor" (id text PRIMARY KEY);
 CREATE TABLE "Acquisition" (id text,"vendorId" text,type text,consignment jsonb,"refNo" text,"acquiredAt" timestamptz DEFAULT now(),"accquisitionStt" text,"totalAmount" numeric,currency text);
 CREATE TABLE "AcquisitionItem" (id text,"acquisitionId" text,"productTitle" text,"productType" text,"productId" text,quantity int);
 CREATE TABLE "Product" (id text,title text,sku text);
 CREATE TABLE "ServiceRequest" (id text,"vendorId" text,"refNo" text,"createdAt" timestamptz DEFAULT now(),status text,"productId" text);
 CREATE TABLE "TechnicalIssue" (id text,"vendorId" text,"serviceRequestId" text,"createdAt" timestamptz DEFAULT now(),"executionStatus" text,"actualCost" numeric,"canceledAt" timestamptz,summary text,area text,"issueType" text,"actionMode" text,"isConfirmed" boolean);
 CREATE TABLE "MaintenanceRecord" ("serviceRequestId" text,"technicalIssueId" text,"totalCost" numeric,currency text,"vendorId" text);
 CREATE TABLE "Payment" (amount numeric,currency text,status text,direction text,type text,technical_issue_id text,service_request_id text,acquisition_id text,vendor_id text,"paidAt" timestamptz DEFAULT now(),order_id text,purpose text);
 CREATE TABLE "Order" (id text,"refNo" text,"createdAt" timestamptz DEFAULT now(),subtotal numeric,"customerId" text,status text);
 CREATE TABLE "OrderItem" (id text,title text,"productId" text,quantity int,"orderId" text);
 INSERT INTO "Product" VALUES ('p','Omega mẫu','OMG-1'),('secret','OTHER_VENDOR_SECRET','SECRET');
 INSERT INTO "Acquisition" (id,"vendorId",type,"refNo","accquisitionStt","totalAmount",currency) VALUES
 ('a','v1','PURCHASE','PN-1','POSTED',1000,'VND'),('u','v1','PURCHASE','PN-2','POSTED',NULL,'VND'),('fx','v1','PURCHASE','PN-FX','POSTED',50,'USD'),('draft','v1','PURCHASE','DRAFT-SECRET','DRAFT',999,'VND'),('other','v2','PURCHASE','OTHER-SECRET','POSTED',9999,'VND');
 INSERT INTO "AcquisitionItem" VALUES ('i','a','Omega mẫu','WATCH','p',1),('i2','other','OTHER_VENDOR_SECRET','WATCH','secret',1);
 INSERT INTO "Payment" (amount,currency,status,direction,type,acquisition_id,vendor_id) VALUES
 (300,'VND','PAID','OUT','ACQUISITION','a','v1'),(400,'VND','UNPAID','OUT','ACQUISITION','a','v1'),(999,'VND','PAID','OUT','ACQUISITION','a','v2'),(999,'USD','PAID','OUT','ACQUISITION','a','v1');
 INSERT INTO "Order" (id,"refNo",subtotal,"customerId",status) VALUES ('o','OD-1',2000,'c1','COMPLETED'),('o2','ORDER-SECRET',9999,'c2','COMPLETED'),('od','DRAFT-ORDER',999,'c1','DRAFT');
 INSERT INTO "OrderItem" VALUES ('oi','Omega bán cho vendor','p',1,'o');
 INSERT INTO "Payment" (amount,currency,status,direction,type,order_id,purpose) VALUES (500,'VND','PAID','IN','ORDER','o','ORDER_DEPOSIT'),(100,'VND','COLLECTED','IN','ORDER','o','ORDER_REMAIN'),(900,'VND','UNPAID','IN','ORDER','o','ORDER_REMAIN');
 INSERT INTO "ServiceRequest" (id,"vendorId","refNo",status,"productId") VALUES ('sr','v1','SR-1','OPEN','p');
 INSERT INTO "TechnicalIssue" (id,"vendorId","serviceRequestId","executionStatus","actualCost",summary,"actionMode","isConfirmed") VALUES ('t','v1','sr','DONE',200,'Sửa máy','VENDOR',TRUE),('unaccepted','v1','sr','CONFIRMED',999,'UNACCEPTED-SECRET','VENDOR',TRUE),('internal','v1','sr','DONE',999,'INTERNAL-SECRET','INTERNAL',TRUE);
 `);
    await pg.exec(`
 INSERT INTO "Acquisition" (id,"vendorId",type,"refNo","accquisitionStt","totalAmount",currency,consignment) VALUES
 ('paid','v1','PURCHASE','PN-PAID','POSTED',500,'VND',NULL),('cancelled','v1','PURCHASE','CANCELLED-SECRET','CANCELED',999,'VND',NULL),
 ('mixed','v1','PURCHASE','PN-MIXED','POSTED',10,'MIXED',NULL),
 ('consign','v1','CONSIGNMENT','KG-OUT','POSTED',120,'VND','{"version":1,"direction":"OUT","status":"SOLD"}');
 INSERT INTO "Payment" (amount,currency,status,direction,type,acquisition_id,vendor_id) VALUES (500,'VND','PAID','OUT','ACQUISITION','paid','v1');
 `);
    await pg.exec(`ALTER TABLE "AcquisitionItem" ADD COLUMN "unitCost" numeric, ADD COLUMN currency text;
      ALTER TABLE "OrderItem" ADD COLUMN "unitPriceAgreed" numeric, ADD COLUMN subtotal numeric;
      ALTER TABLE "Payment" ADD COLUMN id text, ADD COLUMN "refNo" text, ADD COLUMN method text, ADD COLUMN "createdAt" timestamptz DEFAULT now();
      UPDATE "Payment" SET id=amount::text||currency||COALESCE(vendor_id,'none'),"refNo"='PM-fixture',method='CASH';
      UPDATE "AcquisitionItem" SET "unitCost"=1000,currency='VND' WHERE id='i';
      UPDATE "OrderItem" SET "unitPriceAgreed"=2000,subtotal=2000;`);
    // Forward migration checks with explicit link and duplicate/FK protection.
    await pg.exec(
      `INSERT INTO "VendorTechnicalAccount" VALUES ('existing-tech')`,
    );
    await pg.exec(
      require("node:fs").readFileSync(
        "prisma/migrations/20261213090000_vendor_reconciliation_customer/migration.sql",
        "utf8",
      ),
    );
    assert.equal(
      (
        await pg.query(
          `SELECT "reconciliationEnabled" FROM "VendorTechnicalAccount" WHERE "userId"='existing-tech'`,
        )
      ).rows[0].reconciliationEnabled,
      false,
    );
    await pg.exec(
      `INSERT INTO "Customer" VALUES ('c1'),('c2'); INSERT INTO "Vendor" VALUES ('v1','c1'),('v2',NULL)`,
    );
    await assert.rejects(
      pg.exec(
        `UPDATE "Vendor" SET "reconciliationCustomerId"='c1' WHERE id='v2'`,
      ),
    );
    await assert.rejects(
      pg.exec(
        `UPDATE "Vendor" SET "reconciliationCustomerId"='missing' WHERE id='v2'`,
      ),
    );
    const repo = await load(
      "src/domains/contacts/server/vendor-reconciliation.repo.ts",
    );
    const access = await load(
      "src/domains/vendor/shared/vendor-portal-capabilities.ts",
    );
    const shared = await load(
      "src/domains/contacts/shared/vendor-reconciliation.ts",
    );
    const sql = [];
    const db = {
      $queryRaw: async (q) => {
        sql.push(q);
        return (await pg.query(q.text, q.values)).rows;
      },
    };
    const q = { page: 1, view: "all", source: "all", direction: "all", q: "" };
    const read = (patch) =>
      repo.vendorReconciliationRepo(db, "v1", "c1", { ...q, ...patch });
    const all = await read({});
    assert.equal(all.total, 8);
    assert.equal(
      Number(all.items.find((row) => row.id === "a").watches[0].unitPrice),
      1000,
    );
    assert.equal(
      Number(all.items.find((row) => row.id === "o").watches[0].lineTotal),
      2000,
    );
    const exact = await read({ documentKind: "ACQUISITION", documentId: "a" });
    assert.equal(exact.total, 1);
    assert.equal(
      (await read({ documentKind: "ACQUISITION", documentId: "other" })).total,
      0,
    );
    const history = await repo.vendorReconciliationReceiptsRepo(
      db,
      "v1",
      exact.items[0],
    );
    assert.equal(history.paymentTotal, 3);
    const beyond = await repo.vendorReconciliationReceiptsRepo(
      db,
      "v1",
      exact.items[0],
      99,
    );
    assert.equal(beyond.paymentTotal, 3);
    assert.equal(beyond.payments.length, 0);
    assert.equal(
      history.payments
        .filter((p) => p.counted)
        .reduce((sum, p) => sum + Number(p.amount), 0),
      300,
    );
    assert(history.payments.some((p) => p.currency === "USD" && !p.counted));
    assert.equal(
      shared.reconciliationQuery.safeParse({ from: "2026-02-30" }).success,
      false,
    );
    assert.equal(
      shared.reconciliationQuery.safeParse({ documentId: "a" }).success,
      false,
    );
    assert.equal(
      shared.reconciliationQuery.safeParse({
        from: "2026-12-31",
        to: "2026-01-01",
      }).success,
      false,
    );
    assert.equal((await read({ from: "2099-01-01" })).total, 0);
    await pg.exec(
      `UPDATE "Acquisition" SET "acquiredAt"='2026-12-18T16:59:59Z' WHERE id='a';UPDATE "Acquisition" SET "acquiredAt"='2026-12-18T17:00:00Z' WHERE id='u'`,
    );
    const day = await read({ from: "2026-12-18", to: "2026-12-18" });
    assert(day.items.some((row) => row.id === "a"));
    assert(!day.items.some((row) => row.id === "u"));
    await pg.exec(
      `UPDATE "Acquisition" SET "acquiredAt"=now() WHERE id IN ('a','u')`,
    );

    assert.equal(
      all.items.find((row) => row.id === "a").action,
      "BUY_FROM_VENDOR",
    );
    assert.equal(
      all.items.find((row) => row.id === "o").action,
      "SELL_TO_VENDOR",
    );
    assert.equal(
      all.items.find((row) => row.id === "consign").action,
      "CONSIGN_TO_VENDOR",
    );
    assert.equal(
      all.items.find((row) => row.id === "t").action,
      "TECHNICAL_SERVICE",
    );
    assert.equal(all.items.find((row) => row.id === "a").watches[0].id, "i");
    assert.equal(
      await repo.vendorReconciliationImageProductRepo(db, "v1", "c1", {
        kind: "ACQUISITION",
        id: "a",
        itemId: "i",
      }),
      "p",
    );
    assert.equal(
      await repo.vendorReconciliationImageProductRepo(db, "v2", "c2", {
        kind: "ACQUISITION",
        id: "a",
        itemId: "i",
      }),
      null,
    );
    assert.equal(
      await repo.vendorReconciliationImageProductRepo(db, "v1", "c1", {
        kind: "ACQUISITION",
        id: "a",
        itemId: "i2",
      }),
      null,
    );
    assert.equal(
      await repo.vendorReconciliationImageProductRepo(db, "v1", "c1", {
        kind: "ORDER",
        id: "o",
        itemId: "oi",
      }),
      "p",
    );
    assert.equal(
      await repo.vendorReconciliationImageProductRepo(db, "v1", "c2", {
        kind: "ORDER",
        id: "o",
        itemId: "oi",
      }),
      null,
    );
    assert.equal(
      await repo.vendorReconciliationImageProductRepo(db, "v1", null, {
        kind: "ORDER",
        id: "o",
        itemId: "oi",
      }),
      null,
    );
    assert.equal(
      await repo.vendorReconciliationImageProductRepo(db, "v1", "c1", {
        kind: "TECHNICAL_ISSUE",
        id: "t",
        itemId: "sr",
      }),
      "p",
    );
    for (const id of ["unaccepted", "internal"])
      assert.equal(
        await repo.vendorReconciliationImageProductRepo(db, "v1", "c1", {
          kind: "TECHNICAL_ISSUE",
          id,
          itemId: "sr",
        }),
        null,
      );

    assert.doesNotMatch(
      JSON.stringify(all),
      /OTHER_VENDOR_SECRET|OTHER-SECRET|ORDER-SECRET|DRAFT-SECRET|INTERNAL-SECRET|UNACCEPTED-SECRET|CANCELLED-SECRET/,
    );
    const a = all.items.find((r) => r.id === "a"),
      o = all.items.find((r) => r.id === "o");
    assert.equal(a.paid, 300);
    assert.equal(a.remaining, 700);
    assert.equal(o.paid, 600);
    assert.equal(o.remaining, 1400);
    assert.equal(a.watches[0].sku, "OMG-1");
    assert.equal(
      all.summaries.find((s) => s.currency === "VND" && s.direction === "OUT")
        .remaining,
      900,
    );
    assert.equal(
      all.summaries.find((s) => s.currency === "VND" && s.direction === "OUT")
        .unpriced,
      1,
    );
    assert.equal(all.summaries.find((s) => s.currency === "USD").remaining, 50);
    assert.equal((await read({ q: "OMG-1" })).total, 3);
    assert.equal((await read({ source: "ORDER" })).total, 1);
    assert.equal((await read({ direction: "IN" })).total, 2);
    assert.equal((await read({ page: 2 })).items.length, 0);
    assert.equal((await read({ view: "paid" })).items[0].id, "paid");
    assert.equal((await read({ view: "unpaid" })).items.length, 7);
    assert.equal(
      all.summaries.find((s) => s.currency === "MIXED").remaining,
      null,
    );
    assert.equal(
      (
        await repo.vendorReconciliationRepo(db, "v1", null, {
          ...q,
          source: "ORDER",
        })
      ).total,
      0,
      "never infer customer identity",
    );
    assert.equal(
      shared.reconciliationQuery.safeParse({ ...q, vendorId: "v2" }).success,
      false,
    );
    assert.equal(
      shared.reconciliationQuery.safeParse({ ...q, page: -1 }).success,
      false,
    );
    let account = {
      isActive: true,
      reconciliationEnabled: true,
      vendorId: "v1",
      vendor: {
        isActive: true,
        name: "V1",
        role: "SUPPLIER",
        businessRoles: ["TRADE"],
      },
      user: {
        isActive: true,
        roles: [{ permissions: [{ code: "VENDOR_RECONCILIATION_ACCESS" }] }],
      },
    };
    assert.equal(
      access.vendorPortalCapabilities(account, account.user.roles).technical,
      false,
    );
    assert.equal(
      access.vendorPortalCapabilities(account, account.user.roles)
        .reconciliation,
      true,
    );
    const service = await load(
      "src/domains/contacts/server/vendor-reconciliation.service.ts",
      { "@/server/db/client": { prisma: {} } },
    );
    db.vendorTechnicalAccount = {
      findUnique: async ({ where }) =>
        where.userId === "user1" ? account : null,
    };
    db.vendor = {
      findUniqueOrThrow: async () => ({ reconciliationCustomerId: "c1" }),
    };
    assert.equal(
      (
        await service.getVendorReconciliation(
          "user1",
          new URLSearchParams("view=all"),
          db,
        )
      ).total,
      8,
    );
    await assert.rejects(
      service.getVendorReconciliation("user2", new URLSearchParams(), db),
    );

    const statement = await service.getVendorReconciliation(
      "user1",
      new URLSearchParams("view=all"),
      db,
    );
    assert.equal(
      statement.items.find((row) => row.id === "a").watches[0].imageUrl,
      "/api/vendor/reconciliation/ACQUISITION/a/items/i/image",
    );
    assert.doesNotMatch(
      JSON.stringify(statement),
      /storageKey|fileKey|api\/media\/sign/,
    );
    assert.equal(
      shared.reconciliationImageInput.safeParse({
        kind: "ORDER",
        id: "o",
        itemId: "../secret",
      }).success,
      false,
    );
    let imageReads = 0,
      imageMode = "normal",
      linkedCustomerId = "c1";
    db.vendor.findUniqueOrThrow = async () => ({
      reconciliationCustomerId: linkedCustomerId,
    });
    db.product = {
      findUnique: async (input) => {
        assert.equal(input.where.id, "p");
        assert.equal(input.select.productImage.where.role, "INLINE");
        return {
          primaryImageUrl: "fallback.png",
          storefrontImageKey: null,
          productImage: [{ fileKey: "private-inline.png" }],
        };
      },
    };
    class ThumbnailError extends Error {}
    const images = await load(
      "src/domains/contacts/server/vendor-reconciliation-image.service.ts",
      {
        "@/server/db/client": { prisma: {} },
        "@/domains/media/server/private-vendor-thumbnail": {
          PrivateVendorThumbnailError: ThumbnailError,
          readPrivateVendorThumbnail: async (key, size) => {
            imageReads++;
            assert.equal(key, "private-inline.png");
            assert.equal(size, 160);
            if (imageMode === "revoke") account.reconciliationEnabled = false;
            if (imageMode === "unlink") linkedCustomerId = null;
            return Buffer.from("safe-thumbnail");
          },
        },
      },
    );
    assert.equal(
      (
        await images.getVendorReconciliationImage(
          "user1",
          { kind: "ACQUISITION", id: "a", itemId: "i" },
          db,
        )
      ).toString(),
      "safe-thumbnail",
    );
    const imageCount = imageReads;
    for (const input of [
      { kind: "ACQUISITION", id: "other", itemId: "i2" },
      { kind: "ACQUISITION", id: "a", itemId: "i2" },
      { kind: "TECHNICAL_ISSUE", id: "internal", itemId: "sr" },
    ])
      await assert.rejects(
        images.getVendorReconciliationImage("user1", input, db),
      );
    await assert.rejects(
      images.getVendorReconciliationImage(
        "user2",
        { kind: "ACQUISITION", id: "a", itemId: "i" },
        db,
      ),
    );
    assert.equal(imageReads, imageCount, "deny before storage");
    imageMode = "revoke";
    await assert.rejects(
      images.getVendorReconciliationImage(
        "user1",
        { kind: "ACQUISITION", id: "a", itemId: "i" },
        db,
      ),
    );
    account.reconciliationEnabled = true;
    imageMode = "unlink";
    await assert.rejects(
      images.getVendorReconciliationImage(
        "user1",
        { kind: "ORDER", id: "o", itemId: "oi" },
        db,
      ),
    );
    linkedCustomerId = "c1";
    imageMode = "normal";
    const imageRoute = await load(
      "src/app/api/vendor/reconciliation/[kind]/[id]/items/[itemId]/image/route.ts",
      {
        "@/domains/contacts/server/vendor-reconciliation-image.service": {
          getVendorReconciliationImage: async () => Buffer.from("fixture-webp"),
        },
        "@/domains/service/server/vendor-portal/vendor-portal-http": {
          vendorRequestUser: async () => ({ id: "user1" }),
          vendorPortalResponseError: () => new Response(null, { status: 403 }),
        },
      },
    );
    const response = await imageRoute.GET(
      new Request(
        "https://vendor.invalid/api/vendor/reconciliation/ACQUISITION/a/items/i/image",
      ),
      {
        params: Promise.resolve({ kind: "ACQUISITION", id: "a", itemId: "i" }),
      },
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    assert.equal(response.headers.get("Content-Type"), "image/webp");
    account.reconciliationEnabled = false;
    await assert.rejects(
      service.getVendorReconciliation("user1", new URLSearchParams(), db),
      "roles alone cannot grant finance",
    );
    account.reconciliationEnabled = true;
    account.user.roles = [];
    await assert.rejects(
      service.getVendorReconciliation("user1", new URLSearchParams(), db),
    );
    account.user.roles = [
      { permissions: [{ code: "VENDOR_TECHNICAL_ACCESS" }] },
    ];
    account.vendor.role = "SERVICE";
    account.vendor.businessRoles = ["TECHNICAL"];
    await assert.rejects(
      service.getVendorReconciliation("user1", new URLSearchParams(), db),
      "technical access does not grant finance",
    );
    account.user.roles = [
      { permissions: [{ code: "VENDOR_RECONCILIATION_ACCESS" }] },
    ];
    account.isActive = false;
    await assert.rejects(
      service.getVendorReconciliation("user1", new URLSearchParams(), db),
    );
    let staffRoles = [
        { name: "LIMITED", permissions: [{ code: "PAYMENT_VIEW_ALL" }] },
      ],
      createdAccount = null,
      createdRoles = [],
      accountWrites = 0;
    const accountDb = {
      $queryRaw: async () => [],
      $transaction: async (work) => work(accountDb),
      vendor: {
        findFirst: async ({ where }) =>
          where.reconciliationCustomerId
            ? null
            : {
                id: "v1",
                name: "Vendor trade",
                role: "SUPPLIER",
                businessRoles: ["TRADE"],
                isActive: true,
              },
        findUnique: async () => ({
          isActive: true,
          role: "SUPPLIER",
          businessRoles: ["TRADE"],
        }),
        update: async () => ({}),
      },
      customer: {
        findUnique: async ({ where }) =>
          where.id === "c1" ? { id: "c1" } : null,
      },
      user: {
        findUnique: async () => null,
        findUniqueOrThrow: async () => ({ roles: staffRoles }),
        create: async ({ data }) => {
          createdRoles = data.roles.connect;
          return { id: "external-user" };
        },
        update: async () => ({}),
      },
      permission: { upsert: async () => ({ id: "finance-permission" }) },
      role: { upsert: async ({ where }) => ({ id: where.name }) },
      vendorTechnicalAccount: {
        findUnique: async () => createdAccount,
        create: async ({ data }) => {
          accountWrites++;
          createdAccount = data;
          return data;
        },
        update: async ({ data }) => {
          accountWrites++;
          createdAccount = { ...createdAccount, ...data };
          return createdAccount;
        },
      },
    };
    const accounts = await load(
      "src/domains/service/server/vendor-portal/vendor-account.service.ts",
      {
        "@/server/db/client": { prisma: accountDb },
        "./vendor-technical.service": {
          assertInternalTechnicalActor: async (id) => {
            if (id === "external-user") throw new Error("external rejected");
          },
        },
      },
    );
    await assert.rejects(
      accounts.createVendorTechnicalAccount("limited", "v1", {
        username: "vendor",
        password: "fixture-123",
        reconciliation: true,
        customerId: "c1",
      }),
    );
    assert.equal(
      accountWrites,
      0,
      "limited manager cannot grant financial access",
    );
    staffRoles = [{ name: "ADMIN", permissions: [] }];
    await accounts.createVendorTechnicalAccount("staff", "v1", {
      username: "vendor",
      password: "fixture-123",
      reconciliation: true,
      customerId: "c1",
    });
    assert.equal(createdAccount.reconciliationEnabled, true);
    assert.equal(createdRoles.length, 1);
    assert.equal(
      createdRoles[0].id,
      "EXTERNAL_VENDOR_RECONCILIATION",
      "trade account has no technical grant",
    );
    await accounts.updateVendorTechnicalAccount("staff", "v1", {
      isActive: true,
      reconciliation: false,
    });
    assert.equal(createdAccount.reconciliationEnabled, false);
    await assert.rejects(
      accounts.updateVendorTechnicalAccount("external-user", "v1", {
        isActive: true,
        reconciliation: true,
      }),
    );
    assert.equal(createdAccount.reconciliationEnabled, false);
    console.log(
      "PASS reconciliation real PostgreSQL: vendor/customer/item-image isolation, concrete buy/sell actions, paid/partial/unknown, currencies, canonical payments, filtering/pagination, FK/unique migration, explicit finance grant and revocation.",
    );
  } finally {
    await pg.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
