const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

process.env.INSURETECH_DB_PATH = path.join(__dirname, '..', 'data', 'insuretech-test.db');

const { createAppServer } = require('../src/server');
const { DB_PATH } = require('../src/db');

async function run() {
  if (fs.existsSync(DB_PATH)) {
    fs.unlinkSync(DB_PATH);
  }

  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const req = async (method, urlPath, body, token) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  };

  try {
    // 0. Health & Upgraded UI assets
    const health = await req('GET', '/health');
    assert.strictEqual(health.status, 200);
    const html = await (await fetch(`${baseUrl}/`)).text();
    for (const id of [
      'loginButton',
      'registerButton',
      'fillCustomerDemoBtn',
      'fillAdminDemoBtn',
      'catalogCountBadge',
      'myPoliciesStats',
      'claimsStats',
      'paymentsStats',
      'adminStatsGrid',
    ]) {
      assert.ok(html.includes(`id="${id}"`), `Missing UI element #${id}`);
    }

    // 1. Module 1: User Management (Register, Duplicate 409, Bad Login 401, Login 200, Logout + Revoke)
    const regOk = await req('POST', '/api/register', {
      fullName: 'QA Tester',
      email: 'qa.user@example.com',
      password: 'Password123',
      phone: '9876543211',
    });
    assert.strictEqual(regOk.status, 201);

    const regDup = await req('POST', '/api/register', {
      fullName: 'QA Tester',
      email: 'qa.user@example.com',
      password: 'Password123',
    });
    assert.strictEqual(regDup.status, 409);

    const badLogin = await req('POST', '/api/login', {
      email: 'test@example.com',
      password: 'WrongPassword',
    });
    assert.strictEqual(badLogin.status, 401);

    const custLogin = await req('POST', '/api/login', {
      email: 'test@example.com',
      password: 'TestPassword123',
    });
    assert.strictEqual(custLogin.status, 200);
    const custToken = custLogin.data.token;
    assert.ok(custToken);

    // 2. Module 2 & 3: Policy Management & Premium Calculation
    const policies = await req('GET', '/api/policies');
    assert.strictEqual(policies.status, 200);
    assert.ok(policies.data.policies.length >= 4);

    const policyDetail = await req('GET', '/api/policies/1');
    assert.strictEqual(policyDetail.status, 200);

    const calc = await req('POST', '/api/premium/calculate', {
      catalogId: 1,
      age: 35,
      durationMonths: 12,
      coverageAmount: 50000,
      riskFactor: 'MEDIUM',
    });
    assert.strictEqual(calc.status, 200);
    assert.ok(calc.data.calculatedPremium > 0);

    // 3. Module 6: Purchase + Simulated Payment Failure + Retry + Refund
    const failPurchase = await req(
      'POST',
      '/api/policies/purchase',
      { catalogId: 1, simulateFailure: true },
      custToken
    );
    assert.strictEqual(failPurchase.status, 402);
    const failedPayId = failPurchase.data.payment.payment_id;

    const retry = await req('POST', `/api/payments/${failedPayId}/retry`, {}, custToken);
    assert.strictEqual(retry.status, 200);
    assert.strictEqual(retry.data.payment.payment_status, 'SUCCESS');

    const refund = await req('POST', `/api/payments/${failedPayId}/refund`, {}, custToken);
    assert.strictEqual(refund.status, 200);
    assert.strictEqual(refund.data.payment.payment_status, 'REFUNDED');

    // 4. Module 4 & 5: Claims Management & Document Management
    const myPols = await req('GET', '/api/my-policies', undefined, custToken);
    const activePol = myPols.data.policies.find((p) => p.policy_status === 'ACTIVE');
    const expiredPol = myPols.data.policies.find((p) => p.policy_status === 'EXPIRED');
    assert.ok(activePol && expiredPol);

    const expClaim = await req(
      'POST',
      '/api/claims',
      {
        policyId: expiredPol.policy_id,
        incidentDate: '2026-04-01',
        claimAmount: 500,
        description: 'Should fail on expired policy',
      },
      custToken
    );
    assert.strictEqual(expClaim.status, 400);

    const okClaim = await req(
      'POST',
      '/api/claims',
      {
        policyId: activePol.policy_id,
        incidentDate: '2026-04-02',
        claimAmount: 750,
        description: 'Valid medical claim',
      },
      custToken
    );
    assert.strictEqual(okClaim.status, 201);
    const claimId = okClaim.data.claim.claim_id;

    const dupClaim = await req(
      'POST',
      '/api/claims',
      {
        policyId: activePol.policy_id,
        incidentDate: '2026-04-02',
        claimAmount: 750,
        description: 'Duplicate medical claim',
      },
      custToken
    );
    assert.strictEqual(dupClaim.status, 409);

    const docUpload = await req(
      'POST',
      `/api/claims/${claimId}/documents`,
      {
        fileName: 'invoice.pdf',
        fileType: 'application/pdf',
        contentBase64: Buffer.from('PDF-MOCK-CONTENT').toString('base64'),
      },
      custToken
    );
    assert.strictEqual(docUpload.status, 201);

    const docList = await req('GET', `/api/claims/${claimId}/documents`, undefined, custToken);
    assert.strictEqual(docList.status, 200);
    assert.strictEqual(docList.data.documents.length, 1);

    // 5. Module 7: Admin Dashboard (RBAC 403, Overview, Create/Toggle Policy, Approve Claim)
    const forbiddenAdmin = await req('GET', '/api/admin/claims', undefined, custToken);
    assert.strictEqual(forbiddenAdmin.status, 403);

    const adminLogin = await req('POST', '/api/login', {
      email: 'admin@insuretech.local',
      password: 'Admin@123',
    });
    assert.strictEqual(adminLogin.status, 200);
    const adminToken = adminLogin.data.token;

    const custPolsForAdmin = await req('GET', '/api/admin/customer-policies', undefined, adminToken);
    assert.strictEqual(custPolsForAdmin.status, 200);
    assert.ok(
      custPolsForAdmin.data.policies.some((p) => p.policy_id === failPurchase.data.policy.policy_id),
      'Admin should see customer applied/purchased policy'
    );

    const reactivatePol = await req(
      'PATCH',
      `/api/admin/customer-policies/${failPurchase.data.policy.policy_id}/status`,
      { status: 'ACTIVE' },
      adminToken
    );
    assert.strictEqual(reactivatePol.status, 200);
    assert.strictEqual(reactivatePol.data.policy.policy_status, 'ACTIVE');

    const overview = await req('GET', '/api/admin/overview', undefined, adminToken);
    assert.strictEqual(overview.status, 200);
    assert.ok(overview.data.stats.totalCatalogPolicies >= 4);

    const newPol = await req(
      'POST',
      '/api/admin/policies',
      {
        policyCode: 'POL-TRVL-01',
        policyName: 'Global Travel Guard',
        category: 'Travel',
        basePremium: 150,
        coverageAmount: 30000,
      },
      adminToken
    );
    assert.strictEqual(newPol.status, 201);

    const togglePol = await req(
      'PATCH',
      `/api/admin/policies/${newPol.data.policy.catalog_id}`,
      { isActive: false },
      adminToken
    );
    assert.strictEqual(togglePol.status, 200);
    assert.strictEqual(togglePol.data.policy.is_active, 0);

    const approve = await req(
      'PATCH',
      `/api/admin/claims/${claimId}/review`,
      { status: 'APPROVED', adminNotes: 'Approved in verification test' },
      adminToken
    );
    assert.strictEqual(approve.status, 200);
    assert.strictEqual(approve.data.claim.claim_status, 'SETTLED');
    assert.strictEqual(approve.data.settlementPayment.payment_type, 'CLAIM_SETTLEMENT');

    // 6. Logout & verify token revocation
    const logout = await req('POST', '/api/logout', {}, custToken);
    assert.strictEqual(logout.status, 200);
    const afterLogout = await req('GET', '/api/me', undefined, custToken);
    assert.strictEqual(afterLogout.status, 401);

    console.log('ALL_7_MODULES_VERIFIED');
  } finally {
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
