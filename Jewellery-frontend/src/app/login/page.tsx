'use client';
// src/app/login/page.tsx
// Luxury E-Commerce Authentication Atelier
// Supports: Account Creation (Registration), Email/Password Login, Email OTP Passcode, and Google Sign-In

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

declare global {
  interface Window {
    google?: any;
  }
}

export default function LoginPage() {
  // Navigation & auth mode: 'login' | 'register'
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [loginMethod, setLoginMethod] = useState<'password' | 'otp'>('password');

  // Registration form state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // OTP flow state
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpStep, setOtpStep] = useState<1 | 2>(1); // 1 = enter email, 2 = enter code
  const [devOtp, setDevOtp] = useState<string | null>(null);

  // Common UI states
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Interactive Google dev selector modal
  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [customGoogleEmail, setCustomGoogleEmail] = useState('');
  const [customGoogleName, setCustomGoogleName] = useState('');

  const router = useRouter();
  const googleBtnRef = useRef<HTMLDivElement>(null);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || '';
  const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  // Check if user is already logged in
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      router.push('/profile');
    }
  }, [router]);

  // Handle successful login/registration
  const handleAuthSuccess = (token: string, user: { id: number; name: string; email: string }) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));

    if (localStorage.getItem('pendingOrder')) {
      router.push('/?openModal=true');
    } else {
      router.push('/profile');
    }
  };

  // ── Load & Initialize Google Identity Services ──────────────────────────────
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.accounts?.id && googleBtnRef.current) {
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: async (response: { credential?: string }) => {
            if (response.credential) {
              setGoogleLoading(true);
              setError('');
              try {
                const res = await fetch(`${API_URL}/api/auth/google`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ credential: response.credential }),
                });
                const data = await res.json();
                if (data.success) {
                  handleAuthSuccess(data.token, data.user);
                } else {
                  setError(data.error || 'Google authentication failed.');
                }
              } catch {
                setError('Failed to connect to authentication server.');
              } finally {
                setGoogleLoading(false);
              }
            }
          },
        });

        window.google.accounts.id.renderButton(googleBtnRef.current, {
          theme: 'filled_black',
          size: 'large',
          width: '360',
          text: 'continue_with',
          shape: 'rectangular',
        });
      }
    };
    document.body.appendChild(script);

    return () => {
      if (script.parentNode) script.parentNode.removeChild(script);
    };
  }, [GOOGLE_CLIENT_ID, API_URL]);

  // Trigger Google Login
  const handleGoogleClick = () => {
    setError('');
    if (GOOGLE_CLIENT_ID && window.google?.accounts?.id) {
      window.google.accounts.id.prompt();
      return;
    }
    setShowGoogleModal(true);
  };

  // Google OAuth dev fallback
  const submitGoogleAuth = async (emailToUse: string, nameToUse?: string) => {
    if (!emailToUse || !emailToUse.includes('@')) {
      return setError('Please enter a valid Google email address.');
    }

    setGoogleLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_URL}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailToUse,
          name: nameToUse || emailToUse.split('@')[0],
          googleId: `google_${Date.now()}`,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setShowGoogleModal(false);
        handleAuthSuccess(data.token, data.user);
      } else {
        setError(data.error || 'Google authentication failed.');
      }
    } catch {
      setError('Network error connecting to backend API.');
    } finally {
      setGoogleLoading(false);
    }
  };

  // ── 1. CREATE ACCOUNT (REGISTER) ───────────────────────────────────────────
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (!regName.trim() || regName.trim().length < 2) {
      return setError('Please enter your full name (minimum 2 characters).');
    }
    if (!regEmail.trim() || !regEmail.includes('@')) {
      return setError('Please provide a valid email address.');
    }
    if (regPassword.length < 6) {
      return setError('Password must be at least 6 characters long.');
    }
    if (regPassword !== regConfirmPassword) {
      return setError('Passwords do not match. Please re-enter.');
    }

    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: regName.trim(),
          email: regEmail.trim(),
          password: regPassword,
          phone: regPhone.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setMessage('Account created successfully! Welcome to Terrain Jewellery.');
        handleAuthSuccess(data.token, data.user);
      } else {
        setError(data.error || 'Failed to create account.');
      }
    } catch {
      setError('Could not connect to authentication service.');
    } finally {
      setLoading(false);
    }
  };

  // ── 2. PASSWORD LOGIN ───────────────────────────────────────────────────────
  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (!loginEmail.trim() || !loginEmail.includes('@')) {
      return setError('Please enter a valid email address.');
    }
    if (!loginPassword) {
      return setError('Please enter your account password.');
    }

    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: loginEmail.trim(),
          password: loginPassword,
        }),
      });

      const data = await res.json();
      if (data.success) {
        handleAuthSuccess(data.token, data.user);
      } else {
        setError(data.error || 'Invalid email or password.');
      }
    } catch {
      setError('Network error connecting to backend API.');
    } finally {
      setLoading(false);
    }
  };

  // ── 3. OTP SEND & VERIFY ────────────────────────────────────────────────────
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setDevOtp(null);

    if (!otpEmail.trim() || !otpEmail.includes('@')) {
      return setError('Please enter a valid email address.');
    }

    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: otpEmail.trim() }),
      });

      const data = await res.json();
      if (data.success) {
        setOtpStep(2);
        if (data.otp) {
          setDevOtp(data.otp);
          setMessage(`Passcode sent! For instant testing: ${data.otp}`);
        } else {
          setMessage(`Passcode sent to ${otpEmail}. Please check your inbox.`);
        }
      } else {
        setError(data.error || 'Failed to send verification code.');
      }
    } catch {
      setError('Network error during passcode generation.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!otpCode.trim()) {
      return setError('Please enter the 6-digit passcode.');
    }

    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: otpEmail.trim(), otp: otpCode.trim() }),
      });

      const data = await res.json();
      if (data.success) {
        handleAuthSuccess(data.token, data.user);
      } else {
        setError(data.error || 'Invalid or expired passcode.');
      }
    } catch {
      setError('Network error verifying code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'radial-gradient(ellipse at 50% 0%, #161b26 0%, #08090c 70%)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '32px 16px',
        fontFamily: 'var(--font-sans)',
        color: '#f8fafc',
      }}
    >
      {/* Return to Home link */}
      <Link
        href="/"
        style={{
          position: 'absolute',
          top: '28px',
          left: '28px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          color: '#94a3b8',
          textDecoration: 'none',
          fontSize: '13px',
          letterSpacing: '1px',
          textTransform: 'uppercase',
          fontWeight: 500,
          transition: 'color 0.2s ease',
        }}
        onMouseEnter={(e) => (e.currentTarget.style.color = '#ffffff')}
        onMouseLeave={(e) => (e.currentTarget.style.color = '#94a3b8')}
      >
        ← Atelier Home
      </Link>

      {/* Main Luxury Auth Container */}
      <div
        style={{
          width: '100%',
          maxWidth: '480px',
          background: 'rgba(18, 21, 29, 0.88)',
          backdropFilter: 'blur(24px)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          borderRadius: '14px',
          boxShadow: '0 30px 80px rgba(0, 0, 0, 0.85), 0 0 50px rgba(255, 255, 255, 0.02)',
          padding: '40px 36px',
          position: 'relative',
        }}
      >
        {/* Header Branding */}
        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          <span
            style={{
              fontSize: '11px',
              letterSpacing: '3px',
              textTransform: 'uppercase',
              color: '#cbd5e1',
              fontWeight: 600,
              display: 'inline-block',
              marginBottom: '8px',
            }}
          >
            TERRAIN JEWELLERY
          </span>
          <h1
            style={{
              fontSize: '32px',
              fontWeight: 400,
              color: '#ffffff',
              margin: '0 0 8px 0',
              fontFamily: 'var(--font-serif)',
              letterSpacing: '-0.5px',
            }}
          >
            {authMode === 'login' ? (
              <>
                Client <em style={{ fontStyle: 'italic', color: '#cbd5e1' }}>Access.</em>
              </>
            ) : (
              <>
                Create <em style={{ fontStyle: 'italic', color: '#cbd5e1' }}>Account.</em>
              </>
            )}
          </h1>
          <p style={{ color: '#94a3b8', fontSize: '13px', margin: 0, lineHeight: 1.5 }}>
            {authMode === 'login'
              ? 'Sign in to view your bespoke orders, track shipment status, and manage profile.'
              : 'Create your customer account to place orders, save addresses, and track bespoke craft.'}
          </p>
        </div>

        {/* Mode Switch Tabs: [Sign In] | [Create Account] */}
        <div
          style={{
            display: 'flex',
            background: 'rgba(255, 255, 255, 0.05)',
            padding: '4px',
            borderRadius: '8px',
            marginBottom: '24px',
            border: '1px solid rgba(255, 255, 255, 0.08)',
          }}
        >
          <button
            type="button"
            onClick={() => {
              setAuthMode('login');
              setError('');
              setMessage('');
            }}
            style={{
              flex: 1,
              padding: '10px 0',
              borderRadius: '6px',
              border: 'none',
              background: authMode === 'login' ? '#ffffff' : 'transparent',
              color: authMode === 'login' ? '#08090c' : '#94a3b8',
              fontSize: '13px',
              fontWeight: 600,
              letterSpacing: '0.5px',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('register');
              setError('');
              setMessage('');
            }}
            style={{
              flex: 1,
              padding: '10px 0',
              borderRadius: '6px',
              border: 'none',
              background: authMode === 'register' ? '#ffffff' : 'transparent',
              color: authMode === 'register' ? '#08090c' : '#94a3b8',
              fontSize: '13px',
              fontWeight: 600,
              letterSpacing: '0.5px',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
          >
            Create Account
          </button>
        </div>

        {/* Error Notification */}
        {error && (
          <div
            style={{
              marginBottom: '18px',
              padding: '12px 16px',
              borderRadius: '6px',
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              color: '#fca5a5',
              fontSize: '13px',
              lineHeight: 1.5,
            }}
          >
            {error}
          </div>
        )}

        {/* Success / Info Message */}
        {message && (
          <div
            style={{
              marginBottom: '18px',
              padding: '12px 16px',
              borderRadius: '6px',
              background: 'rgba(16, 185, 129, 0.12)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              color: '#6ee7b7',
              fontSize: '13px',
              lineHeight: 1.5,
            }}
          >
            {message}
          </div>
        )}

        {/* ── GOOGLE SIGN-IN SECTION ─────────────────────────────────── */}
        <div style={{ marginBottom: '20px' }}>
          <div ref={googleBtnRef} style={{ display: 'flex', justifyContent: 'center' }}></div>

          <button
            type="button"
            onClick={handleGoogleClick}
            disabled={googleLoading}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '12px',
              padding: '13px 20px',
              background: '#161922',
              color: '#ffffff',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: '6px',
              fontSize: '13px',
              fontWeight: 500,
              cursor: googleLoading ? 'wait' : 'pointer',
              transition: 'all 0.2s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.35)';
              e.currentTarget.style.background = '#1a1f2b';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.15)';
              e.currentTarget.style.background = '#161922';
            }}
          >
            <svg style={{ width: '18px', height: '18px' }} viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            <span>
              {googleLoading
                ? 'Connecting to Google...'
                : authMode === 'register'
                ? 'Sign up with Google'
                : 'Continue with Google'}
            </span>
          </button>
        </div>

        {/* Divider */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            margin: '20px 0',
            gap: '12px',
          }}
        >
          <div style={{ flex: 1, height: '1px', background: 'rgba(255, 255, 255, 0.1)' }}></div>
          <span
            style={{
              color: '#64748b',
              fontSize: '11px',
              textTransform: 'uppercase',
              letterSpacing: '1.5px',
              fontWeight: 600,
            }}
          >
            {authMode === 'register' ? 'or register with credentials' : 'or sign in with email'}
          </span>
          <div style={{ flex: 1, height: '1px', background: 'rgba(255, 255, 255, 0.1)' }}></div>
        </div>

        {/* ── MODE 1: CREATE ACCOUNT (REGISTER) FORM ─────────────────── */}
        {authMode === 'register' ? (
          <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '11px',
                  fontWeight: 600,
                  letterSpacing: '1.5px',
                  textTransform: 'uppercase',
                  color: '#cbd5e1',
                  marginBottom: '6px',
                }}
              >
                Full Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Eleanor Vance"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  background: '#161922',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  borderRadius: '6px',
                  color: '#ffffff',
                  fontSize: '13px',
                  outline: 'none',
                }}
              />
            </div>

            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '11px',
                  fontWeight: 600,
                  letterSpacing: '1.5px',
                  textTransform: 'uppercase',
                  color: '#cbd5e1',
                  marginBottom: '6px',
                }}
              >
                Email Address *
              </label>
              <input
                type="email"
                required
                placeholder="name@example.com"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  background: '#161922',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  borderRadius: '6px',
                  color: '#ffffff',
                  fontSize: '13px',
                  outline: 'none',
                }}
              />
            </div>

            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '11px',
                  fontWeight: 600,
                  letterSpacing: '1.5px',
                  textTransform: 'uppercase',
                  color: '#cbd5e1',
                  marginBottom: '6px',
                }}
              >
                Phone Number (Optional)
              </label>
              <input
                type="tel"
                placeholder="+91 98765 43210"
                value={regPhone}
                onChange={(e) => setRegPhone(e.target.value)}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  background: '#161922',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  borderRadius: '6px',
                  color: '#ffffff',
                  fontSize: '13px',
                  outline: 'none',
                }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '11px',
                    fontWeight: 600,
                    letterSpacing: '1.5px',
                    textTransform: 'uppercase',
                    color: '#cbd5e1',
                    marginBottom: '6px',
                  }}
                >
                  Password *
                </label>
                <input
                  type="password"
                  required
                  placeholder="Min 6 chars"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    background: '#161922',
                    border: '1px solid rgba(255, 255, 255, 0.15)',
                    borderRadius: '6px',
                    color: '#ffffff',
                    fontSize: '13px',
                    outline: 'none',
                  }}
                />
              </div>

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '11px',
                    fontWeight: 600,
                    letterSpacing: '1.5px',
                    textTransform: 'uppercase',
                    color: '#cbd5e1',
                    marginBottom: '6px',
                  }}
                >
                  Confirm Password *
                </label>
                <input
                  type="password"
                  required
                  placeholder="Re-type password"
                  value={regConfirmPassword}
                  onChange={(e) => setRegConfirmPassword(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    background: '#161922',
                    border: '1px solid rgba(255, 255, 255, 0.15)',
                    borderRadius: '6px',
                    color: '#ffffff',
                    fontSize: '13px',
                    outline: 'none',
                  }}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              style={{
                width: '100%',
                padding: '14px',
                background: '#ffffff',
                color: '#08090c',
                border: 'none',
                borderRadius: '6px',
                fontWeight: 600,
                fontSize: '13px',
                letterSpacing: '0.5px',
                cursor: loading ? 'wait' : 'pointer',
                transition: 'opacity 0.2s',
                opacity: loading ? 0.7 : 1,
                marginTop: '6px',
              }}
            >
              {loading ? 'Creating Atelier Account...' : 'Create Account & Access Atelier →'}
            </button>

            <div style={{ textAlign: 'center', marginTop: '6px' }}>
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>Already have an account? </span>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setError('');
                  setMessage('');
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  textDecoration: 'underline',
                  padding: 0,
                }}
              >
                Sign in here
              </button>
            </div>
          </form>
        ) : (
          /* ── MODE 2: SIGN IN (PASSWORD OR OTP) ─────────────────────── */
          <div>
            {/* Sub-selector for password vs OTP */}
            <div style={{ display: 'flex', gap: '16px', marginBottom: '16px', fontSize: '12px' }}>
              <button
                type="button"
                onClick={() => setLoginMethod('password')}
                style={{
                  background: 'none',
                  border: 'none',
                  color: loginMethod === 'password' ? '#ffffff' : '#94a3b8',
                  borderBottom: loginMethod === 'password' ? '2px solid #ffffff' : '2px solid transparent',
                  paddingBottom: '4px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Email & Password
              </button>
              <button
                type="button"
                onClick={() => setLoginMethod('otp')}
                style={{
                  background: 'none',
                  border: 'none',
                  color: loginMethod === 'otp' ? '#ffffff' : '#94a3b8',
                  borderBottom: loginMethod === 'otp' ? '2px solid #ffffff' : '2px solid transparent',
                  paddingBottom: '4px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Passcode / OTP
              </button>
            </div>

            {loginMethod === 'password' ? (
              <form onSubmit={handlePasswordLogin} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '11px',
                      fontWeight: 600,
                      letterSpacing: '1.5px',
                      textTransform: 'uppercase',
                      color: '#cbd5e1',
                      marginBottom: '6px',
                    }}
                  >
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="name@example.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '12px 14px',
                      background: '#161922',
                      border: '1px solid rgba(255, 255, 255, 0.15)',
                      borderRadius: '6px',
                      color: '#ffffff',
                      fontSize: '13px',
                      outline: 'none',
                    }}
                  />
                </div>

                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '11px',
                      fontWeight: 600,
                      letterSpacing: '1.5px',
                      textTransform: 'uppercase',
                      color: '#cbd5e1',
                      marginBottom: '6px',
                    }}
                  >
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="Enter your password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '12px 14px',
                      background: '#161922',
                      border: '1px solid rgba(255, 255, 255, 0.15)',
                      borderRadius: '6px',
                      color: '#ffffff',
                      fontSize: '13px',
                      outline: 'none',
                    }}
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  style={{
                    width: '100%',
                    padding: '14px',
                    background: '#ffffff',
                    color: '#08090c',
                    border: 'none',
                    borderRadius: '6px',
                    fontWeight: 600,
                    fontSize: '13px',
                    letterSpacing: '0.5px',
                    cursor: loading ? 'wait' : 'pointer',
                    transition: 'opacity 0.2s',
                    opacity: loading ? 0.7 : 1,
                    marginTop: '6px',
                  }}
                >
                  {loading ? 'Authenticating...' : 'Sign In to Account →'}
                </button>
              </form>
            ) : (
              /* OTP Form */
              otpStep === 1 ? (
                <form onSubmit={handleSendOtp} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '11px',
                        fontWeight: 600,
                        letterSpacing: '1.5px',
                        textTransform: 'uppercase',
                        color: '#cbd5e1',
                        marginBottom: '6px',
                      }}
                    >
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="name@example.com"
                      value={otpEmail}
                      onChange={(e) => setOtpEmail(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '12px 14px',
                        background: '#161922',
                        border: '1px solid rgba(255, 255, 255, 0.15)',
                        borderRadius: '6px',
                        color: '#ffffff',
                        fontSize: '13px',
                        outline: 'none',
                      }}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    style={{
                      width: '100%',
                      padding: '14px',
                      background: '#ffffff',
                      color: '#08090c',
                      border: 'none',
                      borderRadius: '6px',
                      fontWeight: 600,
                      fontSize: '13px',
                      letterSpacing: '0.5px',
                      cursor: loading ? 'wait' : 'pointer',
                      transition: 'opacity 0.2s',
                      opacity: loading ? 0.7 : 1,
                      marginTop: '6px',
                    }}
                  >
                    {loading ? 'Sending Code...' : 'Send Passcode →'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '6px' }}>
                      <label
                        style={{
                          fontSize: '11px',
                          fontWeight: 600,
                          letterSpacing: '1.5px',
                          textTransform: 'uppercase',
                          color: '#cbd5e1',
                        }}
                      >
                        6-Digit Passcode
                      </label>
                      <span style={{ fontSize: '11px', color: '#94a3b8' }}>Sent to {otpEmail}</span>
                    </div>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      placeholder="••••••"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '12px 14px',
                        background: '#161922',
                        border: '1px solid rgba(255, 255, 255, 0.25)',
                        borderRadius: '6px',
                        color: '#ffffff',
                        fontSize: '20px',
                        textAlign: 'center',
                        letterSpacing: '6px',
                        fontWeight: 600,
                        outline: 'none',
                      }}
                      autoFocus
                    />
                  </div>

                  {devOtp && (
                    <div style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => setOtpCode(devOtp)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#38bdf8',
                          fontSize: '12px',
                          cursor: 'pointer',
                          textDecoration: 'underline',
                        }}
                      >
                        Quick Fill Code: {devOtp}
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    style={{
                      width: '100%',
                      padding: '14px',
                      background: '#ffffff',
                      color: '#08090c',
                      border: 'none',
                      borderRadius: '6px',
                      fontWeight: 600,
                      fontSize: '13px',
                      letterSpacing: '0.5px',
                      cursor: loading ? 'wait' : 'pointer',
                      transition: 'opacity 0.2s',
                      opacity: loading ? 0.7 : 1,
                    }}
                  >
                    {loading ? 'Verifying...' : 'Verify & Enter Atelier →'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOtpStep(1);
                      setOtpCode('');
                      setError('');
                      setMessage('');
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#94a3b8',
                      fontSize: '12px',
                      cursor: 'pointer',
                      textAlign: 'center',
                    }}
                  >
                    ← Change email address
                  </button>
                </form>
              )
            )}

            <div style={{ textAlign: 'center', marginTop: '16px' }}>
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>Don&apos;t have an account yet? </span>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setError('');
                  setMessage('');
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  textDecoration: 'underline',
                  padding: 0,
                }}
              >
                Create an account
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── GOOGLE ACCOUNT SELECTOR MODAL ────────────────────────────── */}
      {showGoogleModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(10px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            zIndex: 100,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGoogleModal(false);
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '420px',
              background: '#141720',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: '12px',
              padding: '28px',
              boxShadow: '0 25px 60px rgba(0, 0, 0, 0.9)',
              color: '#ffffff',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <svg style={{ width: '22px', height: '22px' }} viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>Choose Google Account</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGoogleModal(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '20px', cursor: 'pointer' }}
              >
                ×
              </button>
            </div>

            <p style={{ fontSize: '13px', color: '#94a3b8', marginBottom: '20px', lineHeight: 1.5 }}>
              Select a Google account to sign in immediately:
            </p>

            {/* Quick 1-click accounts */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px' }}>
              <button
                type="button"
                onClick={() => submitGoogleAuth('pratham010504@gmail.com', 'Prathmesh Ahire')}
                disabled={googleLoading}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '12px 14px',
                  background: '#1a1f2c',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '8px',
                  color: '#ffffff',
                  textAlign: 'left',
                  cursor: 'pointer',
                  transition: 'border-color 0.2s',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.borderColor = '#ffffff')}
                onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.12)')}
              >
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    background: '#2563eb',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 600,
                    fontSize: '14px',
                  }}
                >
                  P
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 600 }}>Prathmesh Ahire</div>
                  <div style={{ fontSize: '12px', color: '#94a3b8' }}>pratham010504@gmail.com</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => submitGoogleAuth('demo.user@gmail.com', 'Demo Customer')}
                disabled={googleLoading}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '12px 14px',
                  background: '#1a1f2c',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '8px',
                  color: '#ffffff',
                  textAlign: 'left',
                  cursor: 'pointer',
                  transition: 'border-color 0.2s',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.borderColor = '#ffffff')}
                onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.12)')}
              >
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    background: '#10b981',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 600,
                    fontSize: '14px',
                  }}
                >
                  D
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 600 }}>Demo Customer</div>
                  <div style={{ fontSize: '12px', color: '#94a3b8' }}>demo.user@gmail.com</div>
                </div>
              </button>
            </div>

            {/* Custom Google Account input */}
            <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '16px' }}>
              <small style={{ color: '#cbd5e1', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px', display: 'block', marginBottom: '8px' }}>
                Or enter another Google account:
              </small>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <input
                  type="text"
                  placeholder="Your Name"
                  value={customGoogleName}
                  onChange={(e) => setCustomGoogleName(e.target.value)}
                  style={{
                    padding: '10px 12px',
                    background: '#161922',
                    border: '1px solid rgba(255, 255, 255, 0.15)',
                    borderRadius: '6px',
                    color: '#ffffff',
                    fontSize: '13px',
                    outline: 'none',
                  }}
                />
                <input
                  type="email"
                  placeholder="name@gmail.com"
                  value={customGoogleEmail}
                  onChange={(e) => setCustomGoogleEmail(e.target.value)}
                  style={{
                    padding: '10px 12px',
                    background: '#161922',
                    border: '1px solid rgba(255, 255, 255, 0.15)',
                    borderRadius: '6px',
                    color: '#ffffff',
                    fontSize: '13px',
                    outline: 'none',
                  }}
                />
                <button
                  type="button"
                  disabled={googleLoading || !customGoogleEmail}
                  onClick={() => submitGoogleAuth(customGoogleEmail, customGoogleName)}
                  style={{
                    padding: '10px',
                    background: '#ffffff',
                    color: '#08090c',
                    border: 'none',
                    borderRadius: '6px',
                    fontWeight: 600,
                    fontSize: '13px',
                    cursor: 'pointer',
                    marginTop: '4px',
                  }}
                >
                  {googleLoading ? 'Signing in...' : 'Sign In With This Account'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
