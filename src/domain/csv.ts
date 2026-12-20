import type { Order } from '../types';
import { parseOrderDate } from './dates';
import { vendorRevenue } from './earnings';
import { isPickup } from './text';

/**
 * Semicolon-separated with decimal commas, which German Excel opens in columns as-is.
 * A BOM is added so umlauts survive.
 */
const SEP = ';';

function cell(value: string | number): string {
  const text = typeof value === 'number' ? value.toFixed(2).replace('.', ',') : value;
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function isoLocal(raw: string | undefined): string {
  const d = parseOrderDate(raw);
  if (!d) return raw ?? '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const CSV_HEADER = [
  'Order ID',
  'Date',
  'Status',
  'Type',
  'Items',
  'Vendor total (EUR)',
  'Customer total (EUR)',
  'Payment method',
  'Coupon',
];

export function ordersToCsv(orders: Order[]): string {
  const rows = orders.map((order) =>
    [
      order.order_id,
      isoLocal(order.order_date),
      order.order_status,
      isPickup(order.is_pickup) ? 'Pickup' : 'Delivery',
      order.items.map((item) => `${item.quantity} x ${item.product_name}`).join(', '),
      vendorRevenue(order),
      order.total_price,
      order.payment_method ?? '',
      order.coupon_code ?? '',
    ]
      .map(cell)
      .join(SEP),
  );
  return `\uFEFF${[CSV_HEADER.join(SEP), ...rows].join('\r\n')}\r\n`;
}

export function downloadText(filename: string, text: string, type = 'text/csv;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
