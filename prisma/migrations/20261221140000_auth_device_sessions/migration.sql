CREATE TYPE "AuthDeviceScope" AS ENUM ('STAFF', 'VENDOR');
CREATE TABLE "AuthDeviceSession" (
 "id" TEXT NOT NULL,
 "userId" TEXT NOT NULL,
 "scope" "AuthDeviceScope" NOT NULL,
 "secretHash" TEXT NOT NULL,
 "credentialStamp" TEXT NOT NULL,
 "label" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "lastUsedAt" TIMESTAMP(3) NOT NULL,
 "expiresAt" TIMESTAMP(3) NOT NULL,
 "revokedAt" TIMESTAMP(3),
 CONSTRAINT "AuthDeviceSession_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "AuthDeviceSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "AuthDeviceSession_userId_scope_revokedAt_idx" ON "AuthDeviceSession"("userId", "scope", "revokedAt");
CREATE INDEX "AuthDeviceSession_expiresAt_idx" ON "AuthDeviceSession"("expiresAt");
