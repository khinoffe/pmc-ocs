import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Photo, PublicShell } from "../../../components/public-shell";
import { DEPARTMENTS } from "../../../lib/departments";

type Props = { params: Promise<{ slug: string }> };
const find = (slug: string) => DEPARTMENTS.find((d) => d.slug === slug);

export const dynamicParams = false;
export function generateStaticParams() {
  return DEPARTMENTS.map(({ slug }) => ({ slug }));
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `${find((await params).slug)?.name ?? "Office"} | Officer Candidate School` };
}

export default async function DepartmentPage({ params }: Props) {
  const department = find((await params).slug);
  if (!department) notFound();
  return (
    <PublicShell>
      <section className="department-page"><Photo image={department.seal} eager /><div><div className="eyebrow"><span className="eyebrow-line" /> {department.code}</div><h1>{department.name}</h1><a href="/organization">← All offices</a></div></section>
    </PublicShell>
  );
}
