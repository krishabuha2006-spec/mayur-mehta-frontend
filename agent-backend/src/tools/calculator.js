/**
 * Safe Mathematical & GST Calculator — per Jarvis Master Guide Section 10
 * NEVER uses eval() or new Function(). Uses a strict recursive-descent parser.
 */
function normalizeNumberWords(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/,/g, '')
    // "2 lakh" / "1.5 lakh" -> digits
    .replace(/(\d+(?:\.\d+)?)\s*(?:lakh|lakhs|lac|lacs)\b/gi, (_, n) => String(Number(n) * 100000))
    // "5 hajaar" / "5 hazar" / "5 thousand" / "5k" -> digits (NOT "haajar" = present)
    .replace(/(\d+(?:\.\d+)?)\s*(?:hajaar|hazar|thousand)\b/gi, (_, n) => String(Number(n) * 1000))
    .replace(/(\d+(?:\.\d+)?)\s*k\b/gi, (_, n) => String(Number(n) * 1000));
}

function safeEvalArithmetic(expr) {
  const tokens = String(expr).match(/\d+(?:\.\d+)?|[+\-*/()]/g);
  if (!tokens || !tokens.length) return null;

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpression() {
    let val = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  }

  function parseTerm() {
    let val = parseFactor();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const rhs = parseFactor();
      if (op === '/') {
        if (rhs === 0) throw new Error('Division by zero');
        val /= rhs;
      } else {
        val *= rhs;
      }
    }
    return val;
  }

  function parseFactor() {
    const tok = peek();
    if (tok === '(') {
      consume();
      const val = parseExpression();
      if (consume() !== ')') throw new Error('Unmatched parenthesis');
      return val;
    }
    if (tok === '-') {
      consume();
      return -parseFactor();
    }
    if (tok === '+') {
      consume();
      return parseFactor();
    }
    if (/^\d+(?:\.\d+)?$/.test(tok || '')) {
      return Number(consume());
    }
    throw new Error('Invalid expression');
  }

  const result = parseExpression();
  if (pos !== tokens.length || !Number.isFinite(result)) return null;
  return Math.round(result * 100) / 100;
}

const fmtINR = (n) =>
  new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(Number(n || 0));

/**
 * Parses GST, percentage, discount, and arithmetic commands.
 * Returns structured result or null if the text is not a calculation.
 */
export function evaluateCalculation(rawText = '') {
  const text = normalizeNumberWords(rawText);

  // 1. "18 percent GST on 12500" / "18% gst of 12500" / "12500 + 18% gst"
  const gstAdd = text.match(/(\d+(?:\.\d+)?)\s*\+\s*(\d+(?:\.\d+)?)\s*%\s*(?:gst|tax)?/i);
  if (gstAdd) {
    const base = Number(gstAdd[1]);
    const rate = Number(gstAdd[2]);
    const tax = Math.round(((base * rate) / 100) * 100) / 100;
    const total = Math.round((base + tax) * 100) / 100;
    return {
      expression: `${fmtINR(base)} + ${rate}%`,
      result: total,
      formatted: `₹${fmtINR(total)}`,
      breakdown: [
        { label: 'Base', value: `₹${fmtINR(base)}` },
        { label: `Tax / +${rate}%`, value: `₹${fmtINR(tax)}` },
        { label: 'Total', value: `₹${fmtINR(total)}` }
      ],
      message: `${fmtINR(base)} + ${rate}% = ${fmtINR(total)}`
    };
  }

  // 2. "10000 - 15%" / discount
  const pctSub = text.match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*%\s*(?:discount|off)?/i);
  if (pctSub) {
    const base = Number(pctSub[1]);
    const rate = Number(pctSub[2]);
    const off = Math.round(((base * rate) / 100) * 100) / 100;
    const total = Math.round((base - off) * 100) / 100;
    return {
      expression: `${fmtINR(base)} - ${rate}%`,
      result: total,
      formatted: `₹${fmtINR(total)}`,
      breakdown: [
        { label: 'Base', value: `₹${fmtINR(base)}` },
        { label: `Discount (${rate}%)`, value: `-₹${fmtINR(off)}` },
        { label: 'Final', value: `₹${fmtINR(total)}` }
      ],
      message: `${fmtINR(base)} - ${rate}% = ${fmtINR(total)}`
    };
  }

  // 3. "18 percent GST on 12500" or "18% of 50000"
  const gstOn = text.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s*(?:gst|tax|discount)?\s*(?:on|of)\s*(\d+(?:\.\d+)?)/i);
  if (gstOn) {
    const rate = Number(gstOn[1]);
    const base = Number(gstOn[2]);
    const isGst = /\b(gst|tax)\b/i.test(text);
    const amount = Math.round(((base * rate) / 100) * 100) / 100;
    const total = isGst ? Math.round((base + amount) * 100) / 100 : amount;
    return {
      expression: `${rate}% ${isGst ? 'GST on' : 'of'} ${fmtINR(base)}`,
      result: total,
      formatted: `₹${fmtINR(total)}`,
      breakdown: isGst
        ? [
            { label: 'Base', value: `₹${fmtINR(base)}` },
            { label: `GST (${rate}%)`, value: `₹${fmtINR(amount)}` },
            { label: 'Total', value: `₹${fmtINR(total)}` }
          ]
        : [
            { label: 'Amount', value: `₹${fmtINR(base)}` },
            { label: 'Rate', value: `${rate}%` },
            { label: 'Result', value: `₹${fmtINR(amount)}` }
          ],
      message: isGst
        ? `${rate}% GST on ${fmtINR(base)} is ${fmtINR(amount)}. Total = ${fmtINR(total)}.`
        : `${rate}% of ${fmtINR(base)} = ${fmtINR(amount)}.`
    };
  }

  // 4. Plain arithmetic ("calculate 2500 * 4", "what is 1200 + 350", "4500 / 3")
  const stripped = text
    .replace(/^(?:calculate|calc|compute|what\s+is|sum\s+of|find)\s+/i, '')
    .replace(/[?=]+$/g, '')
    .trim();

  if (/^[\d\s+\-*/().]+$/.test(stripped) && /[+\-*/]/.test(stripped)) {
    try {
      const value = safeEvalArithmetic(stripped);
      if (value === null) return null;
      return {
        expression: stripped,
        result: value,
        formatted: fmtINR(value),
        breakdown: [
          { label: 'Expression', value: stripped },
          { label: 'Result', value: fmtINR(value) }
        ],
        message: `${stripped} = ${fmtINR(value)}`
      };
    } catch {
      return null;
    }
  }

  return null;
}
