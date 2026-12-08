-- The VIP M&G provider booked for a trip.
ALTER TABLE "Trip" ADD COLUMN "vipProviderId" TEXT;

ALTER TABLE "Trip" ADD CONSTRAINT "Trip_vipProviderId_fkey" FOREIGN KEY ("vipProviderId") REFERENCES "VipProvider"("id") ON DELETE SET NULL ON UPDATE CASCADE;
