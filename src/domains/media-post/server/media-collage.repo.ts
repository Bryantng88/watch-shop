import { prisma, type DB } from "@/server/db/client";

export function findCollagePost(id: string, db: DB = prisma) {
  return db.mediaPost.findUnique({ where: { id }, select: { id: true, contentJson: true, watches: { select: { watchId: true } } } });
}
