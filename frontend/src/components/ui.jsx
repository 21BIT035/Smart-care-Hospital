import React, { createContext, useContext, useState, useEffect } from 'react';
import { Modal, Pagination, message } from 'antd';
import { Inbox, Search, ChevronRight, HeartPulse, Activity } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
export const Context = createContext(null),
  useApp = () => useContext(Context);
export const fmt = (x, time = false) =>
  x
    ? new Date(x).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        ...(time ? { hour: '2-digit', minute: '2-digit' } : {}),
      })
    : '—';
export const iso = (x) => (x ? new Date(x).toISOString().slice(0, 10) : '');
export const today = () => iso(Date.now());
export const opts = (list, label = 'name') => list.map((r) => [r._id, r[label]]);
export const field = (name, label, type = 'text', extra = {}) => ({ name, label, type, ...extra });
export function Brand() {
  return (
    <div className="brand">
      <span>
        <Activity size={27} strokeWidth={2.6} />
      </span>
      SmartCare
    </div>
  );
}
export function Page({ title, sub, children }) {
  return (
    <div className="heading">
      <div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      <div className="actions">{children}</div>
    </div>
  );
}
export function Panel({ title, right, children, cls = '' }) {
  return (
    <section className={'panel ' + cls}>
      {(title || right) && (
        <header>
          <h2>{title}</h2>
          {right}
        </header>
      )}
      {children}
    </section>
  );
}
export function Badge({ children }) {
  let s = String(children || 'Pending');
  return (
    <span
      className={
        'badge ' +
        (/Critical|High Risk|High Maintenance|Out of Service|Active|Abnormal|Disabled/.test(s)
          ? 'red'
          : /Available|Resolved|Normal|Admitted|Enabled|Low Maintenance/.test(s)
            ? 'green'
            : /Cleaning|Maintenance|High|Acknowledged|Medium|Low Risk|Simulated|SIMULATED/.test(s)
              ? 'amber'
              : 'blue')
      }
    >
      {s}
    </span>
  );
}
export function Avatar({ name }) {
  return (
    <span className={'avatar av' + ((name || 'X').charCodeAt(0) % 5)}>
      {name
        ?.replace(/^Dr\. /, '')
        .split(' ')
        .slice(0, 2)
        .map((a) => a[0])
        .join('')}
    </span>
  );
}
export function Person({ p, sub }) {
  return p ? (
    <Link className="person" to={'/patients/' + p._id}>
      <Avatar name={p.name} />
      <span>
        {p.name}
        <small>{sub || p.code}</small>
      </span>
    </Link>
  ) : (
    <>—</>
  );
}
export function Empty({ text = 'No matching records' }) {
  return (
    <div className="empty">
      <Inbox size={29} />
      {text}
    </div>
  );
}
export function Table({ cols, rows, size = 8, onRow }) {
  const [page, set] = useState(1);
  const at = Math.min(page, Math.ceil(rows.length / size) || 1);
  if (!rows.length) return <Empty />;
  return (
    <>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {cols.map(([k], i) => (
                <th key={i}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice((at - 1) * size, at * size).map((r, i) => (
              <tr key={r._id || i} onClick={onRow ? () => onRow(r) : undefined}>
                {cols.map(([k, g], j) => (
                  <td key={j}>{(typeof g === 'function' ? g(r) : r[g]) ?? '—'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > size && (
        <Pagination
          current={at}
          pageSize={size}
          total={rows.length}
          showSizeChanger={false}
          onChange={set}
          size="small"
        />
      )}
    </>
  );
}
export function Pick({ value, set, options, label }) {
  return (
    <select aria-label={label} value={value || ''} onChange={(e) => set(e.target.value)}>
      {label && <option value="">{label}</option>}
      {options.map((o) => {
        let [v, l] = Array.isArray(o) ? o : [o, o];
        return (
          <option key={v} value={v}>
            {l}
          </option>
        );
      })}
    </select>
  );
}
export function useFilter(rows, filters = [], names = null) {
  const [state, set] = useState({}),
    [q, search] = useState('');
  const filtered = rows.filter(
    (r) =>
      filters.every(([k]) => !state[k] || r[k] === state[k]) &&
      (!q ||
        String(names ? names(r) : Object.values(r).join(' '))
          .toLowerCase()
          .includes(q.toLowerCase())),
  );
  return [
    filtered,
    <div className="filters">
      <label className="search">
        <Search size={17} />
        <input
          type="search"
          placeholder="Search records"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      {filters.map(([k, label, opt]) => (
        <Pick
          key={k}
          label={label}
          options={opt}
          value={state[k]}
          set={(v) => set({ ...state, [k]: v })}
        />
      ))}
      <button
        className="link"
        onClick={() => {
          search('');
          set({});
        }}
      >
        Reset
      </button>
    </div>,
  ];
}
export function FormDialog({ spec, close, refresh }) {
  const [data, set] = useState(spec.initial || {}),
    [saving, busy] = useState(false),
    [error, fail] = useState('');
  async function submit(e) {
    e.preventDefault();
    if (saving) return;
    busy(true);
    fail('');
    try {
      let payload = {};
      for (let f of spec.fields || []) {
        if (f.when && !f.when(data)) continue;
        const v = data[f.name] ?? '';
        payload[f.name] =
          v === '' && f.optional ? (f.empty ?? undefined) : f.type === 'number' ? Number(v) : v;
      }
      if (spec.map) payload = spec.map(payload);
      const r = spec.action
        ? await spec.action(payload)
        : await api.request({ method: spec.method || 'post', url: spec.url, data: payload });
      message.success(spec.success || 'Changes saved');
      close();
      spec.after?.(r);
      refresh();
    } catch (e) {
      fail(e.message);
    } finally {
      busy(false);
    }
  }
  return (
    <Modal
      open
      width={spec.width || 620}
      onCancel={close}
      footer={null}
      title={spec.title}
      maskClosable={false}
      closable={!spec.force}
      keyboard={!spec.force}
    >
      <form onSubmit={submit}>
        {spec.info && <p className="info">{spec.info}</p>}
        <div className="formgrid">
          {spec.fields?.map((f) => {
            if (f.when && !f.when(data)) return null;
            const v = data[f.name] ?? '',
              props = {
                value: f.type === 'date' ? iso(v) : v,
                required: !f.optional,
                onChange: (e) =>
                  set({ ...data, [f.name]: e.target.value, ...f.change?.(e.target.value, data) }),
                name: f.name,
                placeholder: f.placeholder || '',
                maxLength: f.maxLength || 2500,
              };
            const options = typeof f.type === 'function' ? f.type(data) : f.type;
            return (
              <label key={f.name} className={f.wide || f.type === 'area' ? 'wide' : ''}>
                {f.label}
                {!f.optional && <b> *</b>}
                {Array.isArray(options) ? (
                  <select {...props}>
                    <option value="">Select…</option>
                    {options.map((o) => {
                      const [a, b] = Array.isArray(o) ? o : [o, o];
                      return (
                        <option value={a} key={a}>
                          {b}
                        </option>
                      );
                    })}
                  </select>
                ) : f.type === 'area' ? (
                  <textarea {...props} rows={3} />
                ) : (
                  <input
                    {...props}
                    type={f.type}
                    step={f.step || 'any'}
                    min={f.min}
                    max={f.max}
                    minLength={f.minLength}
                    readOnly={f.readOnly}
                  />
                )}
              </label>
            );
          })}
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="actions end">
          {!spec.force && (
            <button type="button" disabled={saving} onClick={close}>
              Cancel
            </button>
          )}
          <button disabled={saving} className={spec.danger ? 'danger' : 'primary'}>
            {saving ? 'Saving…' : spec.submit || 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
export function Stats({ items }) {
  return (
    <div className="stats">
      {items.map(([title, n, Icon = HeartPulse, color = 'blue', to, sub], i) => (
        <Link key={title} to={to || '.'} className="stat">
          <div className="flex items-center gap-3">
            <i className={'tile ' + color}>
              <Icon size={21} />
            </i>
            {title}
          </div>
          <strong>{n}</strong>
          <small>{sub}</small>
          <ChevronRight size={16} />
        </Link>
      ))}
    </div>
  );
}
export function Details({ rows }) {
  return (
    <div className="details">
      {rows.map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          {v || '—'}
        </div>
      ))}
    </div>
  );
}
