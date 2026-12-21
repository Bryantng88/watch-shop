import { z } from "zod";

export const usernameInput = z.string().trim().toLowerCase().min(2).max(40).regex(/^[a-z0-9][a-z0-9._-]+$/, "Username chỉ gồm chữ không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới.");
export const optionalAccountEmail = z.string().trim().toLowerCase().max(254).refine(value => !value || z.email().safeParse(value).success, "Email không hợp lệ.").optional();

/** A contact/login address, not proof of ownership or a linked Google identity. */
export function isPlaceholderAccountEmail(value:string|null|undefined){return !value||/@(?:[^@]+\.)?(?:local|localhost|invalid|test)$/i.test(value.trim());}
export const accountEmailInput=z.string().trim().toLowerCase().max(254).pipe(z.email("Nhập email đang sử dụng, ví dụ email Google.")).refine(value=>!isPlaceholderAccountEmail(value),"Dùng email thật của người dùng, không dùng địa chỉ @system.local.");
