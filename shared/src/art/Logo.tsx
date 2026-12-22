import "./logo.css";

/** The logo is the w of the name. Pass bare for the mark alone, and hop while there is something to be happy about. */
export function Logo({ bare, hop, size }: { bare?: boolean; hop?: boolean; size?: number }) {
  if (bare) return <span className="logo" data-hop={hop || undefined} role="img" aria-label="West" style={{ fontSize: size }} />;
  return <span className="logo-name" role="img" aria-label="West" style={{ fontSize: size }}><i className="logo" />est</span>;
}
