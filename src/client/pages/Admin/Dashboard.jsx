import React from 'react';
import { Link } from '@inertiajs/react';
import {
  AlertTriangle, ArrowRight, CheckCircle2, Clock3, Eye, FileText, IndianRupee,
  Layers, MessageCircle, MessageSquare, MousePointerClick, Package, PackageCheck,
  ShoppingBag, Tags, TrendingUp, Users,
} from 'lucide-react';
import Admin from '../../layouts/Admin.jsx';
import { DateRangeFilter, PageHeader, ProgressBar, StatCard } from '../../components/AdminUI.jsx';
import { BarsChart, DonutChart, TrendChart } from '../../components/AdminCharts.jsx';
import { dateShort, money, statusTone, timeAgo } from '../../lib/format.js';

export default function Dashboard({
  range, stats, daily, ordersDaily, topViewed, topEnquired, categories, funnel,
  recentEnquiries, recentOrders, lowStock, sources, devices,
}) {
  const moneyFormat = value => money(value);
  const cards = [
    { label: 'Total products', value: stats.totalProducts, icon: Package, tone: 'burgundy' },
    { label: 'Published', value: stats.publishedProducts, icon: CheckCircle2, tone: 'green' },
    { label: 'Drafts', value: stats.draftProducts, icon: FileText, tone: 'grey' },
    { label: 'Categories', value: stats.totalCategories, icon: Tags, tone: 'gold' },
    { label: 'Customers', value: stats.totalCustomers, icon: Users, tone: 'blue' },
    { label: 'Unique visitors', value: stats.uniqueVisitors, icon: Users, tone: 'violet', hint: range.label },
    { label: 'Product views', value: stats.productViews, icon: Eye, tone: 'gold', hint: range.label },
    { label: 'WhatsApp clicks', value: stats.whatsappClicks, icon: MousePointerClick, tone: 'green', hint: range.label },
    { label: 'Total enquiries', value: stats.totalEnquiries, icon: MessageSquare, tone: 'burgundy', hint: range.label },
    { label: 'Pending enquiries', value: stats.pendingEnquiries, icon: Clock3, tone: 'gold', hint: 'New, awaiting contact' },
    { label: 'Confirmed orders', value: stats.confirmedOrders, icon: ShoppingBag, tone: 'blue', hint: range.label },
    { label: 'Completed orders', value: stats.completedOrders, icon: PackageCheck, tone: 'green', hint: 'Delivered' },
    { label: 'Confirmed revenue', value: stats.confirmedRevenuePaise, icon: IndianRupee, tone: 'green', format: moneyFormat, hint: 'Confirmed or paid' },
    { label: 'Out of stock', value: stats.outOfStockProducts, icon: AlertTriangle, tone: 'red' },
  ];

  return <Admin>
    <PageHeader title="Master dashboard" eyebrow="Overview"
      subtitle="Live performance across your catalogue, enquiries, orders and storefront activity."
      actions={<DateRangeFilter range={range} />} />

    <section className="adm-stat-grid">
      {cards.map((card, index) => <StatCard key={card.label} {...card} delay={index * 0.025} />)}
    </section>

    <div className="adm-grid-2 charts-grid">
      <section className="adm-card">
        <header className="adm-card-head"><div><h2>Website activity</h2><p>Visitors, product views, WhatsApp clicks and enquiries</p></div><span className="adm-chip">{range.label}</span></header>
        <TrendChart data={daily} series={[
          { key: 'visitors', label: 'Visitors' },
          { key: 'product_views', label: 'Product views' },
          { key: 'whatsapp_clicks', label: 'WhatsApp clicks' },
          { key: 'enquiries', label: 'Enquiries' },
        ]} height={290} />
      </section>
      <section className="adm-card">
        <header className="adm-card-head"><div><h2>Orders over time</h2><p>Orders created and confirmed revenue</p></div></header>
        <BarsChart data={ordersDaily} series={[{ key: 'orders', label: 'Orders' }]} height={290} />
      </section>
    </div>

    <div className="adm-grid-2">
      <section className="adm-card">
        <header className="adm-card-head"><div><h2>Revenue trend</h2><p>Confirmed and paid order value</p></div><span className="adm-chip green"><TrendingUp size={13} /> {money(stats.confirmedRevenuePaise)}</span></header>
        <TrendChart data={ordersDaily} series={[{ key: 'revenue', label: 'Revenue', color: '#2f6b4f' }]} height={240} moneyFormat />
      </section>
      <section className="adm-card">
        <header className="adm-card-head"><div><h2>Customer conversion funnel</h2><p>From first visit to delivered order</p></div></header>
        <div className="adm-funnel">
          {funnel.map((step, index) => {
            const max = Math.max(1, ...funnel.map(item => item.value));
            const percent = Math.round((step.value / max) * 100);
            return <div className="adm-funnel-step" key={step.step}>
              <div><span>{index + 1}. {step.step}</span><strong>{step.value.toLocaleString('en-IN')}</strong></div>
              <ProgressBar value={percent} tone={['burgundy', 'gold', 'green', 'blue', 'violet', 'green'][index % 6]} />
            </div>;
          })}
        </div>
      </section>
    </div>

    <div className="adm-grid-3">
      <section className="adm-card">
        <header className="adm-card-head"><div><h2>Most viewed products</h2><p>Product detail views</p></div></header>
        {topViewed.length ? <div className="adm-rank-list">
          {topViewed.slice(0, 6).map((item, index) => <div className="adm-rank" key={item.id ?? index}>
            <span className="adm-rank-num">{index + 1}</span>
            {item.thumbnail ? <img src={item.thumbnail} alt="" loading="lazy" /> : <span className="adm-rank-img"><Package size={16} /></span>}
            <div><strong>{item.name}</strong><small>{item.views} views</small></div>
          </div>)}
        </div> : <p className="adm-muted">Product views will appear here after customers browse your store.</p>}
      </section>
      <section className="adm-card">
        <header className="adm-card-head"><div><h2>Most enquired products</h2><p>Across all enquiry sources</p></div></header>
        {topEnquired.length ? <div className="adm-rank-list">
          {topEnquired.slice(0, 6).map((item, index) => <div className="adm-rank" key={(item.id ?? item.name) + index}>
            <span className="adm-rank-num">{index + 1}</span>
            <div><strong>{item.name}</strong><small>{item.enquiries} enquiries · {item.quantity} units</small></div>
          </div>)}
        </div> : <p className="adm-muted">Product enquiries will appear here.</p>}
      </section>
      <section className="adm-card">
        <header className="adm-card-head"><div><h2>Popular categories</h2><p>Product and category interest</p></div></header>
        {categories.length ? <DonutChart data={categories.map(item => ({ name: item.name, value: item.views }))} /> : <p className="adm-muted">Category interest appears after customers browse.</p>}
      </section>
    </div>

    <div className="adm-grid-2">
      <section className="adm-card">
        <header className="adm-card-head"><div><h2>Recent enquiries</h2><p>Newest customer requests</p></div><Link className="adm-link" href="/admin/enquiries">View all <ArrowRight size={14} /></Link></header>
        {recentEnquiries.length ? <div className="adm-feed">
          {recentEnquiries.map(item => <Link className="adm-feed-row" key={item.id} href="/admin/enquiries">
            <span className={'adm-feed-avatar ' + statusTone(item.status)}>{item.customer_name?.charAt(0) ?? '?'}</span>
            <div><strong>{item.customer_name}<span className={'adm-badge tone-' + statusTone(item.status)}>{item.status}</span></strong>
              <small>{item.first_item?.name || 'General enquiry'}{item.first_item?.quantity ? ' × ' + item.first_item.quantity : ''} · {item.reference}</small></div>
            <span className="adm-feed-meta">{money(item.total_paise)}<small>{timeAgo(item.created_at)}</small></span>
          </Link>)}
        </div> : <p className="adm-muted">No enquiries yet. They will appear here in real time.</p>}
      </section>
      <section className="adm-card">
        <header className="adm-card-head"><div><h2>Recent orders</h2><p>Orders created from confirmed enquiries</p></div><Link className="adm-link" href="/admin/orders">View all <ArrowRight size={14} /></Link></header>
        {recentOrders.length ? <div className="adm-feed">
          {recentOrders.map(item => <Link className="adm-feed-row" key={item.id} href="/admin/orders">
            <span className={'adm-feed-avatar ' + statusTone(item.status)}><ShoppingBag size={15} /></span>
            <div><strong>{item.customer_name}<span className={'adm-badge tone-' + statusTone(item.status)}>{item.status}</span></strong>
              <small>{item.order_number} · {item.payment_status.replaceAll('_', ' ')}</small></div>
            <span className="adm-feed-meta">{money(item.total_paise)}<small>{timeAgo(item.created_at)}</small></span>
          </Link>)}
        </div> : <p className="adm-muted">Convert a confirmed enquiry into an order to see it here.</p>}
      </section>
    </div>

    <section className="adm-card">
      <header className="adm-card-head"><div><h2>Low-stock products</h2><p>At or below their low-stock threshold</p></div><AlertTriangle size={17} className="adm-gold" /></header>
      {lowStock.length ? <div className="adm-table-wrap"><table className="adm-table">
        <thead><tr><th>Product</th><th>Status</th><th>Stock</th><th>Threshold</th><th></th></tr></thead>
        <tbody>{lowStock.map(item => <tr key={item.id}>
          <td><div className="adm-product-cell">{item.thumbnail ? <img src={item.thumbnail} alt="" loading="lazy" /> : <span className="adm-thumb-fallback"><Package size={14} /></span>}<strong>{item.name}</strong></div></td>
          <td><span className={'adm-badge tone-' + (item.status === 'published' ? 'green' : 'grey')}>{item.status}</span></td>
          <td><strong className={item.stock_quantity <= 0 ? 'adm-red' : 'adm-gold'}>{item.stock_quantity}</strong></td>
          <td>{item.low_stock_threshold}</td>
          <td className="align-right"><Link className="adm-btn tiny ghost" href={'/admin/products?search=' + encodeURIComponent(item.name)}>Manage</Link></td>
        </tr>)}</tbody>
      </table></div> : <p className="adm-muted">All products are above their low-stock threshold.</p>}
    </section>
  </Admin>;
}
