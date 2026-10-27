const express = require('express');
const { PrismaClient } = require('@prisma/client');
const { OAuth2Client } = require('google-auth-library');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const bcrypt = require('bcryptjs');
const { JWT_SECRET } = require('../middleware/auth');
const { saveUserToNextcloud } = require('../services/nextcloud');

const router = express.Router();
const prisma = new PrismaClient();

// Google Client Setup
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || 'your-google-client-id';
const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);

// Email Setup (Using Ethereal for dev/testing. Switch to real SMTP later)
// Ethereal catches all emails for testing without sending them out.
let transporter;
nodemailer.createTestAccount().then(account => {
  transporter = nodemailer.createTransport({
    host: account.smtp.host,
    port: account.smtp.port,
    secure: account.smtp.secure,
    auth: { user: account.user, pass: account.pass },
  });
});

// Helper to generate a token
const generateToken = (user) => {
  return jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, {
    expiresIn: '7d',
  });
};

// ── 0. REGISTER (CREATE ACCOUNT) ─────────────────────────────────────────────
router.post('/register', async (req, res) => {
  const { name, email, password, phone } = req.body;

  if (!email || !email.includes('@')) {
    return res.status(400).json({ success: false, error: 'A valid email address is required' });
  }
  if (!name || name.trim().length < 2) {
    return res.status(400).json({ success: false, error: 'Full name is required (minimum 2 characters)' });
  }
  if (!password || password.length < 6) {
    return res.status(400).json({ success: false, error: 'Password must be at least 6 characters long' });
  }

  const normEmail = email.toLowerCase().trim();

  try {
    const existing = await prisma.user.findUnique({ where: { email: normEmail } });
    if (existing) {
      return res.status(409).json({ success: false, error: 'An account with this email already exists. Please log in.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        name: name.trim(),
        email: normEmail,
        phone: phone ? phone.trim() : null,
        password: hashedPassword,
        role: 'CUSTOMER',
      },
    });

    // Save user login info & provision account in Nextcloud
    saveUserToNextcloud(user, 'REGISTRATION_PASSWORD', prisma).catch(() => {});

    res.status(201).json({
      success: true,
      message: 'Account created successfully!',
      token: generateToken(user),
      user: { id: user.id, name: user.name, email: user.email },
    });
  } catch (err) {
    console.error('Registration Error:', err);
    res.status(500).json({ success: false, error: 'Failed to create user account' });
  }
});

// ── 0.1 LOGIN (EMAIL + PASSWORD) ─────────────────────────────────────────────
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ success: false, error: 'Email and password are required' });
  }

  const normEmail = email.toLowerCase().trim();

  try {
    const user = await prisma.user.findUnique({ where: { email: normEmail } });
    if (!user) {
      return res.status(401).json({ success: false, error: 'Account not found. Please sign up first.' });
    }

    if (!user.password) {
      return res.status(401).json({
        success: false,
        error: 'This account was registered via Google or Passcode. Please use Google or OTP login.',
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, error: 'Incorrect password. Please try again.' });
    }

    // Record login session in Nextcloud
    saveUserToNextcloud(user, 'LOGIN_PASSWORD', prisma).catch(() => {});

    res.json({
      success: true,
      message: 'Logged in successfully',
      token: generateToken(user),
      user: { id: user.id, name: user.name, email: user.email },
    });
  } catch (err) {
    console.error('Login Error:', err);
    res.status(500).json({ success: false, error: 'Authentication failed' });
  }
});

// ── 1. SEND OTP ──────────────────────────────────────────────────────────────
router.post('/send-otp', async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ success: false, error: 'Email required' });

  // Generate 6-digit OTP
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes from now

  try {
    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      user = await prisma.user.create({
        data: { email, name: email.split('@')[0], otp, otpExpiry },
      });
    } else {
      user = await prisma.user.update({
        where: { email },
        data: { otp, otpExpiry },
      });
    }

    // Send email
    const info = await transporter.sendMail({
      from: '"Terrain Jewellery" <no-reply@terrain.com>',
      to: email,
      subject: 'Your Login OTP',
      text: `Your OTP is: ${otp}. It is valid for 10 minutes.`,
    });

    console.log(`Email sent! Preview URL: ${nodemailer.getTestMessageUrl(info)} | OTP: ${otp}`);

    res.json({
      success: true,
      message: 'OTP sent to email',
      otp: otp, // Helper for seamless testing
      devPreviewUrl: nodemailer.getTestMessageUrl(info),
    });
  } catch (error) {
    console.error('OTP Send Error:', error);
    res.status(500).json({ success: false, error: 'Failed to send OTP' });
  }
});

// ── 2. VERIFY OTP ────────────────────────────────────────────────────────────
router.post('/verify-otp', async (req, res) => {
  const { email, otp } = req.body;
  
  try {
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });

    if (!user || user.otp !== otp || user.otpExpiry < new Date()) {
      return res.status(401).json({ success: false, error: 'Invalid or expired OTP' });
    }

    // Clear OTP
    await prisma.user.update({
      where: { email: email.toLowerCase() },
      data: { otp: null, otpExpiry: null },
    });

    // Record OTP login session in Nextcloud
    saveUserToNextcloud(user, 'EMAIL_OTP', prisma).catch(() => {});

    res.json({ success: true, token: generateToken(user), user: { id: user.id, name: user.name, email: user.email } });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Verification failed' });
  }
});

// ── 3. GOOGLE LOGIN ──────────────────────────────────────────────────────────
router.post('/google', async (req, res) => {
  const { credential, email, name, googleId } = req.body;

  try {
    let userEmail = email;
    let userName = name;
    let userGoogleId = googleId;

    if (credential) {
      if (GOOGLE_CLIENT_ID && GOOGLE_CLIENT_ID !== 'your-google-client-id') {
        try {
          const ticket = await googleClient.verifyIdToken({
            idToken: credential,
            audience: GOOGLE_CLIENT_ID,
          });
          const payload = ticket.getPayload();
          userEmail = payload.email;
          userName = payload.name;
          userGoogleId = payload.sub;
        } catch (verifyErr) {
          console.warn('Google verifyIdToken failed, decoding token directly:', verifyErr.message);
          const decoded = jwt.decode(credential);
          if (decoded && decoded.email) {
            userEmail = decoded.email;
            userName = decoded.name || userEmail.split('@')[0];
            userGoogleId = decoded.sub;
          }
        }
      } else {
        const decoded = jwt.decode(credential);
        if (decoded && decoded.email) {
          userEmail = decoded.email;
          userName = decoded.name || userEmail.split('@')[0];
          userGoogleId = decoded.sub;
        }
      }
    }

    if (!userEmail) {
      return res.status(400).json({ success: false, error: 'Email is required for Google Sign-In' });
    }

    userEmail = userEmail.toLowerCase().trim();
    let user = await prisma.user.findUnique({ where: { email: userEmail } });

    if (!user) {
      user = await prisma.user.create({
        data: {
          email: userEmail,
          name: userName || userEmail.split('@')[0],
          googleId: userGoogleId || `google_${Date.now()}`,
        },
      });
    } else if (userGoogleId && !user.googleId) {
      user = await prisma.user.update({
        where: { email: userEmail },
        data: { googleId: userGoogleId, name: user.name || userName },
      });
    }

    // Record Google login session in Nextcloud
    saveUserToNextcloud(user, 'GOOGLE_SIGNIN', prisma).catch(() => {});

    res.json({
      success: true,
      token: generateToken(user),
      user: { id: user.id, name: user.name, email: user.email },
    });
  } catch (error) {
    console.error('Google Auth Error:', error);
    res.status(401).json({ success: false, error: error.message || 'Google authentication failed' });
  }
});

module.exports = router;
