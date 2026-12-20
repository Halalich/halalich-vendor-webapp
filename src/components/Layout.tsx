import { NavLink, Outlet } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useVendorStore } from '../store/VendorStore';
import { useNotificationPermission } from '../alerts/useNotificationPermission';
import { useNow } from '../hooks/useNow';
import { Icon, type IconName } from './ui/Icon';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  badge?: number;
  badgeTone?: string;
}

const BASE_TITLE = 'Halalich Vendor';

function SyncStatus() {
  const { lastSyncedAt, syncFailed, refreshing, refreshOrders } = useVendorStore();
  const now = useNow(5_000);
  const seconds = lastSyncedAt ? Math.max(0, Math.round((now.getTime() - lastSyncedAt.getTime()) / 1000)) : null;
  const stale = seconds != null && seconds > 60;
  const bad = syncFailed || stale;
  const label = refreshing
    ? 'Syncing…'
    : bad
      ? 'Connection problem'
      : seconds == null
        ? 'Connecting…'
        : seconds < 5
          ? 'Live · just updated'
          : seconds < 60
            ? `Live · updated ${seconds} s ago`
            : 'Live';

  return (
    <button
      type="button"
      onClick={() => void refreshOrders()}
      title="Orders refresh every 10 seconds. Click to refresh now."
      className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
        bad
          ? 'border-danger/30 bg-danger/5 text-danger'
          : 'border-slate-200 bg-white text-muted hover:text-ink'
      }`}
    >
      {bad ? (
        <Icon name="wifiOff" className="h-3.5 w-3.5" />
      ) : (
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
        </span>
      )}
      <span aria-live="polite">{label}</span>
      <Icon name="refresh" className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
    </button>
  );
}

function Badge({ value, tone = 'bg-pending' }: { value?: number; tone?: string }) {
  if (!value) return null;
  return (
    <span
      className={`ml-auto min-w-5 rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold leading-none text-white tabular ${tone}`}
    >
      {value > 99 ? '99+' : value}
    </span>
  );
}

export function Layout() {
  const { logout } = useAuth();
  const { vendor, bootLoading, silenceAlarm, pendingOrders, buckets } = useVendorStore();
  const notifications = useNotificationPermission();
  const pendingCount = pendingOrders.length;
  const inProgress = buckets.accepted.length + buckets.readyForPickup.length;

  useEffect(() => {
    document.title = pendingCount > 0 ? `(${pendingCount}) New order${pendingCount > 1 ? 's' : ''} · ${BASE_TITLE}` : BASE_TITLE;
    return () => {
      document.title = BASE_TITLE;
    };
  }, [pendingCount]);

  if (bootLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-page">
        <div className="text-center">
          <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-brand/20 border-t-brand" />
          <p className="mt-4 text-muted">Loading your shop…</p>
        </div>
      </div>
    );
  }

  const links: NavItem[] = [
    { to: '/', label: 'Dashboard', icon: 'dashboard', badge: pendingCount },
    { to: '/orders', label: 'Orders', icon: 'orders', badge: inProgress, badgeTone: 'bg-brand' },
    { to: '/products', label: 'Products', icon: 'products' },
    { to: '/earnings', label: 'Earnings', icon: 'earnings' },
    { to: '/profile', label: 'Profile', icon: 'profile' },
  ];

  const showEnableBanner = notifications.supported && notifications.permission !== 'granted';
  const initial = (vendor?.vendor_name || 'S').trim().charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-page flex" onClick={silenceAlarm}>
      <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-ink text-white lg:flex">
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
          {vendor?.vendor_logo ? (
            <img src={vendor.vendor_logo} alt="" className="h-11 w-11 rounded-xl object-cover ring-2 ring-white/10" />
          ) : (
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-lg font-bold">
              {initial}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.2em] text-accent">Halalich Vendor</p>
            <p className="truncate font-semibold">{vendor?.vendor_name || 'Your shop'}</p>
          </div>
        </div>
        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Main">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive ? 'bg-brand text-white shadow-sm' : 'text-white/75 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon name={link.icon} />
              {link.label}
              <Badge value={link.badge} tone={link.badgeTone} />
            </NavLink>
          ))}
        </nav>
        <button
          type="button"
          onClick={() => void logout()}
          className="m-4 flex items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm text-white/80 hover:bg-white/10"
        >
          <Icon name="logout" className="h-4 w-4" />
          Log out
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-20 flex items-center gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur md:px-8">
          <span className="font-semibold text-ink lg:hidden">{vendor?.vendor_name || BASE_TITLE}</span>
          <div className="ml-auto flex items-center gap-2">
            <SyncStatus />
            {notifications.enabled ? (
              <span
                className="hidden items-center gap-1.5 rounded-full bg-brand/10 px-3 py-1.5 text-xs font-medium text-brand sm:flex"
                title="New orders show a browser notification"
              >
                <Icon name="bell" className="h-3.5 w-3.5" />
                Alerts on
              </span>
            ) : showEnableBanner && notifications.permission === 'default' ? (
              <button
                type="button"
                onClick={() => void notifications.request()}
                className="flex items-center gap-1.5 rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand/90"
              >
                <Icon name="bell" className="h-3.5 w-3.5" />
                Enable alerts
              </button>
            ) : null}
          </div>
        </header>
        {showEnableBanner && notifications.permission === 'denied' && (
          <div className="no-print flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800 md:px-8">
            <Icon name="alert" className="h-4 w-4 shrink-0" />
            Notifications are blocked in this browser. Allow them in site settings to get new-order alerts.
          </div>
        )}
        {showEnableBanner && notifications.permission === 'default' && (
          <div className="no-print border-b border-brand/20 bg-brand/10 px-4 py-2 text-sm text-ink md:px-8">
            Allow browser notifications so new orders pop up even when this tab is in the background.
          </div>
        )}
        <main className="flex-1 p-4 pb-24 md:p-8 lg:pb-8">
          <Outlet />
        </main>
      </div>

      <nav
        aria-label="Main"
        className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.to === '/'}
            className={({ isActive }) =>
              `relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${
                isActive ? 'text-brand' : 'text-muted'
              }`
            }
          >
            <Icon name={link.icon} className="h-6 w-6" />
            {link.label}
            {link.badge ? (
              <span
                className={`absolute right-1/2 top-1 translate-x-5 min-w-4 rounded-full px-1 text-center text-[10px] font-bold leading-4 text-white tabular ${link.badgeTone ?? 'bg-pending'}`}
              >
                {link.badge}
              </span>
            ) : null}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
