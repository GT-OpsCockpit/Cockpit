import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

// The client tracking link is only ever handed out by email, and the e2e API
// runs without SMTP: the token it stored is read straight from the test
// database (apps/api/.env.test, the one the e2e API itself uses), with the
// API's own `pg` driver.
const apiRequire = createRequire(new URL('../../api/package.json', import.meta.url))
interface PgClient {
  connect(): Promise<void>
  query<Row>(sql: string, params: unknown[]): Promise<{ rows: Row[] }>
  end(): Promise<void>
}
const { Client } = apiRequire('pg') as { Client: new (config: { connectionString: string }) => PgClient }

function testDatabaseUrl(): string {
  const env = readFileSync(new URL('../../api/.env.test', import.meta.url), 'utf8')
  const url = /^DATABASE_URL=(.+)$/m.exec(env)?.[1]?.trim()
  if (!url) throw new Error('DATABASE_URL missing from apps/api/.env.test')
  return url
}

/** The secret token of a booking's client tracking link (/track/<token>). */
export async function clientTrackToken(ref: string): Promise<string> {
  const db = new Client({ connectionString: testDatabaseUrl() })
  await db.connect()
  try {
    const { rows } = await db.query<{ clientTrackToken: string | null }>(
      'SELECT "clientTrackToken" FROM "Trip" WHERE ref = $1',
      [ref],
    )
    const token = rows[0]?.clientTrackToken
    if (!token) throw new Error(`No client tracking token on ${ref}`)
    return token
  } finally {
    await db.end()
  }
}

/** Marks a booking's VIP Meet & Greet request as sent, which the e2e API cannot do without SMTP. */
export async function markVipRequestSent(ref: string): Promise<void> {
  const db = new Client({ connectionString: testDatabaseUrl() })
  await db.connect()
  try {
    await db.query('UPDATE "Trip" SET "vipEmailSentAt" = now() WHERE ref = $1', [ref])
  } finally {
    await db.end()
  }
}
