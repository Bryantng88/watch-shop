/* eslint-disable @typescript-eslint/no-require-imports -- Disposable PostgreSQL migration fixture. */
const assert = require('node:assert/strict');
const { PrismaClient } = require('@prisma/client');
const url = new URL(process.env.DATABASE_URL || 'http://invalid');
assert(['localhost', '127.0.0.1'].includes(url.hostname) && url.pathname === '/vendor_technical_test', 'Only the disposable vendor fixture database is permitted');
const db = new PrismaClient();
const expected = { SUPPLIER: ['TRADE'], SERVICE: ['TECHNICAL'], BOTH: ['TRADE', 'TECHNICAL'], PRIVATE_SELLER: ['TRADE'] };
(async () => {
  if (process.argv[2] === 'seed') {
    for (const role of Object.keys(expected)) await db.$executeRaw`INSERT INTO "Vendor" (id,name,role,"updatedAt") VALUES (${'role-migration-' + role},${'Role migration ' + role},${role}::"VendorRole",CURRENT_TIMESTAMP)`;
  } else if (process.argv[2] === 'verify') {
    const vendors = await db.vendor.findMany({ select: { id: true, role: true, businessRoles: true }, where: { id: { in: Object.keys(expected).map(role => 'role-migration-' + role) } } });
    assert.equal(vendors.length, 4);
    for (const vendor of vendors) { assert.equal(vendor.id, 'role-migration-' + vendor.role); assert.deepEqual(vendor.businessRoles, expected[vendor.role]); }
    console.log('All legacy vendor roles backfill to the correct combinations without changing IDs or scalar roles.');
  } else throw new Error('Expected seed or verify');
})().finally(() => db.$disconnect()).catch(error => { console.error(error); process.exitCode = 1; });
