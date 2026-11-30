/**
 * Capa de datos.
 *
 * Por ahora los datos se guardan en el navegador (IndexedDB) para poder avanzar
 * sin servidor. Cuando conectemos Firebase solo hay que reemplazar la
 * implementación de `collection()` / `getDoc()` / `setDoc()` por llamadas a
 * Firestore; las páginas usan únicamente estas funciones.
 */
import { get, set, del, keys } from 'idb-keyval';
import type {
  BakeryOrder,
  BusinessSettings,
  Client,
  Product,
  Quote,
  Sale,
  User,
} from './types';

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    try {
      return crypto.randomUUID();
    } catch {
      /* contexto no seguro */
    }
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function now(): string {
  return new Date().toISOString();
}

type Listener = () => void;
const listeners = new Set<Listener>();
export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function notify() {
  listeners.forEach((fn) => fn());
}

function collection<T extends { id: string }>(name: string) {
  const key = `col:${name}`;
  return {
    async list(): Promise<T[]> {
      return ((await get<T[]>(key)) ?? []).slice();
    },
    async get(id: string): Promise<T | undefined> {
      return ((await get<T[]>(key)) ?? []).find((x) => x.id === id);
    },
    async upsert(item: T): Promise<T> {
      const items = (await get<T[]>(key)) ?? [];
      const i = items.findIndex((x) => x.id === item.id);
      if (i >= 0) items[i] = item;
      else items.push(item);
      await set(key, items);
      notify();
      return item;
    },
    async upsertMany(list: T[]): Promise<void> {
      const items = (await get<T[]>(key)) ?? [];
      for (const item of list) {
        const i = items.findIndex((x) => x.id === item.id);
        if (i >= 0) items[i] = item;
        else items.push(item);
      }
      await set(key, items);
      notify();
    },
    async remove(id: string): Promise<void> {
      const items = (await get<T[]>(key)) ?? [];
      await set(
        key,
        items.filter((x) => x.id !== id),
      );
      notify();
    },
  };
}

export const db = {
  users: collection<User>('users'),
  products: collection<Product>('products'),
  clients: collection<Client>('clients'),
  sales: collection<Sale>('sales'),
  quotes: collection<Quote>('quotes'),
  bakery: collection<BakeryOrder>('bakery'),
};

/** Folios consecutivos por tipo de documento. */
export async function nextFolio(kind: 'sale' | 'quote' | 'bakery'): Promise<number> {
  const key = `counter:${kind}`;
  const n = ((await get<number>(key)) ?? 0) + 1;
  await set(key, n);
  return n;
}

export const defaultSettings: BusinessSettings = {
  name: 'CATS Studio',
  phone: '',
  email: '',
  address: '',
  logo: '',
  quoteNotes: 'Precios sujetos a cambio sin previo aviso. Se requiere 50% de anticipo para iniciar el pedido.',
  quoteValidDays: 15,
};

export async function getSettings(): Promise<BusinessSettings> {
  return { ...defaultSettings, ...((await get<BusinessSettings>('settings')) ?? {}) };
}

export async function saveSettings(s: BusinessSettings): Promise<void> {
  await set('settings', s);
  notify();
}

/** Respaldo completo (útil para migrar a Firebase más adelante). */
export async function exportBackup(): Promise<string> {
  const all: Record<string, unknown> = {};
  for (const k of await keys()) all[String(k)] = await get(k);
  return JSON.stringify({ app: 'cats-studio', version: 1, exportedAt: now(), data: all }, null, 2);
}

export async function importBackup(json: string): Promise<void> {
  const parsed = JSON.parse(json);
  if (parsed?.app !== 'cats-studio' || typeof parsed.data !== 'object') {
    throw new Error('El archivo no es un respaldo válido de CATS Studio.');
  }
  for (const k of await keys()) await del(k);
  for (const [k, v] of Object.entries(parsed.data)) await set(k, v);
  notify();
}
