import type { Category } from "@/types";

/** "  biaya   ADMIN " and "Biaya Admin" are the same category name. */
export function normalizeCategoryName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Existing category with the same name and type (the pair the Shortcut API matches on), if any. */
export function findDuplicateCategory(
  categories: Category[],
  name: string,
  type: Category["type"],
  excludeId?: string,
): Category | undefined {
  const n = normalizeCategoryName(name);
  if (!n) return undefined;
  return categories.find((c) => c.type === type && c.id !== excludeId && normalizeCategoryName(c.name) === n);
}
