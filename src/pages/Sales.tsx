import { useCallback, useMemo, useState } from 'react';
import { db, nextFolio, now, uid } from '../data/db';
import type { LineItem, PaymentMethod, Product, Sale } from '../data/types';
import { useData } from '../data/useData';
import { useAuth } from '../auth/AuthContext';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { QrScanner } from '../components/QrScanner';
import { useToast } from '../components/Toast';
import { ClientPicker, emptyClient, ensureClient, type ClientValue } from '../components/ClientPicker';
import { fmtDateTime, fmtMoney, normalize, pad, toNumber } from '../utils/format';
import { parseQr } from '../utils/qr';
import { hasWholesale, isWholesale, unitPriceFor, wholesaleMin } from '../data/pricing';

interface CartLine extends LineItem {
  productId: string;
  image: string;
  stock: number;
  price: number;
  wholesalePrice?: number;
  wholesaleMinQty?: number;
}

/** Ajusta cantidad y precio (normal o mayoreo) de una línea del carrito. */
const withQty = (l: CartLine, qty: number): CartLine => ({ ...l, qty, unitPrice: unitPriceFor(l, qty) });

const METHODS: { id: PaymentMethod; label: string }[] = [
  { id: 'efectivo', label: 'Efectivo' },
  { id: 'tarjeta', label: 'Tarjeta' },
  { id: 'transferencia', label: 'Transferencia' },
];

export default function Sales() {
  const { user } = useAuth();
  const toast = useToast();
  const [products] = useData(() => db.products.list(), [] as Product[]);
  const [sales] = useData(async () => (await db.sales.list()).sort((a, b) => b.date.localeCompare(a.date)), [] as Sale[]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [q, setQ] = useState('');
  const [scan, setScan] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const [tab, setTab] = useState<'nueva' | 'historial'>('nueva');
  const [viewSale, setViewSale] = useState<Sale | null>(null);

  const results = useMemo(() => {
    const n = normalize(q);
    if (!n) return products.slice().sort((a, b) => a.name.localeCompare(b.name)).slice(0, 24);
    return products.filter((p) => normalize(`${p.name} ${p.sku} ${p.category}`).includes(n)).slice(0, 24);
  }, [products, q]);

  const add = useCallback(
    (p: Product) => {
      setCart((c) => {
        const i = c.findIndex((l) => l.productId === p.id);
        const inCart = i >= 0 ? c[i].qty : 0;
        if (inCart + 1 > p.stock) {
          toast(`Sin existencias suficientes de ${p.name} (${p.stock})`, 'error');
          return c;
        }
        if (i >= 0) return c.map((l, j) => (j === i ? withQty(l, l.qty + 1) : l));
        return [
          ...c,
          {
            productId: p.id,
            name: p.name,
            image: p.image,
            qty: 1,
            unitPrice: p.price,
            unitCost: p.cost,
            stock: p.stock,
            price: p.price,
            wholesalePrice: p.wholesalePrice,
            wholesaleMinQty: p.wholesaleMinQty,
          },
        ];
      });
    },
    [toast],
  );

  const onScan = useCallback(
    (text: string) => {
      const { id, sku } = parseQr(text);
      const p = products.find((x) => (id ? x.id === id : x.sku.toLowerCase() === sku!.toLowerCase()));
      if (!p) return toast('Código no encontrado en inventario', 'error');
      add(p);
      toast(`+1 ${p.name}`, 'info');
    },
    [products, add, toast],
  );
  const closeScan = useCallback(() => setScan(false), []);

  const setQty = (id: string, qty: number) =>
    setCart((c) =>
      c
        .map((l) => (l.productId === id ? withQty(l, Math.min(Math.max(0, qty), l.stock)) : l))
        .filter((l) => l.qty > 0),
    );

  const subtotal = cart.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const count = cart.reduce((s, l) => s + l.qty, 0);

  return (
    <div className="page">
      <div className="page-head">
        <h1>Venta</h1>
        <div className="segmented">
          <button className={tab === 'nueva' ? 'active' : ''} onClick={() => setTab('nueva')}>
            Nueva venta
          </button>
          <button className={tab === 'historial' ? 'active' : ''} onClick={() => setTab('historial')}>
            Historial
          </button>
        </div>
      </div>

      {tab === 'nueva' ? (
        <div className="pos">
          <section className="pos-products">
            <div className="toolbar">
              <div className="search">
                <Icon name="search" size={18} />
                <input placeholder="Buscar artículo" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              <button className="btn btn-primary" onClick={() => setScan(true)}>
                <Icon name="camera" size={18} /> Escanear QR
              </button>
            </div>
            {products.length === 0 ? (
              <div className="empty">
                <Icon name="box" size={40} />
                <p>No hay artículos en inventario.</p>
              </div>
            ) : (
              <div className="pos-grid">
                {results.map((p) => (
                  <button key={p.id} className="pos-item" onClick={() => add(p)} disabled={p.stock === 0}>
                    <img src={p.image} alt="" loading="lazy" />
                    <span className="pos-name">{p.name}</span>
                    <strong>{fmtMoney(p.price)}</strong>
                    {hasWholesale(p) && (
                      <span className="small text-brand">
                        Mayorista {fmtMoney(p.wholesalePrice!)} ({wholesaleMin(p)}+)
                      </span>
                    )}
                    <span className="muted small">{p.stock === 0 ? 'Agotado' : `${p.stock} disp.`}</span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="pos-cart card">
            <h2>
              Carrito <span className="muted">({count})</span>
            </h2>
            {cart.length === 0 ? (
              <p className="muted">Agrega artículos tocándolos o escaneando su QR.</p>
            ) : (
              <ul className="cart-list">
                {cart.map((l) => (
                  <li key={l.productId}>
                    <img src={l.image} alt="" />
                    <div className="cart-info">
                      <span>{l.name}</span>
                      <span className="muted small">
                        {fmtMoney(l.unitPrice)} c/u
                        {isWholesale(l, l.qty) && <span className="badge badge-ok badge-inline">Mayorista</span>}
                      </span>
                      {hasWholesale(l) && !isWholesale(l, l.qty) && (
                        <span className="small text-brand">
                          Mayorista {fmtMoney(l.wholesalePrice!)} desde {wholesaleMin(l)} pzs
                        </span>
                      )}
                    </div>
                    <div className="qty">
                      <button onClick={() => setQty(l.productId, l.qty - 1)} aria-label="Menos">
                        <Icon name="minus" size={16} />
                      </button>
                      <input
                        className="qty-input"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={l.stock}
                        value={l.qty}
                        aria-label="Cantidad"
                        onChange={(e) => setQty(l.productId, parseInt(e.target.value) || 1)}
                        onFocus={(e) => e.target.select()}
                      />
                      <button onClick={() => setQty(l.productId, l.qty + 1)} aria-label="Más">
                        <Icon name="plus" size={16} />
                      </button>
                    </div>
                    <strong className="cart-total">{fmtMoney(l.qty * l.unitPrice)}</strong>
                  </li>
                ))}
              </ul>
            )}
            <div className="cart-sum">
              <span>Total</span>
              <strong>{fmtMoney(subtotal)}</strong>
            </div>
            <button className="btn btn-primary btn-block btn-lg" disabled={!cart.length} onClick={() => setCheckout(true)}>
              Cobrar
            </button>
            {cart.length > 0 && (
              <button className="btn btn-ghost btn-block" onClick={() => setCart([])}>
                Vaciar carrito
              </button>
            )}
          </section>
        </div>
      ) : (
        <div className="card">
          {sales.length === 0 ? (
            <p className="muted">Aún no hay ventas registradas.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Folio</th>
                    <th>Fecha</th>
                    <th>Cliente</th>
                    <th>Pago</th>
                    <th className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.map((s) => (
                    <tr key={s.id} className="clickable" onClick={() => setViewSale(s)}>
                      <td>V-{pad(s.folio)}</td>
                      <td>{fmtDateTime(s.date)}</td>
                      <td>{s.clientName}</td>
                      <td className="capitalize">{s.paymentMethod}</td>
                      <td className="num">{fmtMoney(s.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {scan && <QrScanner onScan={onScan} onClose={closeScan} />}
      {checkout && (
        <Checkout
          cart={cart}
          subtotal={subtotal}
          onClose={() => setCheckout(false)}
          onDone={async (client, method, discount) => {
            const clientId = await ensureClient(client);
            const items: LineItem[] = cart.map(({ productId, name, qty, unitPrice, unitCost }) => ({ productId, name, qty, unitPrice, unitCost }));
            const sale: Sale = {
              id: uid(),
              folio: await nextFolio('sale'),
              date: now(),
              clientId,
              clientName: client.name.trim() || 'Público general',
              items,
              subtotal,
              discount,
              total: Math.max(0, subtotal - discount),
              paymentMethod: method,
              userId: user!.id,
              userName: user!.name,
            };
            await db.sales.upsert(sale);
            // Descontar existencias
            const all = await db.products.list();
            const updated = all
              .filter((p) => cart.some((l) => l.productId === p.id))
              .map((p) => ({ ...p, stock: Math.max(0, p.stock - (cart.find((l) => l.productId === p.id)?.qty ?? 0)), updatedAt: now() }));
            await db.products.upsertMany(updated);
            setCart([]);
            setCheckout(false);
            toast(`Venta V-${pad(sale.folio)} registrada: ${fmtMoney(sale.total)}`);
          }}
        />
      )}
      {viewSale && (
        <Modal title={`Venta V-${pad(viewSale.folio)}`} onClose={() => setViewSale(null)}>
          <p className="muted small">
            {fmtDateTime(viewSale.date)} · Atendió {viewSale.userName}
          </p>
          <p>
            <strong>Cliente:</strong> {viewSale.clientName}
          </p>
          <table className="table">
            <tbody>
              {viewSale.items.map((it, i) => (
                <tr key={i}>
                  <td>{it.qty} ×</td>
                  <td>{it.name}</td>
                  <td className="num">{fmtMoney(it.qty * it.unitPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {viewSale.discount > 0 && <p className="num">Descuento: -{fmtMoney(viewSale.discount)}</p>}
          <p className="num big">
            Total: <strong>{fmtMoney(viewSale.total)}</strong>
          </p>
          <p className="capitalize muted">Pago: {viewSale.paymentMethod}</p>
        </Modal>
      )}
    </div>
  );
}

function Checkout({
  cart,
  subtotal,
  onClose,
  onDone,
}: {
  cart: CartLine[];
  subtotal: number;
  onClose: () => void;
  onDone: (c: ClientValue, m: PaymentMethod, discount: number) => Promise<void>;
}) {
  const [client, setClient] = useState<ClientValue>(emptyClient);
  const [method, setMethod] = useState<PaymentMethod>('efectivo');
  const [discountStr, setDiscountStr] = useState('');
  const [receivedStr, setReceivedStr] = useState('');
  const [busy, setBusy] = useState(false);
  const discount = Math.min(subtotal, toNumber(discountStr));
  const total = subtotal - discount;
  const received = toNumber(receivedStr);

  return (
    <Modal
      title="Cobrar"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn btn-primary"
            disabled={busy || (method === 'efectivo' && receivedStr !== '' && received < total)}
            onClick={async () => {
              setBusy(true);
              try {
                await onDone(client, method, discount);
              } finally {
                setBusy(false);
              }
            }}
          >
            Confirmar venta · {fmtMoney(total)}
          </button>
        </>
      }
    >
      <div className="form">
        <p className="muted small">{cart.reduce((s, l) => s + l.qty, 0)} artículo(s)</p>
        <ClientPicker value={client} onChange={setClient} showEmail={false} />
        <div className="field">
          <span className="label">Forma de pago</span>
          <div className="segmented segmented-full">
            {METHODS.map((m) => (
              <button key={m.id} type="button" className={method === m.id ? 'active' : ''} onClick={() => setMethod(m.id)}>
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <div className="row-2">
          <label className="field">
            <span className="label">Descuento (Q)</span>
            <input inputMode="decimal" value={discountStr} onChange={(e) => setDiscountStr(e.target.value)} placeholder="0.00" />
          </label>
          {method === 'efectivo' && (
            <label className="field">
              <span className="label">Recibido</span>
              <input inputMode="decimal" value={receivedStr} onChange={(e) => setReceivedStr(e.target.value)} placeholder="0.00" />
            </label>
          )}
        </div>
        <div className="summary">
          <div>
            <span>Subtotal</span>
            <span>{fmtMoney(subtotal)}</span>
          </div>
          {discount > 0 && (
            <div>
              <span>Descuento</span>
              <span>-{fmtMoney(discount)}</span>
            </div>
          )}
          <div className="summary-total">
            <span>Total</span>
            <span>{fmtMoney(total)}</span>
          </div>
          {method === 'efectivo' && received > 0 && (
            <div className={received < total ? 'text-danger' : 'text-ok'}>
              <span>{received < total ? 'Falta' : 'Cambio'}</span>
              <span>{fmtMoney(Math.abs(received - total))}</span>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
