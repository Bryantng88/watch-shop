import type { DB } from "@/server/db/client";

export function customerDetailRepo(db: DB, id: string) {
  return db.customer.findUnique({where: {id}, select: {id: true, name: true, phone: true, email: true, address: true, ward: true, district: true, city: true, createdAt: true, updatedAt: true}});
}
