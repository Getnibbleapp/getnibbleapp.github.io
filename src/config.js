// Store settings. Fill these in once the Polar product exists.
// Environment variables override them for testing (NIBBLE_POLAR_*).
module.exports = {
  // Polar organization ID (a UUID), from Polar: Settings, General.
  POLAR_ORG_ID: process.env.NIBBLE_POLAR_ORG || '',
  // The product's checkout link, from Polar: Products, the product, Checkout links.
  CHECKOUT_URL: process.env.NIBBLE_POLAR_CHECKOUT || '',
  // api.polar.sh in production, sandbox-api.polar.sh while testing.
  POLAR_API: process.env.NIBBLE_POLAR_API || 'https://api.polar.sh',
  // How often a Pro computer re-checks its key when it is online.
  RECHECK_DAYS: 7,
};
