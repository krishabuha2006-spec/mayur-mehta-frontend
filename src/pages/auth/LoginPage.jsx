import React, { useState } from 'react';
import { useNavigate, useLocation, Link, useSearchParams } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Check,
  ShieldAlert,
  KeyRound
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { clientPortalService } from '../../services/clientPortalService';
import { vendorPortalService } from '../../services/vendorPortalService';
import { MayurMehtaLogo } from '../../components/common/MayurMehtaLogo/MayurMehtaLogo';
import { ROUTES } from '../../constants/routes';
import { isValidEmail } from '../../utils/validators';
import { extractErrorMessage } from '../../utils/errorHandler';
import './LoginPage.css';

const ROLE_CONFIG = {
  team: {
    title: 'Sign In',
    emailPlaceholder: 'Enter studio email'
  },
  client: {
    title: 'Client Sign In',
    emailPlaceholder: 'Enter client email'
  },
  vendor: {
    title: 'Vendor Sign In',
    emailPlaceholder: 'Enter vendor email'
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
  const stateMessage = location.state?.message || (isExpired ? 'Your session has expired. Please sign in again.' : null);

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
    <div className="innopl-auth-viewport">
      <div
        className="innopl-auth-bg-layer"
        style={{ backgroundImage: `url('/images/mayur_studio_office.jpg')` }}
        aria-hidden="true"
      />
      <div className="innopl-auth-overlay" aria-hidden="true" />

      <main className="innopl-auth-card">
        <div className="innopl-logo-container" title="Mayur Mehta Design">
          <MayurMehtaLogo variant="primary" size="md" color="taupe" />
        </div>

        <div className="innopl-heading-block">
          <h1 className="innopl-title">{roleMeta.title}</h1>
        </div>

        {/* Client Quick Switch: Email Login vs Connect Code */}
        {loginRole === 'client' && (
          <div className="innopl-submode-bar">
            <span>{clientConnectMode ? 'Have a Client Email Login?' : 'Have a Studio Connect Code?'}</span>
            <button
              type="button"
              className="innopl-inline-link-btn"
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
          <div className="innopl-alert success" role="status">
            <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
            <span>{stateMessage}</span>
          </div>
        )}

        {serverError && (
          <div className="innopl-alert error" role="alert">
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{serverError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="innopl-form" noValidate>
          {loginRole === 'client' && clientConnectMode ? (
            <>
              <div className={`innopl-field-row ${fieldErrors.connectCode ? 'has-error' : ''}`}>
                <input
                  type="text"
                  placeholder="Enter Connect Code (e.g. ABCD-EFGH-99)"
                  value={connectCode}
                  onChange={(e) => {
                    setConnectCode(e.target.value.toUpperCase());
                    if (fieldErrors.connectCode) setFieldErrors((p) => ({ ...p, connectCode: '' }));
                  }}
                  maxLength={14}
                  className="innopl-input is-code"
                  disabled={loading}
                  autoFocus
                />
                <span className="innopl-field-icon" aria-hidden="true">
                  <KeyRound size={17} />
                </span>
              </div>
              {fieldErrors.connectCode && <span className="innopl-error-text">{fieldErrors.connectCode}</span>}
              <button type="submit" disabled={loading} className="innopl-submit-btn">
                {loading ? <span className="innopl-btn-spinner" aria-hidden="true" /> : <span>Access Project</span>}
              </button>
            </>
          ) : (
            <>
              <div className={`innopl-field-row ${fieldErrors.email ? 'has-error' : ''}`}>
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
                  className="innopl-input"
                  autoComplete="email"
                  disabled={loading}
                  autoFocus
                />
              </div>
              {fieldErrors.email && <span className="innopl-error-text">{fieldErrors.email}</span>}

              <div className={`innopl-field-row ${fieldErrors.password ? 'has-error' : ''}`}>
                <input
                  id="login-password-input"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  placeholder="Enter Password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: '' }));
                  }}
                  onKeyUp={(e) => setCapsLockActive(e.getModifierState('CapsLock'))}
                  onKeyDown={(e) => setCapsLockActive(e.getModifierState('CapsLock'))}
                  className="innopl-input has-toggle"
                  autoComplete="current-password"
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="innopl-field-icon-btn"
                  title={showPassword ? 'Hide password' : 'Show password'}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              {capsLockActive && (
                <div className="innopl-caps-warning" role="alert">
                  <ShieldAlert size={14} />
                  <span>Caps Lock is ON</span>
                </div>
              )}
              {fieldErrors.password && <span className="innopl-error-text">{fieldErrors.password}</span>}

              <div className="innopl-aux-row">
                {loginRole === 'team' ? (
                  <label htmlFor="login-remember-me" className="innopl-remember-toggle">
                    <input
                      id="login-remember-me"
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="innopl-checkbox-input"
                    />
                    <span className={`innopl-checkbox-box ${rememberMe ? 'is-checked' : ''}`} aria-hidden="true">
                      {rememberMe && <Check size={11} strokeWidth={3} />}
                    </span>
                    <span className="innopl-remember-label">Remember me</span>
                  </label>
                ) : (
                  <span />
                )}

                {loginRole === 'team' && (
                  <Link to={ROUTES.FORGOT_PASSWORD} className="innopl-forgot-link">
                    Forgot password?
                  </Link>
                )}
                {loginRole === 'client' && (
                  <Link to={`${ROUTES.PORTAL}?view=FORGOT_PW`} className="innopl-forgot-link">
                    Forgot password?
                  </Link>
                )}
                {loginRole === 'vendor' && (
                  <Link to={`${ROUTES.VENDOR_PORTAL}?view=FORGOT`} className="innopl-forgot-link">
                    Forgot password?
                  </Link>
                )}
              </div>

              <button id="login-submit-btn" type="submit" disabled={loading} className="innopl-submit-btn">
                {loading ? <span className="innopl-btn-spinner" aria-hidden="true" /> : <span>Login</span>}
              </button>
            </>
          )}
        </form>

        {/* Clean Archezy-style bottom portal / signup links (No Admin link included) */}
        {loginRole === 'team' && (
          <div className="innopl-bottom-links">
            <div className="innopl-portal-links-row">
              <span>Client / Vendor</span>
              <button type="button" className="innopl-inline-link-btn" onClick={() => handleSelectRole('client')}>
                Client Sign In
              </button>
              <span className="innopl-dot-sep">•</span>
              <button type="button" className="innopl-inline-link-btn" onClick={() => handleSelectRole('vendor')}>
                Vendor Sign In
              </button>
            </div>
          </div>
        )}

        {loginRole === 'client' && (
          <div className="innopl-bottom-links">
            <div className="innopl-account-prompt">
              <span>Don&apos;t have an account?</span>
              <Link to={`${ROUTES.PORTAL}?view=REGISTER`}>Sign Up</Link>
            </div>
            <div className="innopl-portal-links-row">
              <span>Studio / Vendor</span>
              <button type="button" className="innopl-inline-link-btn" onClick={() => handleSelectRole('team')}>
                Studio Sign In
              </button>
              <span className="innopl-dot-sep">•</span>
              <button type="button" className="innopl-inline-link-btn" onClick={() => handleSelectRole('vendor')}>
                Vendor Sign In
              </button>
            </div>
          </div>
        )}

        {loginRole === 'vendor' && (
          <div className="innopl-bottom-links">
            <div className="innopl-account-prompt">
              <span>Don&apos;t have an account?</span>
              <Link to={`${ROUTES.VENDOR_PORTAL}?view=REGISTER`}>Sign Up</Link>
            </div>
            <div className="innopl-portal-links-row">
              <span>Studio / Client</span>
              <button type="button" className="innopl-inline-link-btn" onClick={() => handleSelectRole('team')}>
                Studio Sign In
              </button>
              <span className="innopl-dot-sep">•</span>
              <button type="button" className="innopl-inline-link-btn" onClick={() => handleSelectRole('client')}>
                Client Sign In
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default LoginPage;
