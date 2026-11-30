import { useMemo, useState } from 'react';
import { db, now, uid } from '../data/db';
import type { Client, Sale } from '../data/types';
import { useData } from '../data/useData';
import { useAuth } from '../auth/AuthContext';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { fmtDate, fmtMoney, normalize, pad } from '../utils/format';

function ClientForm({ initial, onClose }: { initial: Client; onClose: () => void }) {
  const toast = useToast();
  const [c, setC] = useState(initial);
  const [sales] = useData(async () => (await db.sales.list()).filter((s) => s.clientId === initial.id).sort((a, b) => b.date.localeCompare(a.date)), [] as Sale[]);
  const total = sales.reduce((s, x) => s + x.total, 0);

  const save = async () => {
    if (!c.name.trim()) return;
    await db.clients.upsert({ ...c, name: c.name.trim() });
    toast('Cliente guardado');
    onClose();
  };

  return (
    <Modal
      title={initial.name ? initial.name : 'Nuevo cliente'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" onClick={save} disabled={!c.name.trim()}>
            Guardar
          </button>
        </>
      }
    >
      <div className="form">
        <label className="field">
          <span className="label">
            Nombre <b className="req">*</b>
          </span>
          <input value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} />
        </label>
        <div className="row-2">
          <label className="field">
            <span className="label">Teléfono</span>
            <input type="tel" value={c.phone} onChange={(e) => setC({ ...c, phone: e.target.value })} />
          </label>
          <label className="field">
            <span className="label">Correo</span>
            <input type="email" value={c.email} onChange={(e) => setC({ ...c, email: e.target.value })} />
          </label>
        </div>
        <label className="field">
          <span className="label">Notas</span>
          <textarea rows={2} value={c.notes} onChange={(e) => setC({ ...c, notes: e.target.value })} placeholder="Gustos, fechas importantes, tallas…" />
        </label>
        {sales.length > 0 && (
          <>
            <h3>
              Compras ({sales.length}) · {fmtMoney(total)}
            </h3>
            <ul className="mini-list">
              {sales.slice(0, 10).map((s) => (
                <li key={s.id}>
                  <span>
                    V-{pad(s.folio)} · {fmtDate(s.date)}
                  </span>
                  <strong>{fmtMoney(s.total)}</strong>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Modal>
  );
}

export default function Clients() {
  const { isOwner } = useAuth();
  const toast = useToast();
  const [clients] = useData(() => db.clients.list(), [] as Client[]);
  const [sales] = useData(() => db.sales.list(), [] as Sale[]);
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Client | null>(null);

  const totals = useMemo(() => {
    const m = new Map<string, { n: number; t: number }>();
    for (const s of sales) if (s.clientId) {
      const cur = m.get(s.clientId) ?? { n: 0, t: 0 };
      cur.n++;
      cur.t += s.total;
      m.set(s.clientId, cur);
    }
    return m;
  }, [sales]);

  const list = clients
    .filter((c) => !q || normalize(`${c.name} ${c.phone} ${c.email}`).includes(normalize(q)))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="page">
      <div className="page-head">
        <h1>Clientes</h1>
        <button className="btn btn-primary" onClick={() => setEditing({ id: uid(), name: '', phone: '', email: '', notes: '', createdAt: now() })}>
          <Icon name="plus" size={18} /> Nuevo cliente
        </button>
      </div>
      <p className="muted small">Los clientes también se registran solos al hacer una venta, cotización o pedido.</p>
      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={18} />
          <input placeholder="Buscar cliente" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      {list.length === 0 ? (
        <div className="empty">
          <Icon name="users" size={40} />
          <p>{clients.length ? 'No hay resultados.' : 'Aún no hay clientes.'}</p>
        </div>
      ) : (
        <div className="list">
          {list.map((c) => {
            const t = totals.get(c.id);
            return (
              <article key={c.id} className="list-item">
                <div className="list-main" onClick={() => setEditing(c)} role="button" tabIndex={0}>
                  <span className="avatar avatar-lg">{c.name.slice(0, 1).toUpperCase()}</span>
                  <div className="grow">
                    <strong>{c.name}</strong>
                    <span className="muted small">{[c.phone, c.email].filter(Boolean).join(' · ') || 'Sin contacto'}</span>
                  </div>
                  <div className="list-right">
                    <strong>{fmtMoney(t?.t ?? 0)}</strong>
                    <span className="muted small">{t?.n ?? 0} compra(s)</span>
                  </div>
                  {isOwner && (
                    <button
                      className="icon-btn danger"
                      aria-label="Eliminar"
                      onClick={async (e) => {
                        e.stopPropagation();
                        if (confirm(`¿Eliminar a ${c.name}? Sus ventas se conservan.`)) {
                          await db.clients.remove(c.id);
                          toast('Cliente eliminado');
                        }
                      }}
                    >
                      <Icon name="trash" size={18} />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      {editing && <ClientForm initial={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
