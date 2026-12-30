import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Empty } from './ui';
export const palette = ['#3267eb', '#21b49b', '#f6b354', '#96a3bc', '#e8596e', '#7f6ee9'];
export const grouped = (rows, key, n) =>
  Object.entries(
    rows.reduce((m, x) => {
      let k = key(x);
      m[k] = (m[k] || 0) + (n ? n(x) : 1);
      return m;
    }, {}),
  ).map(([name, value]) => ({ name, value }));
export function Plot({ data, keys, type = 'area', height = 218, colors = palette }) {
  const id = React.useId().replaceAll(':', '');
  if (!data.length) return <Empty />;
  let C = type === 'bar' ? BarChart : type === 'line' ? LineChart : AreaChart;
  return (
    <>
      <div className="legend">
        {keys.map((k, i) => (
          <span key={k}>
            <i style={{ background: colors[i] }} />
            {k}
          </span>
        ))}
      </div>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <C data={data} margin={{ top: 10, right: 15, bottom: 0, left: -18 }}>
            <defs>
              {keys.map((k, i) => (
                <linearGradient key={k} id={id + i} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={colors[i]} stopOpacity=".24" />
                  <stop offset="100%" stopColor={colors[i]} stopOpacity=".015" />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} stroke="#e8edf5" strokeDasharray="4 4" />
            <XAxis
              dataKey="name"
              axisLine={false}
              tickLine={false}
              minTickGap={16}
              tickMargin={10}
              fontSize={11}
              stroke="#8190aa"
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              fontSize={11}
              stroke="#8190aa"
              domain={type === 'line' ? ['auto', 'auto'] : [0, 'auto']}
            />
            <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#edf0f6' }} />
            {keys.map((k, i) => {
              const props = { dataKey: k, stroke: colors[i], isAnimationActive: false };
              return type === 'bar' ? (
                <Bar
                  key={k}
                  {...props}
                  stroke="none"
                  maxBarSize={43}
                  radius={[5, 5, 0, 0]}
                  fill={colors[i]}
                />
              ) : type === 'line' ? (
                <Line key={k} {...props} strokeWidth={2.5} dot={{ r: 3 }} />
              ) : (
                <Area
                  key={k}
                  {...props}
                  type="monotone"
                  fill={'url(#' + id + i + ')'}
                  strokeWidth={2.7}
                />
              );
            })}
          </C>
        </ResponsiveContainer>
      </div>
    </>
  );
}
export function Ring({ data, label, value, colors = palette }) {
  if (!data.some((x) => x.value)) return <Empty />;
  return (
    <div className="ring">
      <div>
        <ResponsiveContainer height={198} width="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              innerRadius="71%"
              outerRadius="95%"
              strokeWidth={3}
              startAngle={90}
              endAngle={-270}
              isAnimationActive={false}
            >
              {data.map((x, i) => (
                <Cell key={i} fill={colors[i]} />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
        <div>
          <strong>{value}</strong>
          <small>{label}</small>
        </div>
      </div>
      <div className="legend">
        {data.map((x, i) => (
          <span key={x.name}>
            <i style={{ background: colors[i] }} />
            {x.name}
            <b>{x.value}</b>
          </span>
        ))}
      </div>
    </div>
  );
}
