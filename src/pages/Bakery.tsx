import { useMemo, useState } from 'react';
import { db, nextFolio, now, uid } from '../data/db';
import type { BakeryOrder, BakeryStatus } from '../data/types';
import { useData } from '../data/useData';
import { useAuth } from '../auth/AuthContext';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { ImagePicker } from '../components/ImagePicker';
import { useToast } from '../components/Toast';
import { ClientPicker, ensureClient, type ClientValue } from '../components/ClientPicker';
import { fmtDateTime, fmtMoney, pad, toNumber } from '../utils/format';

export const BAKERY_STATUS: Record<BakeryStatus, string> = {
  pendiente: 'Pendiente',
  en_proceso: 'En proceso',
  listo: 'Listo',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};
const PRODUCTS = ['Pastel', 'Cupcakes', 'Galletas', 'Pay', 'Gelatina', 'Mesa de postres', 'Otro'];

function localInput(d: Date) {
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
}

function OrderForm({ initial, onClose }: { initial: BakeryOrder | null; onClose: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(12, 0, 0, 0);

  const [o, setO] = useState<BakeryOrder>(
    initial ?? {
      id: uid(),
      folio: 0,
      createdAt: now(),
      clientName: '',
      clientPhone: '',
      product: 'Pastel',
      flavor: '',
      servings: '',
      design: '',
      deliveryDate: localInput(tomorrow),
      price: 0,
      deposit: 0,
      status: 'pendiente',
      image: '',
      userName: user!.name,
    },
  );
  const [client, setClient] = useState<ClientValue>({ clientId: o.clientId, name: o.clientName, phone: o.clientPhone, email: '' });
  const [priceStr, setPriceStr] = useState(o.price ? String(o.price) : '');
  const [depositStr, setDepositStr] = useState(o.deposit ? String(o.deposit) : '');
  const [error, setError] = useState('');
  const price = toNumber(priceStr);
  const deposit = toNumber(depositStr);

  const save = async () => {
    setError('');
    if (!client.name.trim()) return setError('Escribe el nombre del cliente.');
    if (!o.deliveryDate) return setError('Indica la fecha de entrega.');
    const clientId = await ensureClient(client);
    const saved: BakeryOrder = {
      ...o,
      folio: o.folio || (await nextFolio('bakery')),
      clientId,
      clientName: client.name.trim(),
      clientPhone: client.phone.trim(),
      price,
      deposit: Math.min(deposit, price || deposit),
    };
    await db.bakery.upsert(saved);
    toast(`Pedido R-${pad(saved.folio)} guardado`);
    onClose();
  };

  return (
    <Modal
      title={initial ? `Pedido R-${pad(initial.folio)}` : 'Nuevo pedido de repostería'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" onClick={save}>
            Guardar pedido
          </button>
        </>
      }
    >
      <div className="form">
        <ClientPicker value={client} onChange={setClient} showEmail={false} required />
        <div className="row-2">
          <label className="field">
            <span className="label">Producto</span>
            <select value={o.product} onChange={(e) => setO({ ...o, product: e.target.value })}>
              {PRODUCTS.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="label">Porciones / piezas</span>
            <input value={o.servings} onChange={(e) => setO({ ...o, servings: e.target.value })} placeholder="Ej. 20 personas" />
          </label>
        </div>
        <label className="field">
          <span className="label">Sabor y relleno</span>
          <input value={o.flavor} onChange={(e) => setO({ ...o, flavor: e.target.value })} placeholder="Ej. Chocolate con relleno de fresa" />
        </label>
        <label className="field">
          <span className="label">Diseño / decoración</span>
          <textarea rows={2} value={o.design} onChange={(e) => setO({ ...o, design: e.target.value })} placeholder="Colores, temática, texto…" />
        </label>
        <ImagePicker label="Foto de referencia (opcional)" value={o.image ?? ''} onChange={(image) => setO({ ...o, image })} />
        <label className="field">
          <span className="label">
            Fecha y hora de entrega <b className="req">*</b>
          </span>
          <input type="datetime-local" value={o.deliveryDate} onChange={(e) => setO({ ...o, deliveryDate: e.target.value })} />
        </label>
        <div className="row-2">
          <label className="field">
            <span className="label">Precio total</span>
            <input inputMode="decimal" value={priceStr} onChange={(e) => setPriceStr(e.target.value)} placeholder="0.00" />
          </label>
          <label className="field">
            <span className="label">Anticipo</span>
            <input inputMode="decimal" value={depositStr} onChange={(e) => setDepositStr(e.target.value)} placeholder="0.00" />
          </label>
        </div>
        {price > 0 && (
          <p className="small">
            Saldo pendiente: <strong>{fmtMoney(Math.max(0, price - deposit))}</strong>
          </p>
        )}
        <label className="field">
          <span className="label">Estado</span>
          <select value={o.status} onChange={(e) => setO({ ...o, status: e.target.value as BakeryStatus })}>
            {Object.entries(BAKERY_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {error && <p className="alert alert-error">{error}</p>}
      </div>
    </Modal>
  );
}

export default function Bakery() {
  const toast = useToast();
  const [orders] = useData(() => db.bakery.list(), [] as BakeryOrder[]);
  const [editing, setEditing] = useState<BakeryOrder | null | 'new'>(null);
  const [view, setView] = useState<'activos' | 'todos'>('activos');

  const list = useMemo(
    () =>
      orders
        .filter((o) => view === 'todos' || !['entregado', 'cancelado'].includes(o.status))
        .sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate)),
    [orders, view],
  );

  const today = localInput(new Date()).slice(0, 10);
  const pendingBalance = orders
    .filter((o) => !['entregado', 'cancelado'].includes(o.status))
    .reduce((s, o) => s + Math.max(0, o.price - o.deposit), 0);

  const advance = async (o: BakeryOrder) => {
    const flow: BakeryStatus[] = ['pendiente', 'en_proceso', 'listo', 'entregado'];
    const next = flow[flow.indexOf(o.status) + 1];
    if (!next) return;
    await db.bakery.upsert({ ...o, status: next, deposit: next === 'entregado' ? o.price : o.deposit });
    toast(`R-${pad(o.folio)}: ${BAKERY_STATUS[next]}`);
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1>Repostería</h1>
        <button className="btn btn-primary" onClick={() => setEditing('new')}>
          <Icon name="plus" size={18} /> Nuevo pedido
        </button>
      </div>

      <div className="stats">
        <div className="stat">
          <span className="stat-label">Entregas hoy</span>
          <strong>{orders.filter((o) => o.deliveryDate.startsWith(today) && o.status !== 'cancelado').length}</strong>
        </div>
        <div className="stat">
          <span className="stat-label">Pedidos activos</span>
          <strong>{orders.filter((o) => !['entregado', 'cancelado'].includes(o.status)).length}</strong>
        </div>
        <div className="stat">
          <span className="stat-label">Saldo por cobrar</span>
          <strong>{fmtMoney(pendingBalance)}</strong>
        </div>
      </div>

      <div className="toolbar">
        <div className="segmented">
          <button className={view === 'activos' ? 'active' : ''} onClick={() => setView('activos')}>
            Activos
          </button>
          <button className={view === 'todos' ? 'active' : ''} onClick={() => setView('todos')}>
            Todos
          </button>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="empty">
          <Icon name="cake" size={40} />
          <p>No hay pedidos {view === 'activos' ? 'activos' : ''}.</p>
        </div>
      ) : (
        <div className="list">
          {list.map((o) => {
            const late = o.deliveryDate < localInput(new Date()) && !['entregado', 'cancelado'].includes(o.status);
            return (
              <article key={o.id} className={`list-item ${late ? 'is-late' : ''}`}>
                <div className="list-main" onClick={() => setEditing(o)} role="button" tabIndex={0}>
                  {o.image && <img className="thumb" src={o.image} alt="" />}
                  <div className="grow">
                    <strong>
                      R-{pad(o.folio)} · {o.product} · {o.clientName}
                    </strong>
                    <span className="muted small">
                      {[o.flavor, o.servings].filter(Boolean).join(' · ')}
                    </span>
                    <span className={`small ${late ? 'text-danger' : ''}`}>
                      Entrega: {fmtDateTime(o.deliveryDate)} {late && '(atrasado)'}
                    </span>
                  </div>
                  <div className="list-right">
                    <strong>{fmtMoney(o.price)}</strong>
                    {o.price - o.deposit > 0 && <span className="small muted">Resta {fmtMoney(o.price - o.deposit)}</span>}
                    <span className={`badge badge-b-${o.status}`}>{BAKERY_STATUS[o.status]}</span>
                  </div>
                </div>
                {!['entregado', 'cancelado'].includes(o.status) && (
                  <div className="list-actions">
                    <button className="btn btn-sm" onClick={() => advance(o)}>
                      Marcar como{' '}
                      {BAKERY_STATUS[(['en_proceso', 'listo', 'entregado'] as BakeryStatus[])[['pendiente', 'en_proceso', 'listo'].indexOf(o.status)]]}
                    </button>
                    {o.clientPhone && (
                      <a
                        className="btn btn-sm btn-ghost"
                        href={`https://wa.me/${o.clientPhone.replace(/\D/g, '').replace(/^(\d{10})$/, '52$1')}?text=${encodeURIComponent(
                          `Hola ${o.clientName}, te escribimos de CATS Studio sobre tu pedido R-${pad(o.folio)}.`,
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        WhatsApp
                      </a>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {editing && <OrderForm initial={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
