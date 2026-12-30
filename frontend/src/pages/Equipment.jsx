import React from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Page,
  Panel,
  Table,
  Empty,
  Details,
  Badge,
  useFilter,
  field as f,
  opts,
  fmt,
  today,
  useApp,
} from '../components/ui';
import { depFilter, opt } from './Patients';
import { StockChart } from './Dashboard';
import { Plot } from '../components/Charts';
const categories = [
    'Ventilator',
    'Oxygen Cylinder',
    'Patient Monitor',
    'Wheelchair',
    'ECG Machine',
    'Infusion Pump',
    'Other',
  ],
  states = ['Available', 'In Use', 'Under Maintenance', 'Out of Service'],
  number = { min: 0, step: 1 };
function equipmentForm({ open, d }, e) {
  open({
    title: e ? 'Update equipment' : 'Add equipment',
    width: 740,
    url: '/equipment' + (e ? '/' + e._id : ''),
    method: e ? 'put' : 'post',
    initial: e || { quantity: 1, available: 1, status: 'Available', hours: 0, faults: 0 },
    fields: [
      f('name', 'Equipment name'),
      f('category', 'Category', categories),
      f('serial', 'Serial number'),
      f('manufacturer', 'Manufacturer'),
      f('purchase', 'Purchased', 'date', { max: today() }),
      f('warranty', 'Warranty expiry', 'date'),
      f('location', 'Location'),
      f('department', 'Department', opts(d.departments)),
      f('quantity', 'Total quantity', 'number', { min: 1, step: 1 }),
      f('available', 'Available quantity', 'number', number),
      f('status', 'Status', states),
      f('hours', 'Cumulative usage hours', 'number', number),
      f('faults', 'Reported fault count', 'number', number),
      f('last', 'Last maintenance', 'date', { ...opt, max: today(), readOnly: !!e?.last }),
      f('next', 'Next maintenance', 'date'),
    ],
    map: (x) => (e?.last ? { ...x, last: e.last } : x),
  });
}
export function Equipment() {
  const app = useApp(),
    { d, dep } = app,
    [rows, filters] = useFilter(d.equipment, [
      depFilter(d),
      ['category', 'All categories', categories],
      ['status', 'All statuses', states],
    ]);
  const due = d.equipment.filter((e) => Date.parse(e.next) <= Date.now() + d.settings.days * 86400000);
  return (
    <>
      <Page
        title="Equipment"
        sub={
          d.equipment.length +
          ' inventory records · ' +
          due.length +
          ' due for service · ' +
          d.equipment.filter((e) => e.available <= d.settings.stock).length +
          ' low stock'
        }
      >
        <button className="primary" onClick={() => equipmentForm(app)}>
          Add equipment
        </button>
      </Page>
      <div className="grid2">
        <Panel title="Stock availability">
          <StockChart />
        </Panel>
        <Panel title="Utilization by category">
          <Plot
            type="bar"
            keys={['In use']}
            data={categories.map((name) => ({
              name,
              'In use': d.equipment
                .filter((e) => e.category === name && e.status === 'In Use')
                .reduce((n, e) => n + e.quantity - e.available, 0),
            }))}
          />
        </Panel>
      </div>
      <Panel>
        {filters}
        <Table
          rows={rows}
          cols={[
            [
              'Asset',
              (e) => (
                <Link to={'/equipment/' + e._id}>
                  {e.name}
                  <small>
                    {e.code} · {e.serial}
                  </small>
                </Link>
              ),
            ],
            ['Department', (e) => dep(e.department)],
            ['Availability', (e) => e.available + ' / ' + e.quantity],
            ['Status', (e) => <Badge>{e.status}</Badge>],
            [
              'Service due',
              (e) => <span style={{ color: due.includes(e) ? '#c35421' : '' }}>{fmt(e.next)}</span>,
            ],
            ['', (e) => <button onClick={() => equipmentForm(app, e)}>Update stock</button>],
          ]}
        />
      </Panel>
    </>
  );
}
export function Asset() {
  const app = useApp(),
    { d, open, get, staff, dep } = app,
    { key } = useParams(),
    e = get('equipment', key);
  if (!e) return <Empty />;
  function service() {
    open({
      title: 'Record maintenance',
      url: '/equipment/' + key + '/maintenance',
      initial: { at: today(), hours: e.hours },
      fields: [
        f('at', 'Service date', 'date', { max: today() }),
        f('next', 'Next service date', 'date'),
        f('hours', 'Cumulative hours', 'number', number),
        f('note', 'Service notes', 'area'),
      ],
    });
  }
  return (
    <>
      <Page title={e.name} sub={e.code + ' · ' + e.serial + ' · ' + dep(e.department)}>
        {!e.hours && e.status === 'Available' && (
          <button
            onClick={() =>
              open({
                title: 'Remove unused equipment?',
                danger: true,
                submit: 'Remove',
                method: 'delete',
                url: '/equipment/' + key,
                after: () => app.nav('/equipment'),
              })
            }
          >
            Remove
          </button>
        )}
        <button onClick={() => equipmentForm(app, e)}>Edit asset</button>
        <button className="primary" onClick={service}>
          Record maintenance
        </button>
      </Page>
      <Panel title="Inventory details" right={<Badge>{e.status}</Badge>}>
        <Details
          rows={[
            ['Category', e.category],
            ['Manufacturer', e.manufacturer],
            ['Location', e.location],
            ['Stock', e.available + ' of ' + e.quantity + ' available'],
            ['Purchased', fmt(e.purchase)],
            ['Warranty expires', fmt(e.warranty)],
            ['Reported faults', String(e.faults)],
            ['Total usage', e.hours + ' hours'],
            ['Last service', fmt(e.last)],
            ['Next service', fmt(e.next)],
            ['Demo forecast', e.forecast?.risk || e.forecast?.reason],
          ]}
        />
      </Panel>
      <Panel title="Maintenance history">
        <Table
          rows={d.maintenance.filter((m) => m.equipment === key)}
          cols={[
            ['Date', (m) => fmt(m.at)],
            ['Service notes', (m) => <div className="wrap">{m.note}</div>],
            ['Hours', 'hours'],
            ['Next service', (m) => fmt(m.next)],
            ['Logged by', (m) => staff(m.by)],
          ]}
        />
      </Panel>
      <Panel title="Usage log">
        <Table
          rows={[...e.usage].reverse()}
          cols={[
            ['Timestamp', (r) => fmt(r.at, true)],
            ['Hours', 'hours'],
            ['Available', 'available'],
            ['Updated by', (r) => staff(r.by)],
          ]}
        />
      </Panel>
    </>
  );
}
