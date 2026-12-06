import React from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

export const chartColors = ['#7b1533', '#b88a47', '#2f6b4f', '#486a8c', '#8a5a9e', '#b45f3c'];

const tooltipStyle = {
  borderRadius: 12,
  border: '1px solid #eadfd4',
  background: '#fffdfa',
  boxShadow: '0 12px 32px rgba(60, 25, 15, .12)',
  fontSize: 12,
  color: '#2a1712',
};

const axis = { fontSize: 11, fill: '#8b7a6e' };

export function TrendChart({ data, xKey = 'date', series = [], height = 260, moneyFormat }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <defs>
          {series.map((item, index) => (
            <linearGradient key={item.key} id={'grad-' + item.key} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={item.color ?? chartColors[index]} stopOpacity={0.26} />
              <stop offset="100%" stopColor={item.color ?? chartColors[index]} stopOpacity={0.015} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid stroke="#efe6dc" strokeDasharray="3 4" vertical={false} />
        <XAxis dataKey={xKey} tick={axis} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={24} />
        <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} width={48}
          tickFormatter={value => moneyFormat ? '₹' + Math.round(value / 100).toLocaleString('en-IN') : value} />
        <Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [moneyFormat ? '₹' + (value / 100).toLocaleString('en-IN') : Number(value).toLocaleString('en-IN'), name]} />
        <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
        {series.map((item, index) => (
          <Area key={item.key} type="monotone" dataKey={item.key} name={item.label} stroke={item.color ?? chartColors[index]}
            fill={'url(#grad-' + item.key + ')'} strokeWidth={2} activeDot={{ r: 4 }} dot={false} />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function BarsChart({ data, xKey = 'label', series = [], height = 260, horizontal = false, moneyFormat }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 12, left: horizontal ? 8 : -10, bottom: 0 }}>
        <CartesianGrid stroke="#efe6dc" strokeDasharray="3 4" vertical={horizontal} horizontal={!horizontal} />
        {horizontal ? <XAxis type="number" tick={axis} tickLine={false} axisLine={false} allowDecimals={false} /> : <XAxis dataKey={xKey} tick={axis} tickLine={false} axisLine={false} />}
        {horizontal ? <YAxis type="category" dataKey={xKey} width={120} tick={axis} tickLine={false} axisLine={false} /> : <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} width={48} />}
        <Tooltip contentStyle={tooltipStyle} formatter={value => moneyFormat ? '₹' + (value / 100).toLocaleString('en-IN') : Number(value).toLocaleString('en-IN')} />
        {series.map((item, index) => (
          <Bar key={item.key} dataKey={item.key} name={item.label} fill={item.color ?? chartColors[index]} radius={horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0]} maxBarSize={38} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function LineSeries({ data, xKey = 'date', series = [], height = 240 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid stroke="#efe6dc" strokeDasharray="3 4" vertical={false} />
        <XAxis dataKey={xKey} tick={axis} tickLine={false} axisLine={false} minTickGap={24} />
        <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} width={44} />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
        {series.map((item, index) => (
          <Line key={item.key} type="monotone" dataKey={item.key} name={item.label} stroke={item.color ?? chartColors[index]}
            strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function DonutChart({ data, height = 230, nameKey = 'name', valueKey = 'value' }) {
  const total = data.reduce((sum, item) => sum + Number(item[valueKey] || 0), 0);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie data={data} dataKey={valueKey} nameKey={nameKey} innerRadius="58%" outerRadius="82%" paddingAngle={3} stroke="none">
          {data.map((entry, index) => <Cell key={entry[nameKey]} fill={chartColors[index % chartColors.length]} />)}
        </Pie>
        <Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [Number(value).toLocaleString('en-IN') + (total ? ' · ' + Math.round((value / total) * 100) + '%' : ''), name]} />
        <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}
