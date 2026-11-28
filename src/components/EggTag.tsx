/** Indian veg/non-veg style mark + label. Eggless = green, with egg = red. Never colour alone. */
export default function EggTag({ eggless }: { eggless: boolean }) {
  return eggless ? (
    <span className="tag veg"><span className="dot" />Eggless</span>
  ) : (
    <span className="tag egg"><span className="dot" />With egg</span>
  );
}

export function VegMark({ eggless }: { eggless: boolean }) {
  return (
    <span className={`veg-mark ${eggless ? "veg" : "egg"}`} title={eggless ? "Eggless" : "Contains egg"} role="img" aria-label={eggless ? "Eggless" : "Contains egg"}>
      <span />
    </span>
  );
}
