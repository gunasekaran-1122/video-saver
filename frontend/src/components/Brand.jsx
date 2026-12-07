import { Link } from "react-router-dom";

/**
 * Shared VideoSaver brand lockup (mark + wordmark). Keeping the logo in one
 * component avoids the slightly different copies that used to live on every
 * auth page, the landing page and the app shell.
 */
export default function Brand({
  to = "/",
  className = "",
  compact = false,
  showText = true,
  onClick,
}) {
  const content = (
    <>
      <span
        className={`brand-icon${compact ? " brand-icon-sm" : ""}`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 4v10m0 0l-3.5-3.5M12 14l3.5-3.5" />
          <rect
            x="4"
            y="17"
            width="16"
            height="3"
            rx="1.5"
            fill="currentColor"
            fillOpacity="0.3"
            stroke="none"
          />
        </svg>
      </span>
      {showText && <span className="brand-text">VideoSaver</span>}
    </>
  );

  const classes = `brand-lockup ${className}`.trim();

  if (!to) {
    return <span className={classes}>{content}</span>;
  }

  return (
    <Link to={to} className={classes} onClick={onClick}>
      {content}
    </Link>
  );
}
