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
const $ = id => document.getElementById(id);

const loginScreen = $('login-screen');
const dashboardScreen = $('dashboard-screen');
const loginForm = $('login-form');
const loginEmail = $('login-email');
const loginPassword = $('login-password');
const rememberMe = $('remember-me');
const loginError = $('login-error');
const loginBtn = $('login-btn');
const accountUsr = $('account-usr');
const accountInfo = $('account-info');
const deviceList = $('device-list');
const addDeviceBtn = $('add-device-btn');
const logoutBtn = $('logout-btn');
const toastContainer = $('toast-container');
const modalOverlay = $('add-device-modal');
const modalSn = $('modal-sn');
const modalPn = $('modal-pn');
const modalDevcode = $('modal-devcode');
const modalDevaddr = $('modal-devaddr');
const modalName = $('modal-name');
const modalCancel = $('modal-cancel');
const modalSave = $('modal-save');
const modalError = $('modal-error');
const refreshBtn = $('refresh-btn');

let auth = null;

function showToast(message, type = 'error', duration = 5000) {
  const t = document.createElement('div');
  t.className = `toast toast-${type}`;
  t.innerHTML = `<span class="toast-icon">${type === 'success' ? '✓' : type === 'warning' ? '⚠' : '✕'}</span><span class="toast-msg">${escHtml(message)}</span>`;
  toastContainer.appendChild(t);
  requestAnimationFrame(() => t.classList.add('toast-visible'));
  setTimeout(() => { t.classList.remove('toast-visible'); setTimeout(() => t.remove(), 300); }, duration);
}

function escHtml(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

function fmt(v) {
  if (v === undefined || v === null || v === '') return '—';
  const n = parseFloat(v);
  if (isNaN(n)) return v;
  return n.toFixed(1);
}

function switchScreen(screen) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  screen.classList.add('active');
}

// === LOGIN ===
async function doLogin(email, password) {
  loginBtn.disabled = true;
  loginBtn.textContent = 'Signing in...';
  loginError.classList.add('hidden');
  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (data.err && data.err !== 0) throw new Error(data.desc || 'Login failed');
    if (res.status !== 200) throw new Error(data.desc || `Error ${res.status}`);
    auth = data;
    if (rememberMe.checked) {
      localStorage.setItem('myEasun_email', email);
      localStorage.setItem('myEasun_password', password);
    } else {
      localStorage.removeItem('myEasun_email');
      localStorage.removeItem('myEasun_password');
    }
    showToast('Signed in successfully', 'success', 3000);
    loadDashboard();
  } catch (err) {
    loginError.textContent = err.message;
    loginError.classList.remove('hidden');
  } finally {
    loginBtn.disabled = false;
    loginBtn.textContent = 'Sign In';
  }
}

loginForm.addEventListener('submit', e => {
  e.preventDefault();
  doLogin(loginEmail.value.trim(), loginPassword.value);
});

async function api(params) {
  if (!auth) throw new Error('Not authenticated');
  const res = await fetch('/api/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.assign({ token: auth.token, secret: auth.secret }, params))
  });
  const data = await res.json();
  if (data.err && data.err !== 0) throw new Error(data.desc || 'API error ' + data.err);
  return data.dat;
}

// === DASHBOARD ===
async function loadDashboard() {
  switchScreen(dashboardScreen);
  accountUsr.textContent = auth.usr || auth.email;
  loadAccountInfo();
  loadDeviceData();
}

async function loadAccountInfo() {
  try {
    const info = await api({ action: 'queryAccountInfo' });
    accountInfo.innerHTML = `
      <div class="info-row"><span>Username</span><span class="val">${escHtml(info.usr || '—')}</span></div>
      <div class="info-row"><span>Email</span><span class="val">${escHtml(info.email || '—')}</span></div>
      <div class="info-row"><span>User ID</span><span class="val">${info.uid || '—'}</span></div>
      <div class="info-row"><span>Role</span><span class="val">${info.role === 0 ? 'User' : info.role === 1 ? 'Admin' : info.role}</span></div>
      <div class="info-row"><span>Last Login</span><span class="val">${info.lastAtuhTs || '—'}</span></div>
      <div class="info-row"><span>Last IP</span><span class="val">${info.lastAtuhAddr || '—'}</span></div>
      <div class="info-row"><span>Token Expiry</span><span class="val">${auth.expire ? Math.round(auth.expire / 86400) + ' days' : '—'}</span></div>
    `;
  } catch (err) {
    showToast('Failed to load account: ' + err.message);
  }
}

function loadDeviceData() {
  const devices = getSavedDevices();
  if (devices.length === 0) {
    deviceList.innerHTML = '<p class="empty-state">No devices configured. Click "Add Device" to add your first inverter.</p>';
    return;
  }
  deviceList.innerHTML = '';
  devices.forEach((d, i) => {
    const card = document.createElement('div');
    card.className = 'device-card';
    card.innerHTML = `
      <div class="device-card-header">
        <span class="device-name">${escHtml(d.name || d.sn)}</span>
        <button class="btn-icon del-btn" data-index="${i}" title="Remove device">
          <svg viewBox="0 0 24 24" width="16" height="16"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" fill="currentColor"/></svg>
        </button>
      </div>
      <div class="device-card-body" id="device-data-${i}">
        <p class="loading-device">Loading data...</p>
      </div>
    `;
    deviceList.appendChild(card);
    queryDeviceData(d, i);
  });

  document.querySelectorAll('.del-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.index);
      removeDevice(idx);
    });
  });
}

async function queryDeviceData(device, index) {
  const el = $(`device-data-${index}`);
  try {
    const data = await api({
      action: 'querySPDeviceLastData',
      devcode: device.devcode,
      sn: device.sn,
      devaddr: device.devaddr,
      pn: device.pn
    });
    if (!data || Object.keys(data).length === 0) {
      el.innerHTML = '<p class="no-data">No data available for this device</p>';
      return;
    }
    // Display all fields as key-value pairs
    let html = '<div class="device-data-grid">';
    const fields = [
      ['pvPower', 'PV Power'], ['loadPower', 'Load Power'], ['gridPower', 'Grid Power'],
      ['batPower', 'Battery Power'], ['soc', 'SOC'], ['todayEnergy', 'Today Energy'],
      ['totalEnergy', 'Total Energy'], ['status', 'Status'], ['temperature', 'Temp'],
      ['pvVoltage', 'PV Voltage'], ['pvCurrent', 'PV Current'], ['gridVoltage', 'Grid Voltage'],
      ['gridFrequency', 'Grid Freq'], ['loadPercent', 'Load %']
    ];
    for (const [key, label] of fields) {
      if (data[key] !== undefined && data[key] !== null) {
        html += `<div class="data-item"><span class="data-label">${label}</span><span class="data-value">${escHtml(String(data[key]))}</span></div>`;
      }
    }
    // Show any extra fields not in the predefined list
    for (const [key, val] of Object.entries(data)) {
      if (!fields.find(f => f[0] === key)) {
        html += `<div class="data-item"><span class="data-label">${escHtml(key)}</span><span class="data-value">${escHtml(String(val))}</span></div>`;
      }
    }
    html += '</div>';
    el.innerHTML = html;
  } catch (err) {
    el.innerHTML = `<p class="no-data">Error: ${escHtml(err.message)}</p>`;
  }
}

// === DEVICE STORAGE ===
function getSavedDevices() {
  try { return JSON.parse(localStorage.getItem('myEasun_devices') || '[]'); } catch { return []; }
}

function saveDevices(devices) {
  localStorage.setItem('myEasun_devices', JSON.stringify(devices));
}

function removeDevice(index) {
  const devices = getSavedDevices();
  devices.splice(index, 1);
  saveDevices(devices);
  loadDeviceData();
  showToast('Device removed', 'warning', 3000);
}

// === ADD DEVICE MODAL ===
addDeviceBtn.addEventListener('click', () => {
  modalOverlay.classList.remove('hidden');
  modalError.classList.add('hidden');
  modalSn.value = '';
  modalPn.value = '';
  modalDevcode.value = '';
  modalDevaddr.value = '1';
  modalName.value = '';
  modalSn.focus();
});

modalCancel.addEventListener('click', () => modalOverlay.classList.add('hidden'));

modalOverlay.addEventListener('click', e => {
  if (e.target === modalOverlay) modalOverlay.classList.add('hidden');
});

modalSave.addEventListener('click', () => {
  const sn = modalSn.value.trim();
  const pn = modalPn.value.trim();
  const devcode = modalDevcode.value.trim();
  const devaddr = modalDevaddr.value.trim() || '1';
  const name = modalName.value.trim() || sn;

  if (!sn || !pn || !devcode) {
    modalError.textContent = 'SN, PN, and Devcode are required';
    modalError.classList.remove('hidden');
    return;
  }

  const devices = getSavedDevices();
  if (devices.find(d => d.sn === sn)) {
    modalError.textContent = 'Device with this SN already exists';
    modalError.classList.remove('hidden');
    return;
  }

  devices.push({ sn, pn, devcode, devaddr, name });
  saveDevices(devices);
  modalOverlay.classList.add('hidden');
  loadDeviceData();
  showToast('Device added', 'success', 3000);
});

modalSn.addEventListener('keydown', e => { if (e.key === 'Enter') modalPn.focus(); });
modalPn.addEventListener('keydown', e => { if (e.key === 'Enter') modalDevcode.focus(); });
modalDevcode.addEventListener('keydown', e => { if (e.key === 'Enter') modalAddr.focus(); });

// === LOGOUT ===
logoutBtn.addEventListener('click', () => {
  auth = null;
  localStorage.removeItem('myEasun_email');
  localStorage.removeItem('myEasun_password');
  switchScreen(loginScreen);
  loginEmail.value = '';
  loginPassword.value = '';
});

// === INIT ===
(function init() {
  const savedEmail = localStorage.getItem('myEasun_email');
  const savedPassword = localStorage.getItem('myEasun_password');
  if (savedEmail && savedPassword) {
    loginEmail.value = savedEmail;
    loginPassword.value = savedPassword;
    doLogin(savedEmail, savedPassword);
  }
})();
