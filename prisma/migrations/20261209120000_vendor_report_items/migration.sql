ALTER TABLE "VendorTechnicalReport" ADD COLUMN "shopProposal" JSONB;
CREATE TABLE "VendorTechnicalReportItem" (
 "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
 "reportId" TEXT NOT NULL,
 "technicalDetailCatalogId" TEXT NOT NULL,
 "technicalIssueId" TEXT,
 "isPrimary" BOOLEAN NOT NULL DEFAULT false,
 "isActive" BOOLEAN NOT NULL DEFAULT true,
 "position" INTEGER NOT NULL DEFAULT 0,
 "cost" DECIMAL(18,2),
 "completedAt" TIMESTAMP(3),
 "replacementPartCodes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "VendorTechnicalReportItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "VendorTechnicalReportItem_technicalIssueId_idx" ON "VendorTechnicalReportItem"("technicalIssueId");
CREATE UNIQUE INDEX "VendorTechnicalReportItem_reportId_technicalDetailCatalogId_key" ON "VendorTechnicalReportItem"("reportId","technicalDetailCatalogId");
CREATE INDEX "VendorTechnicalReportItem_reportId_isActive_position_idx" ON "VendorTechnicalReportItem"("reportId","isActive","position");
ALTER TABLE "VendorTechnicalReportItem" ADD CONSTRAINT "VendorTechnicalReportItem_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "VendorTechnicalReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VendorTechnicalReportItem" ADD CONSTRAINT "VendorTechnicalReportItem_technicalDetailCatalogId_fkey" FOREIGN KEY ("technicalDetailCatalogId") REFERENCES "TechnicalDetailCatalog"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "VendorTechnicalReportItem" ADD CONSTRAINT "VendorTechnicalReportItem_technicalIssueId_fkey" FOREIGN KEY ("technicalIssueId") REFERENCES "TechnicalIssue"("id") ON DELETE SET NULL ON UPDATE CASCADE;
UPDATE "VendorTechnicalReport" r SET "shopProposal" = jsonb_build_object('summary', t.summary, 'area', t.area, 'technicalDetailCatalogId', t."technicalDetailCatalogId", 'name', c.name)
FROM "TechnicalIssue" t LEFT JOIN "TechnicalDetailCatalog" c ON c.id=t."technicalDetailCatalogId" WHERE t.id=r."technicalIssueId";
INSERT INTO "VendorTechnicalReportItem"("reportId","technicalDetailCatalogId","technicalIssueId","isPrimary","cost","completedAt","replacementPartCodes")
SELECT r.id,t."technicalDetailCatalogId",t.id,true,r."proposedCost",CASE WHEN r.status IN ('SUBMITTED','ACCEPTED') THEN COALESCE(r."submittedAt",r."updatedAt") ELSE NULL END,r."replacementPartCodes"
FROM "VendorTechnicalReport" r JOIN "TechnicalIssue" t ON t.id=r."technicalIssueId" WHERE t."technicalDetailCatalogId" IS NOT NULL;

ALTER TABLE "TechnicalIssue" ADD COLUMN "vendorReportParentId" TEXT;
ALTER TABLE "TechnicalIssue" ADD CONSTRAINT "TechnicalIssue_vendorReportParentId_fkey" FOREIGN KEY ("vendorReportParentId") REFERENCES "VendorTechnicalReport"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "TechnicalIssue_vendorReportParentId_idx" ON "TechnicalIssue"("vendorReportParentId");
ALTER TABLE "VendorTechnicalReportItem" ALTER COLUMN "updatedAt" DROP DEFAULT;
