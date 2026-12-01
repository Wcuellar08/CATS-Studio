import QRCode from 'qrcode';
import type { Product } from '../data/types';
import { fmtMoney } from './format';
import { loadImage } from './image';
import { hasWholesale, wholesaleMin } from '../data/pricing';

const PREFIX = 'CATS:';

/** Texto que lleva el QR de cada artículo. */
export const qrPayload = (p: Product) => `${PREFIX}${p.id}`;

/** Interpreta lo que leyó la cámara: devuelve id o SKU para buscar. */
export function parseQr(text: string): { id?: string; sku?: string } {
  const t = text.trim();
  if (t.startsWith(PREFIX)) return { id: t.slice(PREFIX.length) };
  return { sku: t };
}

/** Genera la etiqueta (PNG) con QR, nombre, SKU y precio. */
export async function buildLabel(p: Product, businessName: string): Promise<string> {
  const W = 600;
  const H = 360;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#111';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, W - 12, H - 12);

  const qrUrl = await QRCode.toDataURL(qrPayload(p), { margin: 1, width: 300, errorCorrectionLevel: 'M' });
  const qr = await loadImage(qrUrl);
  ctx.drawImage(qr, 24, 30, 300, 300);

  const x = 344;
  const maxW = W - x - 24;
  ctx.fillStyle = '#111';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText(businessName.toUpperCase(), x, 62, maxW);

  ctx.font = 'bold 28px Arial, sans-serif';
  const lines = wrap(ctx, p.name, maxW).slice(0, 3);
  lines.forEach((l, i) => ctx.fillText(l, x, 112 + i * 34, maxW));

  ctx.font = '20px Arial, sans-serif';
  ctx.fillStyle = '#444';
  const mayoreo = hasWholesale(p);
  ctx.fillText(`SKU: ${p.sku}`, x, mayoreo ? 222 : 240, maxW);

  ctx.fillStyle = '#111';
  ctx.font = 'bold 40px Arial, sans-serif';
  ctx.fillText(fmtMoney(p.price), x, mayoreo ? 278 : 300, maxW);
  if (mayoreo) {
    ctx.font = 'bold 21px Arial, sans-serif';
    ctx.fillText(`Mayorista ${wholesaleMin(p)}+: ${fmtMoney(p.wholesalePrice!)}`, x, 318, maxW);
  }

  return canvas.toDataURL('image/png');
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export function printImages(images: string[], title: string) {
  const win = window.open('', '_blank');
  if (!win) {
    alert('Permite las ventanas emergentes para imprimir.');
    return;
  }
  win.document.write(`<!doctype html><html><head><title>${title}</title>
  <style>
    body{margin:0;padding:8mm;font-family:Arial}
    .grid{display:flex;flex-wrap:wrap;gap:4mm}
    img{width:60mm;height:auto;page-break-inside:avoid}
    @page{margin:6mm}
  </style></head><body><div class="grid">
  ${images.map((src) => `<img src="${src}"/>`).join('')}
  </div><script>window.onload=()=>{setTimeout(()=>{window.print();},300)}</script></body></html>`);
  win.document.close();
}
