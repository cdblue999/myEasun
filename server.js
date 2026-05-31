/*
 * Copyright (C) 2026 ZMS
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */
const express = require('express');
const path = require('path');
const crypto = require('crypto');
const qs = require('qs');

const app = express();
const PORT = process.env.PORT || 3001;
const API_ROOT = process.env.API_ROOT || 'https://web.dessmonitor.com/public/?';

class AppError extends Error {
  constructor(message, status = 502, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function v(params) {
  return qs.stringify(params)
    .replace(/%20/g,'+').replace(/%2B/g,'+').replace(/%3A/g,':')
    .replace(/%2C/g,',').replace(/%40/g,'@').replace(/%24/g,'$')
    .replace(/%26/g,'&').replace(/%3D/g,'=').replace(/%28/g,'(')
    .replace(/%29/g,')');
}

// Login: POST { email, password }
app.post('/api/login', asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) throw new AppError('Email and password required', 400, 'MISSING_CREDS');

  const salt = Date.now().toString();
  const params = { action: 'authSource', usr: email, source: '1', 'company-key': 'bnrl_frRFjEz8Mkn' };
  const serialized = v(params);
  const sha1pw = crypto.createHash('sha1').update(password).digest('hex');
  const sign = crypto.createHash('sha1').update(salt + sha1pw + '&' + serialized).digest('hex');
  const url = API_ROOT + v(Object.assign({ sign, salt }, params));

  const resp = await fetch(url);
  const data = await resp.json();
  if (data.err !== 0) {
    throw new AppError(data.desc || 'Login failed', 401, 'LOGIN_FAILED');
  }
  const { token, secret, usr, uid, role } = data.dat;
  res.json({ token, secret, usr, uid, role });
}));

// Authenticated API proxy: POST /api/query { action, token, secret, ...params }
app.post('/api/query', asyncHandler(async (req, res) => {
  const { token, secret, ...params } = req.body;
  if (!token || !secret) throw new AppError('Authentication required', 401, 'NO_AUTH');
  if (!params.action) throw new AppError('action required', 400, 'MISSING_ACTION');

  const salt = Date.now().toString();
  const serialized = v(params);
  const sign = crypto.createHash('sha1').update(salt + secret + token + '&' + serialized).digest('hex');
  const url = API_ROOT + v(Object.assign({ sign, salt, token }, params));

  const resp = await fetch(url);
  const text = await resp.text();
  try { res.json(JSON.parse(text)); }
  catch { res.status(502).json({ err: -1, desc: 'Invalid response', raw: text.substring(0, 500) }); }
}));

app.post('/api/logout', (req, res) => res.json({ success: true }));

app.use((err, req, res, next) => {
  const status = err.status || 502;
  const code = err.code || 'SERVER_ERROR';
  console.error(`[${code}] ${req.method} ${req.path}:`, err.message);
  res.status(status).json({ err: -1, desc: err.message, code });
});

app.listen(PORT, () => {
  console.log(`myEasun running at http://localhost:${PORT}`);
});
