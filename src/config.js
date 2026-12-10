// Store settings: the nibbleinc organization on Polar (production).
// Product "Nibble Pro" a051d624-e75b-4b48-932a-ac55dde02d40, license key benefit
// d5d759a9-e048-4ff2-b2cc-65987a997a3a (prefix NIBBLE, 3 activations).
// Environment variables override them for testing (NIBBLE_POLAR_*).
module.exports = {
  // Polar organization ID (a UUID), from Polar: Settings, General.
  POLAR_ORG_ID: process.env.NIBBLE_POLAR_ORG || '3550d99a-1739-4c04-a2fa-11d273b04c91',
  // The product's checkout link, from Polar: Products, the product, Checkout links.
  CHECKOUT_URL: process.env.NIBBLE_POLAR_CHECKOUT || 'https://buy.polar.sh/polar_cl_f0L3llI4HmCIHHoVemiQFLmx1Yi8MLAKeqkjx0g1lgx',
  // api.polar.sh in production, sandbox-api.polar.sh while testing.
  POLAR_API: process.env.NIBBLE_POLAR_API || 'https://api.polar.sh',
  // How often a Pro computer re-checks its key when it is online.
  RECHECK_DAYS: 7,
};
