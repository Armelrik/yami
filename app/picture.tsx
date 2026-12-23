import {
  Coffee,
  CupSoda,
  Flame,
  Pizza,
  Sandwich,
  Soup,
  Store,
  CakeSlice,
  UtensilsCrossed,
} from "lucide-react";
// Un symbole par catégorie remplace la photo absente ; 0 désigne un restaurant.
const icons = [
  Store,
  UtensilsCrossed,
  Flame,
  Pizza,
  CupSoda,
  CakeSlice,
  Soup,
  Sandwich,
  Coffee,
];
export default function Picture({
  src,
  category = 0,
  className = "",
}: {
  src: string;
  category?: number;
  className?: string;
}) {
  if (src) return <img className={className} src={src} alt="" loading="lazy" />;
  const Icon = icons[category] ?? Store;
  return (
    <span className={"blank " + className} aria-hidden="true">
      <Icon />
    </span>
  );
}
