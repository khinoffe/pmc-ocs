import { PortalGate } from "../../components/portal-gate";

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <PortalGate need="applicant" area="applicant">{children}</PortalGate>;
}
