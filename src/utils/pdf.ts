import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { BusinessSettings, Quote } from '../data/types';
import { fmtDate, fmtMoney, pad } from './format';

export function quoteFileName(q: Quote) {
  const client = q.clientName.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 30);
  return `Cotizacion_${pad(q.folio)}_${client || 'cliente'}.pdf`;
}

export function buildQuotePdf(q: Quote, s: BusinessSettings): Blob {
  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const W = doc.internal.pageSize.getWidth();
  const M = 15;
  const purple: [number, number, number] = [124, 58, 237];

  let y = M;
  let textX = M;
  if (s.logo) {
    try {
      const fmt = s.logo.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(s.logo, fmt, M, y, 26, 26);
      textX = M + 31;
    } catch {
      /* logo inválido */
    }
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(...purple);
  doc.text(s.name || 'CATS Studio', textX, y + 7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(70);
  const info = [s.address, s.phone && `Tel. ${s.phone}`, s.email].filter(Boolean) as string[];
  info.forEach((l, i) => doc.text(l, textX, y + 13 + i * 4.5));

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(20);
  doc.text('COTIZACIÓN', W - M, y + 7, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Folio: ${pad(q.folio)}`, W - M, y + 13, { align: 'right' });
  doc.text(`Fecha: ${fmtDate(q.date)}`, W - M, y + 18, { align: 'right' });
  const valid = new Date(q.date);
  valid.setDate(valid.getDate() + q.validDays);
  doc.text(`Vigencia: ${fmtDate(valid.toISOString())}`, W - M, y + 23, { align: 'right' });

  y += 34;
  doc.setDrawColor(...purple);
  doc.setLineWidth(0.6);
  doc.line(M, y, W - M, y);
  y += 7;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Cliente:', M, y);
  doc.setFont('helvetica', 'normal');
  doc.text(q.clientName || '—', M + 17, y);
  const contact = [q.clientPhone && `Tel. ${q.clientPhone}`, q.clientEmail].filter(Boolean).join('   ');
  if (contact) doc.text(contact, M + 17, y + 5);
  y += contact ? 11 : 6;

  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    head: [['Cant.', 'Descripción', 'P. unitario', 'Importe']],
    body: q.items.map((it) => [
      String(it.qty),
      it.name,
      fmtMoney(it.unitPrice),
      fmtMoney(it.qty * it.unitPrice),
    ]),
    headStyles: { fillColor: purple, textColor: 255, fontStyle: 'bold' },
    styles: { fontSize: 10, cellPadding: 2.5 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 16 },
      2: { halign: 'right', cellWidth: 32 },
      3: { halign: 'right', cellWidth: 32 },
    },
    alternateRowStyles: { fillColor: [246, 243, 255] },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (doc as any).lastAutoTable.finalY + 6;
  const rows: [string, string][] = [['Subtotal', fmtMoney(q.subtotal)]];
  if (q.discount > 0) rows.push(['Descuento', `-${fmtMoney(q.discount)}`]);
  rows.push(['TOTAL', fmtMoney(q.total)]);
  rows.forEach(([k, v], i) => {
    const last = i === rows.length - 1;
    doc.setFont('helvetica', last ? 'bold' : 'normal');
    doc.setFontSize(last ? 13 : 10);
    doc.text(k, W - M - 40, y, { align: 'right' });
    doc.text(v, W - M, y, { align: 'right' });
    y += last ? 8 : 5.5;
  });

  if (q.notes) {
    y += 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Notas y condiciones', M, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(70);
    const lines = doc.splitTextToSize(q.notes, W - 2 * M);
    doc.text(lines, M, y + 5);
  }

  const H = doc.internal.pageSize.getHeight();
  doc.setFontSize(9);
  doc.setTextColor(140);
  doc.text(`Gracias por su preferencia · ${s.name || 'CATS Studio'}`, W / 2, H - 10, { align: 'center' });

  return doc.output('blob');
}
