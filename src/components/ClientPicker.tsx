import { useMemo, useState } from 'react';
import { db, now, uid } from '../data/db';
import type { Client } from '../data/types';
import { useData } from '../data/useData';
import { normalize } from '../utils/format';

export interface ClientValue {
  clientId?: string;
  name: string;
  phone: string;
  email: string;
}

export const emptyClient: ClientValue = { name: '', phone: '', email: '' };

/**
 * Guarda el cliente en la base de datos si es nuevo (o actualiza su contacto)
 * y devuelve su id. Así la lista de clientes crece sola con cada venta,
 * cotización o pedido.
 */
export async function ensureClient(v: ClientValue): Promise<string | undefined> {
  const name = v.name.trim();
  if (!name) return undefined;
  const all = await db.clients.list();
  const existing =
    (v.clientId && all.find((c) => c.id === v.clientId)) ||
    all.find((c) => normalize(c.name) === normalize(name));
  if (existing) {
    const updated: Client = {
      ...existing,
      phone: v.phone.trim() || existing.phone,
      email: v.email.trim() || existing.email,
    };
    if (updated.phone !== existing.phone || updated.email !== existing.email) {
      await db.clients.upsert(updated);
    }
    return existing.id;
  }
  const c: Client = {
    id: uid(),
    name,
    phone: v.phone.trim(),
    email: v.email.trim(),
    notes: '',
    createdAt: now(),
  };
  await db.clients.upsert(c);
  return c.id;
}

interface Props {
  value: ClientValue;
  onChange: (v: ClientValue) => void;
  showEmail?: boolean;
  required?: boolean;
}

export function ClientPicker({ value, onChange, showEmail = true, required }: Props) {
  const [clients] = useData(() => db.clients.list(), [] as Client[]);
  const [focus, setFocus] = useState(false);

  const matches = useMemo(() => {
    const q = normalize(value.name.trim());
    if (!q) return [];
    return clients
      .filter((c) => normalize(c.name).includes(q) || c.phone.includes(q))
      .slice(0, 6);
  }, [clients, value.name]);

  return (
    <div className="client-picker">
      <label className="field autocomplete">
        <span className="label">
          Cliente {required && <b className="req">*</b>}
        </span>
        <input
          value={value.name}
          placeholder="Nombre del cliente (o déjalo vacío: Público general)"
          onChange={(e) => onChange({ ...value, clientId: undefined, name: e.target.value })}
          onFocus={() => setFocus(true)}
          onBlur={() => setTimeout(() => setFocus(false), 150)}
          required={required}
        />
        {focus && matches.length > 0 && !value.clientId && (
          <div className="suggestions">
            {matches.map((c) => (
              <button
                type="button"
                key={c.id}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange({ clientId: c.id, name: c.name, phone: c.phone, email: c.email });
                  setFocus(false);
                }}
              >
                <strong>{c.name}</strong>
                <span className="muted small">{c.phone}</span>
              </button>
            ))}
          </div>
        )}
      </label>
      <div className="row-2">
        <label className="field">
          <span className="label">Teléfono</span>
          <input
            type="tel"
            inputMode="tel"
            value={value.phone}
            onChange={(e) => onChange({ ...value, phone: e.target.value })}
          />
        </label>
        {showEmail && (
          <label className="field">
            <span className="label">Correo</span>
            <input
              type="email"
              value={value.email}
              onChange={(e) => onChange({ ...value, email: e.target.value })}
            />
          </label>
        )}
      </div>
    </div>
  );
}
