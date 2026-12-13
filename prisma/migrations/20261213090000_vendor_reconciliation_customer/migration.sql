-- Explicit identity only. No automatic matching/backfill or access grants.
ALTER TABLE "Vendor" ADD COLUMN "reconciliationCustomerId" TEXT;
CREATE UNIQUE INDEX "Vendor_reconciliationCustomerId_key" ON "Vendor"("reconciliationCustomerId");
ALTER TABLE "Vendor" ADD CONSTRAINT "Vendor_reconciliationCustomerId_fkey" FOREIGN KEY ("reconciliationCustomerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Existing technical identities never gain financial access automatically.
ALTER TABLE "VendorTechnicalAccount" ADD COLUMN "reconciliationEnabled" BOOLEAN NOT NULL DEFAULT false;
