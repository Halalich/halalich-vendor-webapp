# Halalich Vendor Web App

Desktop vendor dashboard with the same Laravel + Firebase behavior as the Android vendor app.

## Scripts

```bash
cp .env.example .env
npm install
npm run dev
npm test
npm run build
```

Sign in with an existing vendor Firebase email/password. Vendor ID is the Firebase Auth UID.

## Features

- Dashboard: today's earnings and order counts, status tiles, and new delivery and pickup requests, oldest first, each with a "Waiting 4 min" timer that turns amber at 5 min and red at 10
- Orders: tabs for New, Preparing, Ready, Out for delivery, Completed and Cancelled, with counts, search (order #, product, note, bell name, street) and sort
- Order drawer: progress steps, readable dates, copy order ID, open the address in Maps, payment and coupon, notes, and accept / mark ready / out for delivery / delivered. Reject asks for confirmation first
- Products: All / per-category / Low stock views, search, visible-hidden switch, stock dialog with quick +5/+10/+25 and "Sold out", product form with drag-and-drop photo and an unsaved-changes guard
- Categories: add and rename (max 5, unique names)
- Earnings & insights, calculated in the browser from the orders already loaded: periods from 7 days to all time with comparison to the previous period, revenue trend (chart or table), best sellers by revenue or quantity, pickup vs delivery split, orders by hour and weekday, cancellation rate, and CSV export (semicolon-separated for German Excel)
- Live sync indicator, nav badges, and a "(3) New orders" tab title
- New-order polling alerts with sound and browser notifications
- Browser print of vendor + customer receipts
- Keyboard: dialogs close with Escape and keep focus inside; charts work with hover, focus and arrow keys
