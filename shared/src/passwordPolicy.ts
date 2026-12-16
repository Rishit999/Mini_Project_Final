/**
 * Shared password policy & local strength evaluation (Section 4).
 * Never truncates inputs (e.g., supports passphrases & full Unicode up to MAX_PASSWORD_LENGTH).
 */

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 256;

export const PASSWORD_POLICY_RULES: readonly string[] = [
  `At least ${MIN_PASSWORD_LENGTH} characters (passphrases welcome, up to ${MAX_PASSWORD_LENGTH} characters)`,
  'At least 3 of: uppercase letter, lowercase letter, number, symbol — OR 12+ character passphrase with at least 2 types',
  'Cannot reuse your current password when changing or resetting',
];

export interface PasswordValidationResult {
  valid: boolean;
  errors: string[];
  classesMet: number;
  length: number;
}

export interface PasswordStrengthResult {
  label: 'Weak' | 'Fair' | 'Strong';
  score: 1 | 2 | 3;
  suggestions: string[];
  validation: PasswordValidationResult;
}

function inspectPasswordClasses(password: string) {
  const hasLower = /[a-z\p{Ll}]/u.test(password);
  const hasUpper = /[A-Z\p{Lu}]/u.test(password);
  const hasDigit = /[0-9\p{Nd}]/u.test(password);
  const hasSymbol = /[^A-Za-z0-9\p{L}\p{N}]/u.test(password);
  const classesMet = [hasLower, hasUpper, hasDigit, hasSymbol].filter(Boolean).length;
  return { hasLower, hasUpper, hasDigit, hasSymbol, classesMet };
}

export function validateNewPassword(password: string): PasswordValidationResult {
  const raw = typeof password === 'string' ? password : String(password ?? '');
  const errors: string[] = [];
  const length = Array.from(raw).length;
  const { classesMet } = inspectPasswordClasses(raw);

  if (length < MIN_PASSWORD_LENGTH) {
    errors.push(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  if (length > MAX_PASSWORD_LENGTH) {
    errors.push(`Password cannot exceed ${MAX_PASSWORD_LENGTH} characters.`);
  }
  if (/[\x00-\x1F\x7F]/.test(raw)) {
    errors.push('Password cannot contain control characters.');
  }

  const meetsPassphrase = length >= 12 && classesMet >= 2;
  const meetsComplexity = classesMet >= 3;
  if (!meetsComplexity && !meetsPassphrase) {
    errors.push(
      'Include at least 3 character types (uppercase, lowercase, number, symbol) or use a 12+ character passphrase with 2 types.'
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    classesMet,
    length,
  };
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const raw = typeof password === 'string' ? password : '';
  const validation = validateNewPassword(raw);
  const { hasLower, hasUpper, hasDigit, hasSymbol, classesMet } = inspectPasswordClasses(raw);
  const suggestions: string[] = [];

  if (validation.length < MIN_PASSWORD_LENGTH) {
    suggestions.push(`Use at least ${MIN_PASSWORD_LENGTH} characters`);
  } else if (validation.length < 12) {
    suggestions.push('Use 12+ characters for stronger protection');
  }
  if (!hasUpper) suggestions.push('Add an uppercase letter');
  if (!hasLower) suggestions.push('Add a lowercase letter');
  if (!hasDigit) suggestions.push('Add a number');
  if (!hasSymbol && validation.length < 14) suggestions.push('Add a symbol or extend your passphrase');

  if (!validation.valid) {
    return {
      label: 'Weak',
      score: 1,
      suggestions,
      validation,
    };
  }

  const isStrong =
    (validation.length >= 12 && classesMet >= 3) ||
    (validation.length >= 16 && classesMet >= 2) ||
    (validation.length >= 10 && classesMet === 4);

  if (isStrong) {
    return {
      label: 'Strong',
      score: 3,
      suggestions: [],
      validation,
    };
  }

  return {
    label: 'Fair',
    score: 2,
    suggestions,
    validation,
  };
}
