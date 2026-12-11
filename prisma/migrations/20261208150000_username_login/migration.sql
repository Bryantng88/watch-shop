ALTER TABLE "User" ALTER COLUMN "email" DROP NOT NULL;
ALTER TABLE "User" ADD COLUMN "username" TEXT;
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");
ALTER TABLE "User" ADD CONSTRAINT "User_username_format_check" CHECK ("username" IS NULL OR ("username" = lower("username") AND length("username") BETWEEN 2 AND 40 AND "username" ~ '^[a-z0-9][a-z0-9._-]+$'));
-- Existing emails and passwords remain unchanged. Staff may assign usernames later.
