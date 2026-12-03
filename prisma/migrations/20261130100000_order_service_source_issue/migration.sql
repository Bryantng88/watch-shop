-- Nullable and additive: existing orders/TIs retain their meaning.
ALTER TABLE "OrderItem" ADD COLUMN "sourceTechnicalIssueId" TEXT;
CREATE UNIQUE INDEX "OrderItem_sourceTechnicalIssueId_key" ON "OrderItem"("sourceTechnicalIssueId");
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_sourceTechnicalIssueId_fkey" FOREIGN KEY ("sourceTechnicalIssueId") REFERENCES "TechnicalIssue"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
