// Password rule for admin-portal forms. The server enforces it; this copy of
// the backend's utils/passwordPolicy.js just shows the problem before saving.
// Keep the two in step.

export const MIN_PASSWORD_LENGTH = 10;
export const PASSWORD_PLACEHOLDER = `Minimum ${MIN_PASSWORD_LENGTH} characters`;
export const PASSWORD_HINT = `At least ${MIN_PASSWORD_LENGTH} characters with an uppercase letter, a lowercase letter, a number and a symbol. No spaces, common words, email name or employee number.`;

const COMMON_PATTERNS = ['password', 'passw0rd', 'qwerty', 'admin123', '12345678'];

export function passwordProblem(password, { email, employeeNumber } = {}) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (new TextEncoder().encode(password).length > 72) return 'Password must be no longer than 72 bytes.';
  if (/\s/.test(password)) return 'Password cannot contain spaces.';
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return 'Include an uppercase letter, a lowercase letter, a number and a symbol.';
  }
  if (/^\$2[aby]\$/.test(password)) return 'Password cannot start with "$2a$", "$2b$" or "$2y$".';

  const lower = password.toLowerCase();
  if (COMMON_PATTERNS.some((pattern) => lower.includes(pattern))) {
    return 'Too easy to guess: avoid common words and number sequences.';
  }
  const personal = [String(email || '').split('@')[0], String(employeeNumber || '')]
    .map((value) => value.trim().toLowerCase())
    .filter((value) => value.length >= 4);
  if (personal.some((value) => lower.includes(value))) {
    return 'Password cannot contain the email name or employee number.';
  }
  return null;
}

// Uses the browser's cryptographic random source and always satisfies the rule above.
export function generatePassword(length = 14) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
  let out;
  do {
    const picks = crypto.getRandomValues(new Uint32Array(length));
    out = Array.from(picks, (n) => chars[n % chars.length]).join('');
  } while (passwordProblem(out));
  return out;
}
