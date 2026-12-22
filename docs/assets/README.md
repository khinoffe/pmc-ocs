# PMC OCS Image Assets

All images are provided under `public/images/` and can be referenced in the website using paths beginning with `/images/`.

## Asset list and recommended use

| Filename | Description | Suggested placement |
|---|---|---|
| `pmc-ocs-discipline-personnel-accountability-seal.webp` | Office of Discipline and Personnel Accountability seal | Discipline / personnel department pages, department directory, staff portal. |
| `pmc-ocs-academy-parade-ground.png` | Academy parade ground and ceremonial area | Academy or campus section; secondary homepage image. |
| `pmc-ocs-headquarters-exterior.png` | Headquarters exterior | About the academy, facilities, or headquarters section. |
| `pmc-ocs-official-ocs-crest.webp` | Officer Candidate School crest | Primary OCS identity: academy branding, login, dashboard, and documents. |
| `pmc-ocs-philippine-marine-corps-emblem.png` | Philippine Marine Corps emblem | Primary PMC identity: public header, footer, and official project branding. |
| `pmc-ocs-academy-interior-hall.png` | Academy interior hall | Facilities, academy overview, and campus gallery. |
| `pmc-ocs-main-gate-with-vehicle.png` | Main gate with vehicle | Campus gallery, academy overview, and recruitment section. |
| `pmc-ocs-main-campus-entrance.png` | Main campus entrance | Public homepage feature image and academy overview. |
| `pmc-ocs-academy-building-wide.png` | Wide academy building and grounds | Public homepage hero alternative, facilities, or campus gallery. |
| `pmc-ocs-training-academic-affairs-seal.webp` | Office of Training and Academic Affairs seal | Training and academic department page. |
| `pmc-ocs-personnel-administrative-affairs-seal.webp` | Office of Personnel and Administrative Affairs seal | Personnel and administration department page. |

## Usage examples

```tsx
<img src="/images/pmc-ocs-philippine-marine-corps-emblem.png" alt="Philippine Marine Corps emblem" />
<img src="/images/pmc-ocs-official-ocs-crest.webp" alt="Officer Candidate School crest" />
<img src="/images/pmc-ocs-main-campus-entrance.png" alt="Academy main campus entrance" />
```

For Next.js, these paths can also be used with `next/image`:

```tsx
import Image from "next/image";

<Image
  src="/images/pmc-ocs-official-ocs-crest.webp"
  alt="Officer Candidate School crest"
  width={240}
  height={240}
/>
```

## Notes

- Original file formats and image content have been preserved.
- Filenames use lowercase letters, hyphens, and descriptive names for easy reference in code.
- Use the PMC and OCS identity marks as provided; do not redraw, recolor, distort, or substitute them.
- Department seals are identified separately and should only be used for their corresponding department.
- The uploaded collection does not include a clearly identifiable photographic Marine formation hero image. The academy/campus images can be used as current hero candidates.
