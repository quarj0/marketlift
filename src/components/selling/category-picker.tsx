"use client";

import { ChevronDown, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { CategoryIcon } from "@/components/categories/category-visual";
import { suggestCategories } from "@/lib/category-suggestions";
import { findCategoryPath, flattenCategories } from "@/lib/category-tree";
import { useLocale } from "@/providers/locale-provider";
import type { Category } from "@/types";

type Props = {
  categories: Category[];
  title?: string;
  selectedId?: string;
  selectedLabel?: string;
  onSelect: (categoryId: string) => void;
  categoryName: (id: string, name: string) => string;
};

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/**
 * Compact, in-form category selector. Only roots use small icons;
 * child categories are plain text, without repeated or misleading photos.
 */
export function CategoryPicker({ categories, title = "", selectedId, selectedLabel, onSelect, categoryName }: Props) {
  const { locale } = useLocale();
  const pt = locale === "pt-BR";
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState<Category[]>([]);
  const [search, setSearch] = useState("");
  const container = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const selectedPath = useMemo(
    () => findCategoryPath(categories, selectedId || "") ?? [],
    [categories, selectedId],
  );
  const selected = selectedPath.at(-1);
  const label = selected
    ? selectedPath.map((cat) => categoryName(cat.id, cat.name)).join(" / ")
    : selectedLabel || (pt ? "Selecione a categoria" : "Choose a category");
  const options = path.at(-1)?.subcategories ?? categories;
  const suggested = useMemo(() => suggestCategories(categories, title, categoryName), [categories, title, categoryName]);
  const results = useMemo(() => {
    if (!search.trim()) return [];
    const term = normalize(search.trim());
    return flattenCategories(categories)
      .filter(({ category, path: parents }) => {
        if (category.subcategories?.length) return false;
        return normalize([...parents.map((entry) => `${entry.name} ${categoryName(entry.id, entry.name)}`), ...(category.searchKeywords ?? [])].join(" ")).includes(term);
      })
      .slice(0, 40);
  }, [categories, categoryName, search]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function toggle() {
    if (!open) {
      setPath(selectedPath.slice(0, -1));
      setSearch("");
      // Avoid opening the virtual keyboard and shifting the dropdown on touch devices.
      if (window.matchMedia("(pointer: fine)").matches) {
        window.setTimeout(() => searchRef.current?.focus(), 0);
      }
    }
    setOpen((value) => !value);
  }

  function select(category: Category) {
    if (category.subcategories?.length) {
      setPath((current) => [...current, category]);
      setSearch("");
      if (window.matchMedia("(pointer: fine)").matches) searchRef.current?.focus();
      return;
    }
    onSelect(category.id);
    setPath([]);
    setSearch("");
    setOpen(false);
  }

  return (
    <div className="relative mt-3 min-w-0 max-w-full" ref={container}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="marketlift-category-options"
        onClick={toggle}
        className="flex min-h-12 w-full min-w-0 max-w-full items-center justify-between gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3 text-left text-sm shadow-sm transition hover:border-brand-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
      >
        <span title={label} className={selected || selectedLabel ? "min-w-0 flex-1 truncate font-semibold text-slate-900" : "text-slate-500"}>{label}</span>
        <ChevronDown className={`size-4 shrink-0 text-slate-500 transition ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>

      {!open && suggested.length > 0 && !selectedId && (
        <div className="mt-3 rounded-xl bg-brand-50 p-3" aria-label={pt ? "Categorias sugeridas" : "Suggested categories"}>
          <p className="mb-2 text-xs font-semibold text-brand-800">{pt ? "Sugestões para o seu anúncio" : "Suggested for your listing"}</p>
          <div className="flex flex-wrap gap-2">{suggested.map(({ category, path: parents }) => (
            <button key={category.id} type="button" onClick={() => select(category)} className="rounded-lg border border-brand-200 bg-white px-3 py-2 text-left text-sm font-medium text-brand-800">
              {parents.map(item => categoryName(item.id, item.name)).join(" / ")}
            </button>
          ))}</div>
        </div>
      )}

      {open && (
        <div
          id="marketlift-category-options"
          className="absolute z-30 mt-2 w-full min-w-0 max-w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 p-3">
            <Search className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
            <input
              ref={searchRef}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={pt ? "Buscar categoria..." : "Search categories..."}
              aria-label={pt ? "Buscar categoria" : "Search categories"}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
            <button type="button" onClick={() => setOpen(false)} aria-label={pt ? "Fechar categorias" : "Close categories"} className="grid size-9 place-items-center rounded-lg hover:bg-slate-100">
              <X className="size-4" />
            </button>
          </div>
          {!search && path.length > 0 && (
            <button
              type="button"
              onClick={() => setPath((current) => current.slice(0, -1))}
              className="flex min-h-10 w-full items-center gap-2 border-b bg-slate-50 px-4 text-left text-xs font-bold uppercase tracking-wide text-slate-600 hover:bg-slate-100"
            >
              <ChevronLeft className="size-4" />
              {categoryName(path.at(-1)!.id, path.at(-1)!.name)}
            </button>
          )}
          <div className="max-h-72 overflow-y-auto overscroll-contain py-1">
            {search
              ? results.map(({ category, path: parents }) => (
                <button
                  type="button"
                  key={category.id}
                  onClick={() => select(category)}
                  className="flex min-h-11 w-full items-center border-b border-slate-50 px-4 py-2 text-left text-sm hover:bg-brand-50"
                >
                  {parents.map((item) => categoryName(item.id, item.name)).join(" / ")}
                </button>
              ))
              : options.map((category) => {
                const hasChildren = Boolean(category.subcategories?.length);
                const root = path.length === 0;
                return (
                  <button
                    type="button"
                    key={category.id}
                    aria-current={!hasChildren && selectedId === category.id ? "true" : undefined}
                    onClick={() => select(category)}
                    className="flex min-h-11 w-full items-center gap-3 border-b border-slate-50 px-4 py-2.5 text-left text-sm hover:bg-brand-50"
                  >
                    {root && <CategoryIcon category={category} className="size-5 shrink-0 text-brand-700" />}
                    <span className="min-w-0 flex-1">{categoryName(category.id, category.name)}</span>
                    {hasChildren && <ChevronRight className="size-4 shrink-0 text-slate-400" aria-hidden="true" />}
                  </button>
                );
              })}
            {(search ? results.length === 0 : options.length === 0) && (
              <p className="px-4 py-5 text-sm text-slate-500">{pt ? "Nenhuma categoria encontrada." : "No categories found."}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
