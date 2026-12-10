-- AlterTable
ALTER TABLE "Trip" ADD COLUMN     "vipEmailSentAt" TIMESTAMP(3),
ADD COLUMN     "vipConfirmedAt" TIMESTAMP(3),
ADD COLUMN     "vipMeetingPoint" TEXT,
ADD COLUMN     "vipContactPhone" TEXT;
