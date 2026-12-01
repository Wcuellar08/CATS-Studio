import type { Product } from './types';

export const DEFAULT_WHOLESALE_MIN = 6; // media docena

type Priced = Pick<Product, 'price' | 'wholesalePrice' | 'wholesaleMinQty'>;

export const hasWholesale = (p: Priced) => (p.wholesalePrice ?? 0) > 0;
export const wholesaleMin = (p: Priced) => p.wholesaleMinQty || DEFAULT_WHOLESALE_MIN;

/** ¿Esta cantidad ya alcanza precio de mayoreo? */
export const isWholesale = (p: Priced, qty: number) => hasWholesale(p) && qty >= wholesaleMin(p);

/** Precio unitario según la cantidad (mayoreo a partir de la cantidad mínima). */
export const unitPriceFor = (p: Priced, qty: number) => (isWholesale(p, qty) ? p.wholesalePrice! : p.price);
