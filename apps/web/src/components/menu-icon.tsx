export function MenuIcon({ open, className }: { open: boolean; className?: string }) {
  return (
    <span
      className={`menu-icon${open ? " is-open" : ""}${className ? ` ${className}` : ""}`}
      aria-hidden="true"
    >
      <span className="menu-icon-bar" />
      <span className="menu-icon-bar" />
      <span className="menu-icon-bar" />
    </span>
  );
}
