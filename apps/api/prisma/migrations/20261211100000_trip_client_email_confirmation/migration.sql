-- WhatsApp tracking becomes opt-in on new bookings (existing rows keep their value)
ALTER TABLE "Trip" ALTER COLUMN "tracking" SET DEFAULT false;

-- Client confirmation email + secure tracking link
ALTER TABLE "Trip" ADD COLUMN     "emailConfirmation" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "clientTrackToken" TEXT,
ADD COLUMN     "clientConfirmationSentAt" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "Trip_clientTrackToken_key" ON "Trip"("clientTrackToken");
