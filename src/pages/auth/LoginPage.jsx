import React, { useState } from 'react';
import { useNavigate, useLocation, Link, useSearchParams } from 'react-router-dom';
import {
  User,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Check,
  ShieldAlert,
  KeyRound,
  ArrowRight
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { clientPortalService } from '../../services/clientPortalService';
import { vendorPortalService } from '../../services/vendorPortalService';
import { ROUTES } from '../../constants/routes';
import { isValidEmail } from '../../utils/validators';
import { extractErrorMessage } from '../../utils/errorHandler';
import './LoginPage.css';

const ROLE_CONFIG = {
  team: {
    heading: 'Welcome Back',
    subtitle: 'Sign in to continue to your account.',
    emailPlaceholder: 'Email Address',
    buttonLabel: 'Sign In'
  },
  client: {
    heading: 'Client Sign In',
    subtitle: 'Access your design studio project portal.',
    emailPlaceholder: 'Client Email Address',
    buttonLabel: 'Sign In'
  },
  vendor: {
    heading: 'Vendor Sign In',
    subtitle: 'Manage RFQs, quotes, and work orders.',
    emailPlaceholder: 'Vendor Email Address',
    buttonLabel: 'Sign In'
  }
};

export function LoginPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawRoleParam = (searchParams.get('role') || 'team').toLowerCase();
  const initialRole = ROLE_CONFIG[rawRoleParam] ? rawRoleParam : 'team';

  const [loginRole, setLoginRole] = useState(initialRole);
  const [clientConnectMode, setClientConnectMode] = useState(false);
  const [connectCode, setConnectCode] = useState(searchParams.get('code') || '');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockActive, setCapsLockActive] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const from = location.state?.from?.pathname || ROUTES.DASHBOARD;
  const isExpired = searchParams.get('expired') === '1';
  const stateMessage =
    location.state?.message ||
    (isExpired ? 'Your session has expired. Please sign in again.' : null);

  const handleSelectRole = (role) => {
    setLoginRole(role);
    setClientConnectMode(false);
    setFieldErrors({});
    setServerError('');
    setSearchParams(role === 'team' ? {} : { role }, { replace: true });
  };

  const validateCredentials = () => {
    const errs = {};
    const trimmed = email.trim();
    if (!trimmed) {
      errs.email = 'Email address is required';
    } else if (!isValidEmail(trimmed)) {
      errs.email = 'Please enter a valid email address';
    }
    if (!password) {
      errs.password = 'Password is required';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setServerError('');

    if (loginRole === 'client' && clientConnectMode) {
      const cleaned = connectCode.trim().toUpperCase();
      if (!cleaned) {
        setFieldErrors({ connectCode: 'Enter your studio Connect Code' });
        return;
      }
      setLoading(true);
      try {
        await clientPortalService.verifyConnectCode(cleaned);
        navigate(`/portal/${encodeURIComponent(cleaned)}`);
      } catch (err) {
        setServerError(extractErrorMessage(err, 'Invalid or expired Connect Code.'));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!validateCredentials()) return;

    setLoading(true);
    try {
      const trimmedEmail = email.trim();
      if (loginRole === 'team') {
        await login({ email: trimmedEmail, password });
        navigate(from, { replace: true });
      } else if (loginRole === 'client') {
        await clientPortalService.login({ email: trimmedEmail, password });
        navigate(ROUTES.PORTAL, { replace: true });
      } else if (loginRole === 'vendor') {
        await vendorPortalService.login({ email: trimmedEmail, password });
        navigate(ROUTES.VENDOR_PORTAL, { replace: true });
      }
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Invalid email or password. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const roleMeta = ROLE_CONFIG[loginRole];

  return (
    <div className="mm3d-auth-viewport">
      {/* Full-screen preserved luxury interior architecture background */}
      <div
        className="mm3d-auth-bg"
        style={{ backgroundImage: `url('/images/mayur_studio_login_bg.jpg')` }}
        aria-hidden="true"
      />
      <div className="mm3d-auth-overlay" aria-hidden="true" />

      <div className="mm3d-auth-stage">
        <main className="mm3d-auth-card" aria-label={roleMeta.heading}>
          <header className="mm3d-heading">
            <h1 className="mm3d-title">{roleMeta.heading}</h1>
            <p className="mm3d-subtitle">{roleMeta.subtitle}</p>
          </header>

          {loginRole === 'client' && (
            <div className="mm3d-submode-bar">
              <span>{clientConnectMode ? 'Have a Client Email?' : 'Have a Studio Connect Code?'}</span>
              <button
                type="button"
                className="mm3d-link-btn"
                onClick={() => {
                  setClientConnectMode((prev) => !prev);
                  setFieldErrors({});
                  setServerError('');
                }}
              >
                {clientConnectMode ? 'Sign In with Email' : 'Use Connect Code'}
              </button>
            </div>
          )}

          {stateMessage && (
            <div className="mm3d-alert is-success" role="status">
              <CheckCircle2 size={16} />
              <span>{stateMessage}</span>
            </div>
          )}

          {serverError && (
            <div className="mm3d-alert is-error" role="alert">
              <AlertCircle size={16} />
              <span>{serverError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mm3d-form" noValidate>
            {loginRole === 'client' && clientConnectMode ? (
              <>
                <div className={`mm3d-field-wrap ${fieldErrors.connectCode ? 'has-error' : ''}`}>
                  <span className="mm3d-field-ic-left" aria-hidden="true">
                    <KeyRound size={17} strokeWidth={1.7} />
                  </span>
                  <input
                    type="text"
                    placeholder="Enter Connect Code"
                    value={connectCode}
                    onChange={(e) => {
                      setConnectCode(e.target.value.toUpperCase());
                      if (fieldErrors.connectCode) setFieldErrors((p) => ({ ...p, connectCode: '' }));
                    }}
                    maxLength={14}
                    className="mm3d-input is-code"
                    disabled={loading}
                    autoFocus
                  />
                </div>
                {fieldErrors.connectCode && <span className="mm3d-err-text">{fieldErrors.connectCode}</span>}
                <button type="submit" disabled={loading} className="mm3d-submit-btn">
                  {loading ? (
                    <span className="mm3d-spinner" aria-hidden="true" />
                  ) : (
                    <>
                      <span>Access Project</span>
                      <ArrowRight size={16} strokeWidth={1.8} />
                    </>
                  )}
                </button>
              </>
            ) : (
              <>
                <div className={`mm3d-field-wrap ${fieldErrors.email ? 'has-error' : ''}`}>
                  <span className="mm3d-field-ic-left" aria-hidden="true">
                    <User size={17} strokeWidth={1.7} />
                  </span>
                  <input
                    id="login-email-input"
                    type="email"
                    name="email"
                    placeholder={roleMeta.emailPlaceholder}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: '' }));
                    }}
                    className="mm3d-input"
                    autoComplete="email"
                    aria-label="Email Address"
                    disabled={loading}
                    autoFocus
                  />
                </div>
                {fieldErrors.email && <span className="mm3d-err-text">{fieldErrors.email}</span>}

                <div className={`mm3d-field-wrap ${fieldErrors.password ? 'has-error' : ''}`}>
                  <span className="mm3d-field-ic-left" aria-hidden="true">
                    <Lock size={17} strokeWidth={1.7} />
                  </span>
                  <input
                    id="login-password-input"
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    placeholder="Password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: '' }));
                    }}
                    onKeyUp={(e) => setCapsLockActive(e.getModifierState('CapsLock'))}
                    onKeyDown={(e) => setCapsLockActive(e.getModifierState('CapsLock'))}
                    className="mm3d-input has-right-ic"
                    autoComplete="current-password"
                    aria-label="Password"
                    disabled={loading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="mm3d-field-ic-right"
                    title={showPassword ? 'Hide password' : 'Show password'}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={17} strokeWidth={1.7} /> : <Eye size={17} strokeWidth={1.7} />}
                  </button>
                </div>

                {capsLockActive && (
                  <div className="mm3d-caps-warn" role="alert">
                    <ShieldAlert size={14} />
                    <span>Caps Lock is ON</span>
                  </div>
                )}
                {fieldErrors.password && <span className="mm3d-err-text">{fieldErrors.password}</span>}

                <div className="mm3d-aux-row">
                  {loginRole === 'team' ? (
                    <label htmlFor="login-remember-me" className="mm3d-remember">
                      <input
                        id="login-remember-me"
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="mm3d-check-native"
                      />
                      <span className={`mm3d-check-box ${rememberMe ? 'is-checked' : ''}`} aria-hidden="true">
                        {rememberMe && <Check size={11} strokeWidth={3} />}
                      </span>
                      <span>Remember Me</span>
                    </label>
                  ) : (
                    <span />
                  )}

                  {loginRole === 'team' && (
                    <Link to={ROUTES.FORGOT_PASSWORD} className="mm3d-forgot-link">
                      Forgot Password?
                    </Link>
                  )}
                  {loginRole === 'client' && (
                    <Link to={`${ROUTES.PORTAL}?view=FORGOT_PW`} className="mm3d-forgot-link">
                      Forgot Password?
                    </Link>
                  )}
                  {loginRole === 'vendor' && (
                    <Link to={`${ROUTES.VENDOR_PORTAL}?view=FORGOT`} className="mm3d-forgot-link">
                      Forgot Password?
                    </Link>
                  )}
                </div>

                <button id="login-submit-btn" type="submit" disabled={loading} className="mm3d-submit-btn">
                  {loading ? (
                    <span className="mm3d-spinner" aria-hidden="true" />
                  ) : (
                    <>
                      <span>{roleMeta.buttonLabel}</span>
                      <ArrowRight size={16} strokeWidth={1.8} />
                    </>
                  )}
                </button>
              </>
            )}
          </form>

          <footer className="mm3d-footer">
            {loginRole === 'team' && (
              <div className="mm3d-portal-row">
                <button type="button" className="mm3d-portal-link" onClick={() => handleSelectRole('client')}>
                  Client Sign In
                </button>
                <span className="mm3d-pipe" aria-hidden="true">|</span>
                <button type="button" className="mm3d-portal-link" onClick={() => handleSelectRole('vendor')}>
                  Vendor Sign In
                </button>
              </div>
            )}

            {loginRole === 'client' && (
              <>
                <div className="mm3d-signup-row">
                  <span>Don&apos;t have an account?</span>
                  <Link to={`${ROUTES.PORTAL}?view=REGISTER`} className="mm3d-forgot-link">Sign Up</Link>
                </div>
                <div className="mm3d-portal-row">
                  <button type="button" className="mm3d-portal-link" onClick={() => handleSelectRole('team')}>
                    Studio Sign In
                  </button>
                  <span className="mm3d-pipe" aria-hidden="true">|</span>
                  <button type="button" className="mm3d-portal-link" onClick={() => handleSelectRole('vendor')}>
                    Vendor Sign In
                  </button>
                </div>
              </>
            )}

            {loginRole === 'vendor' && (
              <>
                <div className="mm3d-signup-row">
                  <span>Don&apos;t have an account?</span>
                  <Link to={`${ROUTES.VENDOR_PORTAL}?view=REGISTER`} className="mm3d-forgot-link">Sign Up</Link>
                </div>
                <div className="mm3d-portal-row">
                  <button type="button" className="mm3d-portal-link" onClick={() => handleSelectRole('team')}>
                    Studio Sign In
                  </button>
                  <span className="mm3d-pipe" aria-hidden="true">|</span>
                  <button type="button" className="mm3d-portal-link" onClick={() => handleSelectRole('client')}>
                    Client Sign In
                  </button>
                </div>
              </>
            )}
          </footer>
        </main>
      </div>
    </div>
  );
}

export default LoginPage;
