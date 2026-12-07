import { getPasswordChecks, getPasswordStrength } from "../utils/password";

/**
 * Horizontal password strength meter. Shows only the four approved labels:
 * Weak, Medium, Strong and Very Strong. The optional criteria row surfaces the
 * individual character-class rules without changing their wording elsewhere.
 */
export default function PasswordStrength({ password = "", id, showCriteria = false }) {
  const { score, label } = getPasswordStrength(password);
  const level = score || 0;
  const checks = showCriteria ? getPasswordChecks(password) : [];

  return (
    <>
      <div
        className={`password-strength level-${level}`}
        aria-live="polite"
        aria-atomic="true"
      >
        <div className="password-strength-track" aria-hidden="true">
          {[1, 2, 3, 4].map((step) => (
            <span
              key={step}
              className={step <= score ? "is-active" : ""}
            />
          ))}
        </div>
        <span className="password-strength-label" id={id}>
          {label}
        </span>
      </div>
      {showCriteria && (
        <ul className="password-criteria" aria-label="Password requirements">
          {checks.map((rule) => (
            <li
              key={rule.key}
              className={`password-criterion ${rule.ok ? "is-met" : ""}`}
              title={rule.label}
            >
              {rule.short}
              <span className="sr-only">{rule.ok ? " met" : " not met"}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
