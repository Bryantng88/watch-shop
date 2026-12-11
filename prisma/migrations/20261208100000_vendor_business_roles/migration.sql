CREATE TYPE "VendorBusinessRole" AS ENUM ('TRADE', 'TECHNICAL', 'STRAP');
ALTER TABLE "Vendor" ADD COLUMN "businessRoles" "VendorBusinessRole"[] NOT NULL DEFAULT ARRAY[]::"VendorBusinessRole"[];
-- Retain the scalar role for legacy callers and retain every vendor ID and relation.
UPDATE "Vendor" SET "businessRoles" = CASE
  WHEN "role" = 'SERVICE' THEN ARRAY['TECHNICAL']::"VendorBusinessRole"[]
  WHEN "role" = 'BOTH' THEN ARRAY['TRADE', 'TECHNICAL']::"VendorBusinessRole"[]
  ELSE ARRAY['TRADE']::"VendorBusinessRole"[] END;
