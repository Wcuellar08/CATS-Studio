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
  category: string;
  description: string;
  image: string; // data URL (luego: URL de Firebase Storage)
  cost: number; // precio del producto (costo)
  price: number; // precio de venta
  stock: number;
  minStock: number;
  createdAt: string;
  updatedAt: string;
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

export type BakeryStatus = 'pendiente' | 'en_proceso' | 'listo' | 'entregado' | 'cancelado';

export interface BakeryOrder {
  id: string;
  folio: number;
  createdAt: string;
  clientId?: string;
  clientName: string;
  clientPhone: string;
  product: string; // pastel, cupcakes, galletas...
  flavor: string;
  servings: string;
  design: string;
  deliveryDate: string; // yyyy-mm-ddThh:mm
  price: number;
  deposit: number;
  status: BakeryStatus;
  image?: string; // foto de referencia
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
