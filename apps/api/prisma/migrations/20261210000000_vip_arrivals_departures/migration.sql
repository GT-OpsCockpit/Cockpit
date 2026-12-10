-- VIP M&G rates: an arrivals grid and a departures grid per airport, and whether prices include VAT.
ALTER TABLE "VipProvider" ADD COLUMN "pricesIncludeVat" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "VipProviderRate"
  ADD COLUMN "sameForDepartures" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "departureBaseRate" DOUBLE PRECISION,
  ADD COLUMN "departurePaxIncluded" INTEGER,
  ADD COLUMN "departureLuggageIncluded" INTEGER,
  ADD COLUMN "departureExtraPaxRate" DOUBLE PRECISION,
  ADD COLUMN "departureExtraLuggageRate" DOUBLE PRECISION,
  ADD COLUMN "departureMarkUpPercent" INTEGER;
