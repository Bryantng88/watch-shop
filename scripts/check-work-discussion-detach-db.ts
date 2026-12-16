import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/server/db/client";
import { detachPersonalChecklist } from "../src/domains/personal-work/server/detach-checklist.service";
import {
  listWorkComments,
  postWorkComment,
} from "../src/domains/personal-work/server/work-comments.service";
import {
  updatePersonalWorkItem,
  setPersonalWorkChecklistItemDone,
  deletePersonalWorkChecklistItem,
  finalizePersonalWorkChecklist,
  addPersonalWorkChecklistItem,
  getPersonalWorkPageData,
} from "../src/domains/personal-work/server/personal-work.service";

async function main() {
  const url = new URL(process.env.DATABASE_URL || "");
  assert(
    ["127.0.0.1", "localhost"].includes(url.hostname) &&
      url.pathname === "/work_detach_test",
    "Integration test requires its isolated local fixture database.",
  );
  const users = await Promise.all(
    ["owner", "viewer", "editor", "entry-only", "outsider"].map((name) =>
      prisma.user.create({
        data: { name, email: `${name}-${randomUUID()}@example.invalid` },
      }),
    ),
  );
  const [owner, viewer, editor, partial, outsider] = users,
    auth = (id: string) => ({ id }),
    defer = () => {};
  const parent = await prisma.taskItem.create({
    data: {
      title: "Parent fixture",
      personalOwnerUserId: owner.id,
      assignedToUserId: owner.id,
      workTypeId: "GENERAL_TASK",
      progressMode: "CHECKLIST",
      personalShares: {
        create: [
          { userId: viewer.id, accessLevel: "VIEWER" },
          { userId: editor.id, accessLevel: "EDITOR" },
        ],
      },
      checklists: {
        create: [
          {
            title: "Large checklist",
            sortOrder: 1,
            personalShares: {
              create: {
                userId: partial.id,
                accessLevel: "EDITOR",
                sharedByUserId: owner.id,
              },
            },
          },
          { title: "Small checklist", sortOrder: 2 },
        ],
      },
    },
    include: { checklists: { orderBy: { sortOrder: "asc" } } },
  });
  const [large, small] = parent.checklists,
    input = {
      taskItemId: parent.id,
      checklistItemId: large.id,
      title: "Detached fixture",
      categoryKey: "GENERAL",
      expectedUpdatedAt: large.updatedAt.toISOString(),
    };
  await assert.rejects(() =>
    detachPersonalChecklist(input, auth(viewer.id), defer),
  );
  await assert.rejects(() =>
    detachPersonalChecklist(input, auth(partial.id), defer),
  );
  await assert.rejects(() =>
    detachPersonalChecklist(
      { ...input, expectedUpdatedAt: new Date(0).toISOString() },
      auth(owner.id),
      defer,
    ),
  );
  const before = await prisma.taskItem.count();
  const [first, retry] = await Promise.all([
    detachPersonalChecklist(input, auth(owner.id), defer),
    detachPersonalChecklist(input, auth(owner.id), defer),
  ]);
  assert.equal(first.id, retry.id);
  assert.equal(
    await prisma.taskItem.count(),
    before + 1,
    "concurrent retries create exactly one work item",
  );
  const childId = first.id,
    linked = await prisma.taskItemChecklist.findUniqueOrThrow({
      where: { id: large.id },
    });
  assert.equal(linked.detachedWorkItemId, childId);
  const inherited = await prisma.personalTaskShare.findMany({
    where: { taskItemId: childId },
  });
  assert.equal(
    inherited.find((row) => row.userId === viewer.id)?.accessLevel,
    "VIEWER",
  );
  assert.equal(
    inherited.find((row) => row.userId === partial.id)?.accessLevel,
    "EDITOR",
  );
  await assert.rejects(() =>
    setPersonalWorkChecklistItemDone(parent.id, large.id, true, auth(owner.id)),
  );
  await assert.rejects(() =>
    deletePersonalWorkChecklistItem(parent.id, large.id, auth(owner.id)),
  );
  await assert.rejects(() =>
    updatePersonalWorkItem({ id: childId, status: "DONE" }, auth(outsider.id)),
  );
  await updatePersonalWorkItem({ id: childId, status: "DONE" }, auth(owner.id));
  assert.equal(
    (
      await prisma.taskItemChecklist.findUniqueOrThrow({
        where: { id: large.id },
      })
    ).isDone,
    true,
  );
  assert.equal(
    (await prisma.taskItem.findUniqueOrThrow({ where: { id: parent.id } }))
      .progressPercent,
    50,
  );
  await setPersonalWorkChecklistItemDone(
    parent.id,
    small.id,
    true,
    auth(owner.id),
  );
  await finalizePersonalWorkChecklist(parent.id, auth(owner.id));
  assert.equal(
    (await prisma.taskItem.findUniqueOrThrow({ where: { id: parent.id } }))
      .status,
    "DONE",
  );
  await updatePersonalWorkItem({ id: childId, status: "TODO" }, auth(owner.id));
  const reopened = await prisma.taskItem.findUniqueOrThrow({
    where: { id: parent.id },
  });
  assert.equal(reopened.status, "IN_PROGRESS");
  assert.equal(reopened.checklistLockedAt, null);
  assert.equal(reopened.progressPercent, 50);
  const nested = await addPersonalWorkChecklistItem(
    childId,
    "Nested checklist",
    auth(owner.id),
    defer,
  );
  await setPersonalWorkChecklistItemDone(
    childId,
    nested.id,
    true,
    auth(owner.id),
  );
  await finalizePersonalWorkChecklist(childId, auth(owner.id));
  assert.equal(
    (
      await prisma.taskItemChecklist.findUniqueOrThrow({
        where: { id: large.id },
      })
    ).isDone,
    true,
    "checklist-finalize path synchronizes the source too",
  );
  await updatePersonalWorkItem({ id: childId, status: "TODO" }, auth(owner.id));
  assert.equal(
    (await prisma.taskItem.findUniqueOrThrow({ where: { id: childId } }))
      .checklistLockedAt,
    null,
  );
  await updatePersonalWorkItem(
    { id: childId, status: "CANCELLED", updateBody: "Fixture canceled" },
    auth(owner.id),
  );
  assert.equal(
    (
      await prisma.taskItemChecklist.findUniqueOrThrow({
        where: { id: large.id },
      })
    ).isDone,
    false,
  );
  await assert.rejects(
    () => prisma.taskItem.delete({ where: { id: childId } }),
    "database foreign key preserves linked work",
  );
  const otherParent = await prisma.taskItem.create({
    data: {
      title: "Revocation fixture",
      personalOwnerUserId: owner.id,
      workTypeId: "GENERAL_TASK",
      personalShares: { create: { userId: editor.id, accessLevel: "EDITOR" } },
      checklists: { create: { title: "Delegated entry" } },
    },
    include: { checklists: true },
  });
  const delegated = await detachPersonalChecklist(
    {
      taskItemId: otherParent.id,
      checklistItemId: otherParent.checklists[0].id,
      title: "Editor-created child",
      categoryKey: "GENERAL",
    },
    auth(editor.id),
    defer,
  );
  await prisma.personalTaskShare.deleteMany({
    where: { taskItemId: otherParent.id, userId: editor.id },
  });
  await assert.rejects(
    () =>
      updatePersonalWorkItem(
        { id: delegated.id, status: "DONE" },
        auth(editor.id),
      ),
    "revoking source access prevents indirect writes through child work",
  );
  assert.equal(
    (await prisma.taskItem.findUniqueOrThrow({ where: { id: delegated.id } }))
      .status,
    "TODO",
  );
  const requestId = randomUUID(),
    comment = {
      taskItemId: parent.id,
      body: "Can discuss without editing the task",
      requestId,
    };
  await Promise.all([
    postWorkComment(comment, auth(viewer.id)),
    postWorkComment(comment, auth(viewer.id)),
  ]);
  assert.equal(
    await prisma.userComment.count({
      where: { targetType: "PERSONAL_WORK", targetId: parent.id },
    }),
    1,
  );
  await assert.rejects(() =>
    postWorkComment({ ...comment, body: "changed retry" }, auth(viewer.id)),
  );
  await assert.rejects(
    () =>
      postWorkComment(
        { ...comment, requestId: randomUUID() },
        auth(partial.id),
      ),
    "entry-only access never grants full-work discussion access",
  );
  await assert.rejects(() => listWorkComments(parent.id, auth(outsider.id)));
  const sameTime = new Date();
  await prisma.userComment.createMany({
    data: Array.from({ length: 23 }, (_, i) => ({
      targetType: "PERSONAL_WORK",
      targetId: parent.id,
      actorUserId: owner.id,
      body: `Comment ${i}`,
      createdAt: sameTime,
    })),
  });
  const page = await listWorkComments(parent.id, auth(viewer.id));
  assert.equal(page.items.length, 20);
  assert(page.nextCursor);
  const older = await listWorkComments(
    parent.id,
    auth(viewer.id),
    page.nextCursor!,
  );
  assert.equal(
    new Set([...page.items, ...older.items].map((row) => row.id)).size,
    24,
  );
  const parentView = await getPersonalWorkPageData(auth(owner.id), {
    detail: true,
    ids: [parent.id],
  });
  assert.equal(
    parentView.items[0].checklist.find((row) => row.id === large.id)
      ?.detachedWork?.id,
    childId,
  );
  const partialView = await getPersonalWorkPageData(auth(partial.id), {
    detail: true,
    ids: [parent.id],
  });
  assert.equal(partialView.items[0].checklistOnly, true);
  assert.equal(partialView.items[0].detachedFrom, null);
  await updatePersonalWorkItem(
    {
      id: parent.id,
      status: "CANCELLED",
      updateBody: "Fixture parent canceled",
    },
    auth(owner.id),
  );
  await assert.rejects(() =>
    postWorkComment({ ...comment, requestId: randomUUID() }, auth(owner.id)),
  );
  await updatePersonalWorkItem(
    { id: childId, status: "TODO", restoreCancelled: true },
    auth(owner.id),
  );
  await assert.rejects(() =>
    finalizePersonalWorkChecklist(childId, auth(owner.id)),
  );
  assert.equal(
    (await prisma.taskItem.findUniqueOrThrow({ where: { id: childId } }))
      .status,
    "TODO",
    "failed parent synchronization rolls back child completion atomically",
  );
  console.log(
    "PASS: split concurrency/permissions/inheritance, completion/reopen/cancel, linked-delete guard, discussion ACL/idempotency/cursor and read-model redaction.",
  );
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
