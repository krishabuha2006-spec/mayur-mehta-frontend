/**
 * Shared Form Validation & Input Sanitization Utilities
 * Consistent Indian / studio standards across Archezy forms.
 */

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Extract normalized 10-digit phone number from stored values like "+91 98765 43210" or "09876543210".
 */
export function extractPhoneDigits10(raw = '') {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits.slice(0, 10);
}

/**
 * Sanitize typed/pasted phone input so only digits remain, stripping an accidental +91/0 prefix when >10 digits.
 */
export function sanitizePhoneInput(raw = '', maxDigits = 10) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.length > maxDigits) {
    if (digits.startsWith('91') && digits.length >= 12) {
      digits = digits.slice(2);
    } else if (digits.startsWith('0') && digits.length >= 11) {
      digits = digits.slice(1);
    }
  }
  return digits.slice(0, maxDigits);
}

/**
 * Normalize a valid 10-digit phone string to backend E.164 format (+91XXXXXXXXXX).
 */
export function formatPhoneE164India(raw = '') {
  const clean = extractPhoneDigits10(raw);
  if (clean.length === 10) return `+91${clean}`;
  const trimmed = String(raw || '').trim();
  return trimmed || undefined;
}

export function isValidPhone10(raw = '') {
  const digits = String(raw || '').replace(/\D/g, '');
  // Accept exact 10 digits or 12 digits with 91 prefix
  const normalized = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  return /^\d{10}$/.test(normalized);
}

export function validatePhone(raw, { required = false, label = 'Phone number' } = {}) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return required ? `${label} is required` : '';
  }
  if (!isValidPhone10(trimmed)) {
    return `${label} must be a valid 10-digit number`;
  }
  return '';
}

export function isValidEmail(email) {
  if (!email) return false;
  return EMAIL_REGEX.test(String(email).trim().toLowerCase());
}

export function validateEmail(raw, { required = false, label = 'Email address' } = {}) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return required ? `${label} is required` : '';
  }
  if (!isValidEmail(trimmed)) {
    return `Enter a valid ${label.toLowerCase()}`;
  }
  return '';
}

export function isValidGSTIN(gst = '') {
  return GSTIN_REGEX.test(String(gst || '').trim().toUpperCase());
}

export function validateGSTIN(raw, { required = false } = {}) {
  const clean = String(raw || '').trim().toUpperCase();
  if (!clean) {
    return required ? 'GSTIN is required' : '';
  }
  if (!isValidGSTIN(clean)) {
    return 'Enter a valid 15-character GSTIN (e.g. 24ABCDE1234F1Z5)';
  }
  return '';
}

export function validatePincode(raw, { required = false } = {}) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return required ? 'Pincode is required' : '';
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits !== trimmed || digits.length !== 6) {
    return 'Pincode must be exactly 6 digits';
  }
  return '';
}

export function isValidUrl(raw = '') {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return false;
  try {
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    return Boolean(parsed.hostname && parsed.hostname.includes('.'));
  } catch {
    return false;
  }
}

export function validateUrl(raw, { required = false, label = 'URL' } = {}) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return required ? `${label} is required` : '';
  }
  if (!isValidUrl(trimmed)) {
    return `Enter a valid ${label.toLowerCase()} (e.g. https://...)`;
  }
  return '';
}

export function normalizeUrl(raw = '') {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return undefined;
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function isValidPassword(password) {
  if (!password) return false;
  // Must be at least 8 characters and contain both letters and numbers (Module M1.2)
  return password.length >= 8 && /[a-zA-Z]/.test(password) && /\d/.test(password);
}

export function validatePasswordRequirements(password = '') {
  const hasMinLength = password.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasNumber = /\d/.test(password);
  return {
    hasMinLength,
    hasLetter,
    hasNumber,
    isValid: hasMinLength && hasLetter && hasNumber
  };
}
