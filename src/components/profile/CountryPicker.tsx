import { useMemo, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { findCountry, searchCountries } from "@/lib/countries";
import CountryFlag from "./CountryFlag";

interface CountryPickerProps {
  id?: string;
  /** The saved country name. */
  value: string;
  onChange: (name: string) => void;
  className?: string;
  disabled?: boolean;
}

/** Country field: opens a searchable A–Z list with flags and saves the chosen country's name. */
const CountryPicker = ({ id, value, onChange, className, disabled }: CountryPickerProps) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const chosen = findCountry(value);
  const matches = useMemo(() => searchCountries(query), [query]);

  const toggle = (next: boolean) => { setOpen(next); if (!next) setQuery(""); };

  return (
    <>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => toggle(true)}
        className={cn(
          "flex w-full items-center gap-3 rounded-xl border border-input px-3 py-2 text-left text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
      >
        {chosen && <CountryFlag code={chosen.code} />}
        <span className={cn("min-w-0 flex-1 truncate", !chosen && !value && "text-muted-foreground")}>
          {chosen?.name || value || "Select your country"}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 opacity-60" aria-hidden />
      </button>

      <Dialog open={open} onOpenChange={toggle}>
        <DialogContent className="flex h-[min(80dvh,620px)] w-[calc(100%-1.5rem)] max-w-md flex-col gap-0 overflow-hidden rounded-2xl bg-card p-0 text-card-foreground">
          <DialogHeader className="px-5 pb-3 pt-5 text-left">
            <DialogTitle>Select your country</DialogTitle>
            <DialogDescription>Type a few letters or scroll the list.</DialogDescription>
          </DialogHeader>
          <Command shouldFilter={false} className="min-h-0 flex-1 rounded-none">
            <CommandInput
              value={query}
              onValueChange={setQuery}
              placeholder="Search country"
              aria-label="Search country"
              className="h-14 text-base"
            />
            <CommandList className="max-h-none flex-1">
              <CommandEmpty>No country matches “{query}”.</CommandEmpty>
              {matches.map((country) => (
                <CommandItem
                  key={country.code}
                  value={country.code}
                  onSelect={() => { onChange(country.name); toggle(false); }}
                  className="min-h-14 cursor-pointer gap-3 rounded-none px-5 text-base"
                >
                  <CountryFlag code={country.code} />
                  <span className="min-w-0 flex-1 truncate">{country.name}</span>
                  {chosen?.code === country.code && <Check className="h-5 w-5 shrink-0 text-primary" aria-hidden />}
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default CountryPicker;
