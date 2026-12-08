-- VIP M&G providers: one rate grid and mark-up per airport.
CREATE TABLE "VipProviderRate" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "airportIata" TEXT NOT NULL,
    "baseRate" DOUBLE PRECISION NOT NULL,
    "paxIncluded" INTEGER NOT NULL,
    "luggageIncluded" INTEGER NOT NULL,
    "extraPaxRate" DOUBLE PRECISION NOT NULL,
    "extraLuggageRate" DOUBLE PRECISION NOT NULL,
    "markUpPercent" INTEGER NOT NULL,

    CONSTRAINT "VipProviderRate_pkey" PRIMARY KEY ("id")
);

-- A provider's single rate grid becomes one row per airport it served.
INSERT INTO "VipProviderRate" ("id", "providerId", "airportIata", "baseRate", "paxIncluded", "luggageIncluded", "extraPaxRate", "extraLuggageRate", "markUpPercent")
SELECT 'vr_' || md5(p."id" || a.iata), p."id", a.iata, p."baseRate", p."paxIncluded", p."luggageIncluded", p."extraPaxRate", p."extraLuggageRate", p."markUpPercent"
FROM "VipProvider" p, LATERAL unnest(p."airports") AS a(iata);

ALTER TABLE "VipProvider"
  DROP COLUMN "airports",
  DROP COLUMN "baseRate",
  DROP COLUMN "paxIncluded",
  DROP COLUMN "luggageIncluded",
  DROP COLUMN "extraPaxRate",
  DROP COLUMN "extraLuggageRate",
  DROP COLUMN "markUpPercent";

CREATE UNIQUE INDEX "VipProviderRate_providerId_airportIata_key" ON "VipProviderRate"("providerId", "airportIata");
CREATE INDEX "VipProviderRate_airportIata_idx" ON "VipProviderRate"("airportIata");

ALTER TABLE "VipProviderRate" ADD CONSTRAINT "VipProviderRate_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "VipProvider"("id") ON DELETE CASCADE ON UPDATE CASCADE;
