import { PrismaService } from '../../src/prisma/prisma.service';
import type { TripStepKind } from '../../generated/prisma/enums';

/**
 * A signed-in driver's `Authorization` header, without going through the
 * emailed code (that is driver-app.e2e-spec.ts's subject).
 */
export async function driverBearer(
  prisma: PrismaService,
  driverRef: string,
): Promise<string> {
  const driver = await prisma.driver.findUniqueOrThrow({
    where: { ref: driverRef },
  });
  const session = await prisma.driverSession.create({
    data: {
      id: `test-${Math.random().toString(36).slice(2)}`,
      driverId: driver.id,
      expiresAt: new Date(Date.now() + 3_600_000),
    },
  });
  return `Bearer ${session.id}`;
}

/** Puts a step on a trip, for specs that need it reached rather than how. */
export async function recordStep(
  prisma: PrismaService,
  tripRef: string,
  step: TripStepKind,
): Promise<void> {
  await prisma.tripStep.create({
    data: { trip: { connect: { ref: tripRef } }, step },
  });
}
