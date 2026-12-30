import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Siren, Plus, Activity, TriangleAlert, FlaskConical } from 'lucide-react';
import {
  Page,
  Panel,
  Table,
  Empty,
  Person,
  Details,
  Pick,
  Badge,
  useFilter,
  field as f,
  opts,
  fmt,
  useApp,
} from '../components/ui';
import { Plot } from '../components/Charts';
import { depFilter, staffOptions } from './Patients';
export const labels = {
  hr: 'Heart rate · bpm',
  spo2: 'SpO₂ · %',
  temp: 'Temperature · °C',
  rr: 'Respiration · /min',
  sys: 'Systolic · mmHg',
  dia: 'Diastolic · mmHg',
};
const inputs = (r) =>
  Object.entries(r.inputs)
    .map(
      ([k, v]) =>
        ({
          hr: 'HR',
          temp: '°C',
          rr: 'RR',
          spo2: 'SpO₂',
          sys: 'Sys',
          dia: 'Dia',
          age: 'Age',
          previousHr: 'Prior HR',
          previousSpo2: 'Prior SpO₂',
        })[k] +
        ' ' +
        (v ?? '—'),
    )
    .join(' · ');
const origin = (r) => <Badge>{r.simulated ? 'SIMULATED' : 'Manual'}</Badge>;
function patientPick(d, k, set) {
  return (
    <Pick
      value={k}
      set={set}
      label="Choose patient"
      options={d.patients.map((p) => [p._id, p.name + ' · ' + p.code])}
    />
  );
}
const time = (t) =>
  new Date(t).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
export function Monitoring() {
  const { d, pat } = useApp(),
    [k, set] = useState(d.patients.find((p) => p.status === 'Admitted')?._id);
  return (
    <>
      <Page title="Vital signs" sub="Manual observations and simulated readings">
        {patientPick(d, k, set)}
      </Page>
      {pat(k) ? <Vitals key={k} p={pat(k)} /> : <Empty text="Choose a patient" />}
    </>
  );
}
export function Vitals({ p }) {
  const { d, open, nurse, bed, dep } = useApp(),
    [metric, set] = useState('hr');
  const rows = d.vitals.filter((r) => r.patient === p._id),
    now = rows[0];
  function entry(simulated) {
    open({
      title: simulated ? 'Simulate reading' : 'Record vital signs',
      submit: simulated ? 'Generate reading' : 'Save reading',
      info: p.name + ' · ' + bed(p.bed) + (simulated ? ' · DEMO / SIMULATED DATA' : ''),
      url: '/patients/' + p._id + '/vitals',
      fields: simulated
        ? [f('scenario', 'Scenario', ['Routine', 'Outlier'])]
        : Object.entries(labels).map(([k, l]) =>
            f(k, l, 'number', {
              min: 0.1,
              max: { hr: 300, rr: 100, temp: 50, spo2: 100, sys: 350, dia: 250 }[k],
            }),
          ),
      map: (x) => (simulated ? { simulated, abnormal: x.scenario === 'Outlier' } : x),
    });
  }
  return (
    <>
      <Panel
        title={p.name + ' · ' + dep(p.department) + ' · ' + bed(p.bed)}
        right={
          nurse && p.bed ? (
            <div className="actions">
              <button onClick={() => entry(true)}>
                <FlaskConical /> Simulate
              </button>
              <button className="primary" onClick={() => entry(false)}>
                <Plus /> Add reading
              </button>
            </div>
          ) : (
            <Badge>{p.status}</Badge>
          )
        }
      >
        {now ? (
          <>
            <div className="actions mb-4">
              {origin(now)}
              <small>Latest observation · {fmt(now.at, true)}</small>
            </div>
            <div className="readings">
              {Object.entries(labels).map(([k, l]) => (
                <div key={k}>
                  <small>{l}</small>
                  <strong>{now[k]}</strong>
                  <Badge>{now.abnormal.includes(k) ? 'Abnormal' : 'Within range'}</Badge>
                </div>
              ))}
            </div>
          </>
        ) : (
          <Empty text="No readings recorded" />
        )}
        <small>
          Flags use configurable demonstration ranges at entry. This is not a certified monitoring
          device.
        </small>
      </Panel>
      {rows.length > 0 && (
        <>
          <Panel
            title="Reading history"
            right={<Pick options={Object.entries(labels)} value={metric} set={set} />}
          >
            <Plot
              type="line"
              keys={[labels[metric]]}
              data={rows
                .slice(0, 60)
                .reverse()
                .map((r) => ({
                  name: time(r.at) + (r.simulated ? ' · DEMO' : ''),
                  [labels[metric]]: r[metric],
                }))}
            />
          </Panel>
          <Panel title="Observation log">
            <Table
              rows={rows}
              cols={[
                ['Time', (r) => fmt(r.at, true)],
                ['Source', origin],
                ['BPM', 'hr'],
                ['SpO₂ %', 'spo2'],
                ['°C', 'temp'],
                ['Resp/min', 'rr'],
                ['BP', (r) => r.sys + ' / ' + r.dia],
                ['Flagged values', (r) => r.abnormal.join(', ') || '—'],
              ]}
            />
          </Panel>
        </>
      )}
    </>
  );
}
const severities = ['Critical', 'High', 'Medium', 'Low'];
export function Alerts() {
  const { d, open, pat, staff, dep, bed, admin } = useApp(),
    [url, set] = useSearchParams(),
    find = url.get('find');
  const [rows, filters] = useFilter(
    d.alerts,
    [
      ['status', 'All statuses', ['Active', 'Acknowledged', 'Resolved']],
      ['severity', 'All severities', severities],
      depFilter(d),
    ],
    (a) => [
      a.code,
      a.type,
      a.description,
      pat(a.patient)?.name,
      pat(a.patient)?.code,
      a.patient,
      bed(a.bed),
    ],
  );
  const list = rows.filter((a) => !find || a.code === find);
  function create(simulated) {
    open({
      title: simulated ? 'Simulate emergency' : 'Trigger emergency alert',
      info: 'Software demonstration only. This sends a notification within SmartCare and does not call emergency services.',
      danger: !simulated,
      submit: simulated ? 'Start drill' : 'Confirm trigger',
      url: '/alerts',
      fields: [
        f(
          'patient',
          'Admitted patient',
          d.patients.filter((p) => p.bed).map((p) => [p._id, p.name + ' · ' + bed(p.bed)]),
          { wide: true },
        ),
        ...(!simulated
          ? [
              f('type', 'Alert type'),
              f('severity', 'Severity', severities),
              f('description', 'Description', 'area'),
            ]
          : []),
      ],
      map: (x) => ({ ...x, simulated }),
    });
  }
  function respond(a, action) {
    open({
      title: action + ' · ' + a.code,
      initial: a,
      submit: action === 'Note' ? 'Add note' : action,
      url: '/alerts/' + a._id,
      fields: [
        ...(action === 'Assign'
          ? [
              f('doctor', 'Doctor', staffOptions(d, 'Doctor')),
              f('nurse', 'Nurse', staffOptions(d, 'Nurse')),
            ]
          : []),
        f('note', 'Response note', 'area'),
      ],
      map: (x) => ({ ...x, action }),
    });
  }
  return (
    <>
      <Page title="Emergency alerts" sub={d.stats.urgent + ' active · Software events only'}>
        <button onClick={() => create(true)}>Simulate emergency</button>
        <button className="danger" onClick={() => create(false)}>
          <Siren /> Trigger alert
        </button>
      </Page>
      {filters}
      {find && (
        <button className="mb-4" onClick={() => set({})}>
          Show all alerts
        </button>
      )}
      {!list.length && <Empty />}
      {list.map((a) => (
        <Panel
          key={a._id}
          cls={'event event-' + a.severity}
          title={a.type + ' · ' + a.code}
          right={
            <div className="actions">
              <Badge>{a.severity}</Badge>
              <Badge>{a.status}</Badge>
              {a.simulated && <Badge>SIMULATED</Badge>}
            </div>
          }
        >
          <div className="row">
            {pat(a.patient) ? (
              <Person p={pat(a.patient)} />
            ) : (
              <span>
                {a.subjectName} · {a.subjectCode}
              </span>
            )}
            <small>{fmt(a.createdAt, true)}</small>
          </div>
          <div className="details">
            <div>
              <small>Location at trigger</small>
              {dep(a.department)} · {bed(a.bed)}
            </div>
            <div>
              <small>Doctor / Nurse</small>
              {staff(a.doctor)} · {staff(a.nurse)}
            </div>
            <div>
              <small>Event details</small>
              {a.description}
            </div>
          </div>
          {a.notes.length > 0 && (
            <details>
              <summary>Response history ({a.notes.length})</summary>
              {a.notes.map((n) => (
                <div className="row" key={n._id}>
                  <div>
                    {n.text}
                    <small>
                      {staff(n.by)} · {fmt(n.at, true)}
                    </small>
                  </div>
                </div>
              ))}
            </details>
          )}
          {a.status !== 'Resolved' && (
            <div className="actions end">
              {admin && <button onClick={() => respond(a, 'Assign')}>Assign staff</button>}
              <button onClick={() => respond(a, 'Note')}>Add note</button>
              {a.status === 'Active' ? (
                <button className="primary" onClick={() => respond(a, 'Acknowledge')}>
                  Acknowledge
                </button>
              ) : (
                <button className="primary" onClick={() => respond(a, 'Resolve')}>
                  Resolve
                </button>
              )}
            </div>
          )}
        </Panel>
      ))}
    </>
  );
}
const priorities = {
  Normal: 'Routine review',
  'Low Risk': 'Review this shift',
  'High Risk': 'Review first',
};
export function Predictions() {
  const { d, pat, admin, open } = useApp(),
    [k, set] = useState(d.predictions[0]?.patient),
    [mode, choose] = useState('Patient risk');
  const rows = d.predictions.filter((r) => r.patient === k),
    r = rows[0];
  const eq = [...d.equipment].sort(
    (a, b) =>
      (['High', 'Medium', 'Low'].indexOf(a.forecast?.risk?.split(' ')[0]) + 1 || 4) -
        (['High', 'Medium', 'Low'].indexOf(b.forecast?.risk?.split(' ')[0]) + 1 || 4) ||
      a.next.localeCompare(b.next),
  );
  return (
    <>
      <Page
        title="Predictive analytics"
        sub="Baseline models trained on synthetic examples · No clinical validation"
      >
        {admin && <Pick options={['Patient risk', 'Equipment maintenance']} value={mode} set={choose} />}
      </Page>
      {mode === 'Patient risk' ? (
        <>
          <Panel title="Patient risk estimate" right={patientPick(d, k, set)}>
            {r ? (
              <>
                <div className="actions mb-4">
                  {origin(r)}
                  <small>{fmt(r.at, true)}</small>
                  {r.risk && (
                    <>
                      <Badge>{r.risk}</Badge>
                      <b>{priorities[r.risk]}</b>
                    </>
                  )}
                </div>
                {!r.risk && <p className="info">{r.reason}</p>}
                <Details
                  rows={Object.entries(r.inputs).map(([k, v]) => [
                    labels[k] ||
                      { age: 'Age', previousHr: 'Previous BPM', previousSpo2: 'Previous SpO₂' }[k],
                    String(v ?? '—'),
                  ])}
                />
              </>
            ) : (
              <Empty text="Insufficient data for a prediction" />
            )}
            <small>
              Estimates require two readings of the same source in the current admission. Priorities
              apply to the training exercise only.
            </small>
          </Panel>
          <Panel title="Risk trend · 0 normal, 1 low, 2 high">
            <Plot
              type="line"
              keys={['Risk']}
              data={rows
                .filter((a) => a.risk)
                .slice(0, 60)
                .reverse()
                .map((a) => ({
                  name: time(a.at) + (a.simulated ? ' · DEMO' : ''),
                  Risk: Object.keys(priorities).indexOf(a.risk),
                }))}
            />
          </Panel>
          <Panel title="Prediction history">
            <Table
              rows={rows}
              cols={[
                ['Time', (a) => fmt(a.at, true)],
                ['Data', origin],
                ['Estimate', (a) => a.risk || a.reason],
                ['Review priority', (a) => priorities[a.risk]],
                ['Input values', (a) => <div className="wrap">{inputs(a)}</div>],
              ]}
            />
          </Panel>
        </>
      ) : (
        <Panel title="Service priorities">
          <p className="info">
            Model estimates are independent of recorded faults. Refresh after changing usage or service
            records.
          </p>
          <Table
            rows={eq}
            cols={[
              [
                'Equipment',
                (e) => (
                  <Link to={'/equipment/' + e._id}>
                    {e.name}
                    <small>{e.code}</small>
                  </Link>
                ),
              ],
              [
                'Estimate',
                (e) => (
                  <>
                    <Badge>{e.forecast?.risk || 'Insufficient data'}</Badge>
                    <small>{fmt(e.forecast?.at, true)}</small>
                  </>
                ),
              ],
              ['Faults', 'faults'],
              ['Next service', (e) => fmt(e.next)],
              [
                'Suggested review',
                (e) => (
                  <div className="wrap">
                    {e.forecast?.reason ||
                      {
                        High: 'Prioritize inspection',
                        Medium: 'Plan a service review',
                        Low: 'Follow current schedule',
                      }[e.forecast?.risk?.split(' ')[0]]}
                  </div>
                ),
              ],
              [
                '',
                (e) => (
                  <button
                    onClick={() =>
                      open({
                        title: 'Refresh estimate for ' + e.code + '?',
                        submit: 'Refresh estimate',
                        url: '/equipment/' + e._id + '/forecast',
                      })
                    }
                  >
                    Refresh
                  </button>
                ),
              ],
            ]}
          />
        </Panel>
      )}
    </>
  );
}
