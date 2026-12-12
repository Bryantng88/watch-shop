import { prisma, type DB } from "@/server/db/client";
import { getAiMetaFromDescription } from "../shared/acquisition-item-metadata";

// Draft item metadata is the reservation source, including pre-existing drafts.
// Removing an image/item or cancelling the receipt releases it without moving NAS files.
export async function reservedAcquisitionImageKeys(exceptId?: string, db: DB = prisma) {
    const rows = await db.acquisitionItem.findMany({
        where: { acquisition: { accquisitionStt: "DRAFT", ...(exceptId ? { id: { not: exceptId } } : {}) } },
        select: { description: true },
    });
    return new Set(rows.flatMap(row => (getAiMetaFromDescription(row.description)?.images ?? [])
        .map(image => image.key?.trim()).filter((key): key is string => !!key)));
}

export async function assertAcquisitionImageReservations(db: DB, acquisitionId: string) {
    // One transaction-scoped lock makes simultaneous saves deterministic, including edits.
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('acquisition-image-reservations', 0))`;
    const own = await db.acquisitionItem.findMany({where: {acquisitionId}, select: {description: true}});
    const keys = own.flatMap(row => (getAiMetaFromDescription(row.description)?.images ?? []).map(image => image.key?.trim()).filter((key): key is string => !!key));
    const reserved = await reservedAcquisitionImageKeys(acquisitionId, db);
    if (new Set(keys).size !== keys.length || keys.some(key => reserved.has(key))) {
        throw new Error("Ảnh đã được giữ trong một dòng hoặc phiếu nhập khác. Vui lòng chọn ảnh khác.");
    }
}
