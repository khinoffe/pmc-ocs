export default function Template({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="pmc-route-enter">{children}</div>;
}
