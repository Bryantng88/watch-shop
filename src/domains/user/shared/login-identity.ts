import { z } from "zod";

export const usernameInput = z.string().trim().toLowerCase().min(2).max(40).regex(/^[a-z0-9][a-z0-9._-]+$/, "Username chỉ gồm chữ không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới.");
export const optionalAccountEmail = z.string().trim().toLowerCase().max(254).refine(value => !value || z.email().safeParse(value).success, "Email không hợp lệ.").optional();
