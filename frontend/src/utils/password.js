export const PASSWORD_RULES = [
  { key: "length", short: "8+ chars", label: "At least 8 characters", test: (value) => value.length >= 8 },
  { key: "lower", short: "lower", label: "One lowercase letter (a–z)", test: (value) => /[a-z]/.test(value) },
  { key: "upper", short: "upper", label: "One uppercase letter (A–Z)", test: (value) => /[A-Z]/.test(value) },
  { key: "number", short: "number", label: "One number (0–9)", test: (value) => /[0-9]/.test(value) },
  {
    key: "special",
    short: "special",
    label: "One special character (@, #, $, ! …)",
    test: (value) => /[^A-Za-z0-9]/.test(value),
  },
];

export function getPasswordChecks(value) {
  return PASSWORD_RULES.map((rule) => ({ ...rule, ok: rule.test(value || "") }));
}

export function isStrongPassword(value) {
  return PASSWORD_RULES.every((rule) => rule.test(value || ""));
}

/**
 * Four-step strength scale used by the UI. The labels shown to the user are
 * intentionally limited to Weak / Medium / Strong / Very Strong — the backend
 * still enforces every individual character-class rule via
 * `accounts.validators.StrongPasswordValidator`.
 */
export const PASSWORD_STRENGTH_LABELS = ["", "Weak", "Medium", "Strong", "Very Strong"];

export function getPasswordStrength(value) {
  const password = value || "";
  if (!password) {
    return { score: 0, label: "", met: 0, total: PASSWORD_RULES.length };
  }

  const checks = getPasswordChecks(password);
  const met = checks.filter((rule) => rule.ok).length;
  const meetsLength = password.length >= 8;

  let score;
  if (!meetsLength || met <= 2) score = 1;
  else if (met === 3) score = 2;
  else if (met === 4) score = 3;
  else score = 4;

  return {
    score,
    label: PASSWORD_STRENGTH_LABELS[score],
    met,
    total: PASSWORD_RULES.length,
  };
}

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((value || "").trim());
}
