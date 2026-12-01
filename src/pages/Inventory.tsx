import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { db, getSettings, now, uid } from '../data/db';
import type { Category, Product } from '../data/types';
import { cleanCode, createCategory, listCategories, nextSku, suggestCode } from '../data/categories';
import { DEFAULT_WHOLESALE_MIN, hasWholesale, wholesaleMin } from '../data/pricing';
import { useData } from '../data/useData';
import { useAuth } from '../auth/AuthContext';
import { Modal } from '../components/Modal';
import { Icon } from '../components/Icon';
import { ImagePicker } from '../components/ImagePicker';
import { useToast } from '../components/Toast';
import { fmtMoney, normalize, toNumber } from '../utils/format';
import { buildLabel, printImages } from '../utils/qr';
import { dataUrlToFile, shareOrDownload } from '../utils/image';

const blank = (): Product => ({
  id: uid(),
  sku: '',
  name: '',
  categoryId: undefined,
  category: '',
  description: '',
  image: '',
  cost: 0,
  price: 0,
  stock: 0,
  minStock: 2,
  createdAt: now(),
  updatedAt: now(),
});

const NEW_CAT = '__nueva__';

/** Mini formulario para dar de alta una categoría sin salir del artículo. */
function NewCategory({ categories, onCreated, onCancel }: { categories: Category[]; onCreated: (c: Category) => void; onCancel: () => void }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState('');
  const shownCode = touched ? code : name.trim() ? suggestCode(name, categories.map((c) => c.code)) : '';

  const save = async () => {
    setError('');
    try {
      onCreated(await createCategory(name, shownCode));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="inline-panel">
      <strong>Nueva categoría</strong>
      <div className="row-2">
        <label className="field">
          <span className="label">Nombre</span>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Tazas, Playeras, Termos" />
        </label>
        <label className="field">
          <span className="label">Código para el SKU</span>
          <input
            value={shownCode}
            onChange={(e) => {
              setTouched(true);
              setCode(cleanCode(e.target.value));
            }}
            placeholder="TAZ"
            autoCapitalize="characters"
          />
        </label>
      </div>
      {shownCode && <p className="muted small">Los artículos de esta categoría tendrán SKU {shownCode}-0001, {shownCode}-0002…</p>}
      {error && <p className="alert alert-error">{error}</p>}
      <div className="btn-row">
        <button type="button" className="btn btn-primary btn-sm" onClick={save}>
          Agregar categoría
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

function ProductForm({ initial, onClose, onSaved }: { initial: Product; onClose: () => void; onSaved: (p: Product, isNew: boolean) => void }) {
  const [p, setP] = useState(initial);
  const [costStr, setCostStr] = useState(initial.cost ? String(initial.cost) : '');
  const [priceStr, setPriceStr] = useState(initial.price ? String(initial.price) : '');
  const [wholesaleStr, setWholesaleStr] = useState(initial.wholesalePrice ? String(initial.wholesalePrice) : '');
  const [wholesaleMinQty, setWholesaleMinQty] = useState(initial.wholesaleMinQty || DEFAULT_WHOLESALE_MIN);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const [categories, , reloadCats] = useData(listCategories, [] as Category[]);
  const [addingCat, setAddingCat] = useState(false);
  const [skuPreview, setSkuPreview] = useState(initial.sku);
  const isNew = !initial.sku;
  const cat = categories.find((c) => c.id === p.categoryId);
  // El SKU se conserva al editar, salvo que cambie la categoría
  const keepSku = !isNew && p.categoryId === initial.categoryId;

  useEffect(() => {
    if (keepSku) setSkuPreview(initial.sku);
    else if (cat) nextSku(cat.code).then(setSkuPreview);
    else setSkuPreview('');
  }, [cat, keepSku, initial.sku]);

  const cost = toNumber(costStr);
  const price = toNumber(priceStr);
  const margin = price > 0 ? ((price - cost) / price) * 100 : 0;
  const wholesale = toNumber(wholesaleStr);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    setError('');
    if (!p.image) return setError('La imagen del producto es obligatoria.');
    if (!p.name.trim()) return setError('Escribe el nombre del producto.');
    if (!cat) return setError('Elige la categoría del producto.');
    if (price <= 0) return setError('El precio de venta debe ser mayor a 0.');
    if (wholesale > 0 && wholesale >= price) return setError('El precio de mayorista debe ser menor al precio de venta.');
    if (wholesale > 0 && wholesaleMinQty < 2) return setError('El precio de mayorista debe aplicar desde 2 piezas o más.');
    // Se calcula al guardar para que nunca se repita
    const sku = keepSku ? initial.sku : await nextSku(cat.code);
    const saved: Product = { ...p, sku, name: p.name.trim(), categoryId: cat.id, category: cat.name, cost, price, wholesalePrice: wholesale > 0 ? wholesale : undefined, wholesaleMinQty, updatedAt: now() };
    await db.products.upsert(saved);
    onSaved(saved, isNew);
  };

  return (
    <Modal
      title={isNew ? 'Nuevo artículo' : 'Editar artículo'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} type="button">
            Cancelar
          </button>
          <button className="btn btn-primary" type="submit" form="product-form">
            {isNew ? 'Guardar y crear etiqueta' : 'Guardar cambios'}
          </button>
        </>
      }
    >
      <form id="product-form" onSubmit={submit} className="form" noValidate>
        <ImagePicker label="Imagen del producto" required value={p.image} invalid={tried && !p.image} onChange={(image) => setP({ ...p, image })} />
        <label className="field">
          <span className="label">
            Nombre <b className="req">*</b>
          </span>
          <input value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} placeholder="Ej. Taza blanca 11 oz" />
        </label>
        <div className="row-2">
          <label className="field">
            <span className="label">
              Categoría <b className="req">*</b>
            </span>
            <select
              value={addingCat ? NEW_CAT : p.categoryId ?? ''}
              className={tried && !cat ? 'is-invalid' : ''}
              onChange={(e) => {
                if (e.target.value === NEW_CAT) setAddingCat(true);
                else {
                  setAddingCat(false);
                  setP({ ...p, categoryId: e.target.value || undefined });
                }
              }}
            >
              <option value="">Elige una categoría…</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
              <option value={NEW_CAT}>+ Nueva categoría…</option>
            </select>
          </label>
          <label className="field">
            <span className="label">SKU (automático)</span>
            <input value={skuPreview} readOnly tabIndex={-1} className="readonly" placeholder="Se asigna según la categoría" />
          </label>
        </div>
        {!isNew && !keepSku && cat && <p className="small text-warn">Al cambiar de categoría el SKU cambiará y deberás imprimir una nueva etiqueta.</p>}
        {addingCat && (
          <NewCategory
            categories={categories}
            onCancel={() => setAddingCat(false)}
            onCreated={(c) => {
              reloadCats();
              setAddingCat(false);
              setP({ ...p, categoryId: c.id });
            }}
          />
        )}
        <div className="row-2">
          <label className="field">
            <span className="label">Precio del producto (costo)</span>
            <input inputMode="decimal" value={costStr} onChange={(e) => setCostStr(e.target.value)} placeholder="0.00" />
          </label>
          <label className="field">
            <span className="label">
              Precio de venta <b className="req">*</b>
            </span>
            <input inputMode="decimal" value={priceStr} onChange={(e) => setPriceStr(e.target.value)} placeholder="0.00" />
          </label>
        </div>
        {price > 0 && (
          <p className={`small ${margin < 0 ? 'text-danger' : 'muted'}`}>
            Ganancia por pieza: <strong>{fmtMoney(price - cost)}</strong> ({margin.toFixed(0)}%)
          </p>
        )}
        <div className="inline-panel inline-panel-soft">
          <strong>Precio de mayorista (opcional)</strong>
          <div className="row-2">
            <label className="field">
              <span className="label">Precio por pieza</span>
              <input inputMode="decimal" value={wholesaleStr} onChange={(e) => setWholesaleStr(e.target.value)} placeholder="Ej. 7.00" />
            </label>
            <label className="field">
              <span className="label">A partir de (piezas)</span>
              <input type="number" inputMode="numeric" min={2} value={wholesaleMinQty} onChange={(e) => setWholesaleMinQty(Math.max(0, parseInt(e.target.value) || 0))} />
            </label>
          </div>
          {wholesale > 0 && (
            <p className={`small ${wholesale - cost < 0 ? 'text-danger' : 'muted'}`}>
              Al comprar {wholesaleMinQty} o más, cada pieza cuesta <strong>{fmtMoney(wholesale)}</strong> · ganancia {fmtMoney(wholesale - cost)} por pieza
            </p>
          )}
          <p className="muted small">Puedes cambiar estos precios cuando quieras; las ventas ya hechas conservan el precio con el que se vendieron.</p>
        </div>
        <div className="row-2">
          <label className="field">
            <span className="label">Existencias</span>
            <input type="number" inputMode="numeric" min={0} value={p.stock} onChange={(e) => setP({ ...p, stock: Math.max(0, parseInt(e.target.value) || 0) })} />
          </label>
          <label className="field">
            <span className="label">Avisar cuando queden</span>
            <input type="number" inputMode="numeric" min={0} value={p.minStock} onChange={(e) => setP({ ...p, minStock: Math.max(0, parseInt(e.target.value) || 0) })} />
          </label>
        </div>
        <label className="field">
          <span className="label">Descripción</span>
          <textarea rows={2} value={p.description} onChange={(e) => setP({ ...p, description: e.target.value })} />
        </label>
        {error && <p className="alert alert-error">{error}</p>}
      </form>
    </Modal>
  );
}

function LabelModal({ product, onClose }: { product: Product; onClose: () => void }) {
  const [label] = useData(async () => buildLabel(product, (await getSettings()).name), '');
  return (
    <Modal
      title="Etiqueta con QR"
      onClose={onClose}
      footer={
        <>
          <button className="btn" disabled={!label} onClick={() => shareOrDownload(dataUrlToFile(label, `Etiqueta_${product.sku}.png`), product.name)}>
            <Icon name="share" size={18} /> Compartir / Descargar
          </button>
          <button className="btn btn-primary" disabled={!label} onClick={() => printImages([label], product.name)}>
            <Icon name="printer" size={18} /> Imprimir
          </button>
        </>
      }
    >
      <p className="muted small">Pega esta etiqueta en el artículo. En Venta puedes escanearla con la cámara para agregarlo al carrito.</p>
      {label ? <img src={label} alt={`Etiqueta ${product.name}`} className="label-preview" /> : <p>Generando…</p>}
    </Modal>
  );
}

export default function Inventory() {
  const { isOwner } = useAuth();
  const toast = useToast();
  const [products] = useData(() => db.products.list(), [] as Product[]);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [editing, setEditing] = useState<Product | null>(null);
  const [labelFor, setLabelFor] = useState<Product | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const categories = useMemo(() => [...new Set(products.map((p) => p.category).filter(Boolean))].sort(), [products]);
  const list = useMemo(() => {
    const n = normalize(q);
    return products
      .filter((p) => (!cat || p.category === cat) && (!n || normalize(`${p.name} ${p.sku} ${p.category}`).includes(n)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [products, q, cat]);

  const totalCost = products.reduce((s, p) => s + p.cost * p.stock, 0);
  const totalValue = products.reduce((s, p) => s + p.price * p.stock, 0);

  const remove = async (p: Product) => {
    if (!confirm(`¿Eliminar "${p.name}" del inventario?`)) return;
    await db.products.remove(p.id);
    toast('Artículo eliminado');
  };

  const printSelected = async () => {
    const name = (await getSettings()).name;
    const items = products.filter((p) => selected.has(p.id));
    const imgs = await Promise.all(items.map((p) => buildLabel(p, name)));
    printImages(imgs, 'Etiquetas');
  };

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div className="page">
      <div className="page-head">
        <h1>Inventario</h1>
        <button className="btn btn-primary" onClick={() => setEditing(blank())}>
          <Icon name="plus" size={18} /> Nuevo artículo
        </button>
      </div>

      <div className="stats">
        <div className="stat">
          <span className="stat-label">Artículos</span>
          <strong>{products.length}</strong>
        </div>
        <div className="stat">
          <span className="stat-label">Piezas</span>
          <strong>{products.reduce((s, p) => s + p.stock, 0)}</strong>
        </div>
        {isOwner && (
          <div className="stat">
            <span className="stat-label">Inversión</span>
            <strong>{fmtMoney(totalCost)}</strong>
          </div>
        )}
        <div className="stat">
          <span className="stat-label">Valor de venta</span>
          <strong>{fmtMoney(totalValue)}</strong>
        </div>
      </div>

      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={18} />
          <input placeholder="Buscar por nombre o SKU" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Todas las categorías</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        {selected.size > 0 && (
          <button className="btn" onClick={printSelected}>
            <Icon name="printer" size={18} /> Imprimir {selected.size} etiqueta(s)
          </button>
        )}
      </div>

      {list.length === 0 ? (
        <div className="empty">
          <Icon name="box" size={40} />
          <p>{products.length ? 'No hay resultados.' : 'Aún no hay artículos. Agrega el primero.'}</p>
        </div>
      ) : (
        <div className="product-grid">
          {list.map((p) => (
            <article key={p.id} className={`product-card ${selected.has(p.id) ? 'is-selected' : ''}`}>
              <label className="check-corner" title="Seleccionar para imprimir etiqueta">
                <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} />
              </label>
              <img src={p.image} alt={p.name} loading="lazy" />
              <div className="product-info">
                <h3>{p.name}</h3>
                <span className="muted small">
                  {p.sku}
                  {p.category && ` · ${p.category}`}
                </span>
                <div className="price-row">
                  <strong>{fmtMoney(p.price)}</strong>
                  {isOwner && <span className="muted small">Costo {fmtMoney(p.cost)}</span>}
                </div>
                {hasWholesale(p) && (
                  <span className="small text-brand">
                    Mayorista {fmtMoney(p.wholesalePrice!)} desde {wholesaleMin(p)} pzs
                  </span>
                )}
                <span className={`badge ${p.stock <= p.minStock ? (p.stock === 0 ? 'badge-danger' : 'badge-warn') : 'badge-ok'}`}>
                  {p.stock === 0 ? 'Agotado' : `${p.stock} en existencia`}
                </span>
              </div>
              <div className="card-actions">
                <button className="icon-btn" onClick={() => setLabelFor(p)} aria-label="Etiqueta QR" title="Etiqueta QR">
                  <Icon name="qr" />
                </button>
                <button className="icon-btn" onClick={() => setEditing(p)} aria-label="Editar" title="Editar">
                  <Icon name="edit" />
                </button>
                {isOwner && (
                  <button className="icon-btn danger" onClick={() => remove(p)} aria-label="Eliminar" title="Eliminar">
                    <Icon name="trash" />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {editing && (
        <ProductForm
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={(p, isNew) => {
            setEditing(null);
            toast(isNew ? 'Artículo creado' : 'Cambios guardados');
            if (isNew) setLabelFor(p);
          }}
        />
      )}
      {labelFor && <LabelModal product={labelFor} onClose={() => setLabelFor(null)} />}
    </div>
  );
}
