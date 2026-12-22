import "./logo.css";

/** The logo is the w of the name. Pass bare for the mark alone. */
export function Logo({ bare, size }: { bare?: boolean; size?: number }) {
  if (bare) return <span className="logo" role="img" aria-label="West" style={{ fontSize: size }} />;
  return <span className="logo-name" role="img" aria-label="West" style={{ fontSize: size }}><i className="logo" />est</span>;
}
