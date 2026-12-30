import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { BedDouble, Plus, ArrowLeftRight, LogOut, Pencil } from 'lucide-react';
import {
  Page,
  Panel,
  Table,
  Empty,
  Avatar,
  Person,
  Details,
  Pick,
  Badge,
  useFilter,
  field as f,
  opts,
  fmt,
  iso,
  today,
  useApp,
} from '../components/ui';
import { api } from '../services/api';
import { Vitals } from './Clinical';
export const depFilter = (d) => ['department', 'All departments', opts(d.departments)];
export const staffOptions = (d, role) => opts(d.staff.filter((x) => x.active && x.role === role));
export const opt = { optional: true };
const free = (d, k) =>
  d.beds
    .filter((b) => b.status === 'Available' && b.department === k)
    .map((b) => [b._id, b.code + ' · ' + b.ward]);
function age(v) {
  if (!v) return '';
  let n = today();
  return Number(n.slice(0, 4)) - Number(v.slice(0, 4)) - Number(n.slice(5) < v.slice(5));
}
export function patientForm({ d, open, nav }, p) {
  open({
    title: p ? 'Edit patient' : 'Register patient',
    submit: p ? 'Update patient' : 'Register patient',
    initial: p ? { ...p, age: age(iso(p.dob)) } : {},
    width: 780,
    url: '/patients' + (p ? '/' + p._id : ''),
    method: p ? 'put' : 'post',
    fields: [
      f('name', 'Full name'),
      f('gender', 'Gender', ['Female', 'Male', 'Non-binary', 'Other', 'Undisclosed']),
      f('dob', 'Date of birth', 'date', { max: today(), change: (v) => ({ age: age(v) }) }),
      f('age', 'Age (from date of birth)', 'number', { readOnly: true }),
      f('blood', 'Blood group', ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown']),
      f('phone', 'Phone number', 'tel'),
      f('email', 'Email', 'email', opt),
      f('address', 'Address', 'text', opt),
      f('emergency', 'Emergency contact'),
      f('department', 'Department', opts(d.departments), { change: () => ({ bed: '' }) }),
      f('doctor', 'Assigned doctor', staffOptions(d, 'Doctor')),
      f('nurse', 'Assigned nurse', staffOptions(d, 'Nurse')),
      ...(!p
        ? [
            f('bed', 'Bed · leave blank to register only', (v) => free(d, v.department), opt),
            f('admittedAt', 'Admission date · defaults to now', 'date', {
              ...opt,
              max: today(),
              when: (v) => !!v.bed,
            }),
          ]
        : []),
      f('conditions', 'Existing conditions', 'text', opt),
      f('allergies', 'Allergies', 'text', opt),
      f('history', 'Medical history', 'area', opt),
    ],
    after: (r) => nav('/patients/' + r._id),
  });
}
function assign({ d, open }, p) {
  open({
    title: p.bed ? 'Transfer patient' : 'Admit patient',
    submit: p.bed ? 'Confirm transfer' : 'Admit',
    info: p.name + ' · Only available beds in the assigned department are shown.',
    url: '/patients/' + p._id + '/assign',
    fields: [
      f('bed', 'Available bed', free(d, p.department)),
      ...(!p.bed
        ? [f('admittedAt', 'Admission date · defaults to now', 'date', { ...opt, max: today() })]
        : []),
    ],
    map: (x) => ({ ...x, from: p.bed }),
  });
}
export function Patients() {
  const app = useApp(),
    { d, admin, dep, staff, bed } = app,
    [rows, filters] = useFilter(
      d.patients,
      [depFilter(d), ['status', 'All statuses', ['Registered', 'Admitted', 'Discharged']]],
      (p) => [p.code, p.name, p.phone, p.email, staff(p.doctor), staff(p.nurse), bed(p.bed)],
    );
  return (
    <>
      <Page
        title="Patients"
        sub={rows.length + ' records · ' + (admin ? 'Hospital directory' : 'Your caseload')}
      >
        {admin && (
          <button className="primary" onClick={() => patientForm(app)}>
            <Plus /> Register patient
          </button>
        )}
      </Page>
      <Panel>
        {filters}
        <Table
          rows={rows}
          cols={[
            ['Patient', (p) => <Person p={p} />],
            ['Age', 'age'],
            ['Department', (p) => dep(p.department)],
            ['Doctor', (p) => staff(p.doctor)],
            ['Bed', (p) => bed(p.bed)],
            ['Status', (p) => <Badge>{p.status}</Badge>],
            ['', (p) => <Link to={'/patients/' + p._id}>View profile ↗</Link>],
          ]}
        />
      </Panel>
    </>
  );
}
export function Tabs({ tabs, tab, select }) {
  return (
    <div className="tabs">
      {tabs.map((t, i) => (
        <button key={t} className={tab === i ? 'primary' : ''} onClick={() => select(i)}>
          {t}
        </button>
      ))}
    </div>
  );
}
export function PatientPage() {
  const app = useApp(),
    { d, open, admin, nurse, doc, dep, pat, staff, bed } = app,
    { key } = useParams(),
    p = pat(key);
  const [tab, set] = useState(0),
    [notes, load] = useState([]),
    [err, fail] = useState('');
  useEffect(() => {
    let live = true;
    api
      .get('/patients/' + key + '/notes')
      .then((r) => {
        if (live) {
          load(r);
          fail('');
        }
      })
      .catch((e) => fail(e.message));
    return () => {
      live = false;
    };
  }, [key, d]);
  if (!p) return <Empty text="Patient unavailable" />;
  const add = () =>
    open({
      title: 'Add record',
      url: '/patients/' + key + '/notes',
      fields: [
        f('kind', 'Record type', [
          ...(doc ? ['Diagnosis', 'Treatment'] : []),
          ...(nurse ? ['Nursing'] : []),
        ]),
        f('note', 'Clinical note', 'area'),
      ],
    });
  return (
    <>
      <Page title={p.name} sub={p.code + ' · ' + dep(p.department) + ' · ' + p.status}>
        {admin && p.status === 'Registered' && (
          <button
            onClick={() =>
              open({
                title: 'Remove unused registration?',
                danger: true,
                submit: 'Remove',
                method: 'delete',
                url: '/patients/' + key,
                after: () => app.nav('/patients'),
              })
            }
          >
            Remove
          </button>
        )}
        {admin && (
          <button onClick={() => patientForm(app, p)}>
            <Pencil /> Edit
          </button>
        )}
        {admin && p.bed && (
          <button
            onClick={() =>
              open({
                title: 'Discharge ' + p.name + '?',
                info: 'This closes the admission and sends the bed to cleaning.',
                submit: 'Discharge',
                danger: true,
                url: '/patients/' + key + '/discharge',
              })
            }
          >
            <LogOut /> Discharge
          </button>
        )}
        {(admin || (nurse && p.bed)) && (
          <button className="primary" onClick={() => assign(app, p)}>
            <BedDouble />
            {p.bed ? 'Transfer bed' : 'Admit patient'}
          </button>
        )}
      </Page>
      <Tabs
        tabs={[
          'Overview',
          'Medical history',
          'Vital signs',
          'Treatment & diagnosis',
          'Assigned staff',
          'Admission history',
        ]}
        tab={tab}
        select={set}
      />
      {tab === 0 && (
        <>
          <Panel title="Patient details" right={<Badge>{p.risk || 'Insufficient data'}</Badge>}>
            <Details
              rows={[
                ['Age', String(age(iso(p.dob)))],
                ['Gender', p.gender],
                ['Date of birth', fmt(p.dob)],
                ['Blood group', p.blood],
                ['Bed', bed(p.bed)],
                ['Admitted', fmt(p.admittedAt)],
                ['Phone', p.phone],
                ['Email', p.email],
                ['Emergency contact', p.emergency],
                ['Address', p.address],
              ]}
            />
          </Panel>
          <Panel title="Recent alerts">
            <Table
              rows={d.alerts.filter((a) => a.patient === key)}
              cols={[
                [
                  'Event',
                  (a) => (
                    <Link to={'/alerts?find=' + a.code}>
                      {a.type} {a.simulated ? '· SIMULATED' : ''}
                    </Link>
                  ),
                ],
                ['Severity', (a) => <Badge>{a.severity}</Badge>],
                ['Status', 'status'],
                ['Time', (a) => fmt(a.createdAt, true)],
              ]}
            />
          </Panel>
        </>
      )}
      {tab === 1 && (
        <Panel title="Medical history">
          <Details
            rows={[
              ['History', p.history],
              ['Existing conditions', p.conditions],
              ['Allergies', p.allergies],
            ]}
          />
        </Panel>
      )}
      {tab === 2 && <Vitals p={p} />}
      {tab === 3 && (
        <Panel
          title="Care notes"
          right={
            <button className="primary" onClick={add}>
              <Plus /> Add note
            </button>
          }
        >
          {err ? (
            <p className="error">{err}</p>
          ) : notes.length ? (
            notes.map((n) => (
              <div key={n._id} className="row">
                <div>
                  <Badge>{n.kind}</Badge>
                  <p style={{ whiteSpace: 'pre-wrap' }}>{n.note}</p>
                  <small>
                    {staff(n.author)} · {fmt(n.createdAt, true)}
                  </small>
                </div>
              </div>
            ))
          ) : (
            <Empty />
          )}
        </Panel>
      )}
      {tab === 4 && (
        <Panel title="Care team">
          {['doctor', 'nurse'].map((k) => (
            <div className="row" key={k}>
              <Avatar name={staff(p[k])} />
              <div>
                {staff(p[k])}
                <small>{k}</small>
              </div>
            </div>
          ))}
        </Panel>
      )}
      {tab === 5 && (
        <Panel title="Visits & transfers">
          <Table
            rows={d.admissions.filter((a) => a.patient === key)}
            cols={[
              ['Department', (a) => dep(a.department)],
              ['Admitted', (a) => fmt(a.admittedAt, true)],
              ['Discharged', (a) => fmt(a.dischargedAt, true)],
              ['Last bed', (a) => bed(a.bed)],
              [
                'Transfers',
                (a) =>
                  a.transfers.map((t) => (
                    <div key={t._id}>
                      {bed(t.from)} → {bed(t.to)} · {fmt(t.at, true)}
                    </div>
                  )),
              ],
            ]}
          />
        </Panel>
      )}
    </>
  );
}
export function Beds() {
  const app = useApp(),
    { d, admin, pat, dep, open } = app,
    [q, set] = useSearchParams(),
    states = ['Available', 'Cleaning', 'Maintenance'];
  const [rows, filters] = useFilter(
    d.beds,
    [
      depFilter(d),
      ['status', 'All statuses', [...states, 'Occupied']],
      ['ward', 'All wards', [...new Set(d.beds.map((b) => b.ward))]],
    ],
    (b) => [b.code, b.ward, b.type, pat(b.patient)?.name],
  );
  function edit(b) {
    open({
      title: b ? 'Update ' + b.code : 'Add bed',
      initial: b || { status: 'Available' },
      url: '/beds' + (b ? '/' + b._id : ''),
      method: b ? 'put' : 'post',
      fields: [
        ...(admin
          ? [
              f('ward', 'Ward'),
              f('department', 'Department', opts(d.departments)),
              f('floor', 'Floor'),
              f('type', 'Bed type'),
            ]
          : []),
        f('status', 'Status', b?.patient ? ['Occupied'] : states),
        f('cleaned', 'Last cleaned', 'date', { ...opt, max: today() }),
      ],
    });
  }
  function fill(b) {
    const patients = d.patients.filter((p) => b.department === p.department && (admin || p.bed));
    open({
      title: 'Assign ' + b.code,
      info: 'A patient already admitted will transfer from their current bed.',
      fields: [
        f(
          'patient',
          'Patient',
          patients.map((p) => [p._id, p.name + ' · ' + p.status]),
          { wide: true },
        ),
      ],
      action: ({ patient }) =>
        api.post('/patients/' + patient + '/assign', { bed: b._id, from: pat(patient).bed }),
    });
  }
  const list = rows.filter((b) => !q.get('find') || b.code === q.get('find'));
  return (
    <>
      <Page
        title="Bed management"
        sub={d.beds.length + ' beds · ' + (d.stats.beds.Available || 0) + ' available'}
      >
        {admin && (
          <button className="primary" onClick={() => edit()}>
            <Plus /> Add bed
          </button>
        )}
      </Page>
      {filters}
      {q.get('find') && <button onClick={() => set({})}>Show all beds</button>}
      <div className="beds">
        {list.map((b) => (
          <div key={b._id} className="bedcard">
            <div className="row">
              <i
                className={
                  'tile ' +
                  { Available: 'green', Occupied: 'blue', Cleaning: 'amber', Maintenance: 'red' }[
                    b.status
                  ]
                }
              >
                <BedDouble />
              </i>
              <h3>{b.code}</h3>
              <Badge>{b.status}</Badge>
            </div>
            <div>
              {dep(b.department)} · {b.ward}
              <small>
                Floor {b.floor} · {b.type}
              </small>
              <small>Last cleaned {fmt(b.cleaned)}</small>
            </div>
            {b.patient && <Person p={pat(b.patient)} />}
            <div className="actions">
              {(admin || b.status !== 'Occupied') && <button onClick={() => edit(b)}>Update</button>}
              {b.status === 'Available' && (
                <button className="link" onClick={() => fill(b)}>
                  Assign bed
                </button>
              )}
              {b.patient && (
                <button className="link" onClick={() => assign(app, pat(b.patient))}>
                  Transfer
                </button>
              )}
              {admin &&
                !b.patient &&
                !d.admissions.some(
                  (a) => a.bed === b._id || a.transfers.some((t) => [t.from, t.to].includes(b._id)),
                ) && (
                  <button
                    className="link"
                    onClick={() =>
                      open({
                        title: 'Remove unused bed ' + b.code + '?',
                        danger: true,
                        submit: 'Remove',
                        method: 'delete',
                        url: '/beds/' + b._id,
                      })
                    }
                  >
                    Remove
                  </button>
                )}
            </div>
          </div>
        ))}
      </div>
      {!list.length && <Empty />}
    </>
  );
}
