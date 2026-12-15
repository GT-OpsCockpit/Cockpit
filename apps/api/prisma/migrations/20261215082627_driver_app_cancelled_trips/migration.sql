-- Cancelled trips kept as cards for the driver app and the partner chauffeur link
-- (docs/feature-requests/driver-app-sign-in.md)

-- CreateTable
CREATE TABLE "CancelledTripCard" (
    "id" TEXT NOT NULL,
    "driverId" TEXT,
    "partnerKey" TEXT,
    "ref" TEXT NOT NULL,
    "pickupAt" TIMESTAMP(3) NOT NULL,
    "timezone" TEXT,
    "pickupLocation" TEXT NOT NULL,
    "dropoffLocation" TEXT,
    "passengerName" TEXT NOT NULL,
    "paxCount" INTEGER,
    "vehicleTypeName" TEXT,
    "clientName" TEXT NOT NULL,
    "clientRef" TEXT NOT NULL,
    "cancelledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CancelledTripCard_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CancelledTripCard_driverId_pickupAt_idx" ON "CancelledTripCard"("driverId", "pickupAt");

-- CreateIndex
CREATE INDEX "CancelledTripCard_ref_idx" ON "CancelledTripCard"("ref");

-- AddForeignKey
ALTER TABLE "CancelledTripCard" ADD CONSTRAINT "CancelledTripCard_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE CASCADE ON UPDATE CASCADE;
