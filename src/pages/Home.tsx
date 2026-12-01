import { Link } from 'react-router-dom';
import { db } from '../data/db';
import type { Product, Quote, Sale } from '../data/types';
import { useData } from '../data/useData';
import { useAuth } from '../auth/AuthContext';
import { inRange, summary } from '../data/analytics';
import { Icon } from '../components/Icon';
import { fmtDateTime, fmtMoney, LOCALE, pad } from '../utils/format';

export default function Home() {
  const { user, isOwner } = useAuth();
  const [sales] = useData(() => db.sales.list(), [] as Sale[]);
  const [products] = useData(() => db.products.list(), [] as Product[]);
  const [quotes] = useData(() => db.quotes.list(), [] as Quote[]);

  const today = summary(inRange(sales, 'hoy'));
  const month = summary(inRange(sales, 'mes'));
  const lowStock = products.filter((p) => p.stock <= p.minStock).sort((a, b) => a.stock - b.stock);
  const recent = sales
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);
  const pendingQuotes = quotes.filter((q) => q.status === 'pendiente').length;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>
            {greet}, {user?.name.split(' ')[0]}
          </h1>
          <p className="muted">{new Date().toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        </div>
      </div>

      <div className="quick">
        <Link to="/venta" className="quick-btn">
          <Icon name="cart" size={26} /> Vender
        </Link>
        <Link to="/inventario" className="quick-btn">
          <Icon name="box" size={26} /> Inventario
        </Link>
        <Link to="/cotizaciones" className="quick-btn">
          <Icon name="file" size={26} /> Cotizar
        </Link>
        {isOwner ? (
          <Link to="/reportes" className="quick-btn">
            <Icon name="chart" size={26} /> Reportes
          </Link>
        ) : (
          <Link to="/clientes" className="quick-btn">
            <Icon name="users" size={26} /> Clientes
          </Link>
        )}
      </div>

      <div className="stats">
        <div className="stat">
          <span className="stat-label">Ventas de hoy</span>
          <strong>{fmtMoney(today.total)}</strong>
          <span className="muted small">{today.count} ticket(s)</span>
        </div>
        {isOwner && (
          <div className="stat">
            <span className="stat-label">Ventas del mes</span>
            <strong>{fmtMoney(month.total)}</strong>
            <span className="muted small">Ganancia {fmtMoney(month.profit)}</span>
          </div>
        )}
        <div className="stat">
          <span className="stat-label">Cotizaciones pendientes</span>
          <strong>{pendingQuotes}</strong>
        </div>
        <div className="stat">
          <span className="stat-label">Stock bajo</span>
          <strong className={lowStock.length ? 'text-danger' : ''}>{lowStock.length}</strong>
        </div>
      </div>

      <div className="report-grid">
        {isOwner && (
          <section className="card placeholder-card">
            <h2>
              <Icon name="chart" /> Gráficos
            </h2>
            <p className="muted">Aquí irán los gráficos del negocio (los definimos en la siguiente etapa).</p>
          </section>
        )}
        <section className="card placeholder-card">
          <h2>
            <Icon name="bell" /> Recordatorios
          </h2>
          <p className="muted">Espacio reservado para los recordatorios (siguiente etapa).</p>
        </section>

        <section className="card">
          <h2>Últimas ventas</h2>
          {recent.length === 0 ? (
            <p className="muted">Aún no hay ventas.</p>
          ) : (
            <ul className="mini-list">
              {recent.map((s) => (
                <li key={s.id}>
                  <span>
                    V-{pad(s.folio)} · {s.clientName}
                    <span className="muted small"> · {fmtDateTime(s.date)}</span>
                  </span>
                  <strong>{fmtMoney(s.total)}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <h2>Artículos por agotarse</h2>
          {lowStock.length === 0 ? (
            <p className="muted">Todo el inventario tiene existencias suficientes.</p>
          ) : (
            <ul className="mini-list">
              {lowStock.slice(0, 8).map((p) => (
                <li key={p.id}>
                  <span>{p.name}</span>
                  <strong className={p.stock === 0 ? 'text-danger' : 'text-warn'}>{p.stock === 0 ? 'Agotado' : `${p.stock} pzs`}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
