import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, ArrowLeft, Send, CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';
import { authService } from '../../services/authService';
import { extractErrorMessage } from '../../utils/errorHandler';
import { isValidEmail } from '../../utils/validators';
import { ROUTES } from '../../constants/routes';
import './LoginPage.css';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState('');
  const [submittedEmail, setSubmittedEmail] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setServerError('');

    const trimmed = email.trim();
    if (!trimmed) {
      setServerError('Please enter your workspace email address');
      return;
    }

    if (!isValidEmail(trimmed)) {
      setServerError('Please enter a valid email address (e.g. name@domain.com)');
      return;
    }

    setLoading(true);
    try {
      await authService.forgotPassword(trimmed);
      setSubmittedEmail(trimmed);
    } catch (err) {
      setServerError(
        extractErrorMessage(err, 'Unable to send password recovery instructions. Please try again.')
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mm3d-auth-viewport">
      {/* Preserved marble & wood studio interior background */}
      <div
        className="mm3d-auth-bg"
        style={{ backgroundImage: `url('/images/mayur_studio_login_bg.jpg')` }}
        aria-hidden="true"
      />
      <div className="mm3d-auth-overlay" aria-hidden="true" />

      {/* Right-aligned stage so wall logo stays 100% visible */}
      <div className="mm3d-auth-stage">
        <main className="mm3d-auth-card" aria-label="Recover password">
          <div className="mm3d-card-sheen" aria-hidden="true" />

          {/* Heading */}
          <div className="mm3d-heading">
            <h1 className="mm3d-title">
              {submittedEmail ? 'Check Your Inbox' : 'Recover Password'}
            </h1>
            <p className="mm3d-subtitle">
              {submittedEmail
                ? 'Recovery instructions have been sent securely.'
                : 'Enter your workspace email to receive a reset link.'}
            </p>
          </div>

          {/* Error Alert */}
          {serverError && (
            <div className="mm3d-alert is-error" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{serverError}</span>
            </div>
          )}

          {submittedEmail ? (
            <div style={{ textAlign: 'center', width: '100%' }}>
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: '50%',
                  background: 'rgba(20, 94, 54, 0.12)',
                  border: '1px solid rgba(20, 94, 54, 0.22)',
                  color: '#145E36',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 16px',
                }}
              >
                <CheckCircle2 size={26} />
              </div>

              <p
                style={{
                  fontSize: 13.5,
                  color: '#26211D',
                  lineHeight: 1.55,
                  margin: '0 0 10px',
                }}
              >
                If an account exists for <strong>{submittedEmail}</strong>, a secure password reset
                link has been dispatched to your inbox.
              </p>
              <p
                style={{
                  fontSize: 12.5,
                  color: '#4F463D',
                  lineHeight: 1.5,
                  margin: '0 0 22px',
                }}
              >
                Please check your inbox and spam folder, then follow the link to set a new password.
              </p>

              <Link
                to={ROUTES.LOGIN}
                className="mm3d-submit-btn"
                style={{ textDecoration: 'none' }}
              >
                <span>Return to Sign In</span>
                <ArrowRight size={16} />
              </Link>

              <button
                type="button"
                className="mm3d-portal-link"
                onClick={() => {
                  setSubmittedEmail('');
                  setEmail('');
                }}
                style={{ marginTop: 14, textDecoration: 'underline', textUnderlineOffset: 3 }}
              >
                Didn&apos;t receive email? Try another address
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mm3d-form" noValidate>
              <div className="mm3d-field-wrap">
                <span className="mm3d-field-ic-left" aria-hidden="true">
                  <Mail size={17} strokeWidth={1.7} />
                </span>
                <input
                  id="forgot-email-input"
                  type="email"
                  name="email"
                  placeholder="Email Address"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (serverError) setServerError('');
                  }}
                  className="mm3d-input"
                  autoComplete="email"
                  disabled={loading}
                  autoFocus
                />
              </div>

              <button
                id="forgot-submit-btn"
                type="submit"
                disabled={loading}
                className="mm3d-submit-btn"
              >
                {loading ? (
                  <span className="mm3d-spinner" aria-hidden="true" />
                ) : (
                  <>
                    <Send size={15} />
                    <span>Send Reset Link</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* Footer navigation matching Login page */}
          <footer className="mm3d-footer">
            {!submittedEmail && (
              <Link
                to={ROUTES.LOGIN}
                className="mm3d-portal-link"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  textDecoration: 'none',
                }}
              >
                <ArrowLeft size={14} />
                <span>Back to Sign In</span>
              </Link>
            )}
            <span style={{ fontSize: 12, color: '#4F463D', letterSpacing: '0.02em' }}>
              Security &amp; Identity
            </span>
          </footer>
        </main>
      </div>
    </div>
  );
}

export default ForgotPasswordPage;
