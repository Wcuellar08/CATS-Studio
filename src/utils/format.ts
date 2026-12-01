export const LOCALE = 'es-GT';

const money = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'GTQ' });

export const fmtMoney = (n: number) => money.format(Number.isFinite(n) ? n : 0);

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString(LOCALE, { day: '2-digit', month: 'short', year: 'numeric' });

export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString(LOCALE, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

export const pad = (n: number, len = 5) => String(n).padStart(len, '0');

export const toNumber = (v: string) => {
  const n = parseFloat(v.replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
