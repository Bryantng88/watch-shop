import assert from "node:assert/strict";
import test from "node:test";
import {
  listBusinessEventContracts,
  normalizeBusinessEventKey,
} from "@/domains/event/catalog/business-event-catalog";
import {
  listProjectionBuilders,
  listProjectionBuildersForEvent,
} from "./projection.registry";

test("every event that declares the projection consumer has a matching builder", () => {
  const uncovered = listBusinessEventContracts()
    .filter((contract) => contract.knownConsumers?.includes("projection"))
    .filter((contract) =>
      listProjectionBuildersForEvent({
        eventKey: contract.key,
        targetType: contract.targetType,
      }).length === 0,
    )
    .map((contract) => `${contract.key}:${contract.targetType}`);

  assert.deepEqual(uncovered, []);
});

test("every projection builder subscription is catalogued and allows projection", () => {
  const contracts = new Map(
    listBusinessEventContracts().map((contract) => [contract.key, contract]),
  );
  const invalidSubscriptions = listProjectionBuilders().flatMap((builder) =>
    (builder.sourceEvents ?? []).flatMap((sourceEvent) => {
      const eventKey = normalizeBusinessEventKey(sourceEvent);
      const contract = contracts.get(eventKey);
      if (!contract) return [`${builder.key}:${eventKey}:EVENT_NOT_CATALOGUED`];
      if (!contract.knownConsumers?.includes("projection")) {
        return [`${builder.key}:${eventKey}:PROJECTION_NOT_ALLOWED`];
      }
      return [];
    }),
  );

  assert.deepEqual(invalidSubscriptions, []);
});

test("INLINE thumbnail updates never enter Media workflow", () => {
  const contract = listBusinessEventContracts().find(
    (candidate) => candidate.key === "watch.inline.image.updated",
  );
  assert.ok(contract);
  assert.equal(contract.knownConsumers?.includes("coordination"), false);
  assert.equal(contract.knownConsumers?.includes("workflow"), false);

  const builders = listProjectionBuildersForEvent({
    eventKey: "watch.inline.image.updated",
    targetType: "WATCH",
  }).map((builder) => builder.key);
  assert.ok(builders.includes("watch-list"));
  assert.ok(builders.includes("acquisition-list"));
  assert.equal(builders.includes("media-operation-board"), false);
  assert.equal(builders.includes("watch-media-queue"), false);
});

test("gallery copy receipt relies on the accompanying created event instead of requesting an unregistered projection",()=>{
 const contracts=listBusinessEventContracts();
 assert.equal(contracts.find(event=>event.key==="media.post.watch.gallery.copied")?.knownConsumers?.includes("projection"),false);
 assert.ok(listProjectionBuildersForEvent({eventKey:"media.post.created",targetType:"MEDIA_POST"}).some(builder=>builder.key==="media-operation-board"));
});
