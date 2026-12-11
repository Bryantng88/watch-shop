ALTER TABLE "VendorTechnicalReport" ADD COLUMN "startedAt" TIMESTAMP(3),
ADD COLUMN "replacementPartCodes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
-- Preserve genuine vendor activity; staff instructions alone never mean work started.
UPDATE "VendorTechnicalReport" r SET "startedAt" = r."createdAt"
WHERE r.status IN ('SUBMITTED', 'ACCEPTED', 'RETURNED')
OR EXISTS (SELECT 1 FROM "VendorTechnicalAccount" a WHERE a."userId" = r."updatedByUserId" AND a."vendorId" = r."vendorId");
