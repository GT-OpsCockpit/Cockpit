-- An event becomes a record attached to a client (docs/feature-requests/client-events.md).
CREATE TABLE "ClientEvent" (
    "id" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "validatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ClientEvent_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "ClientEventPlace" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "countryCode" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ClientEventPlace_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ClientEvent_ref_key" ON "ClientEvent"("ref");
CREATE INDEX "ClientEvent_clientId_idx" ON "ClientEvent"("clientId");
CREATE INDEX "ClientEventPlace_eventId_idx" ON "ClientEventPlace"("eventId");
ALTER TABLE "ClientEvent" ADD CONSTRAINT "ClientEvent_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClientEventPlace" ADD CONSTRAINT "ClientEventPlace_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ClientEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Trip" ADD COLUMN "eventId" TEXT;
ALTER TABLE "Driver" ADD COLUMN "eventPlaceId" TEXT;
ALTER TABLE "FleetVehicle" ADD COLUMN "eventPlaceId" TEXT;
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ClientEvent"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Driver" ADD CONSTRAINT "Driver_eventPlaceId_fkey" FOREIGN KEY ("eventPlaceId") REFERENCES "ClientEventPlace"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "FleetVehicle" ADD CONSTRAINT "FleetVehicle_eventPlaceId_fkey" FOREIGN KEY ("eventPlaceId") REFERENCES "ClientEventPlace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Every former Events account becomes a Company with one event. Validated, so
-- that what could be invoiced yesterday still can. Its bookings keep their numbers.
INSERT INTO "ClientEvent" ("id", "ref", "clientId", "name", "validatedAt", "createdAt", "updatedAt")
SELECT 'evt_' || "id", "ref" || '-E001', "id", COALESCE("company", "ref"),
       CASE WHEN "eventEndDate" < CURRENT_DATE THEN CURRENT_TIMESTAMP END, "createdAt", CURRENT_TIMESTAMP
FROM "Client" WHERE "clientType" = 'EVENT';
INSERT INTO "ClientEventPlace" ("id", "eventId", "countryCode", "area", "startDate", "endDate")
SELECT 'evp_' || "id", 'evt_' || "id", COALESCE("eventCountry", 'FR'), COALESCE("eventArea", 'Local'),
       COALESCE("eventStartDate", "createdAt")::date, COALESCE("eventEndDate", "eventStartDate", "createdAt")::date
FROM "Client" WHERE "clientType" = 'EVENT';
INSERT INTO "RefCounter" ("scope", "lastValue")
SELECT 'event:' || "ref", 1 FROM "Client" WHERE "clientType" = 'EVENT';
UPDATE "Trip" t SET "eventId" = 'evt_' || c."id" FROM "Client" c WHERE t."clientId" = c."id" AND c."clientType" = 'EVENT';
UPDATE "Driver" SET "eventPlaceId" = 'evp_' || "eventClientId" WHERE "eventClientId" IN (SELECT "id" FROM "Client" WHERE "clientType" = 'EVENT');
UPDATE "FleetVehicle" SET "eventPlaceId" = 'evp_' || "eventClientId" WHERE "eventClientId" IN (SELECT "id" FROM "Client" WHERE "clientType" = 'EVENT');
UPDATE "Client" SET "clientType" = 'COMPANY' WHERE "clientType" = 'EVENT';

ALTER TABLE "Driver" DROP CONSTRAINT "Driver_eventClientId_fkey", DROP COLUMN "eventClientId";
ALTER TABLE "FleetVehicle" DROP CONSTRAINT "FleetVehicle_eventClientId_fkey", DROP COLUMN "eventClientId";
ALTER TABLE "Client" DROP COLUMN "eventCountry", DROP COLUMN "eventArea", DROP COLUMN "eventStartDate", DROP COLUMN "eventEndDate";

ALTER TYPE "ClientType" RENAME TO "ClientType_old";
CREATE TYPE "ClientType" AS ENUM ('INDIVIDUAL', 'COMPANY');
ALTER TABLE "Client" ALTER COLUMN "clientType" TYPE "ClientType" USING ("clientType"::text::"ClientType");
DROP TYPE "ClientType_old";
