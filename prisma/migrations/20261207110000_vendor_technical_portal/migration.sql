CREATE TYPE "VendorTechnicalReportStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'RETURNED', 'ACCEPTED');

CREATE TABLE "VendorTechnicalAccount" (
  "userId" TEXT NOT NULL,
  "vendorId" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VendorTechnicalAccount_pkey" PRIMARY KEY ("userId")
);
CREATE UNIQUE INDEX "VendorTechnicalAccount_vendorId_key" ON "VendorTechnicalAccount"("vendorId");
ALTER TABLE "VendorTechnicalAccount" ADD CONSTRAINT "VendorTechnicalAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VendorTechnicalAccount" ADD CONSTRAINT "VendorTechnicalAccount_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "VendorTechnicalReport" (
  "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
  "technicalIssueId" TEXT NOT NULL,
  "vendorId" TEXT NOT NULL,
  "instructions" TEXT NOT NULL DEFAULT '',
  "progressNote" TEXT NOT NULL DEFAULT '',
  "resolutionNote" TEXT NOT NULL DEFAULT '',
  "proposedCost" DECIMAL(18,2),
  "status" "VendorTechnicalReportStatus" NOT NULL DEFAULT 'DRAFT',
  "version" INTEGER NOT NULL DEFAULT 0,
  "submittedAt" TIMESTAMP(3),
  "reviewNote" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "updatedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VendorTechnicalReport_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "VendorTechnicalReport_technicalIssueId_vendorId_key" ON "VendorTechnicalReport"("technicalIssueId", "vendorId");
CREATE INDEX "VendorTechnicalReport_vendorId_status_idx" ON "VendorTechnicalReport"("vendorId", "status");
ALTER TABLE "VendorTechnicalReport" ADD CONSTRAINT "VendorTechnicalReport_technicalIssueId_fkey" FOREIGN KEY ("technicalIssueId") REFERENCES "TechnicalIssue"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VendorTechnicalReport" ADD CONSTRAINT "VendorTechnicalReport_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "VendorTechnicalReport" ADD CONSTRAINT "VendorTechnicalReport_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
