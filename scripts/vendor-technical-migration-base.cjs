/* eslint-disable @typescript-eslint/no-require-imports -- Prepare the pre-feature schema for the disposable migration test. */
const fs = require('node:fs');
let schema = fs.readFileSync('prisma/schema.prisma', 'utf8');
for (const [kind, name] of [['model','VendorTechnicalReportItem'], ['model','VendorTechnicalAccount'], ['model','VendorTechnicalReport'], ['enum','VendorTechnicalReportStatus'], ['enum','VendorBusinessRole']]) {
  const pattern = new RegExp(`^${kind} ${name} \\{[\\s\\S]*?^\\}`, 'm');
  if (!pattern.test(schema)) throw new Error(`Missing ${name}`);
  schema = schema.replace(pattern, '');
}
schema = schema.replace(/^\s*username\s+String\?\s+@unique\s*$/m, '').replace('email        String?  @unique','email        String   @unique');
schema = schema.split('\n').filter(line=>!/^\s*(reconciliationCustomerId|reconciliationCustomer|reconciliationVendor)\s/.test(line)).filter(line=>!/^\s*(vendorWorkLines|vendorReportItems|vendorReportParentId|vendorReportParent)\s/.test(line) && !line.includes('@@index([vendorReportParentId])')).filter(line => !/^\s*businessRoles\s+VendorBusinessRole\[\]/.test(line)).filter(line => !/^\s*(vendorTechnicalAccount|vendorTechnicalReportUpdates|technicalAccount|technicalReports|vendorReports)\s+VendorTechnical(?:Account|Report)/.test(line)).join('\n');
fs.mkdirSync('.generated', {recursive:true});
fs.writeFileSync('.generated/vendor-migration-base.prisma', schema);
console.log('Prepared pre-feature schema for the isolated vendor technical migration test.');
