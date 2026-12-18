import { z } from "zod";

export const orderPriceChangeInput = z
  .object({
    updatedAt: z.string().datetime(),
    items: z
      .array(
        z
          .object({
            id: z.string().min(1).max(100),
            price: z.number().int().positive().max(9999999999),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict()
  .refine(
    (value) =>
      new Set(value.items.map((item) => item.id)).size === value.items.length,
    "Dòng sản phẩm bị trùng.",
  );

export function canChangeOrderPrices(status: string) {
  return [
    "DRAFT",
    "RESERVED",
    "POSTED",
    "PAID",
    "PROCESSING",
    "SHIPPED",
  ].includes(status);
}
