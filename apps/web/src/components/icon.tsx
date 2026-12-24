// One consistent line-icon set (Lucide), referenced by purpose.
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Award, Bell, BookOpen, Building2, Calendar, Check, Eye, EyeOff, FileText, GraduationCap, House, Megaphone, Menu, Package, Scale, ShieldCheck, Target, Users, X } from "lucide-react";

const ICONS = {
  arrow: ArrowRight, out: ArrowUpRight, left: ArrowLeft, down: ArrowDown,
  check: Check, shield: ShieldCheck, home: House, file: FileText,
  people: Users, book: BookOpen, megaphone: Megaphone, target: Target,
  calendar: Calendar, scale: Scale, cap: GraduationCap, box: Package,
  building: Building2, award: Award, bell: Bell, eye: Eye,
  eyeOff: EyeOff, menu: Menu, close: X,
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, className }: { name: IconName; className?: string }) {
  const Lucide = ICONS[name];
  return <Lucide className={className ? "icon " + className : "icon"} strokeWidth={1.7} aria-hidden="true" />;
}
