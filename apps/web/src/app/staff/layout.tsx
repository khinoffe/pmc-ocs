import { PortalGate } from "../../components/portal-gate";

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <PortalGate need="staff">{children}</PortalGate>;
}
