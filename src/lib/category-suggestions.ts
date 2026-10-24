import { flattenCategories } from '@/lib/category-tree';
import type { Category } from '@/types';

export function normalizeCategoryText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Suggestions never change a seller's category without an explicit selection. */
export function suggestCategories(categories: Category[], title: string, categoryName: (id: string, name: string) => string) {
  const text = ` ${normalizeCategoryText(title)} `;
  if (text.trim().length < 3) return [];
  return flattenCategories(categories)
    .filter(({ category }) => !category.subcategories?.length && category.active !== false)
    .map(entry => {
      const terms = [entry.category.name, categoryName(entry.category.id, entry.category.name), ...(entry.category.searchKeywords ?? [])];
      const score = Math.max(0, ...terms.map(term => {
        const normalized = normalizeCategoryText(term);
        if (normalized.length < 3) return 0;
        return text.includes(` ${normalized} `) ? normalized.length : 0;
      }));
      return { ...entry, score };
    })
    .filter(entry => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.category.name.localeCompare(b.category.name))
    .slice(0, 3);
}
