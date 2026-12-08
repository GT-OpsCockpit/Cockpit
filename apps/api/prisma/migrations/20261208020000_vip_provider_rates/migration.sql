-- VIP M&G providers: several airports and the rates, every field required.
-- Existing rows get neutral values (empty / 0) that the form asks to complete.
DROP INDEX "VipProvider_airportIata_idx";

ALTER TABLE "VipProvider"
  ADD COLUMN "airports" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "baseRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "paxIncluded" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "luggageIncluded" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "extraPaxRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "extraLuggageRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "markUpPercent" INTEGER NOT NULL DEFAULT 5;

UPDATE "VipProvider" SET "airports" = ARRAY["airportIata"];
UPDATE "VipProvider" SET "phone" = '' WHERE "phone" IS NULL;
UPDATE "VipProvider" SET "countryCode" = '' WHERE "countryCode" IS NULL;

ALTER TABLE "VipProvider"
  ALTER COLUMN "phone" SET NOT NULL,
  ALTER COLUMN "countryCode" SET NOT NULL,
  ALTER COLUMN "airports" DROP DEFAULT,
  ALTER COLUMN "baseRate" DROP DEFAULT,
  ALTER COLUMN "paxIncluded" DROP DEFAULT,
  ALTER COLUMN "luggageIncluded" DROP DEFAULT,
  ALTER COLUMN "extraPaxRate" DROP DEFAULT,
  ALTER COLUMN "extraLuggageRate" DROP DEFAULT,
  ALTER COLUMN "markUpPercent" DROP DEFAULT,
  DROP COLUMN "airportIata",
  DROP COLUMN "airportName",
  DROP COLUMN "city",
  DROP COLUMN "contactName",
  DROP COLUMN "website",
  DROP COLUMN "services",
  DROP COLUMN "notes",
  DROP COLUMN "active";

CREATE INDEX "VipProvider_countryCode_idx" ON "VipProvider"("countryCode");
