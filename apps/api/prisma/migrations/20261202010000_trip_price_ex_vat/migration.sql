-- Retail prices are now entered excluding VAT. Existing bookings stay VAT-included (false).
ALTER TABLE "Trip" ADD COLUMN "priceExVat" BOOLEAN NOT NULL DEFAULT false;
