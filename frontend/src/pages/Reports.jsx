import React, { useState } from 'react';
import { message } from 'antd';
import { Printer, Download } from 'lucide-react';
import { Page, Panel, Table, Pick, opts, fmt, iso, useApp } from '../components/ui';
import { Plot, grouped } from '../components/Charts';
export function exportCsv(name, cols, rows) {
  const quote = (v) => {
    let x = String(v ?? '');
    return '"' + (/^[\s]*[=+@-]/.test(x) ? "'" : '') + x.replaceAll('"', '""') + '"';
  };
  const csv = [cols, ...rows.map((r) => cols.map((k) => r[k]))]
    .map((a) => a.map(quote).join(','))
    .join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  link.download = 'SmartCare-' + name + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
export default function Reports() {
  const { d, dep, pat, get, bed, admin } = useApp();
  const [type, choose] = useState('Admissions'),
    [q, search] = useState(''),
    [department, select] = useState(''),
    [from, start] = useState(''),
    [to, end] = useState(''),
    [print, printing] = useState(false);
  const patient = (x) => pat(x.patient)?.name || x.subjectName || '—';
  const demo = (x) => (x.simulated ? 'SIMULATED' : 'Manual');
  const visit = (x) => ({
    Patient: patient(x),
    Bed: bed(x.bed),
    Admitted: fmt(x.admittedAt, true),
    Discharged: fmt(x.dischargedAt, true),
  });
  const reports = {
    Admissions: [d.admissions, 'admittedAt', visit],
    Discharges: [d.admissions.filter((x) => x.dischargedAt), 'dischargedAt', visit],
    'Bed occupancy': [
      d.beds,
      'updatedAt',
      (x) => ({ Bed: x.code, Ward: x.ward, Status: x.status, Patient: patient(x) }),
    ],
    ...(admin
      ? {
          'Equipment availability': [
            d.equipment,
            'updatedAt',
            (x) => ({
              Asset: x.name,
              ID: x.code,
              Stock: x.quantity,
              Available: x.available,
              Status: x.status,
            }),
          ],
          'Equipment maintenance': [
            d.maintenance,
            'at',
            (x) => ({
              Asset: get('equipment', x.equipment)?.name,
              ID: get('equipment', x.equipment)?.code,
              Hours: x.hours,
              Next: fmt(x.next),
              Work: x.note,
            }),
          ],
        }
      : {}),
    'Vital history': [
      d.vitals,
      'at',
      (x) => ({
        Patient: patient(x),
        Source: demo(x),
        BPM: x.hr,
        'SpO₂': x.spo2,
        '°C': x.temp,
        RR: x.rr,
        BP: x.sys + '/' + x.dia,
        Flags: x.abnormal.join(', '),
      }),
    ],
    'Emergency alerts': [
      d.alerts,
      'createdAt',
      (x) => ({
        ID: x.code,
        Patient: patient(x),
        Source: x.simulated ? 'SIMULATED' : x.type === 'Abnormal vitals' ? 'Vital rule' : 'Manual',
        Type: x.type,
        Severity: x.severity,
        Status: x.status,
      }),
    ],
    'Patient risk': [
      d.predictions,
      'at',
      (x) => ({ Patient: patient(x), Source: demo(x), Estimate: x.risk || x.reason }),
    ],
    'Department statistics': [d.patients, 'createdAt', (x) => ({ Patient: x.name, Status: x.status })],
  };
  const [data, key, format] = reports[type],
    invalid = from && to && from > to;
  let rows = data
    .filter(
      (x) =>
        (!department || x.department === department) &&
        (!from || iso(x[key]) >= from) &&
        (!to || iso(x[key]) <= to),
    )
    .map((x) => ({ Date: fmt(x[key], true), Department: dep(x.department), ...format(x) }))
    .filter((r) => Object.values(r).join(' ').toLowerCase().includes(q.toLowerCase()));
  const summary = grouped(rows, (r) => r.Department).map((g) => ({ name: g.name, Records: g.value }));
  const n = rows.length,
    measure =
      type === 'Equipment availability'
        ? 'Available units · ' + rows.reduce((a, b) => a + b.Available, 0)
        : type === 'Bed occupancy'
          ? 'Occupied · ' + rows.filter((r) => r.Status === 'Occupied').length
          : type === 'Emergency alerts'
            ? 'Active · ' + rows.filter((r) => r.Status === 'Active').length
            : 'Departments · ' + summary.length;
  if (type === 'Department statistics')
    rows = summary.map((g) => ({
      Department: g.name,
      Patients: g.Records,
      Admitted: rows.filter((x) => x.Department === g.name && x.Status === 'Admitted').length,
      Discharged: rows.filter((x) => x.Department === g.name && x.Status === 'Discharged').length,
    }));
  const cols = Object.keys(rows[0] || {});
  async function download() {
    try {
      const { downloadReport } = await import('../services/pdf');
      downloadReport(
        type,
        [
          department ? dep(department) : 'All departments',
          from || 'Beginning',
          to || 'now',
          n + ' records',
          measure,
          q,
        ]
          .filter(Boolean)
          .join('   /   '),
        cols,
        rows,
      );
    } catch {
      message.error('PDF generation failed. Use Print and Save as PDF.');
    }
  }
  function pdf() {
    printing(true);
    setTimeout(() => {
      window.print();
      printing(false);
    }, 180);
  }
  return (
    <>
      <Page title="Reports" sub="Use the filters to refine the chart and all exports.">
        <button disabled={!rows.length} onClick={() => exportCsv(type, cols, rows)}>
          <Download /> Export CSV
        </button>
        <button disabled={!rows.length} onClick={pdf}>
          <Printer /> Print
        </button>
        <button className="primary" disabled={!rows.length} onClick={download}>
          <Download /> Export PDF
        </button>
      </Page>
      <div className="filters">
        <Pick options={Object.keys(reports)} value={type} set={choose} />
        <Pick label="All departments" options={opts(d.departments)} value={department} set={select} />
        <label>
          From <input type="date" value={from} onChange={(e) => start(e.target.value)} />
        </label>
        <label>
          To <input type="date" value={to} onChange={(e) => end(e.target.value)} />
        </label>
        <input
          placeholder="Search report"
          type="search"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <button
          className="link"
          onClick={() => {
            select('');
            search('');
            start('');
            end('');
          }}
        >
          Reset
        </button>
      </div>
      {invalid && <p className="error">The start date must precede the end date.</p>}
      <Panel title={type + ' · ' + n + ' records'} right={<strong>{measure}</strong>}>
        <p>
          SmartCare demo · {department ? dep(department) : 'All departments'} · {from || 'Beginning'} to{' '}
          {to || 'now'} (UTC)
          {key === 'updatedAt'
            ? ' · Current snapshot filtered by last update'
            : type === 'Department statistics'
              ? ' · Registration dates'
              : ''}
          {q ? ' · Search ' + q : ''}
        </p>
        <div className="noprint">
          <Plot type="bar" keys={['Records']} data={summary} height={170} />
        </div>
        <Table
          rows={rows}
          size={print ? Math.max(1, rows.length) : 12}
          cols={cols.map((k) => [k, (x) => <div className="wrap">{x[k]}</div>])}
        />
      </Panel>
    </>
  );
}
