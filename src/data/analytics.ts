import type { Client, Product, Sale } from './types';

export type Range = 'hoy' | '7d' | '30d' | 'mes' | 'todo';

export const RANGE_LABEL: Record<Range, string> = {
  hoy: 'Hoy',
  '7d': 'Últimos 7 días',
  '30d': 'Últimos 30 días',
  mes: 'Este mes',
  todo: 'Todo',
};

export function rangeStart(r: Range): Date | null {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (r === 'hoy') return d;
  if (r === '7d') return new Date(d.getTime() - 6 * 864e5);
  if (r === '30d') return new Date(d.getTime() - 29 * 864e5);
  if (r === 'mes') return new Date(d.getFullYear(), d.getMonth(), 1);
  return null;
}

export const inRange = (sales: Sale[], r: Range) => {
  const start = rangeStart(r);
  return start ? sales.filter((s) => new Date(s.date) >= start) : sales;
};

export interface ProductStat {
  key: string;
  name: string;
  image?: string;
  qty: number;
  revenue: number;
  profit: number;
  stock?: number;
}

/** Ranking de artículos: incluye los que no se han vendido (qty 0). */
export function productStats(sales: Sale[], products: Product[]): ProductStat[] {
  const map = new Map<string, ProductStat>();
  for (const p of products) map.set(p.id, { key: p.id, name: p.name, image: p.image, qty: 0, revenue: 0, profit: 0, stock: p.stock });
  for (const s of sales) {
    // reparte el descuento proporcionalmente
    const f = s.subtotal > 0 ? s.total / s.subtotal : 1;
    for (const it of s.items) {
      const key = it.productId ?? `n:${it.name}`;
      const cur = map.get(key) ?? { key, name: it.name, qty: 0, revenue: 0, profit: 0 };
      const rev = it.qty * it.unitPrice * f;
      cur.qty += it.qty;
      cur.revenue += rev;
      cur.profit += rev - it.qty * it.unitCost;
      map.set(key, cur);
    }
  }
  return [...map.values()];
}

export interface ClientStat {
  key: string;
  name: string;
  phone: string;
  purchases: number;
  total: number;
  last: string;
}

export function clientStats(sales: Sale[], clients: Client[]): ClientStat[] {
  const map = new Map<string, ClientStat>();
  for (const s of sales) {
    if (!s.clientId) continue;
    const c = clients.find((x) => x.id === s.clientId);
    const cur = map.get(s.clientId) ?? { key: s.clientId, name: c?.name ?? s.clientName, phone: c?.phone ?? '', purchases: 0, total: 0, last: s.date };
    cur.purchases += 1;
    cur.total += s.total;
    if (s.date > cur.last) cur.last = s.date;
    map.set(s.clientId, cur);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

export function summary(sales: Sale[]) {
  const total = sales.reduce((s, x) => s + x.total, 0);
  const cost = sales.reduce((s, x) => s + x.items.reduce((a, it) => a + it.qty * it.unitCost, 0), 0);
  const pieces = sales.reduce((s, x) => s + x.items.reduce((a, it) => a + it.qty, 0), 0);
  const byMethod: Record<string, number> = {};
  for (const s of sales) byMethod[s.paymentMethod] = (byMethod[s.paymentMethod] ?? 0) + s.total;
  return { total, cost, profit: total - cost, count: sales.length, pieces, avg: sales.length ? total / sales.length : 0, byMethod };
}

export interface EmployeeStat {
  key: string;
  name: string;
  sales: number;
  total: number;
  profit: number;
  pieces: number;
  avg: number;
}

/** Ventas agrupadas por el usuario que las registró. */
export function employeeStats(sales: Sale[], users: { id: string; name: string }[] = []): EmployeeStat[] {
  const map = new Map<string, EmployeeStat>();
  for (const s of sales) {
    const key = s.userId || s.userName;
    const cur = map.get(key) ?? {
      key,
      name: users.find((u) => u.id === s.userId)?.name ?? s.userName,
      sales: 0,
      total: 0,
      profit: 0,
      pieces: 0,
      avg: 0,
    };
    const cost = s.items.reduce((a, it) => a + it.qty * it.unitCost, 0);
    cur.sales += 1;
    cur.total += s.total;
    cur.profit += s.total - cost;
    cur.pieces += s.items.reduce((a, it) => a + it.qty, 0);
    map.set(key, cur);
  }
  return [...map.values()]
    .map((e) => ({ ...e, avg: e.sales ? e.total / e.sales : 0 }))
    .sort((a, b) => b.total - a.total);
}
