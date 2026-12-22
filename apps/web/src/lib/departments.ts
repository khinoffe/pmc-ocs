import { IMAGES } from "./images";

// Names come from the seals. Duties are left to approved organization policy.
export const DEPARTMENTS = [
  { slug: "training-academic-affairs", code: "OTAA", name: "Office of Training and Academic Affairs", seal: IMAGES.trainingSeal },
  { slug: "personnel-administrative-affairs", code: "OPAA", name: "Office of Personnel and Administrative Affairs", seal: IMAGES.personnelSeal },
  { slug: "discipline-personnel-accountability", code: "ODPA", name: "Office of Discipline and Personnel Accountability", seal: IMAGES.disciplineSeal },
] as const;
