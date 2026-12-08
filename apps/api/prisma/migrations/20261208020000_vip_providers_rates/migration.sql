-- The VIP M&G directory is reshaped: a provider now has a country, a mark-up and
-- one rate per airport. The table was created earlier today and holds no real data.
DROP TABLE "VipProvider";

CREATE TABLE "VipProvider" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "countryCode" TEXT NOT NULL,
    "markUpPercent" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VipProvider_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "VipProviderRate" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "airportIata" TEXT NOT NULL,
    "rateEur" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "VipProviderRate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "VipProviderRate_providerId_airportIata_key" ON "VipProviderRate"("providerId", "airportIata");
CREATE INDEX "VipProviderRate_airportIata_idx" ON "VipProviderRate"("airportIata");

ALTER TABLE "VipProviderRate" ADD CONSTRAINT "VipProviderRate_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "VipProvider"("id") ON DELETE CASCADE ON UPDATE CASCADE;
