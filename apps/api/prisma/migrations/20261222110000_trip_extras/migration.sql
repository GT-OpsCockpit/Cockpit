-- CreateTable
CREATE TABLE "TripExtra" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(65,30) NOT NULL,
    "unitPriceEur" DECIMAL(65,30) NOT NULL,
    "incVat" BOOLEAN NOT NULL DEFAULT false,
    "vatRate" DECIMAL(65,30) NOT NULL,

    CONSTRAINT "TripExtra_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripExtraPayout" (
    "id" TEXT NOT NULL,
    "extraId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(65,30) NOT NULL,
    "unitPriceEur" DECIMAL(65,30) NOT NULL,
    "incVat" BOOLEAN NOT NULL DEFAULT false,
    "vatRate" DECIMAL(65,30) NOT NULL,

    CONSTRAINT "TripExtraPayout_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TripExtra_tripId_idx" ON "TripExtra"("tripId");

-- CreateIndex
CREATE UNIQUE INDEX "TripExtraPayout_extraId_key" ON "TripExtraPayout"("extraId");

-- AddForeignKey
ALTER TABLE "TripExtra" ADD CONSTRAINT "TripExtra_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripExtraPayout" ADD CONSTRAINT "TripExtraPayout_extraId_fkey" FOREIGN KEY ("extraId") REFERENCES "TripExtra"("id") ON DELETE CASCADE ON UPDATE CASCADE;

