// Imported before the app module by the specs that need signed partner links:
// the config reads PARTNER_LINK_SECRET when the app module loads, and
// .env.test leaves it unset for every other spec.
export const PARTNER_LINK_TEST_SECRET = 'test-partner-link-secret-0123456789';
process.env.PARTNER_LINK_SECRET = PARTNER_LINK_TEST_SECRET;
