import * as React from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "cn";
import { normalizeVietnameseSearch } from "../../../src/lib/search";

export interface SearchableSelectOption {
  value: string;
  label: string;
  subLabel?: string;
  keywords?: string;
  badge?: string;
  badgeClassName?: string;
  disabled?: boolean;
}

export interface SearchableSelectProps {
  options: SearchableSelectOption[];
  value?: string | null;
  onValueChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  className?: string;
  maxRenderCount?: number;
  allowClear?: boolean;
  clearLabel?: string;
}

export function SearchableSelect({
  options,
  value,
  onValueChange,
  placeholder = "Chọn một mục...",
  searchPlaceholder = "Gõ tên hoặc mã để tìm nhanh...",
  emptyMessage = "Không tìm thấy kết quả phù hợp.",
  disabled = false,
  className,
  maxRenderCount = 80,
  allowClear = false,
  clearLabel = "Tất cả",
}: SearchableSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);

  const selected = React.useMemo(
    () => options.find((opt) => opt.value === (value ?? "")) ?? null,
    [options, value]
  );

  const indexedOptions = React.useMemo(
    () =>
      options.map((opt) => ({
        opt,
        haystack: normalizeVietnameseSearch(
          `${opt.label} ${opt.subLabel ?? ""} ${opt.badge ?? ""} ${opt.keywords ?? ""}`
        ),
      })),
    [options]
  );

  const { visible, totalMatches } = React.useMemo(() => {
    const q = normalizeVietnameseSearch(query);
    if (!q) {
      return {
        visible: options.slice(0, maxRenderCount),
        totalMatches: options.length,
      };
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    const matched: SearchableSelectOption[] = [];
    for (const item of indexedOptions) {
      if (tokens.every((t) => item.haystack.includes(t))) {
        matched.push(item.opt);
      }
    }
    return {
      visible: matched.slice(0, maxRenderCount),
      totalMatches: matched.length,
    };
  }, [indexedOptions, options, query, maxRenderCount]);

  React.useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(id);
  }, [open]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) setQuery("");
    setOpen(nextOpen);
  };

  const handleSelect = (nextVal: string) => {
    onValueChange(nextVal);
    handleOpenChange(false);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        render={
          <button
            type="button"
            disabled={disabled}
            className={cn(
              "flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-input bg-background px-3 py-1.5 text-left text-sm transition-colors outline-none hover:bg-muted/30 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
              className
            )}
          >
            <span className="flex min-w-0 flex-1 items-center gap-2">
              {selected ? (
                <>
                  <span className="truncate font-medium text-foreground">{selected.label}</span>
                  {selected.badge && (
                    <span
                      className={cn(
                        "shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium",
                        selected.badgeClassName ?? "bg-slate-100 text-slate-700"
                      )}
                    >
                      {selected.badge}
                    </span>
                  )}
                </>
              ) : (
                <span className="truncate text-muted-foreground">{placeholder}</span>
              )}
            </span>
            <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
          </button>
        }
      />

      <PopoverContent
        align="start"
        side="bottom"
        sideOffset={4}
        className="w-(--anchor-width) min-w-[290px] max-w-[460px] p-0"
      >
        <div className="flex items-center gap-2 border-b px-2.5 py-2">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && visible.length > 0 && !visible[0].disabled) {
                e.preventDefault();
                handleSelect(visible[0].value);
              }
            }}
            placeholder={searchPlaceholder}
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Xóa từ khóa"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div className="max-h-64 overflow-y-auto p-1">
          {allowClear && !query && (
            <button
              type="button"
              onClick={() => handleSelect("")}
              className={cn(
                "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground",
                !value && "bg-accent/70 font-medium"
              )}
            >
              <span>{clearLabel}</span>
              {!value && <Check className="size-4 shrink-0 text-emerald-600" />}
            </button>
          )}

          {visible.length === 0 ? (
            <p className="px-3 py-4 text-center text-xs text-muted-foreground">{emptyMessage}</p>
          ) : (
            visible.map((opt) => {
              const isSelected = opt.value === (value ?? "");
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={opt.disabled}
                  onClick={() => handleSelect(opt.value)}
                  className={cn(
                    "flex w-full items-start justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50",
                    isSelected && "bg-emerald-50/90 text-emerald-950"
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium leading-snug">{opt.label}</span>
                      {opt.badge && (
                        <span
                          className={cn(
                            "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                            opt.badgeClassName ?? "bg-slate-100 text-slate-700"
                          )}
                        >
                          {opt.badge}
                        </span>
                      )}
                    </div>
                    {opt.subLabel && (
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                        {opt.subLabel}
                      </p>
                    )}
                  </div>
                  {isSelected && <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" />}
                </button>
              );
            })
          )}
        </div>

        {totalMatches > visible.length && (
          <div className="border-t bg-muted/30 px-2.5 py-1.5 text-[11px] text-muted-foreground">
            Hiển thị {visible.length} / {totalMatches} kết quả — gõ thêm từ khóa để thu hẹp.
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

export default SearchableSelect;
