import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import type { SelectOption } from "../types/api";

interface SearchableSelectProps {
  id?: string;
  label: string;
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
}

export function SearchableSelect({ id, label, options, value, onChange }: SearchableSelectProps) {
  const generatedId = useId();
  const rootId = id || generatedId;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(() => options.find((o) => o.id === value) ?? null, [options, value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => `${o.name} ${o.country ?? ""}`.toLowerCase().includes(q));
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  const openPanel = () => {
    setOpen(true);
    setQuery("");
    setActiveIndex(options.findIndex((o) => o.id === value));
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const closePanel = (returnFocus = false) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  };

  const choose = (opt: SelectOption | undefined) => {
    if (!opt || !opt.available) return;
    onChange(opt.id);
    closePanel(true);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!open) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closePanel(true);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(filtered[activeIndex]);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!filtered.length) return;
      const dir = e.key === "ArrowDown" ? 1 : -1;
      let idx = activeIndex;
      for (let i = 0; i < filtered.length; i++) {
        idx = (idx + dir + filtered.length) % filtered.length;
        if (filtered[idx]?.available) break;
      }
      setActiveIndex(idx);
    }
  };

  return (
    <div id={rootId} ref={rootRef} className="combo" onKeyDown={onKeyDown}>
      <span className="field-label" id={`${rootId}-label`}>
        {label}
      </span>
      <button
        ref={triggerRef}
        type="button"
        className="combo-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${rootId}-label ${rootId}-value`}
        onClick={() => (open ? closePanel() : openPanel())}
      >
        <span id={`${rootId}-value`} className="flex min-w-0 flex-1 items-center gap-3">
          {selected ? (
            <>
              {selected.countryCode && <span className="country">{selected.countryCode}</span>}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium" dir="auto">
                  {selected.name}
                </span>
                {selected.country && (
                  <span className="block text-xs leading-5 text-ink-soft" dir="auto">
                    {selected.country}
                  </span>
                )}
              </span>
            </>
          ) : (
            <span className="text-ink-soft">اختر من القائمة</span>
          )}
        </span>
        <ChevronDown
          className={`h-5 w-5 shrink-0 text-ink-soft transition-transform duration-150 ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="combo-panel">
          <div className="flex items-center gap-2 border-b border-line px-4 text-ink-soft">
            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
            <input
              ref={inputRef}
              className="h-12 w-full bg-transparent text-ink outline-none placeholder:text-ink-soft"
              type="text"
              role="combobox"
              aria-expanded="true"
              aria-controls={`${rootId}-list`}
              aria-activedescendant={
                activeIndex >= 0 && filtered[activeIndex] ? `${rootId}-opt-${activeIndex}` : undefined
              }
              aria-label={`ابحث في ${label}`}
              placeholder="ابحث بالاسم"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(-1);
              }}
              autoComplete="off"
            />
          </div>
          <ul
            id={`${rootId}-list`}
            role="listbox"
            aria-labelledby={`${rootId}-label`}
            className="max-h-72 overflow-auto py-1"
          >
            {filtered.length ? (
              filtered.map((opt, idx) => (
                <li
                  key={opt.id}
                  id={`${rootId}-opt-${idx}`}
                  role="option"
                  aria-selected={opt.id === value}
                  aria-disabled={!opt.available}
                  className={`combo-option ${idx === activeIndex ? "is-active" : ""}`}
                  onClick={() => choose(opt)}
                >
                  {opt.countryCode && <span className="country">{opt.countryCode}</span>}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium" dir="auto">
                      {opt.name}
                    </span>
                    {opt.country && (
                      <span className="block text-xs leading-5 opacity-80" dir="auto">
                        {opt.country}
                      </span>
                    )}
                  </span>
                  {opt.available ? (
                    opt.id === value ? (
                      <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : null
                  ) : (
                    <span className="badge tone-muted">قريباً</span>
                  )}
                </li>
              ))
            ) : (
              <li className="px-4 py-4 text-sm text-ink-soft">لا توجد نتيجة بهذا الاسم.</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
