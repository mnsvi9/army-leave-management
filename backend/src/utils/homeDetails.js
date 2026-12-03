const { execute } = require('../database/db');

// Father's name and home address parts, as printed on the leave certificate.
const HOME_FIELDS = ['father_name', 'addr_village', 'addr_po', 'addr_tehsil', 'addr_district', 'addr_state', 'addr_pin'];

const clean = (v) => (v === undefined || v === null ? '' : String(v).trim());

// Returns an error message, or null when the submitted details are acceptable.
function validateHomeDetails(body = {}) {
  const pin = clean(body.addr_pin);
  if (pin && !/^\d{6}$/.test(pin)) {
    return 'PIN code must be exactly 6 digits.';
  }
  for (const f of HOME_FIELDS) {
    if (clean(body[f]).length > 150) return 'Home address fields must be 150 characters or fewer.';
  }
  return null;
}

// "Vill. X, PO Y, Teh. Z, Distt. D, State - 123456" for places that show one line.
function composeAddress(d) {
  const parts = [
    d.addr_village && `Vill. ${d.addr_village}`,
    d.addr_po && `PO ${d.addr_po}`,
    d.addr_tehsil && `Teh. ${d.addr_tehsil}`,
    d.addr_district && `Distt. ${d.addr_district}`,
    d.addr_state,
  ].filter(Boolean);
  const line = parts.join(', ');
  return [line, d.addr_pin].filter(Boolean).join(' - ') || null;
}

// Saves the details when the request carries any of them; leaves the row alone otherwise.
async function saveHomeDetails(conn, userId, body = {}) {
  if (!HOME_FIELDS.some((f) => f in body)) return;
  const d = Object.fromEntries(HOME_FIELDS.map((f) => [f, clean(body[f])]));
  await execute(
    `UPDATE personnel
     SET father_name = ?, addr_village = ?, addr_po = ?, addr_tehsil = ?, addr_district = ?, addr_state = ?, addr_pin = ?,
         permanent_address = ?
     WHERE user_id = ?`,
    [...HOME_FIELDS.map((f) => d[f] || null), composeAddress(d), userId],
    conn
  );
}

module.exports = { HOME_FIELDS, validateHomeDetails, composeAddress, saveHomeDetails };
