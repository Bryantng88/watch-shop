import { Prisma } from "@prisma/client";
import { prisma, type DB } from "@/server/db/client";
import {
  customerSellerInput,
  sellerPhone,
  type NewCustomerSeller,
  type SellerSnapshot,
  type CustomerSeller,
} from "../shared/customer-seller";

const select = {
  id: true,
  name: true,
  phone: true,
  address: true,
  ward: true,
  district: true,
  city: true,
} as const;
export async function resolveCustomerSeller(
  tx: DB,
  input: { customerId?: string; newCustomer?: NewCustomerSeller },
) {
  if (Boolean(input.customerId) === Boolean(input.newCustomer))
    throw Error("Chọn khách hàng có sẵn hoặc nhập người bán mới.");
  let customer;
  if (input.customerId) {
    customer = await tx.customer.findUnique({
      where: { id: input.customerId },
      select,
    });
    if (!customer) throw Error("Không tìm thấy khách hàng.");
    if (!customer.name.trim() || !customer.phone)
      throw Error(
        "Hồ sơ người bán cần có tên và số điện thoại. Cập nhật hồ sơ khách hàng trước khi mua lại.",
      );
    sellerPhone(customer.phone);
  } else {
    const clean = customerSellerInput.parse(input.newCustomer);
    const phone = sellerPhone(clean.phone);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`buyback-customer:${phone}`}, 0))`;
    const variants = [
      phone,
      ...(phone.startsWith("0") ? [`84${phone.slice(1)}`] : []),
    ];
    const duplicates = await tx.$queryRaw<{ id: string }[]>(
      Prisma.sql`SELECT id FROM "Customer" WHERE regexp_replace(COALESCE(phone,''), '[^0-9]', '', 'g') IN (${Prisma.join(variants)}) LIMIT 1`,
    );
    if (duplicates.length)
      throw Error(
        "Số điện thoại đã có hồ sơ. Hãy tìm và chọn khách hàng có sẵn.",
      );
    customer = await tx.customer.create({
      data: { name: clean.name, phone, address: clean.address || null },
      select,
    });
  }
  const snapshot: SellerSnapshot = {
    name: customer.name,
    phone: customer.phone,
    address:
      [customer.address, customer.ward, customer.district, customer.city]
        .filter(Boolean)
        .join(", ") || null,
  };
  return { customerId: customer.id, sellerSnapshot: snapshot };
}

export function searchCustomerSellers(q: string, db: DB = prisma) {
  const digits = q.replace(/\D/g, "");
  const variants = [
    ...new Set([
      digits,
      ...(digits.startsWith("84") && digits.length === 11
        ? [`0${digits.slice(2)}`]
        : []),
      ...(digits.startsWith("0") ? [`84${digits.slice(1)}`] : []),
    ]),
  ];
  return db.$queryRaw<CustomerSeller[]>(
    Prisma.sql`SELECT id,name,phone,NULLIF(concat_ws(', ',address,ward,district,city),'') AS address FROM "Customer" WHERE name ILIKE ${`%${q}%`} OR phone ILIKE ${`%${q}%`} ${
      digits.length >= 3
        ? Prisma.sql`OR (${Prisma.join(
            variants.map(
              (value) =>
                Prisma.sql`regexp_replace(COALESCE(phone,''),'[^0-9]','','g') LIKE ${`%${value}%`}`,
            ),
            " OR ",
          )})`
        : Prisma.empty
    } ORDER BY name,id LIMIT 15`,
  );
}
