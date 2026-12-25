/**
 * Asia/Kolkata Date Parser for Level 1 Free Voice Agent
 * Handles today/aaje, tomorrow/kale, weekdays, and "5 tarikh".
 */

export function getTodayKolkataYmd() {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function parseRelativeDate(rawText = '') {
  const lower = String(rawText || '').toLowerCase();
  const base = new Date(`${getTodayKolkataYmd()}T12:00:00+05:30`);

  if (/\b(today|aaje|aaj)\b/.test(lower) || lower.includes('આજે')) {
    return { ymd: getTodayKolkataYmd(), label: 'Today', isPast: false };
  }

  if (/\b(tomorrow|kale)\b/.test(lower) || lower.includes('કાલે')) {
    base.setDate(base.getDate() + 1);
    return { ymd: base.toISOString().slice(0, 10), label: 'Tomorrow', isPast: false };
  }

  if (/\b(yesterday|gai kale)\b/.test(lower) || lower.includes('ગઈકાલે')) {
    base.setDate(base.getDate() - 1);
    return { ymd: base.toISOString().slice(0, 10), label: 'Yesterday', isPast: true };
  }

  // "5 tarikh" / "12th"
  const tarikhMatch = lower.match(/\b(\d{1,2})\s*(?:tarikh|date)\b/);
  if (tarikhMatch) {
    const day = Number(tarikhMatch[1]);
    if (day >= 1 && day <= 31) {
      const candidate = new Date(base);
      candidate.setDate(day);
      if (candidate < base) {
        candidate.setMonth(candidate.getMonth() + 1);
      }
      return { ymd: candidate.toISOString().slice(0, 10), label: `${day}th`, isPast: false };
    }
  }

  const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  for (let i = 0; i < weekdays.length; i += 1) {
    if (new RegExp(`\\b${weekdays[i]}\\b`).test(lower)) {
      const diff = (i - base.getDay() + 7) % 7 || 7;
      base.setDate(base.getDate() + diff);
      return {
        ymd: base.toISOString().slice(0, 10),
        label: weekdays[i][0].toUpperCase() + weekdays[i].slice(1),
        isPast: false
      };
    }
  }

  return null;
}
