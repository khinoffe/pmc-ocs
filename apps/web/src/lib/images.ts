// Intrinsic sizes keep proportions correct and prevent layout shift.
const image = (file: string, width: number, height: number, alt: string) => ({ src: `/images/${file}`, width, height, alt });

export const IMAGES = {
  pmcEmblem: image("pmc-ocs-philippine-marine-corps-emblem.png", 1200, 874, "Philippine Marine Corps emblem"),
  ocsCrest: image("pmc-ocs-official-ocs-crest.webp", 1536, 1536, "Officer Candidate School crest"),
  buildingWide: image("pmc-ocs-academy-building-wide.png", 1920, 851, "Wide view of the academy building and grounds"),
  interiorHall: image("pmc-ocs-academy-interior-hall.png", 1891, 697, "Academy interior hall"),
  paradeGround: image("pmc-ocs-academy-parade-ground.png", 1914, 944, "Academy parade ground and ceremonial area"),
  headquarters: image("pmc-ocs-headquarters-exterior.png", 1913, 945, "Headquarters exterior"),
  campusEntrance: image("pmc-ocs-main-campus-entrance.png", 1920, 853, "Academy main campus entrance"),
  mainGate: image("pmc-ocs-main-gate-with-vehicle.png", 1917, 846, "Academy main gate with a Marines vehicle"),
  disciplineSeal: image("pmc-ocs-discipline-personnel-accountability-seal.webp", 1024, 1024, "Office of Discipline and Personnel Accountability seal"),
  trainingSeal: image("pmc-ocs-training-academic-affairs-seal.webp", 600, 600, "Office of Training and Academic Affairs seal"),
  personnelSeal: image("pmc-ocs-personnel-administrative-affairs-seal.webp", 600, 600, "Office of Personnel and Administrative Affairs seal"),
} as const;
