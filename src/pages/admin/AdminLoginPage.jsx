import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link, useSearchParams } from 'react-router-dom';
import {
  User,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ShieldAlert,
  KeyRound
} from 'lucide-react';
import { adminAuthService } from '../../services/adminAuthService';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { ROUTES } from '../../constants/routes';
import { isValidEmail } from '../../utils/validators';
import { extractErrorMessage } from '../../utils/errorHandler';
import '../auth/LoginPage.css';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { setAuthenticatedAdmin } = useAdminAuth();

  // Step 1: Credentials | Step 2: 2FA OTP
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockActive, setCapsLockActive] = useState(false);
  const [otp, setOtp] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState('');
  const [successNotice, setSuccessNotice] = useState('');

  const stateFrom = location.state?.from?.pathname;
  const from = (stateFrom && !stateFrom.includes('password') && !stateFrom.includes('login'))
    ? stateFrom
    : ROUTES.ADMIN;

  const isExpired = searchParams.get('expired') === '1';
  const stateMessage =
    successNotice ||
    location.state?.message ||
    (isExpired ? 'Your session has expired. Please sign in again.' : null);

  // Countdown timer for OTP resend cooldown
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // Handle Step 1: Login Submission
  const handleStep1Submit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setServerError('');
    setSuccessNotice('');

    const errs = {};
    const trimmed = email.trim();
    if (!trimmed) {
      errs.email = 'Administrator email is required';
    } else if (!isValidEmail(trimmed)) {
      errs.email = 'Please enter a valid administrator email address';
    }
    if (!password) {
      errs.password = 'Administrator password is required';
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setLoading(true);
    try {
      const response = await adminAuthService.login({ email: trimmed, password });

      // If backend requires 2FA OTP verification (ADMIN_OTP_ENABLED)
      if (response?.otpRequired || response?.challengeId) {
        setChallengeId(response.challengeId);
        setMaskedEmail(response.maskedEmail || trimmed);
        setCooldown(response.resendInSeconds || 60);
        setStep(2);
      } else if (response?.accessToken) {
        // Direct login without OTP (e.g. dev/test mode)
        setAuthenticatedAdmin(response.user, response.accessToken);
        navigate(from, { replace: true });
      }
    } catch (err) {
      const msg = extractErrorMessage(err, 'Authentication failed. Please verify your administrator credentials.');
      setServerError(msg);
    } finally {
      setLoading(false);
    }
  };

  // Handle Step 2: Verify OTP Submission
  const handleStep2Submit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setServerError('');
    setSuccessNotice('');

    const cleanOtp = otp.trim();
    if (cleanOtp.length !== 6 || !/^\d+$/.test(cleanOtp)) {
      setFieldErrors({ otp: 'Please enter a valid 6-digit numeric verification code' });
      return;
    }
    setFieldErrors({});

    setLoading(true);
    try {
      const response = await adminAuthService.verifyOtp({ challengeId, otp: cleanOtp });
      setAuthenticatedAdmin(response.user, response.accessToken);
      navigate(from, { replace: true });
    } catch (err) {
      const msg = extractErrorMessage(err, 'Invalid or expired OTP code. Please request a new code.');
      setServerError(msg);
    } finally {
      setLoading(false);
    }
  };

  // Handle Resend OTP
  const handleResendOtp = async () => {
    if (cooldown > 0 || loading) return;
    setServerError('');
    setLoading(true);
    try {
      await adminAuthService.resendOtp({ challengeId });
      setCooldown(60);
      setSuccessNotice('A new verification code has been dispatched to your email.');
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to resend verification code. Please wait before retrying.');
      setServerError(msg);
    } finally {
      setLoading(false);
    }
  };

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
        <main className="mm3d-auth-card" aria-label="Super Admin Sign In">
          <header className="mm3d-heading">
            <h1 className="mm3d-title">{step === 1 ? 'Super Admin' : 'Security Code'}</h1>
            <p className="mm3d-subtitle">
              {step === 1
                ? 'Sign in to access the platform console.'
                : `Enter the 6-digit code sent to ${maskedEmail}.`}
            </p>
          </header>

          {stateMessage && (
            <div className="mm3d-alert is-success" role="status">
              <CheckCircle2 size={16} />
              <span>{stateMessage}</span>
            </div>
          )}

          {serverError && (
            <div className="mm3d-alert is-error" role="alert">
              <AlertCircle size={16} />
              <div>
                <div>{serverError}</div>
                {step === 1 && (
                  <div style={{ marginTop: 4, fontSize: 12, opacity: 0.9 }}>
                    Looking for Studio Workspace?{' '}
                    <Link to={ROUTES.LOGIN} className="mm3d-forgot-link">
                      Studio Sign In →
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleStep1Submit} className="mm3d-form" noValidate>
              <div className={`mm3d-field-wrap ${fieldErrors.email ? 'has-error' : ''}`}>
                <span className="mm3d-field-ic-left" aria-hidden="true">
                  <User size={17} strokeWidth={1.7} />
                </span>
                <input
                  id="admin-email"
                  type="email"
                  name="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
                  }}
                  placeholder="Administrator Email"
                  className="mm3d-input"
                  autoComplete="email"
                  aria-label="Administrator Email"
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
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: '' }));
                  }}
                  onKeyUp={(e) => setCapsLockActive(e.getModifierState('CapsLock'))}
                  onKeyDown={(e) => setCapsLockActive(e.getModifierState('CapsLock'))}
                  placeholder="Password"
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
                <span />
                <Link
                  to={ROUTES.ADMIN_FORGOT_PASSWORD}
                  state={{ email: email?.trim() }}
                  className="mm3d-forgot-link"
                >
                  Forgot Password?
                </Link>
              </div>

              <button type="submit" disabled={loading} className="mm3d-submit-btn">
                {loading ? (
                  <span className="mm3d-spinner" aria-hidden="true" />
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight size={16} strokeWidth={1.8} />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleStep2Submit} className="mm3d-form" noValidate>
              <div className={`mm3d-field-wrap ${fieldErrors.otp ? 'has-error' : ''}`}>
                <span className="mm3d-field-ic-left" aria-hidden="true">
                  <KeyRound size={17} strokeWidth={1.7} />
                </span>
                <input
                  id="admin-otp"
                  type="text"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => {
                    setOtp(e.target.value.replace(/\D/g, ''));
                    if (fieldErrors.otp) setFieldErrors((p) => ({ ...p, otp: '' }));
                  }}
                  placeholder="Enter 6-digit code"
                  className="mm3d-input is-code"
                  disabled={loading}
                  autoFocus
                />
              </div>
              {fieldErrors.otp && <span className="mm3d-err-text">{fieldErrors.otp}</span>}

              <button type="submit" disabled={loading || otp.length !== 6} className="mm3d-submit-btn">
                {loading ? (
                  <span className="mm3d-spinner" aria-hidden="true" />
                ) : (
                  <>
                    <span>Verify &amp; Continue</span>
                    <ArrowRight size={16} strokeWidth={1.8} />
                  </>
                )}
              </button>

              <div className="mm3d-aux-row" style={{ marginTop: 6 }}>
                <button
                  type="button"
                  className="mm3d-link-btn"
                  onClick={() => {
                    setStep(1);
                    setOtp('');
                    setFieldErrors({});
                    setServerError('');
                    setSuccessNotice('');
                  }}
                >
                  <ChevronLeft size={14} style={{ verticalAlign: '-2px' }} /> Back
                </button>
                <button
                  type="button"
                  className="mm3d-forgot-link"
                  style={{ background: 'none', border: 'none', cursor: cooldown > 0 ? 'default' : 'pointer', opacity: cooldown > 0 ? 0.6 : 1 }}
                  onClick={handleResendOtp}
                  disabled={cooldown > 0 || loading}
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
                </button>
              </div>
            </form>
          )}

          <footer className="mm3d-footer">
            <div className="mm3d-portal-row">
              <Link to={ROUTES.LOGIN} className="mm3d-portal-link" style={{ textDecoration: 'none' }}>
                Studio Sign In
              </Link>
              <span className="mm3d-pipe" aria-hidden="true">|</span>
              <Link to={`${ROUTES.LOGIN}?role=client`} className="mm3d-portal-link" style={{ textDecoration: 'none' }}>
                Client Sign In
              </Link>
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
}

export default AdminLoginPage;
