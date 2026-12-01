import { useEffect, useRef, useState } from 'react';
import { db, exportBackup, getSettings, importBackup, now, saveSettings, uid } from '../data/db';
import type { BusinessSettings, Category, Product, Role, User } from '../data/types';
import { cleanCode, createCategory, listCategories, suggestCode } from '../data/categories';
import { normalize } from '../utils/format';
import { useData } from '../data/useData';
import { hashPassword, useAuth } from '../auth/AuthContext';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { ImagePicker } from '../components/ImagePicker';
import { useToast } from '../components/Toast';
import { downloadBlob } from '../utils/image';
import { fmtDate } from '../utils/format';

function UserForm({ initial, onClose }: { initial: User | null; onClose: () => void }) {
  const toast = useToast();
  const { user: me } = useAuth();
  const [name, setName] = useState(initial?.name ?? '');
  const [username, setUsername] = useState(initial?.username ?? '');
  const [role, setRole] = useState<Role>(initial?.role ?? 'employee');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const isMe = initial?.id === me?.id;

  const save = async () => {
    setError('');
    const uname = username.trim().toLowerCase();
    if (!name.trim() || !uname) return setError('Nombre y usuario son obligatorios.');
    if (!/^[a-z0-9._-]{3,}$/.test(uname)) return setError('El usuario debe tener mínimo 3 caracteres (letras, números, punto o guion).');
    if (!initial && password.length < 6) return setError('La contraseña debe tener al menos 6 caracteres.');
    if (initial && password && password.length < 6) return setError('La contraseña debe tener al menos 6 caracteres.');
    const all = await db.users.list();
    if (all.some((u) => u.username === uname && u.id !== initial?.id)) return setError('Ese nombre de usuario ya existe.');
    if (initial?.role === 'owner' && role !== 'owner' && all.filter((u) => u.role === 'owner' && u.active).length <= 1) {
      return setError('Debe existir al menos un usuario Dueño.');
    }
    // Si cambia el usuario hay que volver a calcular la contraseña
    if (initial && uname !== initial.username && !password) {
      return setError('Al cambiar el nombre de usuario escribe también una nueva contraseña.');
    }
    const u: User = {
      id: initial?.id ?? uid(),
      name: name.trim(),
      username: uname,
      role,
      active: initial?.active ?? true,
      createdAt: initial?.createdAt ?? now(),
      passwordHash: password ? hashPassword(uname, password) : initial!.passwordHash,
    };
    await db.users.upsert(u);
    toast(initial ? (password ? 'Usuario actualizado y contraseña restablecida' : 'Usuario actualizado') : 'Usuario creado');
    onClose();
  };

  return (
    <Modal
      title={initial ? `Editar: ${initial.name}` : 'Nuevo usuario'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" onClick={save}>
            Guardar
          </button>
        </>
      }
    >
      <div className="form">
        <label className="field">
          <span className="label">Nombre a mostrar</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Ana López" />
        </label>
        <label className="field">
          <span className="label">Usuario (para iniciar sesión)</span>
          <input value={username} autoCapitalize="none" onChange={(e) => setUsername(e.target.value)} placeholder="ej. ana" />
        </label>
        <label className="field">
          <span className="label">Rol</span>
          <select value={role} onChange={(e) => setRole(e.target.value as Role)} disabled={isMe}>
            <option value="employee">Empleado</option>
            <option value="owner">Dueño (acceso total)</option>
          </select>
        </label>
        <label className="field">
          <span className="label">{initial ? 'Nueva contraseña (dejar vacío para no cambiar)' : 'Contraseña'}</span>
          <input type="text" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo 6 caracteres" />
        </label>
        {error && <p className="alert alert-error">{error}</p>}
      </div>
    </Modal>
  );
}

function UsersSection() {
  const toast = useToast();
  const { user: me } = useAuth();
  const [users] = useData(async () => (await db.users.list()).sort((a, b) => a.name.localeCompare(b.name)), [] as User[]);
  const [editing, setEditing] = useState<User | null | 'new'>(null);

  const toggleActive = async (u: User) => {
    if (u.id === me?.id) return;
    await db.users.upsert({ ...u, active: !u.active });
    toast(u.active ? 'Usuario desactivado' : 'Usuario activado');
  };

  return (
    <section className="card">
      <div className="card-head">
        <h2>Usuarios</h2>
        <button className="btn btn-sm btn-primary" onClick={() => setEditing('new')}>
          <Icon name="plus" size={16} /> Nuevo usuario
        </button>
      </div>
      <p className="muted small">Solo tú (dueño) puedes crear usuarios y restablecer contraseñas.</p>
      <ul className="user-list">
        {users.map((u) => (
          <li key={u.id} className={u.active ? '' : 'is-disabled'}>
            <span className="avatar">{u.name.slice(0, 1).toUpperCase()}</span>
            <div className="grow">
              <strong>
                {u.name} {u.id === me?.id && <span className="muted small">(tú)</span>}
              </strong>
              <span className="muted small">
                @{u.username} · {u.role === 'owner' ? 'Dueño' : 'Empleado'} · desde {fmtDate(u.createdAt)}
                {!u.active && ' · Desactivado'}
              </span>
            </div>
            <button className="btn btn-sm" onClick={() => setEditing(u)}>
              <Icon name="edit" size={16} /> Editar
            </button>
            {u.id !== me?.id && (
              <button className="btn btn-sm btn-ghost" onClick={() => toggleActive(u)}>
                {u.active ? 'Desactivar' : 'Activar'}
              </button>
            )}
          </li>
        ))}
      </ul>
      {editing && <UserForm initial={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

function CategoryRow({ c, count, all }: { c: Category; count: number; all: Category[] }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(c.name);
  const [code, setCode] = useState(c.code);
  const [error, setError] = useState('');

  const save = async () => {
    setError('');
    const n = name.trim();
    const k = cleanCode(code);
    if (!n) return setError('Escribe el nombre.');
    if (all.some((x) => x.id !== c.id && normalize(x.name) === normalize(n))) return setError('Ya existe esa categoría.');
    if (k.length < 2) return setError('El código debe tener al menos 2 letras.');
    if (all.some((x) => x.id !== c.id && x.code === k)) return setError(`El código ${k} ya lo usa otra categoría.`);
    await db.categories.upsert({ ...c, name: n, code: count ? c.code : k });
    if (n !== c.name) {
      const products = (await db.products.list()).filter((p) => p.categoryId === c.id);
      await db.products.upsertMany(products.map((p) => ({ ...p, category: n })));
    }
    setEditing(false);
    toast('Categoría actualizada');
  };

  if (!editing) {
    return (
      <li>
        <span className="code-chip">{c.code}</span>
        <div className="grow">
          <strong>{c.name}</strong>
          <span className="muted small">{count} artículo(s)</span>
        </div>
        <button className="btn btn-sm" onClick={() => setEditing(true)}>
          <Icon name="edit" size={16} /> Editar
        </button>
        {count === 0 && (
          <button
            className="icon-btn danger"
            aria-label="Eliminar"
            onClick={async () => {
              if (confirm(`¿Eliminar la categoría ${c.name}?`)) {
                await db.categories.remove(c.id);
                toast('Categoría eliminada');
              }
            }}
          >
            <Icon name="trash" size={18} />
          </button>
        )}
      </li>
    );
  }
  return (
    <li className="col">
      <div className="row-2">
        <label className="field">
          <span className="label">Nombre</span>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          <span className="label">Código del SKU</span>
          <input value={count ? c.code : code} disabled={count > 0} onChange={(e) => setCode(cleanCode(e.target.value))} />
        </label>
      </div>
      {count > 0 && <p className="muted small">El código no se puede cambiar porque ya hay artículos con SKU {c.code}-….</p>}
      {error && <p className="alert alert-error">{error}</p>}
      <div className="btn-row">
        <button className="btn btn-sm btn-primary" onClick={save}>
          Guardar
        </button>
        <button className="btn btn-sm btn-ghost" onClick={() => setEditing(false)}>
          Cancelar
        </button>
      </div>
    </li>
  );
}

function CategoriesSection() {
  const toast = useToast();
  const [cats] = useData(listCategories, [] as Category[]);
  const [products] = useData(() => db.products.list(), [] as Product[]);
  const [name, setName] = useState('');
  const [code, setCode] = useState<string | null>(null);
  const shownCode = code ?? (name.trim() ? suggestCode(name, cats.map((c) => c.code)) : '');

  return (
    <section className="card">
      <h2>Categorías de productos</h2>
      <p className="muted small">
        Cada categoría tiene un código con el que se arma el SKU automático de sus artículos (ej. TAZ-0001).
      </p>
      <ul className="user-list">
        {cats.map((c) => (
          <CategoryRow key={c.id} c={c} all={cats} count={products.filter((p) => p.categoryId === c.id).length} />
        ))}
      </ul>
      <div className="cat-add">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nueva categoría (ej. Playeras)" />
        <input className="cat-code" value={shownCode} onChange={(e) => setCode(cleanCode(e.target.value))} placeholder="Código" />
        <button
          className="btn btn-primary"
          disabled={!name.trim()}
          onClick={async () => {
            try {
              await createCategory(name, shownCode);
              setName('');
              setCode(null);
              toast('Categoría agregada');
            } catch (e) {
              toast((e as Error).message, 'error');
            }
          }}
        >
          <Icon name="plus" size={18} /> Agregar
        </button>
      </div>
    </section>
  );
}

function BusinessSection() {
  const toast = useToast();
  const [s, setS] = useState<BusinessSettings | null>(null);
  useEffect(() => {
    getSettings().then(setS);
  }, []);
  if (!s) return null;

  return (
    <section className="card">
      <h2>Datos del negocio</h2>
      <p className="muted small">Se usan en las cotizaciones PDF y en las etiquetas.</p>
      <div className="form">
        <div className="row-2">
          <label className="field">
            <span className="label">Nombre del negocio</span>
            <input value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} />
          </label>
          <label className="field">
            <span className="label">Teléfono / WhatsApp</span>
            <input value={s.phone} onChange={(e) => setS({ ...s, phone: e.target.value })} />
          </label>
        </div>
        <div className="row-2">
          <label className="field">
            <span className="label">Correo</span>
            <input value={s.email} onChange={(e) => setS({ ...s, email: e.target.value })} />
          </label>
          <label className="field">
            <span className="label">Dirección</span>
            <input value={s.address} onChange={(e) => setS({ ...s, address: e.target.value })} />
          </label>
        </div>
        <ImagePicker label="Logo (para el PDF)" value={s.logo} onChange={(logo) => setS({ ...s, logo })} />
        <label className="field">
          <span className="label">Notas predeterminadas de cotización</span>
          <textarea rows={3} value={s.quoteNotes} onChange={(e) => setS({ ...s, quoteNotes: e.target.value })} />
        </label>
        <label className="field">
          <span className="label">Vigencia de cotización (días)</span>
          <input type="number" min={1} value={s.quoteValidDays} onChange={(e) => setS({ ...s, quoteValidDays: parseInt(e.target.value) || 1 })} />
        </label>
        <button
          className="btn btn-primary"
          onClick={async () => {
            await saveSettings(s);
            toast('Datos del negocio guardados');
          }}
        >
          Guardar
        </button>
      </div>
    </section>
  );
}

function OwnPassword() {
  const { user } = useAuth();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState('');

  const save = async () => {
    setError('');
    const u = await db.users.get(user!.id);
    if (!u || u.passwordHash !== hashPassword(u.username, current)) return setError('La contraseña actual no es correcta.');
    if (next.length < 6) return setError('La nueva contraseña debe tener al menos 6 caracteres.');
    await db.users.upsert({ ...u, passwordHash: hashPassword(u.username, next) });
    setCurrent('');
    setNext('');
    toast('Contraseña actualizada');
  };

  return (
    <section className="card">
      <h2>Mi contraseña</h2>
      <div className="form">
        <div className="row-2">
          <label className="field">
            <span className="label">Contraseña actual</span>
            <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </label>
          <label className="field">
            <span className="label">Nueva contraseña</span>
            <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          </label>
        </div>
        {error && <p className="alert alert-error">{error}</p>}
        <button className="btn" onClick={save} disabled={!current || !next}>
          Cambiar contraseña
        </button>
      </div>
    </section>
  );
}

function BackupSection() {
  const toast = useToast();
  const ref = useRef<HTMLInputElement>(null);
  return (
    <section className="card">
      <h2>Respaldo de datos</h2>
      <p className="muted small">
        Por ahora la información se guarda en este dispositivo. Descarga un respaldo con frecuencia; cuando conectemos
        Firebase los datos se compartirán entre todos los dispositivos.
      </p>
      <div className="btn-row">
        <button
          className="btn"
          onClick={async () => {
            const json = await exportBackup();
            downloadBlob(new Blob([json], { type: 'application/json' }), `cats-studio-respaldo-${new Date().toISOString().slice(0, 10)}.json`);
          }}
        >
          <Icon name="download" size={18} /> Descargar respaldo
        </button>
        <button className="btn btn-ghost" onClick={() => ref.current?.click()}>
          Restaurar respaldo
        </button>
        <input
          ref={ref}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f || !confirm('Esto reemplazará TODOS los datos actuales por los del respaldo. ¿Continuar?')) return;
            try {
              await importBackup(await f.text());
              toast('Respaldo restaurado');
              setTimeout(() => location.reload(), 600);
            } catch (err) {
              toast((err as Error).message, 'error');
            }
          }}
        />
      </div>
    </section>
  );
}

export default function Settings() {
  const { user, isOwner, logout } = useAuth();
  if (!user) return null;

  return (
    <div className="page">
      <div className="page-head">
        <h1>Ajustes</h1>
      </div>

      <section className="card profile-card">
        <span className="avatar avatar-xl">{user.name.slice(0, 1).toUpperCase()}</span>
        <div className="grow">
          <h2>{user.name}</h2>
          <p className="muted">
            @{user.username} · {user.role === 'owner' ? 'Dueño' : 'Empleado'}
          </p>
        </div>
        <button className="btn btn-ghost" onClick={logout}>
          <Icon name="logout" size={18} /> Cerrar sesión
        </button>
      </section>

      {isOwner ? (
        <>
          <OwnPassword />
          <UsersSection />
          <CategoriesSection />
          <BusinessSection />
          <BackupSection />
        </>
      ) : (
        <section className="card">
          <h2>
            <Icon name="lock" /> Contraseña
          </h2>
          <p>
            Por seguridad, para cambiar tu contraseña debes <strong>solicitarlo al dueño</strong> del negocio. Se
            restablece desde la cuenta del dueño.
          </p>
        </section>
      )}
    </div>
  );
}
