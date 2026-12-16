const EMOJI: Array<[string, string]> = [
  ["chicken", "🍗"],
  ["duck", "🦆"],
  ["beef", "🥩"],
  ["pork", "🥓"],
  ["salmon", "🐟"],
  ["shrimp", "🍤"],
  ["egg", "🥚"],
  ["milk", "🥛"],
  ["yogurt", "🥣"],
  ["cheese", "🧀"],
  ["spinach", "🥬"],
  ["tomato", "🍅"],
  ["broccoli", "🥦"],
  ["mushroom", "🍄"],
  ["carrot", "🥕"],
  ["apple", "🍎"],
  ["banana", "🍌"],
  ["strawberr", "🍓"],
  ["rice", "🍚"],
  ["bread", "🍞"],
];

const TINTS = [
  "bg-rose-100",
  "bg-orange-100",
  "bg-amber-100",
  "bg-lime-100",
  "bg-emerald-100",
  "bg-teal-100",
  "bg-sky-100",
  "bg-violet-100",
];

const SIZES = {
  sm: "h-10 w-10 rounded-xl text-xl",
  md: "h-12 w-12 rounded-xl text-2xl",
  lg: "h-20 w-20 rounded-2xl text-4xl",
};

export function ProductPicture({
  product,
  size = "sm",
  className = "",
}: {
  product: { id: number; name: string };
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const key = product.name.toLowerCase();
  const hit = EMOJI.find(([keyword]) => key.includes(keyword));
  const tint = TINTS[product.id % TINTS.length];
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center ${SIZES[size]} ${tint} ${className}`}
    >
      {hit ? (
        hit[1]
      ) : (
        <span className="text-sm font-semibold text-emerald-700">
          {product.name.trim().charAt(0).toUpperCase()}
        </span>
      )}
    </span>
  );
}
