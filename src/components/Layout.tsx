import { Suspense, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { Icon } from './Icon';

interface NavItem {
  to: string;
  label: string;
  icon: string;
  ownerOnly?: boolean;
}

const NAV: NavItem[] = [
  { to: '/', label: 'Inicio', icon: 'home' },
  { to: '/venta', label: 'Venta', icon: 'cart' },
  { to: '/inventario', label: 'Inventario', icon: 'box' },
  { to: '/cotizaciones', label: 'Cotizaciones', icon: 'file' },
  { to: '/reposteria', label: 'Repostería', icon: 'cake' },
  { to: '/clientes', label: 'Clientes', icon: 'users' },
  { to: '/reportes', label: 'Reportes', icon: 'chart', ownerOnly: true },
];
const MOBILE_MAIN = ['/', '/venta', '/inventario', '/cotizaciones'];

function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const close = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('touchstart', close);
    };
  }, []);

  if (!user) return null;
  const initials = user.name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="user-menu" ref={ref}>
      <button className="user-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="avatar">{initials}</span>
        <span className="user-name">{user.name}</span>
        <Icon name="chevron" size={16} />
      </button>
      {open && (
        <div className="dropdown">
          <div className="dropdown-head">
            <strong>{user.name}</strong>
            <span className="muted small">
              @{user.username} · {user.role === 'owner' ? 'Dueño' : 'Empleado'}
            </span>
          </div>
          <button
            onClick={() => {
              setOpen(false);
              navigate('/ajustes');
            }}
          >
            <Icon name="settings" size={18} /> Ajustes
          </button>
          <button
            className="danger"
            onClick={() => {
              setOpen(false);
              logout();
            }}
          >
            <Icon name="logout" size={18} /> Cerrar sesión
          </button>
        </div>
      )}
    </div>
  );
}

export function Layout() {
  const { isOwner } = useAuth();
  const [more, setMore] = useState(false);
  const location = useLocation();
  const items = NAV.filter((n) => !n.ownerOnly || isOwner);
  const mainItems = items.filter((n) => MOBILE_MAIN.includes(n.to));
  const moreItems = items.filter((n) => !MOBILE_MAIN.includes(n.to));
  const moreActive = moreItems.some((n) => location.pathname.startsWith(n.to));

  useEffect(() => setMore(false), [location.pathname]);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <img src="./icon.svg" alt="" width={32} height={32} />
          <span>CATS Studio</span>
        </div>
        <UserMenu />
      </header>

      <aside className="sidebar">
        <nav>
          {items.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className="side-link">
              <Icon name={n.icon} /> {n.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <main className="content">
        <Suspense fallback={<p className="muted">Cargando…</p>}>
          <Outlet />
        </Suspense>
      </main>

      <nav className="bottombar">
        {mainItems.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className="bottom-link">
            <Icon name={n.icon} size={22} />
            <span>{n.label}</span>
          </NavLink>
        ))}
        <button className={`bottom-link ${moreActive ? 'active' : ''}`} onClick={() => setMore(true)}>
          <Icon name="more" size={22} />
          <span>Más</span>
        </button>
      </nav>

      {more && (
        <div className="sheet-backdrop" onClick={() => setMore(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            {moreItems.map((n) => (
              <NavLink key={n.to} to={n.to} className="sheet-link">
                <Icon name={n.icon} /> {n.label}
              </NavLink>
            ))}
            <NavLink to="/ajustes" className="sheet-link">
              <Icon name="settings" /> Ajustes
            </NavLink>
          </div>
        </div>
      )}
    </div>
  );
}
