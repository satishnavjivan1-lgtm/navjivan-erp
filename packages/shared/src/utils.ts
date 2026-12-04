/**
 * Formats an integer amount in paise (e.g. 295000) into an INR display string ("₹2,950.00" or "₹2,950").
 */
export function formatINR(amountPaise: number, showDecimals = true): string {
  const rupees = amountPaise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(rupees);
}

/**
 * Generates a random 6-digit numeric pass code for pre-approved gate entry.
 */
export function generateGatePin(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}
