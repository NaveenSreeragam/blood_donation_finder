'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

export interface CampusOption {
  id: string;
  name: string;
  location: string;
  category: string;
}

interface CampusComboboxProps {
  options: CampusOption[];
  loading: boolean;
  selectedId: string;
  onSelect: (option: CampusOption | null) => void;
  error?: string;
}

function formatCampusLabel(opt: CampusOption): string {
  return opt.location ? `${opt.name} (${opt.location})` : opt.name;
}

/**
 * Plain, accessible combobox for selecting one of the 143 Kerala colleges.
 * Automatically opens as the user types and sorts best prefix matches first.
 */
export function CampusCombobox({
  options,
  loading,
  selectedId,
  onSelect,
  error,
}: CampusComboboxProps) {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return options;
    }

    const scored: Array<{ opt: CampusOption; score: number }> = [];

    for (const opt of options) {
      const nameLower = opt.name.toLowerCase();
      const locLower = opt.location.toLowerCase();

      if (nameLower.startsWith(q)) {
        scored.push({ opt, score: 0 });
      } else if (
        nameLower.includes(`(${q}`) ||
        nameLower.split(/[\s,()-]+/).some((word) => word.startsWith(q))
      ) {
        scored.push({ opt, score: 1 });
      } else if (nameLower.includes(q)) {
        scored.push({ opt, score: 2 });
      } else if (locLower.startsWith(q)) {
        scored.push({ opt, score: 3 });
      } else if (locLower.includes(q)) {
        scored.push({ opt, score: 4 });
      }
    }

    scored.sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      return a.opt.name.localeCompare(b.opt.name);
    });

    return scored.map((item) => item.opt);
  }, [options, query]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [query]);

  function handlePick(opt: CampusOption) {
    setQuery(formatCampusLabel(opt));
    onSelect(opt);
    setIsOpen(false);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsOpen(true);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length > 0 ? (prev + 1) % filteredOptions.length : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length > 0
          ? (prev - 1 + filteredOptions.length) % filteredOptions.length
          : 0
      );
    } else if (e.key === 'Enter' && isOpen && filteredOptions[highlightedIndex]) {
      e.preventDefault();
      handlePick(filteredOptions[highlightedIndex]);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  }

  return (
    <div ref={wrapperRef} className="relative md:col-span-2">
      <label
        htmlFor="campusName"
        className="block text-sm font-medium text-[#1F2937]"
      >
        Campus name *
      </label>

      <input
        id="campusName"
        name="campusName"
        type="text"
        role="combobox"
        aria-expanded={isOpen}
        aria-controls="campus-name-listbox"
        aria-autocomplete="list"
        aria-invalid={Boolean(error)}
        autoComplete="off"
        required
        disabled={loading}
        placeholder={
          loading
            ? 'Loading campuses...'
            : 'Start typing college name or district (e.g. CET, Thrissur, FISAT)'
        }
        value={query}
        onFocus={() => setIsOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setIsOpen(true);
          if (selectedId) {
            onSelect(null);
          }
        }}
        onKeyDown={handleKeyDown}
        className="mt-1 block min-h-[44px] w-full rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-sm text-[#1F2937]"
      />

      {isOpen && !loading ? (
        <ul
          id="campus-name-listbox"
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-[4px] border border-gray-400 bg-white py-1 text-sm"
        >
          {filteredOptions.length === 0 ? (
            <li className="px-3 py-2 text-gray-600">
              No matching college found.
            </li>
          ) : (
            filteredOptions.map((opt, idx) => {
              const isHighlighted = idx === highlightedIndex;
              const isSelected = opt.id === selectedId;
              return (
                <li
                  key={opt.id}
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handlePick(opt);
                  }}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  className={`flex min-h-[44px] cursor-pointer flex-col justify-center border-b border-gray-100 px-3 py-2 last:border-b-0 ${
                    isHighlighted ? 'bg-gray-100' : 'bg-white'
                  }`}
                >
                  <span className="font-medium text-[#1F2937]">
                    {opt.name}
                  </span>
                  {opt.location ? (
                    <span className="text-xs text-gray-600">
                      {opt.location}
                    </span>
                  ) : null}
                </li>
              );
            })
          )}
        </ul>
      ) : null}

      {error ? (
        <p className="mt-1 text-xs text-[#B3261E]">{error}</p>
      ) : (
        <p className="mt-1 text-xs text-gray-600">
          {selectedId
            ? 'Campus selected.'
            : 'Type your college name and choose it from the dropdown list.'}
        </p>
      )}
    </div>
  );
}
