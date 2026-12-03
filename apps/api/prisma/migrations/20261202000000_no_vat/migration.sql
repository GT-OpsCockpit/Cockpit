-- A price can be marked "No VAT": the amount stays as entered, no net/VAT is shown.
ALTER TABLE "Trip" ADD COLUMN "noVat" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "PassengerRoute" ADD COLUMN "noVat" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "PriceListEntry" ADD COLUMN "noVat" BOOLEAN NOT NULL DEFAULT false;
