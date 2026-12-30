import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Pagination, message, Skeleton } from 'antd';
import { Plus, Volume2, KeyRound } from 'lucide-react';
import { api } from '../services/api';
import {
  Page,
  Panel,
  Table,
  Empty,
  Avatar,
  Details,
  Pick,
  Badge,
  useFilter,
  field as f,
  opts,
  fmt,
  useApp,
} from '../components/ui';
import { depFilter } from './Patients';
import { labels } from './Clinical';
import { playSound } from '../App';
export function Staff() {
  const { d, open, dep, u } = useApp(),
    roles = ['Doctor', 'Nurse', 'Admin'],
    [rows, filters] = useFilter(d.staff, [depFilter(d), ['role', 'All roles', roles]], (a) => [
      a.name,
      a.email,
      a.role,
      a.active ? 'enabled' : 'disabled',
    ]);
  const pw = f('password', 'Temporary password', 'password', {
    minLength: 10,
    maxLength: 64,
    wide: true,
  });
  function edit(a) {
    open({
      title: a ? 'Edit staff account' : 'Add staff account',
      info: 'Staff must change temporary passwords at sign-in. Reassign all patients before disabling a clinician.',
      url: '/staff' + (a ? '/' + a._id : ''),
      method: a ? 'put' : 'post',
      initial: a ? { ...a, active: String(a.active) } : { active: 'true' },
      fields: [
        f('name', 'Full name'),
        f('email', 'Email', 'email'),
        f('role', 'Role', roles),
        f('department', 'Department', opts(d.departments)),
        f('active', 'Account status', [
          ['true', 'Enabled'],
          ['false', 'Disabled'],
        ]),
        ...(a ? [] : [pw]),
      ],
      map: (x) => ({ ...x, active: x.active === 'true' }),
    });
  }
  return (
    <>
      <Page
        title="Staff directory"
        sub={
          rows.length +
          ' accounts · ' +
          d.staff.filter((a) => a.resetRequested).length +
          ' pending reset requests'
        }
      >
        <button className="primary" onClick={() => edit()}>
          <Plus /> Add staff
        </button>
      </Page>
      <Panel>
        {filters}
        <Table
          rows={rows}
          cols={[
            [
              'Staff',
              (a) => (
                <div className="person">
                  <Avatar name={a.name} />
                  <div>
                    {a.name}
                    <small>{a.email}</small>
                  </div>
                </div>
              ),
            ],
            ['Role', 'role'],
            ['Department', (a) => dep(a.department)],
            ['Access', (a) => <Badge>{a.active ? 'Enabled' : 'Disabled'}</Badge>],
            [
              'Last login',
              (a) => (
                <Link to={'/audit?user=' + a._id}>
                  {a.lastLogin ? fmt(a.lastLogin, true) : 'View activity'}
                </Link>
              ),
            ],
            [
              'Options',
              (a) => (
                <div className="actions">
                  <button onClick={() => edit(a)}>Edit</button>
                  {u._id !== a._id && (
                    <button
                      onClick={() =>
                        open({
                          title: 'Reset password · ' + a.name,
                          info: 'Verify identity offline first. This ends current sessions and requires a password change at the next sign-in.',
                          url: '/staff/' + a._id + '/reset',
                          fields: [pw],
                          submit: 'Issue password',
                        })
                      }
                    >
                      {a.resetRequested ? 'Reset requested' : 'Reset'}
                    </button>
                  )}
                </div>
              ),
            ],
          ]}
        />
      </Panel>
    </>
  );
}
export function Audit() {
  const { d, staff } = useApp(),
    [params] = useSearchParams();
  const [user, select] = useState(params.get('user') || ''),
    [q, query] = useState(''),
    [page, set] = useState(1),
    [data, load] = useState(),
    [err, fail] = useState('');
  useEffect(() => {
    let live = true;
    let timer = setTimeout(
      () =>
        api
          .get('/audit', { params: { user, q, page } })
          .then((r) => {
            if (live) {
              load(r);
              fail('');
            }
          })
          .catch((e) => {
            if (live) fail(e.message);
          }),
      170,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [user, q, page, d]);
  return (
    <>
      <Page title="Audit log" sub="Account, admission, equipment and alert activity" />
      <Panel>
        <div className="filters">
          <input
            type="search"
            value={q}
            placeholder="Search actions"
            onChange={(e) => {
              query(e.target.value);
              set(1);
            }}
          />
          <Pick
            label="All staff"
            options={opts(d.staff)}
            value={user}
            set={(v) => {
              select(v);
              set(1);
            }}
          />
        </div>
        {err ? (
          <p className="error">{err}</p>
        ) : !data ? (
          <Skeleton active />
        ) : (
          <>
            <Table
              rows={data.rows}
              size={12}
              cols={[
                ['Time', (r) => fmt(r.createdAt, true)],
                ['Staff member', (r) => staff(r.user)],
                ['Action', 'action'],
                ['Record ID', 'related'],
              ]}
            />
            <Pagination
              pageSize={12}
              showSizeChanger={false}
              total={data.total}
              current={page}
              onChange={set}
            />
          </>
        )}
      </Panel>
    </>
  );
}
export function Settings() {
  const { u, admin, d, profile, password, open, dep } = useApp(),
    { ranges, days, stock } = d.settings;
  function edit() {
    const initial = { stock, days },
      fields = [];
    for (const [k, v] of Object.entries(ranges))
      v.forEach((n, i) => {
        initial[k + i] = n;
        fields.push(f(k + i, labels[k] + ' · ' + (i ? 'max' : 'min'), 'number', { min: 0 }));
      });
    fields.push(
      f('days', 'Service reminder window (days)', 'number', { min: 0, max: 365, step: 1 }),
      f('stock', 'Low stock at or below', 'number', { min: 0, step: 1 }),
    );
    open({
      title: 'Demonstration thresholds',
      initial,
      fields,
      url: '/settings',
      method: 'put',
      info: 'Applies to future readings. These values are for classroom simulations only.',
      map: (x) => ({
        stock: x.stock,
        days: x.days,
        ranges: Object.fromEntries(Object.keys(ranges).map((k) => [k, [x[k + 0], x[k + 1]]])),
      }),
    });
  }
  return (
    <>
      <Page title="Settings" sub="Account and workspace preferences" />
      <Panel title="My profile" right={<button onClick={profile}>Edit profile</button>}>
        <Details
          rows={[
            ['Name', u.name],
            ['Email', u.email],
            ['Role', u.role],
            ['Department', dep(u.department)],
            ['Alert sound', u.sound ? 'On' : 'Off'],
          ]}
        />
        <div className="actions">
          <button onClick={() => password()}>
            <KeyRound /> Change password
          </button>
          <button onClick={playSound}>
            <Volume2 /> Test notification sound
          </button>
        </div>
        <p>Enable sound in Edit profile. A browser may require a click or sound test before playback.</p>
      </Panel>
      <Panel
        title="Demonstration thresholds"
        right={admin && <button onClick={edit}>Edit thresholds</button>}
      >
        <Details rows={Object.entries(ranges).map(([k, v]) => [labels[k], v.join(' – ')])} />
        {admin && (
          <p>
            Maintenance reminder window · {days} days. Low stock · {stock} available units or fewer.
          </p>
        )}
        <p>
          For simulation only. Alerts stay inside SmartCare. No devices or emergency services are
          connected.
        </p>
      </Panel>
    </>
  );
}
