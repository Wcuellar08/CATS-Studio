import { useMemo, useState } from 'react';
import { db, getSettings, nextFolio, now, uid } from '../data/db';
import type { LineItem, Product, Quote, QuoteStatus } from '../data/types';
import { useData } from '../data/useData';
import { useAuth } from '../auth/AuthContext';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { ClientPicker, ensureClient, type ClientValue } from '../components/ClientPicker';
import { fmtDate, fmtMoney, normalize, pad, toNumber } from '../utils/format';
import { buildQuotePdf, quoteFileName } from '../utils/pdf';
import { downloadBlob, shareOrDownload } from '../utils/image';
import { isWholesale, unitPriceFor } from '../data/pricing';

const STATUS: Record<QuoteStatus, string> = {
  pendiente: 'Pendiente',
  aceptada: 'Aceptada',
  rechazada: 'Rechazada',
};

interface EditLine extends LineItem {
  key: string;
  priceStr: string;
}

async function sharePdf(q: Quote) {
  const blob = buildQuotePdf(q, await getSettings());
  const file = new File([blob], quoteFileName(q), { type: 'application/pdf' });
  await shareOrDownload(file, `Cotización ${pad(q.folio)}`, `Cotización ${pad(q.folio)} - ${q.clientName}`);
}

async function downloadPdf(q: Quote) {
  downloadBlob(buildQuotePdf(q, await getSettings()), quoteFileName(q));
}

function QuoteEditor({ initial, onClose }: { initial: Quote | null; onClose: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const [products] = useData(() => db.products.list(), [] as Product[]);
  const [settings] = useData(getSettings, null);
  const [client, setClient] = useState<ClientValue>({
    clientId: initial?.clientId,
    name: initial?.clientName ?? '',
    phone: initial?.clientPhone ?? '',
    email: initial?.clientEmail ?? '',
  });
  const [lines, setLines] = useState<EditLine[]>(
    initial?.items.map((it) => ({ ...it, key: uid(), priceStr: String(it.unitPrice) })) ?? [],
  );
  const [discountStr, setDiscountStr] = useState(initial?.discount ? String(initial.discount) : '');
  const [notes, setNotes] = useState<string | null>(initial?.notes ?? null);
  const [validDays, setValidDays] = useState<number | null>(initial?.validDays ?? null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const matches = useMemo(() => {
    const n = normalize(search);
    if (!n) return [];
    return products.filter((p) => normalize(`${p.name} ${p.sku}`).includes(n)).slice(0, 6);
  }, [products, search]);

  const subtotal = lines.reduce((s, l) => s + l.qty * toNumber(l.priceStr), 0);
  const discount = Math.min(subtotal, toNumber(discountStr));

  const addProduct = (p: Product) => {
    setLines((ls) => [...ls, { key: uid(), productId: p.id, name: p.name, qty: 1, unitPrice: p.price, unitCost: p.cost, priceStr: String(p.price) }]);
    setSearch('');
  };
  const addCustom = () => {
    setLines((ls) => [...ls, { key: uid(), name: search.trim(), qty: 1, unitPrice: 0, unitCost: 0, priceStr: '' }]);
    setSearch('');
  };
  const update = (key: string, patch: Partial<EditLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  /** Cambia la cantidad y, si el precio no se editó a mano, aplica mayoreo o precio normal. */
  const changeQty = (l: EditLine, qty: number) => {
    const p = l.productId ? products.find((x) => x.id === l.productId) : undefined;
    if (!p) return update(l.key, { qty });
    const auto = [p.price, p.wholesalePrice].filter(Boolean).map(String);
    const isAuto = auto.includes(String(toNumber(l.priceStr)));
    update(l.key, isAuto ? { qty, priceStr: String(unitPriceFor(p, qty)) } : { qty });
  };
  const lineIsWholesale = (l: EditLine) => {
    const p = l.productId ? products.find((x) => x.id === l.productId) : undefined;
    return !!p && isWholesale(p, l.qty) && toNumber(l.priceStr) === p.wholesalePrice;
  };

  const save = async (thenShare: boolean) => {
    setError('');
    if (!client.name.trim()) return setError('Escribe el nombre del cliente.');
    const items = lines
      .filter((l) => l.name.trim() && l.qty > 0)
      .map(({ productId, name, qty, priceStr, unitCost }) => ({ productId, name: name.trim(), qty, unitPrice: toNumber(priceStr), unitCost }));
    if (!items.length) return setError('Agrega al menos un concepto.');
    setBusy(true);
    try {
      const clientId = await ensureClient(client);
      const q: Quote = {
        id: initial?.id ?? uid(),
        folio: initial?.folio ?? (await nextFolio('quote')),
        date: initial?.date ?? now(),
        validDays: validDays ?? settings?.quoteValidDays ?? 15,
        clientId,
        clientName: client.name.trim(),
        clientPhone: client.phone.trim(),
        clientEmail: client.email.trim(),
        items,
        subtotal,
        discount,
        total: subtotal - discount,
        notes: notes ?? settings?.quoteNotes ?? '',
        status: initial?.status ?? 'pendiente',
        userName: initial?.userName ?? user!.name,
      };
      await db.quotes.upsert(q);
      toast(`Cotización ${pad(q.folio)} guardada`);
      if (thenShare) await sharePdf(q);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      wide
      title={initial ? `Cotización ${pad(initial.folio)}` : 'Nueva cotización'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={() => save(false)} disabled={busy}>
            Guardar
          </button>
          <button className="btn btn-primary" onClick={() => save(true)} disabled={busy}>
            <Icon name="share" size={18} /> Guardar y enviar PDF
          </button>
        </>
      }
    >
      <div className="form">
        <ClientPicker value={client} onChange={setClient} required />

        <div className="field autocomplete">
          <span className="label">Agregar concepto</span>
          <div className="search">
            <Icon name="search" size={18} />
            <input
              placeholder="Busca un artículo del inventario o escribe un concepto"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (matches[0]) addProduct(matches[0]);
                  else if (search.trim()) addCustom();
                }
              }}
            />
          </div>
          {search.trim() && (
            <div className="suggestions">
              {matches.map((p) => (
                <button type="button" key={p.id} onClick={() => addProduct(p)}>
                  <strong>{p.name}</strong>
                  <span className="muted small">{fmtMoney(p.price)}</span>
                </button>
              ))}
              <button type="button" onClick={addCustom}>
                <span>
                  <Icon name="plus" size={14} /> Agregar “{search.trim()}” como concepto libre
                </span>
              </button>
            </div>
          )}
        </div>

        {lines.length > 0 && (
          <div className="quote-lines">
            {lines.map((l) => (
              <div className="quote-line" key={l.key}>
                <input className="ql-name" value={l.name} onChange={(e) => update(l.key, { name: e.target.value })} placeholder="Descripción" />
                <label className="ql-qty">
                  <span className="label small">Cant.</span>
                  <input type="number" inputMode="numeric" min={1} value={l.qty} onChange={(e) => changeQty(l, Math.max(0, parseInt(e.target.value) || 0))} />
                </label>
                <label className="ql-price">
                  <span className="label small">Precio</span>
                  <input inputMode="decimal" value={l.priceStr} onChange={(e) => update(l.key, { priceStr: e.target.value })} placeholder="0.00" />
                </label>
                <strong className="ql-total">
                  {fmtMoney(l.qty * toNumber(l.priceStr))}
                  {lineIsWholesale(l) && <span className="badge badge-ok badge-inline">Mayorista</span>}
                </strong>
                <button className="icon-btn danger" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label="Quitar">
                  <Icon name="trash" size={18} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="row-2">
          <label className="field">
            <span className="label">Descuento (Q)</span>
            <input inputMode="decimal" value={discountStr} onChange={(e) => setDiscountStr(e.target.value)} placeholder="0.00" />
          </label>
          <label className="field">
            <span className="label">Vigencia (días)</span>
            <input type="number" min={1} value={validDays ?? settings?.quoteValidDays ?? 15} onChange={(e) => setValidDays(parseInt(e.target.value) || 1)} />
          </label>
        </div>
        <label className="field">
          <span className="label">Notas y condiciones</span>
          <textarea rows={3} value={notes ?? settings?.quoteNotes ?? ''} onChange={(e) => setNotes(e.target.value)} />
        </label>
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
            <span>{fmtMoney(subtotal - discount)}</span>
          </div>
        </div>
        {error && <p className="alert alert-error">{error}</p>}
      </div>
    </Modal>
  );
}

export default function Quotes() {
  const toast = useToast();
  const [quotes] = useData(async () => (await db.quotes.list()).sort((a, b) => b.folio - a.folio), [] as Quote[]);
  const [editing, setEditing] = useState<Quote | null | 'new'>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'' | QuoteStatus>('');

  const list = quotes.filter(
    (x) => (!status || x.status === status) && (!q || normalize(`${x.clientName} ${pad(x.folio)}`).includes(normalize(q))),
  );

  const setQuoteStatus = async (x: Quote, s: QuoteStatus) => {
    await db.quotes.upsert({ ...x, status: s });
    toast(`Cotización marcada como ${STATUS[s].toLowerCase()}`);
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1>Cotizaciones</h1>
        <button className="btn btn-primary" onClick={() => setEditing('new')}>
          <Icon name="plus" size={18} /> Nueva cotización
        </button>
      </div>

      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={18} />
          <input placeholder="Buscar por cliente o folio" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value as QuoteStatus | '')}>
          <option value="">Todos los estados</option>
          {Object.entries(STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>

      {list.length === 0 ? (
        <div className="empty">
          <Icon name="file" size={40} />
          <p>{quotes.length ? 'No hay resultados.' : 'Aún no hay cotizaciones.'}</p>
        </div>
      ) : (
        <div className="list">
          {list.map((x) => (
            <article key={x.id} className="list-item">
              <div className="list-main" onClick={() => setEditing(x)} role="button" tabIndex={0}>
                <div>
                  <strong>
                    #{pad(x.folio)} · {x.clientName}
                  </strong>
                  <span className="muted small">
                    {fmtDate(x.date)} · {x.items.length} concepto(s)
                  </span>
                </div>
                <div className="list-right">
                  <strong>{fmtMoney(x.total)}</strong>
                  <span className={`badge badge-${x.status}`}>{STATUS[x.status]}</span>
                </div>
              </div>
              <div className="list-actions">
                <button className="btn btn-sm" onClick={() => sharePdf(x)}>
                  <Icon name="share" size={16} /> Enviar PDF
                </button>
                <button className="btn btn-sm btn-ghost" onClick={() => downloadPdf(x)}>
                  <Icon name="download" size={16} /> Descargar
                </button>
                <select className="select-sm" value={x.status} onChange={(e) => setQuoteStatus(x, e.target.value as QuoteStatus)}>
                  {Object.entries(STATUS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <button
                  className="icon-btn danger"
                  aria-label="Eliminar"
                  onClick={async () => {
                    if (confirm(`¿Eliminar la cotización #${pad(x.folio)}?`)) {
                      await db.quotes.remove(x.id);
                      toast('Cotización eliminada');
                    }
                  }}
                >
                  <Icon name="trash" size={18} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {editing && <QuoteEditor initial={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
