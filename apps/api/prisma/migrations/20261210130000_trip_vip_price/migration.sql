-- AlterTable
ALTER TABLE "Trip" ADD COLUMN     "vipPriceEur" DECIMAL(65,30),
ADD COLUMN     "vipPriceIncVat" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "vipVatRate" DECIMAL(65,30);
