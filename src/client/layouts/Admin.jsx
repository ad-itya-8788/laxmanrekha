import React, { useEffect, useRef, useState } from 'react';
import { Link, useForm, usePage } from '@inertiajs/react';
import '../styles/admin.css';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { Toaster, toast } from 'sonner';
import {
  BarChart3, Bell, ChevronDown, ExternalLink, Image as ImageIcon, Layers, LayoutDashboard,
  LogOut, Menu, MessageSquare, Package, PanelLeftClose, PanelLeftOpen, Settings, ShoppingBag,
  Tags, Users, X, CheckCheck,
} from 'lucide-react';
import { adminApi } from '../lib/api.js';
import { timeAgo } from '../lib/format.js';

const groups = [
  { items: [{ href: '/admin', label: 'Dashboard', icon: LayoutDashboard }] },
  {
    label: 'Catalogue',
    items: [
      { href: '/admin/products', label: 'Products', icon: Package },
      { href: '/admin/categories', label: 'Categories', icon: Tags },
    ],
  },
  {
    label: 'Sales',
    items: [
      { href: '/admin/customers', label: 'Customers', icon: Users },
      { href: '/admin/enquiries', label: 'Enquiries', icon: MessageSquare, badge: 'enquiries' },
      { href: '/admin/orders', label: 'Orders', icon: ShoppingBag },
    ],
  },
  {
    label: 'Insights',
    items: [{ href: '/admin/analytics', label: 'Analytics', icon: BarChart3 }],
  },
  {
    label: 'Storefront',
    items: [
      { href: '/admin/banners', label: 'Hero Banners', icon: ImageIcon },
      { href: '/admin/collections', label: 'Collections', icon: Layers },
      { href: '/admin/settings', label: 'Store Settings', icon: Settings },
    ],
  },
];

const titles = {
  '/admin': 'Dashboard',
  '/admin/products': 'Products',
  '/admin/categories': 'Categories',
  '/admin/customers': 'Customers',
  '/admin/enquiries': 'Enquiries',
  '/admin/orders': 'Orders',
  '/admin/analytics': 'Analytics',
  '/admin/banners': 'Hero Banners',
  '/admin/collections': 'Collections',
  '/admin/settings': 'Store Settings',
};

function useOutside(ref, handler) {
  useEffect(() => {
    const listener = event => { if (!ref.current?.contains(event.target)) handler(); };
    document.addEventListener('mousedown', listener);
    return () => document.removeEventListener('mousedown', listener);
  }, [ref, handler]);
}

function Brand({ collapsed }) {
  return (
    <Link href="/admin" className={'adm-brand' + (collapsed ? ' collapsed' : '')} aria-label="LaxmanRekha admin dashboard">
      <img src="/images/logo.png" alt="" />
      {!collapsed && <span><strong>LaxmanRekha</strong><small>Store Manager</small></span>}
    </Link>
  );
}

function Sidebar({ collapsed, unread, onNavigate, mobile, onClose }) {
  const { url } = usePage();
  const path = url.split('?')[0];
  const logout = useForm({});
  return (
    <div className={'adm-sidebar-inner' + (collapsed ? ' collapsed' : '')}>
      <div className="adm-sidebar-head">
        <Brand collapsed={collapsed} />
        {mobile && <button type="button" className="adm-icon-btn" onClick={onClose} aria-label="Close menu"><X size={18} /></button>}
      </div>
      <nav className="adm-nav" aria-label="Admin navigation">
        {groups.map((group, index) => (
          <div className="adm-nav-group" key={group.label ?? index}>
            {group.label && !collapsed && <span className="adm-nav-label">{group.label}</span>}
            {group.items.map(item => {
              const Icon = item.icon;
              const active = path === item.href || (item.href !== '/admin' && path.startsWith(item.href));
              return (
                <Link key={item.href} href={item.href} className={'adm-nav-link' + (active ? ' active' : '')}
                  aria-current={active ? 'page' : undefined} onClick={onNavigate} title={collapsed ? item.label : undefined}>
                  <Icon size={18} />
                  {!collapsed && <span>{item.label}</span>}
                  {item.badge === 'enquiries' && unread > 0 && <b className="adm-nav-badge">{unread > 99 ? '99+' : unread}</b>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="adm-sidebar-foot">
        <a href="/" target="_blank" rel="noreferrer" className="adm-nav-link" title={collapsed ? 'View Store' : undefined}>
          <ExternalLink size={18} />{!collapsed && <span>View Store</span>}
        </a>
        <form onSubmit={event => { event.preventDefault(); logout.post('/admin/logout'); }}>
          <button type="submit" className="adm-nav-link danger" disabled={logout.processing} title={collapsed ? 'Logout' : undefined}>
            <LogOut size={18} />{!collapsed && <span>{logout.processing ? 'Signing out…' : 'Logout'}</span>}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function Admin({ children }) {
  const { url, props, component } = usePage();
  const path = url.split('?')[0];
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('lr.admin.collapsed') === '1'; } catch { return false; }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState({ unread: null, recent: [] });
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const notificationRef = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    try { localStorage.setItem('lr.admin.collapsed', collapsed ? '1' : '0'); } catch {}
  }, [collapsed]);

  useEffect(() => {
    if (props.notice) toast.success(props.notice);
  }, [props.notice]);

  useEffect(() => {
    if (props.errors?.auth) toast.error(props.errors.auth);
  }, [props.errors]);

  const loadNotifications = async () => {
    try {
      setLoadingNotifications(true);
      const data = await adminApi('/admin/notifications');
      setNotifications({ unread: data.unread, recent: data.recent });
    } catch {
      // The bell is non-critical; keep the last known count.
    } finally {
      setLoadingNotifications(false);
    }
  };

  useEffect(() => {
    if (notifOpen) loadNotifications();
  }, [notifOpen]);

  useOutside(notificationRef, () => setNotifOpen(false));
  useOutside(profileRef, () => setProfileOpen(false));

  useEffect(() => { setMobileOpen(false); }, [path]);

  const markAllRead = async () => {
    try {
      await adminApi('/admin/notifications/read-all', { method: 'POST', body: {} });
      setNotifications(current => ({ unread: 0, recent: current.recent.map(item => ({ ...item, is_read: true })) }));
      toast.success('All enquiries marked as read.');
    } catch (error) {
      toast.error(error.message);
    }
  };

  const email = props.adminEmail || 'Owner';
  const initials = email.split('@')[0].slice(0, 2).toUpperCase();
  const unread = notifications.unread ?? props.unreadEnquiries ?? 0;

  return (
    <MotionConfig reducedMotion="user">
      <div className={'adm-shell' + (collapsed ? ' sidebar-collapsed' : '')}>
        <Toaster position="top-right" richColors closeButton />
        <aside className="adm-sidebar desktop">
          <Sidebar collapsed={collapsed} unread={unread} />
        </aside>

        <AnimatePresence>
          {mobileOpen && (
            <>
              <motion.div className="adm-mobile-shade" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileOpen(false)} />
              <motion.aside className="adm-sidebar mobile" initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }}
                transition={{ type: 'tween', duration: 0.24 }}>
                <Sidebar collapsed={false} unread={unread} mobile onClose={() => setMobileOpen(false)} onNavigate={() => setMobileOpen(false)} />
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        <div className="adm-main">
          <header className="adm-topbar">
            <div className="adm-topbar-left">
              <button type="button" className="adm-icon-btn mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu size={19} /></button>
              <button type="button" className="adm-icon-btn collapse-btn" onClick={() => setCollapsed(value => !value)}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
                {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
              </button>
              <nav className="adm-breadcrumbs" aria-label="Breadcrumb">
                <Link href="/admin">Admin</Link><span>/</span><strong>{titles[path] ?? 'Dashboard'}</strong>
              </nav>
            </div>
            <div className="adm-topbar-right">
              <a href="/" target="_blank" rel="noreferrer" className="adm-top-link"><ExternalLink size={15} /><span>View store</span></a>
              <div className="adm-dropdown" ref={notificationRef}>
                <button type="button" className="adm-icon-btn bell" onClick={() => { setNotifOpen(value => !value); setProfileOpen(false); }}
                  aria-label={'Notifications' + (unread ? ', ' + unread + ' unread' : '')} aria-expanded={notifOpen}>
                  <Bell size={18} />
                  {unread > 0 && <b>{unread > 9 ? '9+' : unread}</b>}
                </button>
                <AnimatePresence>
                  {notifOpen && (
                    <motion.div className="adm-popover notifications" initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: 0.16 }}>
                      <div className="adm-popover-head">
                        <strong>Enquiry notifications</strong>
                        {unread > 0 && <button type="button" onClick={markAllRead}><CheckCheck size={14} /> Mark all read</button>}
                      </div>
                      <div className="adm-notif-list">
                        {loadingNotifications && !notifications.recent.length && <p className="adm-popover-empty">Loading…</p>}
                        {!loadingNotifications && !notifications.recent.length && <p className="adm-popover-empty">No enquiries yet.</p>}
                        {notifications.recent.map(item => (
                          <Link key={item.id} href="/admin/enquiries" className={'adm-notif-item' + (!item.is_read ? ' unread' : '')} onClick={() => setNotifOpen(false)}>
                            <span className="adm-notif-dot" />
                            <span>
                              <strong>{item.customer_name}</strong>
                              <small>{item.product_name || 'General enquiry'} · {item.reference}</small>
                              <em>{timeAgo(item.created_at)}</em>
                            </span>
                          </Link>
                        ))}
                      </div>
                      <Link href="/admin/enquiries" className="adm-popover-foot" onClick={() => setNotifOpen(false)}>View all enquiries</Link>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <div className="adm-dropdown" ref={profileRef}>
                <button type="button" className="adm-profile" onClick={() => { setProfileOpen(value => !value); setNotifOpen(false); }} aria-expanded={profileOpen}>
                  <span className="adm-avatar">{initials}</span>
                  <span className="adm-profile-copy"><strong>{email.split('@')[0]}</strong><small>Administrator</small></span>
                  <ChevronDown size={15} />
                </button>
                <AnimatePresence>
                  {profileOpen && (
                    <motion.div className="adm-popover profile" initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: 0.16 }}>
                      <div className="adm-profile-head"><span className="adm-avatar large">{initials}</span><div><strong>{email}</strong><small>Administrator</small></div></div>
                      <Link href="/admin/settings" onClick={() => setProfileOpen(false)}><Settings size={16} /> Store settings</Link>
                      <a href="/" target="_blank" rel="noreferrer"><ExternalLink size={16} /> View storefront</a>
                      <LogoutButton />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </header>

          <motion.main className="adm-content" key={component}
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
            {children}
          </motion.main>
        </div>
      </div>
    </MotionConfig>
  );
}

function LogoutButton() {
  const logout = useForm({});
  return (
    <form onSubmit={event => { event.preventDefault(); logout.post('/admin/logout'); }}>
      <button type="submit" disabled={logout.processing}><LogOut size={16} /> {logout.processing ? 'Signing out…' : 'Sign out'}</button>
    </form>
  );
}
