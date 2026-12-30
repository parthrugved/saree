"use client";

import { useState, useRef, useEffect, useId } from "react";
import { ChevronDown, Check, X } from "lucide-react";
import {
  FABRIC_OPTIONS,
  filterFabricOptions,
  normalizeFabricOption,
} from "@/lib/fabrics";

interface FabricComboboxProps {
  id?: string;
  name?: string;
  defaultValue?: string;
  required?: boolean;
  placeholder?: string;
}

function renderHighlightedLabel(label: string, query: string) {
  const trimmed = query.trim();
  if (!trimmed) return label;
  const index = label.toLowerCase().indexOf(trimmed.toLowerCase());
  if (index === -1) return label;
  const before = label.slice(0, index);
  const match = label.slice(index, index + trimmed.length);
  const after = label.slice(index + trimmed.length);
  return (
    <>
      {before}
      <span className="font-semibold text-amber-700 dark:text-amber-400">
        {match}
      </span>
      {after}
    </>
  );
}

export function FabricCombobox({
  id,
  name = "fabric",
  defaultValue = "",
  required = true,
  placeholder = "Type 2-3 letters or select fabric...",
}: FabricComboboxProps) {
  const generatedId = useId();
  const inputId = id ?? `fabric-input-${generatedId}`;
  const listboxId = `fabric-listbox-${generatedId}`;

  const [value, setValue] = useState(defaultValue);
  const [isOpen, setIsOpen] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const trimmedValue = value.trim();
  const options = isFiltering ? filterFabricOptions(value) : FABRIC_OPTIONS;
  const showCustomFallback =
    isFiltering && trimmedValue.length > 0 && options.length === 0;
  const clampedActiveIndex =
    options.length > 0 && activeIndex >= 0
      ? Math.min(activeIndex, options.length - 1)
      : -1;

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
        setActiveIndex(-1);
        setValue((prev) => normalizeFabricOption(prev));
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [isOpen]);

  const openDropdown = (forceBrowseAll = false) => {
    const exactMatchIndex = FABRIC_OPTIONS.findIndex(
      (opt) => opt.label.toLowerCase() === trimmedValue.toLowerCase()
    );
    const shouldBrowseAll =
      forceBrowseAll || trimmedValue.length === 0 || exactMatchIndex !== -1;

    setIsFiltering(!shouldBrowseAll);
    setIsOpen(true);

    if (shouldBrowseAll) {
      setActiveIndex(exactMatchIndex);
      if (exactMatchIndex >= 0) {
        requestAnimationFrame(() => {
          optionRefs.current[exactMatchIndex]?.scrollIntoView({
            block: "nearest",
          });
        });
      }
    } else {
      const matches = filterFabricOptions(value);
      setActiveIndex(matches.length > 0 ? 0 : -1);
    }
  };

  const selectOption = (label: string) => {
    setValue(label);
    setIsOpen(false);
    setIsFiltering(false);
    setActiveIndex(-1);
  };

  const handleToggle = () => {
    if (isOpen) {
      setIsOpen(false);
      setActiveIndex(-1);
      return;
    }
    openDropdown(true);
    inputRef.current?.focus();
  };

  const handleClear = () => {
    setValue("");
    setIsFiltering(false);
    setIsOpen(true);
    setActiveIndex(-1);
    inputRef.current?.focus();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextValue = e.target.value;
    setValue(nextValue);
    setIsFiltering(true);
    setIsOpen(true);

    const nextMatches = filterFabricOptions(nextValue);
    setActiveIndex(nextValue.trim() && nextMatches.length > 0 ? 0 : -1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!isOpen) {
        openDropdown(false);
        setActiveIndex((prev) => (prev >= 0 ? prev : 0));
        return;
      }
      if (options.length === 0) return;
      const nextIndex =
        clampedActiveIndex < options.length - 1 ? clampedActiveIndex + 1 : 0;
      setActiveIndex(nextIndex);
      optionRefs.current[nextIndex]?.scrollIntoView({ block: "nearest" });
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!isOpen) {
        openDropdown(false);
        setActiveIndex((prev) =>
          prev >= 0 ? prev : Math.max(FABRIC_OPTIONS.length - 1, 0)
        );
        return;
      }
      if (options.length === 0) return;
      const nextIndex =
        clampedActiveIndex > 0 ? clampedActiveIndex - 1 : options.length - 1;
      setActiveIndex(nextIndex);
      optionRefs.current[nextIndex]?.scrollIntoView({ block: "nearest" });
      return;
    }

    if (e.key === "Enter" && isOpen) {
      if (clampedActiveIndex >= 0 && options[clampedActiveIndex]) {
        e.preventDefault();
        selectOption(options[clampedActiveIndex].label);
      } else if (showCustomFallback) {
        e.preventDefault();
        selectOption(trimmedValue);
      }
      return;
    }

    if (e.key === "Escape" && isOpen) {
      e.preventDefault();
      setIsOpen(false);
      setActiveIndex(-1);
    }
  };

  const handleContainerBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (!containerRef.current?.contains(e.relatedTarget as Node | null)) {
      setIsOpen(false);
      setActiveIndex(-1);
      setValue((prev) => normalizeFabricOption(prev));
    }
  };

  return (
    <div
      ref={containerRef}
      onBlur={handleContainerBlur}
      className="relative"
    >
      <div className="relative">
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          name={name}
          required={required}
          value={value}
          onChange={handleInputChange}
          onFocus={() => {
            if (!isOpen) openDropdown(false);
          }}
          onClick={() => {
            if (!isOpen) openDropdown(false);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-controls={listboxId}
          aria-activedescendant={
            isOpen && clampedActiveIndex >= 0
              ? `${listboxId}-option-${clampedActiveIndex}`
              : undefined
          }
          className="w-full px-4 py-2 pr-16 border rounded-lg bg-transparent dark:border-gray-700 focus:ring-2 focus:ring-amber-500"
        />

        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
          {value && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleClear}
              aria-label="Clear fabric"
              className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleToggle}
            aria-label="Toggle fabric options"
            aria-expanded={isOpen}
            className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded transition-colors"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-150 ${
                isOpen ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>
      </div>

      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Fabric options"
          className="absolute z-30 mt-1.5 w-full max-h-60 overflow-y-auto rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-lg py-1"
        >
          {options.length > 0 ? (
            options.map((option, index) => {
              const isSelected =
                option.label.toLowerCase() === trimmedValue.toLowerCase();
              const isActive = index === clampedActiveIndex;
              return (
                <button
                  key={option.label}
                  ref={(el) => {
                    optionRefs.current[index] = el;
                  }}
                  id={`${listboxId}-option-${index}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => selectOption(option.label)}
                  className={`w-full flex items-center justify-between px-3.5 py-2 text-left text-sm transition-colors ${
                    isActive
                      ? "bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200"
                      : "text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
                  }`}
                >
                  <span>
                    {renderHighlightedLabel(
                      option.label,
                      isFiltering ? value : ""
                    )}
                  </span>
                  {isSelected && (
                    <Check className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  )}
                </button>
              );
            })
          ) : showCustomFallback ? (
            <div className="px-3.5 py-2 text-sm">
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-1.5">
                No matching fabric in list
              </p>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => selectOption(trimmedValue)}
                className="w-full text-left px-2.5 py-1.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/70 font-medium transition-colors"
              >
                Use &ldquo;{trimmedValue}&rdquo;
              </button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
