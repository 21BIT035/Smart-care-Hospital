import React, { useState } from 'react';
import { Brand } from '../components/ui';
import { ArrowRight, Eye, EyeOff, ShieldCheck, Mail, LockKeyhole } from 'lucide-react';
import { api } from '../services/api';
import { Link, useLocation } from 'react-router-dom';
export default function Login({ done }) {
  const forgot = useLocation().pathname === '/forgot',
    [error, fail] = useState(''),
    [busy, set] = useState(false),
    [show, toggle] = useState(false);
  async function submit(e) {
    e.preventDefault();
    set(true);
    try {
      const r = await api.post(
        forgot ? '/forgot' : '/login',
        Object.fromEntries(new FormData(e.target)),
      );
      if (forgot)
        fail(
          'If the account is active, an administrator can now verify your identity and issue a temporary password.',
        );
      else done(r);
    } catch (e) {
      fail(e.message);
    } finally {
      set(false);
    }
  }
  return (
    <div className="login">
      <div className="intro">
        <Brand />
        <div>
          <div className="eyebrow">HOSPITAL OPERATIONS</div>
          <h1>
            A clearer view of
            <br />
            every shift.
          </h1>
          <p>Track admissions, room availability and urgent alerts together.</p>
        </div>
        <div className="pulse">
          <svg viewBox="0 0 600 180">
            <path
              fill="none"
              stroke="currentColor"
              strokeWidth="4"
              strokeLinejoin="round"
              d="M0 106H130L150 87L168 106H215L230 130L255 25L277 161L302 77L321 106H372Q402 68 432 106H600"
            />
          </svg>
        </div>
        <span>SmartCare &nbsp; / &nbsp; Simulation environment</span>
      </div>
      <main>
        <form onSubmit={submit}>
          <Brand />
          <h1>{forgot ? 'Reset your password' : 'Welcome back'}</h1>
          <p>
            {forgot
              ? 'Request a reset from your hospital administrator.'
              : 'Sign in to your SmartCare workspace.'}
          </p>
          <label>
            Work email
            <div className="search">
              <Mail size={18} />
              <input
                type="email"
                name="email"
                placeholder="you@hospital.org"
                autoComplete="username"
                required
              />
            </div>
          </label>
          {!forgot && (
            <label>
              Password
              <div className="search">
                <LockKeyhole size={18} />
                <input
                  type={show ? 'text' : 'password'}
                  name="password"
                  placeholder="Enter password"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  aria-label="Show or hide password"
                  className="link"
                  onClick={() => toggle(!show)}
                >
                  {show ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </label>
          )}
          <Link to={forgot ? '/' : '/forgot'}>{forgot ? 'Back to sign in' : 'Forgot password?'}</Link>
          {error && <p className="info">{error}</p>}
          <button disabled={busy} className="primary">
            {busy ? 'Please wait…' : forgot ? 'Request reset' : 'Sign in'}
            <ArrowRight size={18} />
          </button>
          <small>
            <ShieldCheck size={16} /> Training environment · Use fictional data only
          </small>
        </form>
      </main>
    </div>
  );
}
