export type Role = 'owner' | 'employee';

export interface User {
  id: string;
  username: string;
  name: string;
  role: Role;
  passwordHash: string;
  active: boolean;
  createdAt: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  categoryId?: string;
  category: string; // nombre de la categoría (para mostrar)
  description: string;
  image: string; // data URL (luego: URL de Firebase Storage)
  cost: number; // precio del producto (costo)
  price: number; // precio de venta
  wholesalePrice?: number; // precio de mayoreo (0 / vacío = no aplica)
  wholesaleMinQty?: number; // piezas mínimas para mayoreo (6 = media docena)
  stock: number;
  minStock: number;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  code: string; // prefijo del SKU, ej. TAZ
  createdAt: string;
}

export interface Client {
  id: string;
  name: string;
  phone: string;
  email: string;
  notes: string;
  createdAt: string;
}

export interface LineItem {
  productId?: string;
  name: string;
  qty: number;
  unitPrice: number;
  unitCost: number;
}

export type PaymentMethod = 'efectivo' | 'tarjeta' | 'transferencia';

export interface Sale {
  id: string;
  folio: number;
  date: string;
  clientId?: string;
  clientName: string;
  items: LineItem[];
  subtotal: number;
  discount: number;
  total: number;
  paymentMethod: PaymentMethod;
  userId: string;
  userName: string;
}

export type QuoteStatus = 'pendiente' | 'aceptada' | 'rechazada';

export interface Quote {
  id: string;
  folio: number;
  date: string;
  validDays: number;
  clientId?: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  items: LineItem[];
  subtotal: number;
  discount: number;
  total: number;
  notes: string;
  status: QuoteStatus;
  userName: string;
}

export interface BusinessSettings {
  name: string;
  phone: string;
  email: string;
  address: string;
  logo: string;
  quoteNotes: string;
  quoteValidDays: number;
}
