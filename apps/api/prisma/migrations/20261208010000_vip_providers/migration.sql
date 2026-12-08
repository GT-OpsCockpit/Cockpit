-- Providers of VIP Meet & Greet service at commercial airports.
CREATE TABLE "VipProvider" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "airportIata" TEXT NOT NULL,
    "airportName" TEXT,
    "city" TEXT,
    "countryCode" TEXT,
    "contactName" TEXT,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "website" TEXT,
    "services" TEXT,
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VipProvider_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "VipProvider_airportIata_idx" ON "VipProvider"("airportIata");
