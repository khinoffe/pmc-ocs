import { IMAGES } from "./images";

// Office names and positions as provided by OCS. Duties are left to approved organization policy.
export const DEPARTMENTS = [
  { slug: "training-academic-affairs", code: "OTAA", name: "Office of Training and Academic Affairs", seal: IMAGES.trainingSeal,
    offices: ["Office of the Dean of Training and Academic Affairs", "Office of the Associate Dean of Training and Academic Affairs", "Office of the Chief of Staff for Training and Academic Affairs"],
    positions: ["Head Instructor", "Senior Instructor", "Junior Instructor"] },
  { slug: "personnel-administrative-affairs", code: "OPAA", name: "Office of Personnel and Administrative Affairs", seal: IMAGES.personnelSeal,
    offices: ["Office of the Director for Personnel and Administrative Affairs", "Office of the Deputy Director for Personnel and Administrative Affairs", "Office of the Chief of Staff for Personnel and Administrative Affairs"],
    positions: ["Head Administrative Officer", "Senior Administrative Officer", "Junior Administrative Officer"] },
  { slug: "discipline-personnel-accountability", code: "ODPA", name: "Office of Discipline and Personnel Accountability", seal: IMAGES.disciplineSeal,
    offices: ["Office of the Guidance Counselor", "Office of the Deputy Guidance Counselor", "Office of the Chief of Staff for Discipline and Personnel Accountability"],
    positions: ["Head Disciplinarian Officer", "Senior Disciplinarian Officer", "Junior Disciplinarian Officer"] },
] as const;

export const SCHOOL_COMMAND = [
  "Office of the School Commandant",
  "Office of the Deputy School Commandant",
  "Office of the School Chief of Staff",
  "Office of the Commandant of Cadets",
] as const;

export const FACULTY_POSITIONS = ["Head Faculty", "Senior Faculty", "Junior Faculty"] as const;
