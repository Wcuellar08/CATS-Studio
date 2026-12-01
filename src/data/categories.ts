import { db, now, uid } from './db';
import type { Category, Product } from './types';
import { normalize } from '../utils/format';

/** Sugiere un código de 3 letras a partir del nombre, sin repetir los existentes. */
export function suggestCode(name: string, taken: string[]): string {
  const letters = normalize(name).replace(/[^a-z]/g, '').toUpperCase() || 'ART';
  const used = new Set(taken.map((t) => t.toUpperCase()));
  const base = letters.slice(0, 3).padEnd(3, 'X');
  if (!used.has(base)) return base;
  // Primera letra + otras combinaciones del nombre
  for (let i = 1; i < letters.length; i++) {
    for (let j = i + 1; j < letters.length; j++) {
      const c = letters[0] + letters[i] + letters[j];
      if (!used.has(c)) return c;
    }
  }
  for (let n = 2; n < 100; n++) {
    const c = base.slice(0, 2) + n;
    if (!used.has(c)) return c;
  }
  return base + Date.now().toString(36).slice(-2).toUpperCase();
}

export function cleanCode(code: string): string {
  return normalize(code).replace(/[^a-z0-9]/g, '').toUpperCase().slice(0, 5);
}

/**
 * Lista las categorías. Si hay artículos con una categoría escrita a mano
 * (versión anterior), la convierte en categoría registrada.
 */
export async function listCategories(): Promise<Category[]> {
  const cats = await db.categories.list();
  const products = await db.products.list();
  const missing = [...new Set(products.filter((p) => p.category && !p.categoryId).map((p) => p.category))];
  if (missing.length) {
    const fixed: Product[] = [];
    for (const name of missing) {
      let c = cats.find((x) => normalize(x.name) === normalize(name));
      if (!c) {
        c = { id: uid(), name, code: suggestCode(name, cats.map((x) => x.code)), createdAt: now() };
        cats.push(c);
        await db.categories.upsert(c);
      }
      for (const p of products) if (p.category === name && !p.categoryId) fixed.push({ ...p, categoryId: c.id });
    }
    await db.products.upsertMany(fixed);
  }
  return cats.sort((a, b) => a.name.localeCompare(b.name));
}

export async function createCategory(name: string, code: string): Promise<Category> {
  const cats = await db.categories.list();
  const n = name.trim();
  const c = cleanCode(code);
  if (!n) throw new Error('Escribe el nombre de la categoría.');
  if (c.length < 2) throw new Error('El código debe tener al menos 2 letras.');
  if (cats.some((x) => normalize(x.name) === normalize(n))) throw new Error('Esa categoría ya existe.');
  if (cats.some((x) => x.code === c)) throw new Error(`El código ${c} ya lo usa otra categoría.`);
  const cat: Category = { id: uid(), name: n, code: c, createdAt: now() };
  await db.categories.upsert(cat);
  return cat;
}

/** Siguiente SKU de la categoría: CÓDIGO-0001, CÓDIGO-0002… */
export async function nextSku(code: string): Promise<string> {
  const re = new RegExp(`^${code}-(\\d+)$`, 'i');
  const max = (await db.products.list()).reduce((m, p) => {
    const hit = p.sku.match(re);
    return hit ? Math.max(m, parseInt(hit[1], 10)) : m;
  }, 0);
  return `${code}-${String(max + 1).padStart(4, '0')}`;
}
