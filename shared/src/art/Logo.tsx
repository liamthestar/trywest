import "./logo.css";

const Mark = ({ hop, name, size }: { hop?: boolean; name?: string; size?: number }) => (
  <svg className="logo" data-hop={hop || undefined} viewBox="0 0 64 64" role={name ? "img" : undefined} aria-label={name} aria-hidden={name ? undefined : true} style={{ fontSize: size }}>
    <path d="M57 12.8 45.2 50.4 32 21.5 18.8 50.4 12.1 29.2" fill="none" stroke="currentColor" strokeWidth="11.4" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="6.9" cy="12.8" r="6" fill="currentColor" />
  </svg>
);

/** The same w as trywest.app's icon. Pass bare for the mark alone, and hop while there is something to be happy about. */
export function Logo({ bare, hop, size }: { bare?: boolean; hop?: boolean; size?: number }) {
  if (bare) return <Mark hop={hop} name="West" size={size} />;
  return <span className="logo-name" role="img" aria-label="West" style={{ fontSize: size }}><Mark /><span aria-hidden="true">West</span></span>;
}
