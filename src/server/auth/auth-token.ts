import { createHmac, timingSafeEqual } from "node:crypto";

const TOKEN_TTL_SECONDS = 60 * 60 * 12;
export const AUTH_REMEMBER_MAX_AGE = 60 * 60 * 24 * 30;

export function authSessionMaxAge(rememberDevice = false) {
    return rememberDevice === true ? AUTH_REMEMBER_MAX_AGE : TOKEN_TTL_SECONDS;
}

function getSecret() {
    const secret = process.env.AUTH_SECRET;
    if (process.env.NODE_ENV !== "production" && !secret) {
        return "watch-shop-local-development-secret";
    }
    if (!secret || secret.length < 32) return null;
    return secret;
}

function sign(value: string, secret: string) {
    return createHmac("sha256", secret).update(value).digest("base64url");
}

function createScopedToken(userId: string, now: number, rememberDevice: boolean, purpose: string) {
    const secret = getSecret();
    if (!secret) {
        throw new Error("AUTH_SECRET must contain at least 32 characters");
    }

    const expiresAt = Math.floor(now / 1000) + authSessionMaxAge(rememberDevice);
    const payload = `${userId}.${expiresAt}`;
    return `${payload}.${sign(purpose + payload, secret)}`;
}

function verifyScopedToken(token: string | undefined, now: number, purpose: string) {
    const secret = getSecret();
    if (!secret || !token) return null;

    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const [userId, expiresAtText, signature] = parts;
    const expiresAt = Number(expiresAtText);
    if (!userId || !Number.isSafeInteger(expiresAt)) return null;
    if (expiresAt <= Math.floor(now / 1000)) return null;

    const expected = sign(`${purpose}${userId}.${expiresAtText}`, secret);
    const actualBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expected);
    if (actualBuffer.length !== expectedBuffer.length) return null;
    if (!timingSafeEqual(actualBuffer, expectedBuffer)) return null;

    return { userId, expiresAt };
}

export const AUTH_TOKEN_MAX_AGE = TOKEN_TTL_SECONDS;


// Staff tokens keep their original signature and remain backward compatible.
export function createAuthToken(userId: string, now = Date.now(), rememberDevice = false) {
    return createScopedToken(userId, now, rememberDevice, "");
}
export function verifyAuthToken(token: string | undefined, now = Date.now()) {
    return verifyScopedToken(token, now, "");
}
export function createVendorAuthToken(userId: string, now = Date.now(), rememberDevice = false) {
    return createScopedToken(userId, now, rememberDevice, "vendor-technical:");
}
export function verifyVendorAuthToken(token: string | undefined, now = Date.now()) {
    return verifyScopedToken(token, now, "vendor-technical:");
}
