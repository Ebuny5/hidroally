import { cn } from "@/lib/utils";

// Flag pictures ship with the app as separate small files, so only the flags on screen are fetched.
const FLAGS = import.meta.glob("/node_modules/country-flag-icons/3x2/*.svg", {
  eager: true, query: "?url&no-inline", import: "default",
}) as Record<string, string>;

const flagUrl = (code: string) => FLAGS[`/node_modules/country-flag-icons/3x2/${code}.svg`];

const CountryFlag = ({ code, className }: { code: string; className?: string }) => {
  const src = flagUrl(code);
  return src ? (
    <img src={src} alt="" loading="lazy" width={24} height={16}
      className={cn("h-4 w-6 shrink-0 rounded-[3px] object-cover ring-1 ring-black/10", className)} />
  ) : (
    <span aria-hidden className={cn("h-4 w-6 shrink-0 rounded-[3px] bg-muted", className)} />
  );
};

export default CountryFlag;
