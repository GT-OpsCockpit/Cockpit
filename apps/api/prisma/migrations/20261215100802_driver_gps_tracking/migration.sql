-- CreateEnum
CREATE TYPE "PositionSource" AS ENUM ('APP', 'LINK');

-- AlterTable
ALTER TABLE "TripStep" ADD COLUMN     "lat" DOUBLE PRECISION,
ADD COLUMN     "lng" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "DriverPosition" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "locationOff" BOOLEAN NOT NULL DEFAULT false,
    "source" "PositionSource" NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DriverPosition_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DriverPosition_tripId_at_idx" ON "DriverPosition"("tripId", "at");

-- CreateIndex
CREATE INDEX "DriverPosition_at_idx" ON "DriverPosition"("at");

-- AddForeignKey
ALTER TABLE "DriverPosition" ADD CONSTRAINT "DriverPosition_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;
