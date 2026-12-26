const state = {
  token: localStorage.getItem('insuretech_token') || null,
  user: null,
  catalog: [],
  myPolicies: [],
  claims: [],
  payments: [],
  selectedCatalogId: null,
};

const el = (id) => document.getElementById(id);

function showAlert(message, type = 'success') {
  const banner = el('alertBanner');
  banner.textContent = message;
  banner.className = `alert ${type}`;
  banner.classList.remove('hidden');
}

function clearAlert() {
  el('alertBanner').classList.add('hidden');
}

async function apiFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const response = await fetch(url, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

function switchTab(tabId) {
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabId);
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('hidden', panel.id !== tabId);
  });
}

function renderCatalog() {
  const container = el('policyCatalogList');
  const select = el('calcPolicySelect');
  container.innerHTML = '';
  select.innerHTML = '';
  el('catalogCountBadge').textContent = state.catalog.length;

  if (!state.selectedCatalogId && state.catalog.length > 0) {
    state.selectedCatalogId = state.catalog[0].catalog_id;
  }

  state.catalog.forEach((p) => {
    const isSelected = p.catalog_id === state.selectedCatalogId;
    const item = document.createElement('div');
    item.className = `catalog-item ${isSelected ? 'selected' : ''}`;
    item.innerHTML = `
      <div>
        <h3>${p.policy_name} <span class="badge badge-ACTIVE">${p.category}</span></h3>
        <p>${p.description || ''}</p>
        <div class="catalog-meta">
          <span><strong>Base:</strong> $${p.base_premium}/yr</span>
          <span><strong>Coverage:</strong> $${Number(p.coverage_amount).toLocaleString()}</span>
        </div>
      </div>
      <button class="btn ${isSelected ? 'btn-primary' : 'btn-secondary'} btn-sm" data-select-catalog="${p.catalog_id}" type="button">
        ${isSelected ? 'Selected' : 'Select'}
      </button>
    `;
    container.appendChild(item);

    const opt = document.createElement('option');
    opt.value = p.catalog_id;
    opt.textContent = `${p.policy_name} ($${p.base_premium}/yr)`;
    select.appendChild(opt);
  });

  if (state.selectedCatalogId) {
    select.value = String(state.selectedCatalogId);
    const chosen = state.catalog.find((p) => p.catalog_id === state.selectedCatalogId);
    if (chosen) el('calcCoverage').value = chosen.coverage_amount;
  }
}

function renderMyPolicies() {
  const tbody = el('myPoliciesTable').querySelector('tbody');
  const claimSelect = el('claimPolicySelect');
  tbody.innerHTML = '';
  claimSelect.innerHTML = '';
  el('myPoliciesCountBadge').textContent = state.myPolicies.length;

  const activeCount = state.myPolicies.filter((p) => p.policy_status === 'ACTIVE').length;
  const totalCoverage = state.myPolicies
    .filter((p) => p.policy_status === 'ACTIVE')
    .reduce((sum, p) => sum + Number(p.coverage_amount), 0);

  el('myPoliciesStats').innerHTML = `
    <div class="stat-card"><div class="stat-label">Total Policies</div><div class="stat-value">${state.myPolicies.length}</div></div>
    <div class="stat-card"><div class="stat-label">Active Policies</div><div class="stat-value">${activeCount}</div></div>
    <div class="stat-card"><div class="stat-label">Active Coverage</div><div class="stat-value">$${totalCoverage.toLocaleString()}</div></div>
  `;

  if (state.myPolicies.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state">No policies purchased yet.</td></tr>';
    return;
  }

  state.myPolicies.forEach((p) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${p.policy_number}</strong></td>
      <td>${p.policy_name}</td>
      <td>$${Number(p.coverage_amount).toLocaleString()}</td>
      <td>$${p.premium_amount}</td>
      <td><span class="badge badge-${p.policy_status}">${p.policy_status}</span></td>
      <td>${p.start_date} to ${p.end_date}</td>
      <td>
        ${
          p.policy_status === 'ACTIVE'
            ? `<button class="btn btn-ghost btn-sm" data-file-claim-policy="${p.policy_id}" type="button">File Claim</button>`
            : '-'
        }
      </td>
    `;
    tbody.appendChild(tr);

    const opt = document.createElement('option');
    opt.value = p.policy_id;
    opt.textContent = `${p.policy_number} — ${p.policy_name} (${p.policy_status})`;
    claimSelect.appendChild(opt);
  });
}

async function loadClaimDocuments(claimId) {
  const listEl = el('claimDocumentsList');
  if (!claimId) {
    listEl.textContent = 'Select a claim to view uploaded documents.';
    return;
  }
  try {
    const res = await apiFetch(`/api/claims/${claimId}/documents`);
    if (res.documents.length === 0) {
      listEl.textContent = 'No documents uploaded for this claim yet.';
      return;
    }
    listEl.innerHTML = res.documents
      .map(
        (d) =>
          `<div class="doc-item"><span>${d.file_name}</span><span>${(d.file_size / 1024).toFixed(1)} KB</span></div>`
      )
      .join('');
  } catch {
    listEl.textContent = 'Unable to load documents.';
  }
}

function renderClaims() {
  const tbody = el('claimsTable').querySelector('tbody');
  const docSelect = el('docClaimSelect');
  tbody.innerHTML = '';
  docSelect.innerHTML = '';
  el('claimsCountBadge').textContent = state.claims.length;

  const openCount = state.claims.filter((c) => ['SUBMITTED', 'UNDER_REVIEW'].includes(c.claim_status)).length;
  const settledTotal = state.claims
    .filter((c) => ['APPROVED', 'SETTLED'].includes(c.claim_status))
    .reduce((sum, c) => sum + Number(c.claim_amount), 0);

  el('claimsStats').innerHTML = `
    <div class="stat-card"><div class="stat-label">Total Claims</div><div class="stat-value">${state.claims.length}</div></div>
    <div class="stat-card"><div class="stat-label">Pending Review</div><div class="stat-value">${openCount}</div></div>
    <div class="stat-card"><div class="stat-label">Approved / Settled</div><div class="stat-value">$${settledTotal.toLocaleString()}</div></div>
  `;

  if (state.claims.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No claims submitted yet.</td></tr>';
    loadClaimDocuments(null);
    return;
  }

  state.claims.forEach((c) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${c.claim_number}</strong></td>
      <td>${c.policy_number}</td>
      <td>${c.incident_date}</td>
      <td>$${Number(c.claim_amount).toLocaleString()}</td>
      <td><span class="badge badge-${c.claim_status}">${c.claim_status}</span></td>
      <td>${c.admin_notes || '-'}</td>
    `;
    tbody.appendChild(tr);

    const opt = document.createElement('option');
    opt.value = c.claim_id;
    opt.textContent = `${c.claim_number} (${c.claim_status})`;
    docSelect.appendChild(opt);
  });

  loadClaimDocuments(Number(docSelect.value));
}

function renderPayments() {
  const tbody = el('paymentsTable').querySelector('tbody');
  tbody.innerHTML = '';
  el('paymentsCountBadge').textContent = state.payments.length;

  const successCount = state.payments.filter((p) => p.payment_status === 'SUCCESS').length;
  const failedCount = state.payments.filter((p) => p.payment_status === 'FAILED').length;
  const refundedCount = state.payments.filter((p) => p.payment_status === 'REFUNDED').length;

  el('paymentsStats').innerHTML = `
    <div class="stat-card"><div class="stat-label">Transactions</div><div class="stat-value">${state.payments.length}</div></div>
    <div class="stat-card"><div class="stat-label">Succeeded</div><div class="stat-value">${successCount}</div></div>
    <div class="stat-card"><div class="stat-label">Failed</div><div class="stat-value">${failedCount}</div></div>
    <div class="stat-card"><div class="stat-label">Refunded</div><div class="stat-value">${refundedCount}</div></div>
  `;

  if (state.payments.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No payment records found.</td></tr>';
    return;
  }

  state.payments.forEach((pay) => {
    const actions = [];
    if (pay.payment_status === 'FAILED') {
      actions.push(`<button class="btn btn-primary btn-sm" data-retry-payment="${pay.payment_id}">Retry</button>`);
    }
    if (pay.payment_type === 'PREMIUM' && pay.payment_status === 'SUCCESS') {
      actions.push(`<button class="btn btn-danger btn-sm" data-refund-payment="${pay.payment_id}">Refund</button>`);
    }
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${pay.transaction_ref}</strong></td>
      <td>${pay.payment_type}</td>
      <td>${pay.payment_method}</td>
      <td>$${Number(pay.amount).toLocaleString()}</td>
      <td><span class="badge badge-${pay.payment_status}">${pay.payment_status}</span></td>
      <td>${actions.join(' ') || '-'}</td>
    `;
    tbody.appendChild(tr);
  });
}

async function loadAdminData() {
  if (!state.user || state.user.role !== 'ADMIN') return;
  const [overview, catRes, claimsRes, custPolRes] = await Promise.all([
    apiFetch('/api/admin/overview'),
    apiFetch('/api/admin/policies'),
    apiFetch('/api/admin/claims'),
    apiFetch('/api/admin/customer-policies'),
  ]);

  const stats = overview.stats;
  el('adminStatsGrid').innerHTML = `
    <div class="stat-card"><div class="stat-label">Customers</div><div class="stat-value">${stats.totalCustomers}</div></div>
    <div class="stat-card"><div class="stat-label">Catalog Policies</div><div class="stat-value">${stats.totalCatalogPolicies}</div></div>
    <div class="stat-card"><div class="stat-label">Active Policies</div><div class="stat-value">${stats.activeCustomerPolicies}</div></div>
    <div class="stat-card"><div class="stat-label">Pending Claims</div><div class="stat-value">${stats.pendingClaims}</div></div>
    <div class="stat-card"><div class="stat-label">Total Payments</div><div class="stat-value">${stats.totalPayments}</div></div>
  `;

  const catTbody = el('adminCatalogTable').querySelector('tbody');
  catTbody.innerHTML = '';
  catRes.policies.forEach((p) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${p.policy_code}</td>
      <td>${p.policy_name}</td>
      <td>$${p.base_premium}</td>
      <td>${p.is_active ? 'Yes' : 'No'}</td>
      <td><button class="btn btn-secondary btn-sm" data-toggle-policy="${p.catalog_id}" data-active="${p.is_active}">
        ${p.is_active ? 'Disable' : 'Enable'}
      </button></td>
    `;
    catTbody.appendChild(tr);
  });

  const claimTbody = el('adminClaimsTable').querySelector('tbody');
  claimTbody.innerHTML = '';
  claimsRes.claims.forEach((c) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${c.claim_number}</strong></td>
      <td>${c.customer_email}</td>
      <td>$${c.claim_amount}</td>
      <td><span class="badge badge-${c.claim_status}">${c.claim_status}</span></td>
      <td>
        <button class="btn btn-secondary btn-sm" data-review-claim="${c.claim_id}" data-status="APPROVED">Approve</button>
        <button class="btn btn-danger btn-sm" data-review-claim="${c.claim_id}" data-status="REJECTED">Reject</button>
      </td>
    `;
    claimTbody.appendChild(tr);
  });

  const custPolTbody = el('adminCustomerPoliciesTable').querySelector('tbody');
  custPolTbody.innerHTML = '';
  if (custPolRes.policies.length === 0) {
    custPolTbody.innerHTML = '<tr><td colspan="8" class="empty-state">No customer policies yet.</td></tr>';
  } else {
    custPolRes.policies.forEach((p) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${p.policy_number}</strong></td>
        <td>${p.customer_name}<br /><small class="muted">${p.customer_email}</small></td>
        <td>${p.policy_name}</td>
        <td>$${Number(p.coverage_amount).toLocaleString()}</td>
        <td>$${p.premium_amount}</td>
        <td><span class="badge badge-${p.policy_status}">${p.policy_status}</span></td>
        <td>${p.start_date} to ${p.end_date}</td>
        <td>
          <button class="btn btn-secondary btn-sm" data-admin-policy-status="${p.policy_id}" data-status="ACTIVE">Activate</button>
          <button class="btn btn-danger btn-sm" data-admin-policy-status="${p.policy_id}" data-status="CANCELLED">Cancel</button>
        </td>
      `;
      custPolTbody.appendChild(tr);
    });
  }
}

async function refreshPortalData() {
  const [catRes, myPolRes, claimsRes, payRes] = await Promise.all([
    apiFetch('/api/policies'),
    apiFetch('/api/my-policies'),
    apiFetch('/api/claims'),
    apiFetch('/api/payments'),
  ]);
  state.catalog = catRes.policies;
  state.myPolicies = myPolRes.policies;
  state.claims = claimsRes.claims;
  state.payments = payRes.payments;

  renderCatalog();
  renderMyPolicies();
  renderClaims();
  renderPayments();
  await loadAdminData();
}

async function enterPortal(user) {
  state.user = user;
  el('landingSections').classList.add('hidden');
  el('guestControls').classList.add('hidden');
  el('authSection').classList.add('hidden');
  el('appSection').classList.remove('hidden');
  el('userControls').classList.remove('hidden');
  el('userBadge').textContent = `${user.full_name} (${user.role})`;
  el('tabAdmin').classList.toggle('hidden', user.role !== 'ADMIN');
  await refreshPortalData();
}

function exitPortal() {
  state.token = null;
  state.user = null;
  localStorage.removeItem('insuretech_token');
  el('landingSections').classList.remove('hidden');
  el('guestControls').classList.remove('hidden');
  el('authSection').classList.remove('hidden');
  el('appSection').classList.add('hidden');
  el('userControls').classList.add('hidden');
  switchTab('policiesTab');
}

el('fillCustomerDemoBtn').addEventListener('click', () => {
  el('email').value = 'test@example.com';
  el('password').value = 'TestPassword123';
});

el('fillAdminDemoBtn').addEventListener('click', () => {
  el('email').value = 'admin@insuretech.local';
  el('password').value = 'Admin@123';
});

el('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAlert();
  try {
    const res = await apiFetch('/api/login', {
      method: 'POST',
      body: JSON.stringify({
        email: el('email').value.trim(),
        password: el('password').value,
      }),
    });
    state.token = res.token;
    localStorage.setItem('insuretech_token', res.token);
    await enterPortal(res.user);
    showAlert('Login successful', 'success');
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

el('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAlert();
  try {
    await apiFetch('/api/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: el('regFullName').value.trim(),
        email: el('regEmail').value.trim(),
        phone: el('regPhone').value.trim(),
        password: el('regPassword').value,
      }),
    });
    showAlert('Registration successful! You can now log in.', 'success');
    el('registerForm').reset();
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

el('logoutButton').addEventListener('click', async () => {
  try {
    await apiFetch('/api/logout', { method: 'POST' });
  } catch {
    // ignore
  }
  exitPortal();
  showAlert('Logged out successfully', 'success');
});

document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

el('policyCatalogList').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-select-catalog]');
  if (!btn) return;
  state.selectedCatalogId = Number(btn.dataset.selectCatalog);
  renderCatalog();
});

el('calcPolicySelect').addEventListener('change', (e) => {
  state.selectedCatalogId = Number(e.target.value);
  renderCatalog();
});

el('myPoliciesTable').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-file-claim-policy]');
  if (!btn) return;
  el('claimPolicySelect').value = btn.dataset.fileClaimPolicy;
  switchTab('claimsTab');
});

el('docClaimSelect').addEventListener('change', (e) => {
  loadClaimDocuments(Number(e.target.value));
});

el('premiumForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAlert();
  try {
    const res = await apiFetch('/api/premium/calculate', {
      method: 'POST',
      body: JSON.stringify({
        catalogId: Number(el('calcPolicySelect').value),
        age: Number(el('calcAge').value),
        durationMonths: Number(el('calcDuration').value),
        coverageAmount: Number(el('calcCoverage').value),
        riskFactor: el('calcRisk').value,
      }),
    });
    el('calculatedPremiumOutput').textContent = `$${res.calculatedPremium.toFixed(2)}`;
    el('premiumResultBox').classList.remove('hidden');
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

el('purchasePolicyButton').addEventListener('click', async () => {
  clearAlert();
  try {
    const res = await apiFetch('/api/policies/purchase', {
      method: 'POST',
      body: JSON.stringify({
        catalogId: Number(el('calcPolicySelect').value),
        age: Number(el('calcAge').value),
        durationMonths: Number(el('calcDuration').value),
        coverageAmount: Number(el('calcCoverage').value),
        riskFactor: el('calcRisk').value,
        paymentMethod: el('paymentMethodSelect').value,
        simulateFailure: el('simulatePaymentFailureCheckbox').checked,
      }),
    });
    await refreshPortalData();
    showAlert(`Policy ${res.policy.policy_number} purchased!`, 'success');
  } catch (err) {
    await refreshPortalData();
    showAlert(err.message, 'error');
  }
});

el('claimForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAlert();
  try {
    const res = await apiFetch('/api/claims', {
      method: 'POST',
      body: JSON.stringify({
        policyId: Number(el('claimPolicySelect').value),
        incidentDate: el('claimIncidentDate').value,
        claimAmount: Number(el('claimAmount').value),
        description: el('claimDescription').value.trim(),
      }),
    });
    el('claimForm').reset();
    await refreshPortalData();
    showAlert(`Claim ${res.claim.claim_number} submitted!`, 'success');
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

el('documentForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAlert();
  const file = el('docFileInput').files[0];
  if (!file) {
    showAlert('Please choose a file to upload', 'error');
    return;
  }
  const claimId = Number(el('docClaimSelect').value);
  const formData = new FormData();
  formData.append('document', file);
  try {
    await apiFetch(`/api/claims/${claimId}/documents`, {
      method: 'POST',
      body: formData,
    });
    el('docFileInput').value = '';
    await loadClaimDocuments(claimId);
    showAlert('Document uploaded successfully', 'success');
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

el('paymentsTable').addEventListener('click', async (e) => {
  const retryBtn = e.target.closest('[data-retry-payment]');
  const refundBtn = e.target.closest('[data-refund-payment]');
  clearAlert();
  try {
    if (retryBtn) {
      await apiFetch(`/api/payments/${retryBtn.dataset.retryPayment}/retry`, { method: 'POST' });
      await refreshPortalData();
      showAlert('Payment retry succeeded!', 'success');
    } else if (refundBtn) {
      await apiFetch(`/api/payments/${refundBtn.dataset.refundPayment}/refund`, { method: 'POST' });
      await refreshPortalData();
      showAlert('Refund processed successfully!', 'success');
    }
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

el('adminPolicyForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAlert();
  try {
    await apiFetch('/api/admin/policies', {
      method: 'POST',
      body: JSON.stringify({
        policyCode: el('adminNewPolicyCode').value.trim(),
        policyName: el('adminNewPolicyName').value.trim(),
        category: el('adminNewPolicyCategory').value.trim(),
        basePremium: Number(el('adminNewPolicyPremium').value),
        coverageAmount: Number(el('adminNewPolicyCoverage').value),
      }),
    });
    el('adminPolicyForm').reset();
    await refreshPortalData();
    showAlert('Catalog policy created!', 'success');
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

el('adminCatalogTable').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-toggle-policy]');
  if (!btn) return;
  const id = btn.dataset.togglePolicy;
  const isActive = btn.dataset.active === '1';
  try {
    await apiFetch(`/api/admin/policies/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !isActive }),
    });
    await refreshPortalData();
    showAlert('Catalog policy updated!', 'success');
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

el('adminClaimsTable').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-review-claim]');
  if (!btn) return;
  try {
    await apiFetch(`/api/admin/claims/${btn.dataset.reviewClaim}/review`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: btn.dataset.status,
        adminNotes: `Reviewed via Admin Dashboard (${btn.dataset.status})`,
      }),
    });
    await refreshPortalData();
    showAlert(`Claim updated to ${btn.dataset.status}`, 'success');
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

el('adminCustomerPoliciesTable').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-admin-policy-status]');
  if (!btn) return;
  try {
    await apiFetch(`/api/admin/customer-policies/${btn.dataset.adminPolicyStatus}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: btn.dataset.status }),
    });
    await refreshPortalData();
    showAlert(`Customer policy updated to ${btn.dataset.status}`, 'success');
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

(async function bootstrap() {
  if (state.token) {
    try {
      const me = await apiFetch('/api/me');
      await enterPortal(me.user);
    } catch {
      exitPortal();
    }
  }
})();
