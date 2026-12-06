import React from 'react';
import {
  Activity, ArrowDownRight, ArrowUpRight, BarChart3, Eye, Filter, IndianRupee,
  MousePointerClick, Package, ShoppingBag, Smartphone, Target, TrendingUp, Users,
} from 'lucide-react';
import Admin from '../../layouts/Admin.jsx';
import { DateRangeFilter, PageHeader, ProgressBar, StatCard, EmptyState } from '../../components/AdminUI.jsx';
import { BarsChart, DonutChart, LineSeries, TrendChart } from '../../components/AdminCharts.jsx';
import { money } from '../../lib/format.js';

export default function Analytics({
  range, stats, daily, ordersDaily, topViewed, topEnquired, categories, funnel, sources, devices,
}) {
  const visits = Math.max(0, Number(stats.totalVisits) || 0);
  const rate = (part, whole) => whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;
  const enquiryRate = rate(stats.totalEnquiries, visits);
  const whatsappRate = rate(stats.whatsappClicks, visits);
  const orderRate = rate(stats.confirmedOrders, Math.max(1, stats.totalEnquiries));
  const deviceData = (devices || []).map(item => ({
    name: item.device_category ? item.device_category[0].toUpperCase() + item.device_category.slice(1) : 'Unknown',
    value: item.visitors,
  }));
  const sourceData = (sources || []).map(item => ({ label: item.source, visits: item.visits })).slice(0, 7);
  const maxFunnel = Math.max(1, ...funnel.map(item => item.value));

  return <Admin>
    <PageHeader title="Analytics" eyebrow="Insights"
      subtitle="First-party storefront activity, traffic quality and the journey from visit to delivered order."
      actions={<DateRangeFilter range={range} />} />

    <section className="adm-stat-grid">
      <StatCard label="Visits" value={stats.totalVisits} icon={Activity} tone="burgundy" hint={range.label} />
      <StatCard label="Unique visitors" value={stats.uniqueVisitors} icon={Users} tone="blue" hint={range.label} />
      <StatCard label="Product impressions" value={stats.productImpressions} icon={Eye} tone="gold" hint={range.label} />
      <StatCard label="Product views" value={stats.productViews} icon={Package} tone="violet" hint={range.label} />
      <StatCard label="WhatsApp clicks" value={stats.whatsappClicks} icon={MousePointerClick} tone="green" hint={range.label} />
      <StatCard label="Enquiries" value={stats.totalEnquiries} icon={Target} tone="burgundy" hint={range.label} />
      <StatCard label="Confirmed orders" value={stats.confirmedOrders} icon={ShoppingBag} tone="blue" hint={range.label} />
      <StatCard label="Delivered" value={stats.completedOrders} icon={TrendingUp} tone="green" hint={range.label} />
      <StatCard label="Confirmed revenue" value={stats.confirmedRevenuePaise} icon={IndianRupee} tone="green"
        format={value => money(value)} hint="Confirmed or paid orders" />
    </section>

    <div className="adm-grid-3 triple-even">
      <section className="adm-card">
        <header className="adm-card-head"><div><h2>Conversion rates</h2><p>How efficiently traffic becomes business</p></div></header>
        <div className="adm-rate-list">
          <div><span><Eye size={15} /> Visit → enquiry</span><strong>{enquiryRate}%</strong><ProgressBar value={enquiryRate} tone="burgundy" /></div>
          <div><span><MousePointerClick size={15} /> Visit → WhatsApp</span><strong>{whatsappRate}%</strong><ProgressBar value={whatsappRate} tone="gold" /></div>
          <div><span><ShoppingBag size={15} /> Enquiry → order</span><strong>{orderRate}%</strong><ProgressBar value={orderRate} tone="green" /></div>
        </div>
      </section>
      <section className="adm-card">
        <header className="adm-card-head"><div><h2>Traffic sources</h2><p>Where your visitors arrive from</p></div></header>
        {sourceData.length ? <BarsChart data={sourceData} horizontal series={[{ key: 'visits', label: 'Visits', color: '#7b1533' }]} height={250} /> : <p className="adm-muted">No traffic recorded in this period.</p>}
      </section>
      <section className="adm-card">
        <header className="adm-card-head"><div><h2>Devices</h2><p>Unique visitors by device type</p></div><Smartphone size={17} className="adm-gold" /></header>
        {deviceData.length ? <DonutChart data={deviceData} height={250} /> : <p className="adm-muted">Device data appears after visitors browse.</p>}
      </section>
    </div>

    <section className="adm-card">
      <header className="adm-card-head"><div><h2>Visitor journey</h2><p>Visits, product interest, WhatsApp clicks and enquiries over time</p></div><span className="adm-chip">{range.label}</span></header>
      <TrendChart data={daily} series={[
        { key: 'visitors', label: 'Visitors', color: '#7b1533' },
        { key: 'product_views', label: 'Product views', color: '#b88a47' },
        { key: 'whatsapp_clicks', label: 'WhatsApp clicks', color: '#2f6b4f' },
        { key: 'enquiries', label: 'Enquiries', color: '#486a8c' },
      ]} height={300} />
    </section>

    <div className="adm-grid-2">
      <section className="adm-card">
        <header className="adm-card-head"><div><h2>Funnel</h2><p>From first visit to delivered order</p></div></header>
        <div className="adm-funnel">
          {funnel.map((step, index) => <div className="adm-funnel-step" key={step.step}>
            <div><span>{index + 1}. {step.step}</span><strong>{Number(step.value).toLocaleString('en-IN')}</strong></div>
            <ProgressBar value={Math.round((step.value / maxFunnel) * 100)} tone={['burgundy', 'gold', 'green', 'blue', 'violet', 'green'][index % 6]} />
            <small className="adm-muted">{rate(step.value, Math.max(1, funnel[0].value))}% of visits</small>
          </div>)}
        </div>
      </section>
      <section className="adm-card">
        <header className="adm-card-head"><div><h2>Orders & revenue</h2><p>Created orders and confirmed revenue</p></div></header>
        <LineSeries data={ordersDaily} series={[
          { key: 'orders', label: 'Orders', color: '#7b1533' },
          { key: 'revenue', label: 'Revenue paise', color: '#b88a47' },
        ]} height={280} />
        <p className="adm-muted small">Revenue is measured from confirmed, packed, shipped and delivered orders or fully paid orders — never from WhatsApp clicks.</p>
      </section>
    </div>

    <div className="adm-grid-2">
      <section className="adm-card">
        <header className="adm-card-head"><div><h2>Top viewed products</h2><p>Detail-page views by product</p></div></header>
        {topViewed.length ? <div className="adm-rank-list">
          {topViewed.map((item, index) => <div className="adm-rank" key={item.id ?? index}>
            <span className="adm-rank-num">{index + 1}</span>
            {item.thumbnail ? <img src={item.thumbnail} alt="" loading="lazy" /> : <span className="adm-rank-img"><Package size={16} /></span>}
            <div><strong>{item.name}</strong><small>{item.views} views</small></div>
            <div className="adm-rank-bar"><ProgressBar value={Math.round((item.views / Math.max(1, topViewed[0].views)) * 100)} tone="gold" /></div>
          </div>)}
        </div> : <EmptyState icon={Eye} title="No product views yet" text="Product views appear once visitors open product pages with analytics consent." />}
      </section>
      <section className="adm-card">
        <header className="adm-card-head"><div><h2>Most enquired products</h2><p>Requests captured across all sources</p></div></header>
        {topEnquired.length ? <div className="adm-rank-list">
          {topEnquired.map((item, index) => <div className="adm-rank" key={(item.id ?? item.name) + index}>
            <span className="adm-rank-num">{index + 1}</span>
            <div><strong>{item.name}</strong><small>{item.enquiries} enquiries · {item.quantity} units</small></div>
          </div>)}
        </div> : <EmptyState icon={BarChart3} title="No enquiries yet" text="Product demand is ranked here after customers submit enquiries." />}
      </section>
    </div>

    <section className="adm-card">
      <header className="adm-card-head"><div><h2>Category interest</h2><p>Product views and category clicks by category</p></div><Filter size={17} className="adm-gold" /></header>
      {categories.length ? <div className="adm-category-bars">
        {categories.map(item => <div key={item.id}>
          <div><strong>{item.name}</strong><span>{item.views.toLocaleString('en-IN')} interactions</span></div>
          <ProgressBar value={Math.round((item.views / Math.max(1, categories[0].views)) * 100)} tone="burgundy" />
        </div>)}
      </div> : <p className="adm-muted">Category popularity appears after customers browse.</p>}
    </section>
  </Admin>;
}
