import React, { useState, useEffect, useRef } from 'react';
import { Link, NavLink, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  PanelLeft,
  LayoutGrid,
  UsersRound,
  BedDouble,
  HeartPulse,
  Stethoscope,
  Activity,
  BrainCircuit,
  Siren,
  ChartNoAxesCombined,
  Settings2,
  Bell,
  Search,
  ChevronDown,
  ChevronRight,
  Menu,
  ShieldCheck,
  LogOut,
  Plus,
  History,
  X,
  UserRound,
  CheckCheck,
} from 'lucide-react';
import { Dropdown, Skeleton, message, Drawer } from 'antd';
import { motion } from 'framer-motion';
import { io } from 'socket.io-client';
import Login from './pages/Login';
import { api } from './services/api';
import { Context, FormDialog, Brand, Avatar, field, fmt, Empty } from './components/ui';
import Dashboard from './pages/Dashboard';
// IMPORTS
import { Audit, Staff, Settings } from './pages/Admin';
import Reports from './pages/Reports';
import { Alerts, Monitoring, Predictions } from './pages/Clinical';
import { Patients, PatientPage, Beds } from './pages/Patients';
import { Equipment, Asset } from './pages/Equipment';
const links = [
  ['', 'Overview', LayoutGrid],
  ['patients', 'Patients', UsersRound],
  ['beds', 'Bed management', BedDouble, 'Admin Nurse'],
  ['equipment', 'Equipment', Stethoscope, 'Admin'],
  ['monitoring', 'Vital signs', Activity],
  ['predictions', 'Predictions', BrainCircuit],
  ['alerts', 'Emergency alerts', Siren],
  ['reports', 'Reports', ChartNoAxesCombined],
  ['staff', 'Staff', UsersRound, 'Admin'],
  ['audit', 'Audit log', History, 'Admin'],
  ['settings', 'Settings', Settings2],
];
export default function App() {
  const [u, user] = useState(),
    [d, data] = useState(),
    [err, error] = useState(''),
    [spec, open] = useState(),
    [collapsed, collapse] = useState(false),
    [mobile, drawer] = useState(false),
    [notif, bell] = useState(false),
    [q, query] = useState(''),
    [live, connect] = useState(false);
  const { pathname } = useLocation(),
    nav = useNavigate(),
    lastAlert = useRef(),
    seq = useRef(0);
  function clear() {
    seq.current++;
    user(null);
    data(null);
    open(null);
    bell(false);
    query('');
    lastAlert.current = null;
  }
  const refresh = async () => {
    const n = ++seq.current;
    try {
      let r = await api.get('/workspace');
      if (n !== seq.current) return;
      data(r);
      user(r.me);
      error('');
      let a = r.alerts.find((x) => x.status === 'Active');
      if (a && lastAlert.current && +new Date(a.createdAt) > lastAlert.current) {
        message.warning('New ' + a.severity.toLowerCase() + ' alert · ' + a.code);
        if (r.me.sound) playSound();
      }
      lastAlert.current = Math.max(lastAlert.current || Date.now(), +new Date(a?.createdAt) || 0);
    } catch (e) {
      if (n === seq.current) error(e.message);
    }
  };
  function password(force = false) {
    open({
      title: 'Change password',
      info: 'Use 10–64 characters. Sign in again after changing your password.',
      url: '/password',
      force,
      fields: [
        field('current', 'Current password', 'password'),
        field('next', 'New password', 'password', { minLength: 10, maxLength: 64 }),
      ],
      after: clear,
    });
  }
  useEffect(() => {
    window.addEventListener('signed-out', clear);
    api
      .get('/me')
      .then(user)
      .catch(() => user(null));
    return () => window.removeEventListener('signed-out', clear);
  }, []);
  useEffect(() => {
    if (!u) return;
    if (u.mustChange) {
      password(true);
      return;
    }
    refresh();
    const socket = io({ transports: ['websocket', 'polling'] });
    socket.on('connect', () => {
      connect(true);
      refresh();
    });
    socket.on('disconnect', () => connect(false));
    socket.on('refresh', refresh);
    const timer = setInterval(refresh, 45000);
    return () => {
      socket.disconnect();
      clearInterval(timer);
    };
  }, [u?._id, u?.mustChange]);
  useEffect(() => {
    drawer(false);
    query('');
    bell(false);
    window.scrollTo(0, 0);
  }, [pathname]);
  if (u === undefined) return <Skeleton active />;
  if (!u)
    return (
      <Login
        key={pathname}
        done={(a) => {
          user(a);
          nav('/');
        }}
      />
    );
  const dialog = spec && <FormDialog spec={spec} close={() => open(null)} refresh={refresh} />;
  if (u.mustChange) return dialog;
  if (!d)
    return (
      <div className="p-10">
        {err ? (
          <button onClick={refresh}>{err} · Retry</button>
        ) : (
          <Skeleton active paragraph={{ rows: 9 }} />
        )}
        {dialog}
      </div>
    );
  const admin = u.role === 'Admin',
    nurse = u.role !== 'Doctor',
    doc = u.role !== 'Nurse',
    visible = links.filter((l) => !l[3] || l[3].includes(u.role)),
    current = pathname.split('/')[1],
    title = links.find((l) => l[0] === current)?.[1] || 'Overview';
  const get = (k, i) => d[k].find((r) => r._id === i),
    pat = (i) => get('patients', i),
    dep = (i) => get('departments', i)?.name || '—',
    staff = (i) => get('staff', i)?.name || '—',
    bed = (i) => get('beds', i)?.code || '—';
  const count = d.alerts.filter((a) => a.status === 'Active').length,
    unread = d.notifications.filter((n) => !n.read.includes(u._id));
  const matches = [
    ...visible.map(([path, label]) => [label, '/' + path, 'Page']),
    ...d.patients.map((p) => [p.name, '/patients/' + p._id, p.code]),
    ...d.equipment.map((e) => [e.name, '/equipment/' + e._id, e.code + ' ' + e.serial]),
    ...d.beds.map((b) => [b.code, '/beds?find=' + b.code, b.ward]),
    ...d.alerts.map((a) => [a.code, '/alerts?find=' + a.code, a.type]),
  ]
    .filter(([a, , b]) => (a + ' ' + b).toLowerCase().includes(q.toLowerCase()))
    .slice(0, 8);
  const profile = () =>
    open({
      title: 'My profile',
      url: '/me',
      method: 'put',
      initial: { name: u.name, sound: String(u.sound) },
      info: u.email + ' · ' + u.role,
      fields: [
        field('name', 'Display name'),
        field('sound', 'New alert sound', [
          ['true', 'On'],
          ['false', 'Off'],
        ]),
      ],
      map: (x) => ({ ...x, sound: x.sound === 'true' }),
      after: (r) => {
        if (r.sound) playSound();
      },
    });
  const logout = async () => {
    try {
      await api.post('/logout');
      clear();
    } catch (e) {
      message.error(e.message);
    }
  };
  const ctx = {
    d,
    u,
    admin,
    nurse,
    doc,
    open,
    refresh,
    get,
    pat,
    dep,
    staff,
    bed,
    profile,
    password,
    nav,
  };
  return (
    <Context.Provider value={ctx}>
      <div className={'shell ' + (collapsed ? 'mini ' : '') + (mobile ? 'mobile' : '')}>
        {mobile && <div className="overlay" onClick={() => drawer(false)} />}
        <aside>
          <Brand />
          <button className="icon closeMob" onClick={() => drawer(false)}>
            <X />
          </button>
          <nav>
            {visible.map(([path, label, I]) => (
              <React.Fragment key={path}>
                {['', 'monitoring', 'staff'].includes(path) && (
                  <small>
                    {path === ''
                      ? 'Workspace'
                      : path === 'monitoring'
                        ? 'Clinical tools'
                        : 'Administration'}
                  </small>
                )}
                <NavLink title={label} to={'/' + path} end={!path}>
                  <I />
                  <span>{label}</span>
                  {path === 'alerts' && !!count && <b>{count}</b>}
                </NavLink>
              </React.Fragment>
            ))}
          </nav>
          <footer>
            <div className="env">
              <ShieldCheck />
              <span>
                Demo workspace<small>Fictional data only</small>
              </span>
            </div>
            <button className="link" onClick={logout}>
              <LogOut />
              <span>Sign out</span>
            </button>
          </footer>
        </aside>
        <div className="workspace">
          <div className="top">
            <button
              aria-label="Toggle menu"
              className="icon"
              onClick={() => (window.innerWidth <= 960 ? drawer(!mobile) : collapse(!collapsed))}
            >
              <PanelLeft />
            </button>
            <div className="crumb">
              <Link to="/">Workspace</Link>
              <ChevronRight />
              {title}
            </div>
            <div className="global">
              <label className="search">
                <Search size={17} />
                <input
                  placeholder="Search SmartCare…"
                  value={q}
                  onChange={(e) => query(e.target.value)}
                  type="search"
                />
              </label>
              {q && (
                <div className="results">
                  {matches.map(([a, p, b]) => (
                    <Link key={p} to={p} onClick={() => query('')}>
                      {a}
                      <small>{b}</small>
                    </Link>
                  ))}
                  {!matches.length && <Empty />}
                </div>
              )}
            </div>
            <button className="icon bell" aria-label="Notifications" onClick={() => bell(true)}>
              <Bell />
              {!!unread.length && <i />}
            </button>
            <Dropdown
              trigger={['click']}
              menu={{
                items: [
                  { key: 'p', label: 'My profile', onClick: profile },
                  { key: 's', label: 'Change password', onClick: () => password() },
                  { key: 'l', label: 'Sign out', onClick: logout },
                ],
              }}
            >
              <button className="account">
                <Avatar name={u.name} />
                <span>
                  {u.name}
                  <small>{u.role}</small>
                </span>
                <ChevronDown />
              </button>
            </Dropdown>
          </div>
          <motion.main
            key={pathname}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
          >
            {err && (
              <button className="error" onClick={refresh}>
                {err} · Retry
              </button>
            )}
            <Routes>
              <Route path="/" element={<Dashboard />} />
              {/* ROUTES */}
              <Route path="/settings" element={<Settings />} />
              <Route path="/reports" element={<Reports />} />
              {admin && (
                <>
                  <Route path="/audit" element={<Audit />} />
                  <Route path="/staff" element={<Staff />} />
                </>
              )}
              <Route path="/alerts" element={<Alerts />} />
              <Route path="/monitoring" element={<Monitoring />} />
              <Route path="/predictions" element={<Predictions />} />
              <Route path="/patients" element={<Patients />} />
              <Route path="/patients/:key" element={<PatientPage />} />
              {nurse && <Route path="/beds" element={<Beds />} />}
              {admin && (
                <>
                  <Route path="/equipment" element={<Equipment />} />
                  <Route path="/equipment/:key" element={<Asset />} />
                </>
              )}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            <div className="disclaimer">
              <i className={live ? 'online' : ''} />
              {live ? 'Live updates' : 'Reconnecting'} · Simulation only. No clinical monitoring or
              emergency dispatch.
            </div>
          </motion.main>
        </div>
        <Drawer title="Notifications" open={notif} onClose={() => bell(false)}>
          {unread.length > 0 && (
            <button
              className="link"
              onClick={() =>
                api
                  .post('/read')
                  .then(refresh)
                  .catch((e) => message.error(e.message))
              }
            >
              <CheckCheck /> Mark all as read
            </button>
          )}
          {d.notifications.map((n) => (
            <Link
              key={n._id}
              className={'notice ' + (!n.read.includes(u._id) ? 'new' : '')}
              onClick={() => bell(false)}
              to={
                n.kind === 'Alert'
                  ? '/alerts?find=' + (get('alerts', n.related)?.code || '')
                  : n.patient
                    ? '/patients/' + n.patient
                    : n.kind === 'Staff'
                      ? '/staff'
                      : '/equipment/' + n.related
              }
            >
              {n.message}
              <small>{fmt(n.createdAt, true)}</small>
            </Link>
          ))}
          {!d.notifications.length && <Empty text="No notifications" />}
        </Drawer>
        {dialog}
      </div>
    </Context.Provider>
  );
}
let audio;
export function playSound() {
  try {
    audio ??= new AudioContext();
    audio.resume();
    let o = audio.createOscillator(),
      g = audio.createGain();
    g.gain.value = 0.08;
    o.connect(g).connect(audio.destination);
    o.frequency.value = 740;
    o.start();
    o.stop(audio.currentTime + 0.23);
  } catch {
    message.info('Audio unavailable in this browser');
  }
}
