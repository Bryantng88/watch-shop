-- Existing categories stay top-level; children classify WatchShop checklist work.
ALTER TABLE "PersonalWorkCategory" ADD COLUMN "parentKey" TEXT;
ALTER TABLE "PersonalWorkCategory" ADD CONSTRAINT "PersonalWorkCategory_parentKey_check"
  CHECK ("parentKey" IS NULL OR "parentKey" = 'WATCHSHOP');
