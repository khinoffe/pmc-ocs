import { IMAGES } from "../lib/images";

export function BrandMarks() {
  return (
    <span className="brand-logos">
      <img className="brand-emblem" {...IMAGES.pmcEmblem} />
      <img className="brand-crest" {...IMAGES.ocsCrest} />
    </span>
  );
}
