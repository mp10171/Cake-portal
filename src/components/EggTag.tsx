export default function EggTag({ eggless }: { eggless: boolean }) {
  return eggless ? (
    <span className="tag veg"><span className="dot" />Eggless</span>
  ) : (
    <span className="tag egg"><span className="dot" />With egg</span>
  );
}
