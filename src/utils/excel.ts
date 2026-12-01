import type { Client, Product, Sale, User } from '../data/types';
import {
  clientStats,
  employeeStats,
  productStats,
  RANGE_LABEL,
  rangeStart,
  summary,
  type Range,
} from '../data/analytics';
import { LOCALE, normalize, pad } from './format';
import { shareOrDownload } from './image';

const MONEY = '"Q "#,##0.00';

/** Excel no maneja zonas horarias: se guarda la hora local tal cual se ve en la app. */
const localDate = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000);
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const PURPLE = 'FF7C3AED';

interface Col {
  header: string;
  key: string;
  width: number;
  money?: boolean;
  date?: boolean;
}

/** Genera el reporte en Excel (.xlsx) del periodo elegido y lo comparte o descarga. */
export async function exportReportXlsx(opts: {
  range: Range;
  sales: Sale[]; // ya filtradas por periodo
  products: Product[];
  clients: Client[];
  users: User[];
  businessName: string;
}) {
  const { range, sales, products, clients, users, businessName } = opts;
  // Se carga solo cuando se necesita para no hacer lenta la app
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = businessName;
  wb.created = new Date();

  const addSheet = (name: string, cols: Col[], rows: Record<string, unknown>[]) => {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width }));
    rows.forEach((r) => ws.addRow(r));
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: PURPLE } };
    head.alignment = { vertical: 'middle' };
    head.height = 22;
    cols.forEach((c, i) => {
      const col = ws.getColumn(i + 1);
      if (c.money) col.numFmt = MONEY;
      if (c.date) col.numFmt = 'dd/mm/yyyy hh:mm';
    });
    if (rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
    return ws;
  };

  // Resumen
  const sum = summary(sales);
  const start = rangeStart(range);
  const resumen = wb.addWorksheet('Resumen');
  resumen.columns = [
    { key: 'k', width: 28 },
    { key: 'v', width: 22 },
  ];
  resumen.addRow([businessName]).font = { bold: true, size: 16, color: { argb: PURPLE } };
  resumen.addRow(['Reporte de ventas']).font = { bold: true, size: 12 };
  resumen.addRow(['Periodo', `${RANGE_LABEL[range]}${start ? ` (desde ${start.toLocaleDateString(LOCALE)})` : ''}`]);
  resumen.addRow(['Generado', new Date().toLocaleString(LOCALE)]);
  resumen.addRow([]);
  const sumRows: [string, number, boolean][] = [
    ['Ventas totales', sum.total, true],
    ['Costo de lo vendido', sum.cost, true],
    ['Ganancia', sum.profit, true],
    ['Número de ventas', sum.count, false],
    ['Venta promedio', sum.avg, true],
    ['Piezas vendidas', sum.pieces, false],
  ];
  for (const [k, v, money] of sumRows) {
    const r = resumen.addRow([k, v]);
    r.getCell(1).font = { bold: true };
    if (money) r.getCell(2).numFmt = MONEY;
  }

  // Ventas por empleado
  addSheet(
    'Empleados',
    [
      { header: 'Empleado', key: 'name', width: 26 },
      { header: 'Ventas', key: 'sales', width: 10 },
      { header: 'Piezas', key: 'pieces', width: 10 },
      { header: 'Total vendido', key: 'total', width: 16, money: true },
      { header: 'Venta promedio', key: 'avg', width: 16, money: true },
      { header: 'Ganancia', key: 'profit', width: 16, money: true },
    ],
    employeeStats(sales, users).map((e) => ({ ...e })),
  );

  // Artículos (más a menos vendido)
  addSheet(
    'Artículos',
    [
      { header: 'Artículo', key: 'name', width: 34 },
      { header: 'SKU', key: 'sku', width: 14 },
      { header: 'Categoría', key: 'category', width: 16 },
      { header: 'Piezas vendidas', key: 'qty', width: 16 },
      { header: 'Ingresos', key: 'revenue', width: 14, money: true },
      { header: 'Ganancia', key: 'profit', width: 14, money: true },
      { header: 'Existencias', key: 'stock', width: 12 },
    ],
    productStats(sales, products)
      .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
      .map((s) => {
        const p = products.find((x) => x.id === s.key);
        return { ...s, sku: p?.sku ?? '', category: p?.category ?? '', stock: s.stock ?? '' };
      }),
  );

  // Clientes
  addSheet(
    'Clientes',
    [
      { header: 'Cliente', key: 'name', width: 28 },
      { header: 'Teléfono', key: 'phone', width: 16 },
      { header: 'Compras', key: 'purchases', width: 10 },
      { header: 'Total comprado', key: 'total', width: 16, money: true },
      { header: 'Última compra', key: 'last', width: 18, date: true },
    ],
    clientStats(sales, clients).map((c) => ({ ...c, last: localDate(c.last) })),
  );

  // Formas de pago
  addSheet(
    'Formas de pago',
    [
      { header: 'Forma de pago', key: 'm', width: 18 },
      { header: 'Total', key: 'v', width: 16, money: true },
    ],
    Object.entries(sum.byMethod)
      .sort((a, b) => b[1] - a[1])
      .map(([m, v]) => ({ m: cap(m), v })),
  );

  // Ventas (una fila por venta)
  const sorted = sales.slice().sort((a, b) => a.date.localeCompare(b.date));
  addSheet(
    'Ventas',
    [
      { header: 'Folio', key: 'folio', width: 10 },
      { header: 'Fecha', key: 'date', width: 18, date: true },
      { header: 'Cliente', key: 'client', width: 26 },
      { header: 'Empleado', key: 'user', width: 22 },
      { header: 'Forma de pago', key: 'method', width: 15 },
      { header: 'Piezas', key: 'pieces', width: 9 },
      { header: 'Subtotal', key: 'subtotal', width: 13, money: true },
      { header: 'Descuento', key: 'discount', width: 13, money: true },
      { header: 'Total', key: 'total', width: 13, money: true },
    ],
    sorted.map((s) => ({
      folio: `V-${pad(s.folio)}`,
      date: localDate(s.date),
      client: s.clientName,
      user: s.userName,
      method: cap(s.paymentMethod),
      pieces: s.items.reduce((a, it) => a + it.qty, 0),
      subtotal: s.subtotal,
      discount: s.discount,
      total: s.total,
    })),
  );

  // Detalle (una fila por artículo vendido)
  addSheet(
    'Detalle',
    [
      { header: 'Folio', key: 'folio', width: 10 },
      { header: 'Fecha', key: 'date', width: 18, date: true },
      { header: 'Empleado', key: 'user', width: 22 },
      { header: 'Artículo', key: 'name', width: 34 },
      { header: 'Cantidad', key: 'qty', width: 10 },
      { header: 'Precio unitario', key: 'price', width: 15, money: true },
      { header: 'Costo unitario', key: 'cost', width: 15, money: true },
      { header: 'Importe', key: 'amount', width: 13, money: true },
    ],
    sorted.flatMap((s) =>
      s.items.map((it) => ({
        folio: `V-${pad(s.folio)}`,
        date: localDate(s.date),
        user: s.userName,
        name: it.name,
        qty: it.qty,
        price: it.unitPrice,
        cost: it.unitCost,
        amount: it.qty * it.unitPrice,
      })),
    ),
  );

  const buf = await wb.xlsx.writeBuffer();
  const today = new Date().toISOString().slice(0, 10);
  const slug = normalize(RANGE_LABEL[range]).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const file = new File([buf], `Reporte_CATS_${slug}_${today}.xlsx`, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  await shareOrDownload(file, 'Reporte de ventas');
}
