-- Expected end of the service (pickup + driving time + margin)
ALTER TABLE "Trip" ADD COLUMN     "estimatedEndAt" TIMESTAMP(3);
