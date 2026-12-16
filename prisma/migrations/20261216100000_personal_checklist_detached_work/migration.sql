ALTER TABLE "TaskItemChecklist" ADD COLUMN "detachedWorkItemId" TEXT;
CREATE UNIQUE INDEX "TaskItemChecklist_detachedWorkItemId_key" ON "TaskItemChecklist"("detachedWorkItemId");
ALTER TABLE "TaskItemChecklist" ADD CONSTRAINT "TaskItemChecklist_detachedWorkItemId_fkey" FOREIGN KEY ("detachedWorkItemId") REFERENCES "TaskItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
