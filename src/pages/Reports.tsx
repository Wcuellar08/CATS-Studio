import { useMemo, useState } from 'react';
import { db, getSettings } from '../data/db';
import type { Client, Product, Sale, User } from '../data/types';
import { useData } from '../data/useData';
import { clientStats, employeeStats, inRange, productStats, RANGE_LABEL, summary, type Range } from '../data/analytics';
import { fmtDate, fmtMoney } from '../utils/format';
import { exportReportXlsx } from '../utils/excel';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';

function Bar({ value, max }: { value: number; max: number }) {
  return (
    <span className="bar">
      <span style={{ width: `${max > 0 ? (value / max) * 100 : 0}%` }} />
    </span>
  );
}

export default function Reports() {
  const [sales] = useData(() => db.sales.list(), [] as Sale[]);
  const [products] = useData(() => db.products.list(), [] as Product[]);
  const [clients] = useData(() => db.clients.list(), [] as Client[]);
  const [users] = useData(() => db.users.list(), [] as User[]);
  const [exporting, setExporting] = useState(false);
  const toast = useToast();
  const [range, setRange] = useState<Range>('30d');
  const [sortBy, setSortBy] = useState<'qty' | 'revenue' | 'profit'>('qty');

  const filtered = useMemo(() => inRange(sales, range), [sales, range]);
  const sum = useMemo(() => summary(filtered), [filtered]);
  const stats = useMemo(() => productStats(filtered, products), [filtered, products]);
  const top = [...stats].sort((a, b) => b[sortBy] - a[sortBy]).filter((s) => s[sortBy] > 0).slice(0, 10);
  const bottom = [...stats].filter((s) => s.stock !== undefined).sort((a, b) => a.qty - b.qty || a.name.localeCompare(b.name)).slice(0, 10);
  const topClients = useMemo(() => clientStats(filtered, clients).slice(0, 10), [filtered, clients]);
  const maxTop = top[0]?.[sortBy] ?? 0;
  const maxClient = topClients[0]?.total ?? 0;
  const employees = useMemo(() => employeeStats(filtered, users), [filtered, users]);
  const maxEmployee = employees[0]?.total ?? 0;

  const exportExcel = async () => {
    setExporting(true);
    try {
      await exportReportXlsx({ range, sales: filtered, products, clients, users, businessName: (await getSettings()).name });
    } catch (e) {
      toast('No se pudo generar el Excel: ' + (e as Error).message, 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1>Reportes</h1>
        <div className="toolbar">
          <select value={range} onChange={(e) => setRange(e.target.value as Range)}>
            {Object.entries(RANGE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <button className="btn btn-primary" onClick={exportExcel} disabled={exporting}>
            <Icon name="download" size={18} /> {exporting ? 'Generando…' : 'Descargar Excel'}
          </button>
        </div>
      </div>

      <div className="stats">
        <div className="stat">
          <span className="stat-label">Ventas</span>
          <strong>{fmtMoney(sum.total)}</strong>
        </div>
        <div className="stat">
          <span className="stat-label">Ganancia</span>
          <strong>{fmtMoney(sum.profit)}</strong>
        </div>
        <div className="stat">
          <span className="stat-label">Tickets</span>
          <strong>{sum.count}</strong>
        </div>
        <div className="stat">
          <span className="stat-label">Ticket promedio</span>
          <strong>{fmtMoney(sum.avg)}</strong>
        </div>
        <div className="stat">
          <span className="stat-label">Piezas vendidas</span>
          <strong>{sum.pieces}</strong>
        </div>
      </div>

      <div className="report-grid">
        <section className="card">
          <div className="card-head">
            <h2>Lo más vendido</h2>
            <select className="select-sm" value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)}>
              <option value="qty">Por piezas</option>
              <option value="revenue">Por ingresos</option>
              <option value="profit">Por ganancia</option>
            </select>
          </div>
          {top.length === 0 ? (
            <p className="muted">Sin ventas en este periodo.</p>
          ) : (
            <ol className="rank">
              {top.map((s) => (
                <li key={s.key}>
                  <span className="rank-name">{s.name}</span>
                  <Bar value={s[sortBy]} max={maxTop} />
                  <strong>{sortBy === 'qty' ? `${s.qty} pzs` : fmtMoney(s[sortBy])}</strong>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="card">
          <h2>Lo menos vendido</h2>
          {bottom.length === 0 ? (
            <p className="muted">No hay artículos en inventario.</p>
          ) : (
            <ol className="rank">
              {bottom.map((s) => (
                <li key={s.key}>
                  <span className="rank-name">{s.name}</span>
                  <span className="muted small">{s.stock} en stock</span>
                  <strong className={s.qty === 0 ? 'text-danger' : ''}>{s.qty} pzs</strong>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="card">
          <h2>Mejores clientes</h2>
          {topClients.length === 0 ? (
            <p className="muted">Aún no hay ventas con cliente registrado.</p>
          ) : (
            <ol className="rank">
              {topClients.map((c) => (
                <li key={c.key}>
                  <span className="rank-name">
                    {c.name}
                    <span className="rank-sub muted small">
                      {c.purchases} compra(s) · última {fmtDate(c.last)}
                    </span>
                  </span>
                  <Bar value={c.total} max={maxClient} />
                  <strong>{fmtMoney(c.total)}</strong>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="card">
          <h2>Ventas por empleado</h2>
          {employees.length === 0 ? (
            <p className="muted">Sin ventas en este periodo.</p>
          ) : (
            <ol className="rank">
              {employees.map((e) => (
                <li key={e.key}>
                  <span className="rank-name">
                    {e.name}
                    <span className="rank-sub muted small">
                      {e.sales} venta(s) · {e.pieces} pzs · prom. {fmtMoney(e.avg)}
                    </span>
                  </span>
                  <Bar value={e.total} max={maxEmployee} />
                  <strong>{fmtMoney(e.total)}</strong>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="card">
          <h2>Formas de pago</h2>
          {Object.keys(sum.byMethod).length === 0 ? (
            <p className="muted">Sin ventas en este periodo.</p>
          ) : (
            <ol className="rank">
              {Object.entries(sum.byMethod)
                .sort((a, b) => b[1] - a[1])
                .map(([m, v]) => (
                  <li key={m}>
                    <span className="rank-name capitalize">{m}</span>
                    <Bar value={v} max={sum.total} />
                    <strong>{fmtMoney(v)}</strong>
                  </li>
                ))}
            </ol>
          )}
        </section>
      </div>
      <p className="muted small">Total de clientes registrados: {clients.length}</p>
    </div>
  );
}
