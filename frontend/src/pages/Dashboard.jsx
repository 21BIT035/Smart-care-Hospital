import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  UsersRound,
  BedDouble,
  Stethoscope,
  Siren,
  Plus,
  HeartPulse,
  CalendarDays,
  ArrowUpRight,
  TriangleAlert,
  Activity,
} from 'lucide-react';
import {
  useApp,
  Page,
  Stats,
  Pick,
  Panel,
  Badge,
  Table,
  Person,
  Empty,
  fmt,
  iso,
} from '../components/ui';
import { Plot, Ring, grouped, palette } from '../components/Charts';
import { patientForm } from './Patients';
export const daysData = (days, sources) =>
  Array.from({ length: days }, (_, i) => {
    const day = new Date(Date.now() - (days - i - 1) * 86400000);
    return {
      name: day.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }),
      ...Object.fromEntries(
        sources.map(([name, rows, key]) => [name, rows.filter((r) => iso(r[key]) === iso(day)).length]),
      ),
    };
  });
export function StockChart() {
  const { d } = useApp(),
    s = d.stats.stock;
  return (
    <Ring
      label="units"
      value={s.total}
      data={[
        { name: 'Available', value: s.available },
        { name: 'Unavailable', value: s.total - s.available },
      ]}
      colors={[palette[1], palette[3]]}
    />
  );
}
export default function Dashboard() {
  const app = useApp(),
    { d, u, admin, nurse, dep, bed, pat } = app,
    [period, set] = useState('14'),
    s = d.stats;
  const bedChart = ['Occupied', 'Available', 'Cleaning', 'Maintenance'].map((name) => ({
      name,
      value: s.beds[name] || 0,
    })),
    high = d.patients.filter((p) => p.risk === 'High Risk'),
    due = d.equipment
      .filter((e) => Date.parse(e.next) < Date.now() + d.settings.days * 86400000)
      .sort((a, b) => a.next.localeCompare(b.next));
  const alerts = d.alerts.filter((a) => a.status !== 'Resolved');
  return (
    <>
      <Page
        title={admin ? 'Hospital overview' : u.role === 'Doctor' ? 'My patients' : 'Nursing overview'}
        sub={(admin ? 'Hospital-wide activity' : 'Your assigned patients') + ' · ' + fmt(Date.now())}
      >
        <Link className="btn" to="/alerts">
          <Siren /> Emergency alerts
        </Link>
        {admin ? (
          <button className="primary" onClick={() => patientForm(app)}>
            <Plus /> Register patient
          </button>
        ) : (
          <Link className="btn primary" to="/monitoring">
            View vitals
          </Link>
        )}
      </Page>
      <Stats
        items={[
          [
            admin ? 'Total patients' : 'Assigned patients',
            s.total,
            UsersRound,
            'blue',
            '/patients',
            s.admitted + ' currently admitted',
          ],
          [
            'Available beds',
            s.beds.Available || 0,
            BedDouble,
            'green',
            nurse ? '/beds' : '/reports',
            (s.beds.Occupied || 0) + ' of ' + d.beds.length + ' occupied',
          ],
          admin
            ? [
                'Equipment units',
                s.stock.total,
                Stethoscope,
                'purple',
                '/equipment',
                s.stock.available + ' available',
              ]
            : [
                'Vital readings',
                d.vitals.length,
                Activity,
                'purple',
                '/monitoring',
                'View patient history',
              ],
          ['Active alerts', s.urgent, Siren, 'red', '/alerts', s.high + ' high-risk patients'],
        ]}
      />
      <div className="split">
        <Panel
          title="Patient flow"
          right={
            <Pick
              value={period}
              set={set}
              options={['7', '14', '30'].map((n) => [n, 'Last ' + n + ' days'])}
            />
          }
        >
          <Plot
            keys={['Admissions', 'Discharges']}
            data={daysData(+period, [
              ['Admissions', d.admissions, 'admittedAt'],
              ['Discharges', d.admissions, 'dischargedAt'],
            ])}
          />
        </Panel>
        <Panel title="Bed occupancy" right={nurse && <Link to="/beds">View beds ↗︎</Link>}>
          <Ring
            label="Occupied"
            value={(d.beds.length ? Math.round((100 * bedChart[0].value) / d.beds.length) : 0) + '%'}
            data={bedChart}
          />
        </Panel>
        <Panel title="Recent admissions" right={<Link to="/patients">All patients ↗︎</Link>}>
          <Table
            rows={d.admissions.slice(0, 5)}
            cols={[
              ['Patient', (a) => <Person p={pat(a.patient)} />],
              ['Department', (a) => dep(a.department)],
              ['Bed', (a) => bed(a.bed)],
              ['Admitted', (a) => fmt(a.admittedAt)],
            ]}
          />
        </Panel>
        <Panel title="Open alerts" right={<Link to="/alerts">View all ↗︎</Link>}>
          {alerts.slice(0, 5).map((a) => (
            <Link className="row" to={'/alerts?find=' + a.code} key={a._id}>
              <i className="tile red">
                <TriangleAlert />
              </i>
              <div>
                {a.type}
                <small>
                  {pat(a.patient)?.name || a.subjectName} · {bed(a.bed)}{' '}
                  {a.simulated ? '· SIMULATED' : ''}
                </small>
              </div>
              <Badge>{a.severity}</Badge>
            </Link>
          ))}
          {!alerts.length && <Empty text="No open alerts" />}
        </Panel>
      </div>
      <div className="grid2">
        <Panel title="Patient risk estimates" right={<Link to="/predictions">Review ↗︎</Link>}>
          <Ring
            value={s.total}
            label="Patients"
            data={grouped(d.patients, (p) => p.risk || 'Insufficient data')}
          />
        </Panel>
        <Panel title="High-risk patients" right={<Badge>Demo estimates</Badge>}>
          {high.map((p) => (
            <div key={p._id} className="row">
              <Person p={p} />
              <Badge>High Risk</Badge>
            </div>
          ))}
          {!high.length && <Empty />}
        </Panel>
        <Panel title="Patients by department">
          <Plot
            type="bar"
            keys={['Patients']}
            data={grouped(d.patients, (p) => dep(p.department)).map((r) => ({
              ...r,
              Patients: r.value,
            }))}
          />
        </Panel>
        <Panel title="Emergency alert trend">
          <Plot
            keys={['Alerts']}
            colors={['#e8596e']}
            data={daysData(+period, [['Alerts', d.alerts, 'createdAt']])}
          />
        </Panel>
        {admin && (
          <>
            <Panel title="Equipment availability">
              <StockChart />
            </Panel>
            <Panel title="Maintenance due">
              {due.map((e) => (
                <Link className="row" key={e._id} to={'/equipment/' + e._id}>
                  <div>
                    {e.name}
                    <small>
                      {e.code} · {e.location}
                    </small>
                  </div>
                  <Badge>{fmt(e.next)}</Badge>
                </Link>
              ))}
              {!due.length && <Empty />}
            </Panel>
          </>
        )}
      </div>
    </>
  );
}
