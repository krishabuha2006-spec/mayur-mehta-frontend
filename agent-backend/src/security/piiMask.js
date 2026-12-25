/**
 * PII Masking Utility — per Jarvis Master Guide Section 12
 * Masks phone numbers, emails, Aadhaar, and PAN before sending text to any AI model or log.
 */
export function maskPII(rawText = '') {
  return String(rawText || '')
    // Email addresses
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[EMAIL]')
    // PAN card (India: 5 letters, 4 digits, 1 letter)
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/gi, '[PAN]')
    // Aadhaar (12 digits with optional spaces/dashes)
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[AADHAAR]')
    // Phone numbers (10-digit Indian mobile, optional +91 prefix)
    .replace(/(?:\+91[\s-]?)?\b[6-9]\d{9}\b/g, '[PHONE]');
}
