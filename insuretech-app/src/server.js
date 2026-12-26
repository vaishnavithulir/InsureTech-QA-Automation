const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { URL } = require('node:url');
const { initDb, UPLOADS_DIR } = require('./db');
const { hashPassword, verifyPassword, signToken, verifyToken } = require('./auth');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const ALLOWED_DOC_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.txt', '.docx']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  });
  res.end(body);
}

function readRawBody(req, limitBytes = 6 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJsonBody(req) {
  const raw = await readRawBody(req, 1024 * 1024);
  const text = raw.toString('utf8').trim();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw Object.assign(new Error('Invalid JSON request body'), { statusCode: 400 });
  }
}

function parseMultipartSingleFile(buffer, contentType) {
  const match = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  if (!match) return null;
  const boundary = match[1] || match[2];
  const boundaryBuf = Buffer.from(`--${boundary}`);
  const firstIdx = buffer.indexOf(boundaryBuf);
  if (firstIdx === -1) return null;

  let offset = firstIdx + boundaryBuf.length;
  while (offset < buffer.length) {
    if (buffer.slice(offset, offset + 2).toString() === '--') break;
    if (buffer.slice(offset, offset + 2).toString() === '\r\n') offset += 2;

    const headerEnd = buffer.indexOf(Buffer.from('\r\n\r\n'), offset);
    if (headerEnd === -1) break;

    const headerStr = buffer.slice(offset, headerEnd).toString('utf8');
    const dataStart = headerEnd + 4;
    const nextBoundary = buffer.indexOf(boundaryBuf, dataStart);
    if (nextBoundary === -1) break;

    const fileData = buffer.slice(dataStart, nextBoundary - 2);
    const filenameMatch = headerStr.match(/filename="([^"]+)"/i);
    if (filenameMatch) {
      const typeMatch = headerStr.match(/Content-Type:\s*([^\r\n]+)/i);
      return {
        fileName: path.basename(filenameMatch[1]),
        fileType: typeMatch ? typeMatch[1].trim() : 'application/octet-stream',
        data: fileData,
      };
    }
    offset = nextBoundary + boundaryBuf.length;
  }
  return null;
}

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function authenticate(req, db) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const revoked = db.prepare('SELECT 1 FROM revoked_tokens WHERE token = ?').get(token);
  if (revoked) return null;
  const decoded = verifyToken(token);
  if (!decoded) return null;
  const user = db
    .prepare('SELECT customer_id, full_name, email, phone, role, created_at FROM customers WHERE customer_id = ?')
    .get(decoded.customerId);
  if (!user) return null;
  return { user, token };
}

function requireAuth(req, res, db) {
  const auth = authenticate(req, db);
  if (!auth) {
    sendJson(res, 401, { error: 'Unauthorized: valid Bearer token required' });
    return null;
  }
  return auth;
}

function requireAdmin(req, res, db) {
  const auth = requireAuth(req, res, db);
  if (!auth) return null;
  if (auth.user.role !== 'ADMIN') {
    sendJson(res, 403, { error: 'Forbidden: admin access required' });
    return null;
  }
  return auth;
}

function calculatePremiumDetails(catalog, input) {
  const age = Number(input.age ?? 30);
  const durationMonths = Number(input.durationMonths ?? input.duration_months ?? catalog.duration_months ?? 12);
  const riskFactor = String(input.riskFactor ?? input.risk_factor ?? 'LOW').toUpperCase();
  const coverageAmount = Number(input.coverageAmount ?? input.coverage_amount ?? catalog.coverage_amount);

  if (!Number.isFinite(age) || age < 18 || age > 100) {
    throw Object.assign(new Error('Age must be between 18 and 100'), { statusCode: 400 });
  }
  if (!Number.isFinite(durationMonths) || durationMonths < 6 || durationMonths > 60) {
    throw Object.assign(new Error('Duration must be between 6 and 60 months'), { statusCode: 400 });
  }
  if (!Number.isFinite(coverageAmount) || coverageAmount <= 0) {
    throw Object.assign(new Error('Coverage amount must be greater than 0'), { statusCode: 400 });
  }
  if (!['LOW', 'MEDIUM', 'HIGH'].includes(riskFactor)) {
    throw Object.assign(new Error('riskFactor must be LOW, MEDIUM, or HIGH'), { statusCode: 400 });
  }

  const coverageRatio = coverageAmount / catalog.coverage_amount;
  const ageFactor = age < 30 ? 0.95 : age <= 45 ? 1.0 : age <= 60 ? 1.25 : 1.5;
  const riskMultiplier = riskFactor === 'LOW' ? 1.0 : riskFactor === 'MEDIUM' ? 1.2 : 1.45;
  const durationFactor = durationMonths / 12;

  const calculatedPremium = Number(
    (catalog.base_premium * coverageRatio * ageFactor * riskMultiplier * durationFactor).toFixed(2)
  );

  return {
    catalogId: catalog.catalog_id,
    policyName: catalog.policy_name,
    basePremium: catalog.base_premium,
    coverageAmount,
    durationMonths,
    age,
    riskFactor,
    calculatedPremium,
  };
}

function serveStaticFile(reqPath, res) {
  const safePath = reqPath === '/' ? '/index.html' : reqPath;
  const resolved = path.resolve(PUBLIC_DIR, `.${safePath}`);
  if (!resolved.startsWith(path.resolve(PUBLIC_DIR))) {
    sendJson(res, 403, { error: 'Forbidden' });
    return true;
  }
  if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    return false;
  }
  const ext = path.extname(resolved).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const content = fs.readFileSync(resolved);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': content.length,
  });
  res.end(content);
  return true;
}

function createAppServer() {
  const db = initDb();

  return http.createServer(async (req, res) => {
    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
        });
        res.end();
        return;
      }

      const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      let pathname = urlObj.pathname;

      // Normalize optional non-/api aliases mentioned in handbook illustrations
      const aliasMap = new Set(['/register', '/login', '/logout', '/policies', '/claims', '/payments', '/premium/calculate']);
      if (
        aliasMap.has(pathname) ||
        pathname.startsWith('/policies/') ||
        pathname.startsWith('/claims/') ||
        pathname.startsWith('/payments/')
      ) {
        pathname = `/api${pathname}`;
      }

      if (req.method === 'GET' && pathname === '/health') {
        sendJson(res, 200, { status: 'UP', service: 'InsureTech Demo Application' });
        return;
      }

      if (!pathname.startsWith('/api/')) {
        if (req.method === 'GET' && serveStaticFile(pathname, res)) {
          return;
        }
        sendJson(res, 404, { error: 'Not Found' });
        return;
      }

      // 1. USER MANAGEMENT
      if (req.method === 'POST' && pathname === '/api/register') {
        const body = await readJsonBody(req);
        const fullName = String(body.fullName || body.full_name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const phone = String(body.phone || '').trim();

        if (!fullName || !email || !password) {
          sendJson(res, 400, { error: 'fullName, email, and password are required' });
          return;
        }
        if (!isValidEmail(email)) {
          sendJson(res, 400, { error: 'Invalid email address format' });
          return;
        }
        if (password.length < 6) {
          sendJson(res, 400, { error: 'Password must be at least 6 characters' });
          return;
        }

        const existing = db.prepare('SELECT customer_id FROM customers WHERE email = ?').get(email);
        if (existing) {
          sendJson(res, 409, { error: 'Email is already registered' });
          return;
        }

        const result = db
          .prepare('INSERT INTO customers (full_name, email, password_hash, phone, role) VALUES (?, ?, ?, ?, ?)')
          .run(fullName, email, hashPassword(password), phone || null, 'CUSTOMER');

        const user = db
          .prepare('SELECT customer_id, full_name, email, phone, role, created_at FROM customers WHERE customer_id = ?')
          .get(result.lastInsertRowid);

        sendJson(res, 201, {
          message: 'Customer registered successfully',
          customer: user,
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/login') {
        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');

        if (!email || !password) {
          sendJson(res, 400, { error: 'Email and password are required' });
          return;
        }

        const customer = db.prepare('SELECT * FROM customers WHERE email = ?').get(email);
        if (!customer || !verifyPassword(password, customer.password_hash)) {
          sendJson(res, 401, { error: 'Invalid email or password' });
          return;
        }

        const token = signToken({ customerId: customer.customer_id, email: customer.email, role: customer.role });
        sendJson(res, 200, {
          message: 'Login successful',
          token,
          user: {
            customer_id: customer.customer_id,
            full_name: customer.full_name,
            email: customer.email,
            phone: customer.phone,
            role: customer.role,
          },
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/logout') {
        const auth = requireAuth(req, res, db);
        if (!auth) return;
        db.prepare('INSERT OR IGNORE INTO revoked_tokens (token) VALUES (?)').run(auth.token);
        sendJson(res, 200, { message: 'Logged out successfully' });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/me') {
        const auth = requireAuth(req, res, db);
        if (!auth) return;
        sendJson(res, 200, { user: auth.user });
        return;
      }

      // 2. POLICY MANAGEMENT & 3. PREMIUM CALCULATION
      if (req.method === 'GET' && pathname === '/api/policies') {
        const policies = db
          .prepare('SELECT * FROM policy_catalog WHERE is_active = 1 ORDER BY catalog_id ASC')
          .all();
        sendJson(res, 200, { policies });
        return;
      }

      if (req.method === 'GET' && /^\/api\/policies\/\d+$/.test(pathname)) {
        const id = Number(pathname.split('/').pop());
        const policy = db.prepare('SELECT * FROM policy_catalog WHERE catalog_id = ?').get(id);
        if (!policy) {
          sendJson(res, 404, { error: 'Policy not found' });
          return;
        }
        sendJson(res, 200, { policy });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/premium/calculate') {
        const body = await readJsonBody(req);
        const catalogId = Number(body.catalogId ?? body.policyId ?? body.catalog_id);
        if (!Number.isInteger(catalogId) || catalogId <= 0) {
          sendJson(res, 400, { error: 'Valid catalogId is required' });
          return;
        }
        const catalog = db
          .prepare('SELECT * FROM policy_catalog WHERE catalog_id = ? AND is_active = 1')
          .get(catalogId);
        if (!catalog) {
          sendJson(res, 404, { error: 'Selected policy not found or inactive' });
          return;
        }

        const calculation = calculatePremiumDetails(catalog, body);
        sendJson(res, 200, calculation);
        return;
      }

      if (req.method === 'GET' && pathname === '/api/my-policies') {
        const auth = requireAuth(req, res, db);
        if (!auth) return;
        const policies = db
          .prepare('SELECT * FROM policies WHERE customer_id = ? ORDER BY policy_id DESC')
          .all(auth.user.customer_id);
        sendJson(res, 200, { policies });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/policies/purchase') {
        const auth = requireAuth(req, res, db);
        if (!auth) return;
        const body = await readJsonBody(req);
        const catalogId = Number(body.catalogId ?? body.policyId ?? body.catalog_id);
        const paymentMethod = String(body.paymentMethod || body.payment_method || 'CARD').toUpperCase();
        const simulateFailure = Boolean(body.simulateFailure);

        if (!Number.isInteger(catalogId) || catalogId <= 0) {
          sendJson(res, 400, { error: 'Valid catalogId is required' });
          return;
        }
        const catalog = db
          .prepare('SELECT * FROM policy_catalog WHERE catalog_id = ? AND is_active = 1')
          .get(catalogId);
        if (!catalog) {
          sendJson(res, 404, { error: 'Selected policy not found or inactive' });
          return;
        }

        const calc = calculatePremiumDetails(catalog, body);
        const startDate = new Date();
        const endDate = new Date(startDate);
        endDate.setMonth(endDate.getMonth() + calc.durationMonths);
        const policyNumber = `INS-${startDate.getFullYear()}-${crypto.randomInt(1000, 9999)}-${Date.now().toString().slice(-3)}`;

        const policyStatus = simulateFailure ? 'CANCELLED' : 'ACTIVE';
        const paymentStatus = simulateFailure ? 'FAILED' : 'SUCCESS';
        const txnRef = `TXN-PREM-${Date.now()}-${crypto.randomInt(100, 999)}`;

        const polRes = db
          .prepare(
            `INSERT INTO policies (customer_id, catalog_id, policy_number, policy_name, coverage_amount, premium_amount, policy_status, start_date, end_date)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            auth.user.customer_id,
            catalog.catalog_id,
            policyNumber,
            catalog.policy_name,
            calc.coverageAmount,
            calc.calculatedPremium,
            policyStatus,
            startDate.toISOString().slice(0, 10),
            endDate.toISOString().slice(0, 10)
          );

        const payRes = db
          .prepare(
            `INSERT INTO payments (customer_id, policy_id, claim_id, payment_type, amount, payment_method, payment_status, transaction_ref)
             VALUES (?, ?, NULL, 'PREMIUM', ?, ?, ?, ?)`
          )
          .run(
            auth.user.customer_id,
            polRes.lastInsertRowid,
            calc.calculatedPremium,
            paymentMethod,
            paymentStatus,
            txnRef
          );

        const policy = db.prepare('SELECT * FROM policies WHERE policy_id = ?').get(polRes.lastInsertRowid);
        const payment = db.prepare('SELECT * FROM payments WHERE payment_id = ?').get(payRes.lastInsertRowid);

        if (simulateFailure) {
          sendJson(res, 402, {
            error: 'Payment failed during policy purchase. You can retry the payment.',
            policy,
            payment,
          });
          return;
        }

        sendJson(res, 201, {
          message: 'Policy purchased successfully',
          policy,
          payment,
        });
        return;
      }

      // 4. CLAIMS MANAGEMENT
      if (req.method === 'GET' && pathname === '/api/claims') {
        const auth = requireAuth(req, res, db);
        if (!auth) return;
        const claims = db
          .prepare(
            `SELECT c.*, p.policy_number, p.policy_name, p.policy_status
             FROM claims c
             JOIN policies p ON c.policy_id = p.policy_id
             WHERE c.customer_id = ?
             ORDER BY c.claim_id DESC`
          )
          .all(auth.user.customer_id);
        sendJson(res, 200, { claims });
        return;
      }

      if (req.method === 'GET' && /^\/api\/claims\/\d+$/.test(pathname)) {
        const auth = requireAuth(req, res, db);
        if (!auth) return;
        const claimId = Number(pathname.split('/').pop());
        const claim = db
          .prepare(
            `SELECT c.*, p.policy_number, p.policy_name, p.policy_status
             FROM claims c
             JOIN policies p ON c.policy_id = p.policy_id
             WHERE c.claim_id = ?`
          )
          .get(claimId);
        if (!claim) {
          sendJson(res, 404, { error: 'Claim not found' });
          return;
        }
        if (auth.user.role !== 'ADMIN' && claim.customer_id !== auth.user.customer_id) {
          sendJson(res, 403, { error: 'Forbidden: cannot access another customer claim' });
          return;
        }
        const documents = db
          .prepare('SELECT document_id, claim_id, file_name, file_type, file_size, uploaded_at FROM claim_documents WHERE claim_id = ?')
          .all(claimId);
        sendJson(res, 200, { claim, documents });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/claims') {
        const auth = requireAuth(req, res, db);
        if (!auth) return;
        const body = await readJsonBody(req);
        const policyId = Number(body.policyId ?? body.policy_id);
        const incidentDate = String(body.incidentDate ?? body.incident_date ?? '').trim();
        const claimAmount = Number(body.claimAmount ?? body.claim_amount);
        const description = String(body.description || '').trim();

        if (!Number.isInteger(policyId) || policyId <= 0 || !incidentDate || !description) {
          sendJson(res, 400, { error: 'policyId, incidentDate, claimAmount, and description are required' });
          return;
        }
        if (!Number.isFinite(claimAmount) || claimAmount <= 0) {
          sendJson(res, 400, { error: 'claimAmount must be greater than 0' });
          return;
        }

        const policy = db.prepare('SELECT * FROM policies WHERE policy_id = ?').get(policyId);
        if (!policy) {
          sendJson(res, 404, { error: 'Policy not found' });
          return;
        }
        if (policy.customer_id !== auth.user.customer_id) {
          sendJson(res, 403, { error: 'Forbidden: policy belongs to another customer' });
          return;
        }
        if (policy.policy_status !== 'ACTIVE') {
          sendJson(res, 400, {
            error: `Cannot submit claim for an ${policy.policy_status} policy`,
          });
          return;
        }
        if (claimAmount > policy.coverage_amount) {
          sendJson(res, 400, {
            error: `Claim amount exceeds policy coverage limit (${policy.coverage_amount})`,
          });
          return;
        }

        const duplicate = db
          .prepare(
            `SELECT claim_id FROM claims
             WHERE policy_id = ? AND incident_date = ? AND claim_amount = ? AND claim_status != 'REJECTED'`
          )
          .get(policyId, incidentDate, claimAmount);
        if (duplicate) {
          sendJson(res, 409, {
            error: 'Duplicate claim submission detected for the same policy, incident date, and amount',
          });
          return;
        }

        const claimNumber = `CLM-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}-${Date.now().toString().slice(-3)}`;
        const result = db
          .prepare(
            `INSERT INTO claims (policy_id, customer_id, claim_number, incident_date, claim_amount, description, claim_status)
             VALUES (?, ?, ?, ?, ?, ?, 'SUBMITTED')`
          )
          .run(policyId, auth.user.customer_id, claimNumber, incidentDate, claimAmount, description);

        const claim = db.prepare('SELECT * FROM claims WHERE claim_id = ?').get(result.lastInsertRowid);
        sendJson(res, 201, {
          message: 'Claim submitted successfully',
          claim,
        });
        return;
      }

      // 5. DOCUMENT MANAGEMENT
      if (req.method === 'GET' && /^\/api\/claims\/\d+\/documents$/.test(pathname)) {
        const auth = requireAuth(req, res, db);
        if (!auth) return;
        const claimId = Number(pathname.split('/')[3]);
        const claim = db.prepare('SELECT * FROM claims WHERE claim_id = ?').get(claimId);
        if (!claim) {
          sendJson(res, 404, { error: 'Claim not found' });
          return;
        }
        if (auth.user.role !== 'ADMIN' && claim.customer_id !== auth.user.customer_id) {
          sendJson(res, 403, { error: 'Forbidden' });
          return;
        }
        const documents = db
          .prepare('SELECT document_id, claim_id, file_name, file_type, file_size, uploaded_at FROM claim_documents WHERE claim_id = ?')
          .all(claimId);
        sendJson(res, 200, { documents });
        return;
      }

      if (req.method === 'POST' && /^\/api\/claims\/\d+\/documents$/.test(pathname)) {
        const auth = requireAuth(req, res, db);
        if (!auth) return;
        const claimId = Number(pathname.split('/')[3]);
        const claim = db.prepare('SELECT * FROM claims WHERE claim_id = ?').get(claimId);
        if (!claim) {
          sendJson(res, 404, { error: 'Claim not found' });
          return;
        }
        if (auth.user.role !== 'ADMIN' && claim.customer_id !== auth.user.customer_id) {
          sendJson(res, 403, { error: 'Forbidden' });
          return;
        }

        const contentType = req.headers['content-type'] || '';
        let filePayload = null;

        if (contentType.includes('multipart/form-data')) {
          const raw = await readRawBody(req, MAX_UPLOAD_BYTES + 64 * 1024);
          filePayload = parseMultipartSingleFile(raw, contentType);
        } else {
          const body = await readJsonBody(req);
          if (body.fileName && body.contentBase64) {
            filePayload = {
              fileName: path.basename(String(body.fileName)),
              fileType: String(body.fileType || 'application/octet-stream'),
              data: Buffer.from(String(body.contentBase64), 'base64'),
            };
          }
        }

        if (!filePayload || !filePayload.fileName || !filePayload.data || filePayload.data.length === 0) {
          sendJson(res, 400, { error: 'A non-empty document file is required' });
          return;
        }
        if (filePayload.data.length > MAX_UPLOAD_BYTES) {
          sendJson(res, 400, { error: 'File size exceeds 5MB limit' });
          return;
        }

        const ext = path.extname(filePayload.fileName).toLowerCase();
        if (!ALLOWED_DOC_EXTENSIONS.has(ext)) {
          sendJson(res, 400, {
            error: `Unsupported file type (${ext || 'none'}). Allowed: ${Array.from(ALLOWED_DOC_EXTENSIONS).join(', ')}`,
          });
          return;
        }

        const storedName = `claim_${claimId}_${Date.now()}_${filePayload.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const storedPath = path.join(UPLOADS_DIR, storedName);
        fs.writeFileSync(storedPath, filePayload.data);

        const docRes = db
          .prepare(
            `INSERT INTO claim_documents (claim_id, file_name, file_type, file_size, file_path)
             VALUES (?, ?, ?, ?, ?)`
          )
          .run(claimId, filePayload.fileName, filePayload.fileType, filePayload.data.length, storedPath);

        const document = db
          .prepare('SELECT document_id, claim_id, file_name, file_type, file_size, uploaded_at FROM claim_documents WHERE document_id = ?')
          .get(docRes.lastInsertRowid);

        sendJson(res, 201, {
          message: 'Document uploaded successfully',
          document,
        });
        return;
      }

      // 6. PAYMENT MANAGEMENT
      if (req.method === 'GET' && pathname === '/api/payments') {
        const auth = requireAuth(req, res, db);
        if (!auth) return;
        const payments = db
          .prepare('SELECT * FROM payments WHERE customer_id = ? ORDER BY payment_id DESC')
          .all(auth.user.customer_id);
        sendJson(res, 200, { payments });
        return;
      }

      if (req.method === 'GET' && /^\/api\/payments\/\d+$/.test(pathname)) {
        const auth = requireAuth(req, res, db);
        if (!auth) return;
        const paymentId = Number(pathname.split('/').pop());
        const payment = db.prepare('SELECT * FROM payments WHERE payment_id = ?').get(paymentId);
        if (!payment) {
          sendJson(res, 404, { error: 'Payment not found' });
          return;
        }
        if (auth.user.role !== 'ADMIN' && payment.customer_id !== auth.user.customer_id) {
          sendJson(res, 403, { error: 'Forbidden' });
          return;
        }
        sendJson(res, 200, { payment });
        return;
      }

      if (req.method === 'POST' && /^\/api\/payments\/\d+\/retry$/.test(pathname)) {
        const auth = requireAuth(req, res, db);
        if (!auth) return;
        const paymentId = Number(pathname.split('/')[3]);
        const payment = db.prepare('SELECT * FROM payments WHERE payment_id = ?').get(paymentId);
        if (!payment) {
          sendJson(res, 404, { error: 'Payment not found' });
          return;
        }
        if (payment.customer_id !== auth.user.customer_id && auth.user.role !== 'ADMIN') {
          sendJson(res, 403, { error: 'Forbidden' });
          return;
        }
        if (payment.payment_status !== 'FAILED') {
          sendJson(res, 400, { error: `Only FAILED payments can be retried (current status: ${payment.payment_status})` });
          return;
        }

        db.prepare("UPDATE payments SET payment_status = 'SUCCESS' WHERE payment_id = ?").run(paymentId);
        if (payment.policy_id) {
          db.prepare("UPDATE policies SET policy_status = 'ACTIVE' WHERE policy_id = ? AND policy_status = 'CANCELLED'").run(
            payment.policy_id
          );
        }
        const updated = db.prepare('SELECT * FROM payments WHERE payment_id = ?').get(paymentId);
        sendJson(res, 200, { message: 'Payment retry succeeded', payment: updated });
        return;
      }

      if (req.method === 'POST' && /^\/api\/payments\/\d+\/refund$/.test(pathname)) {
        const auth = requireAuth(req, res, db);
        if (!auth) return;
        const paymentId = Number(pathname.split('/')[3]);
        const payment = db.prepare('SELECT * FROM payments WHERE payment_id = ?').get(paymentId);
        if (!payment) {
          sendJson(res, 404, { error: 'Payment not found' });
          return;
        }
        if (payment.customer_id !== auth.user.customer_id && auth.user.role !== 'ADMIN') {
          sendJson(res, 403, { error: 'Forbidden' });
          return;
        }
        if (payment.payment_type !== 'PREMIUM' || payment.payment_status !== 'SUCCESS') {
          sendJson(res, 400, { error: 'Only SUCCESS premium payments can be refunded' });
          return;
        }

        db.prepare("UPDATE payments SET payment_status = 'REFUNDED' WHERE payment_id = ?").run(paymentId);
        const refundTxn = `TXN-REF-${Date.now()}-${crypto.randomInt(100, 999)}`;
        const refundRes = db
          .prepare(
            `INSERT INTO payments (customer_id, policy_id, claim_id, payment_type, amount, payment_method, payment_status, transaction_ref)
             VALUES (?, ?, NULL, 'REFUND', ?, ?, 'SUCCESS', ?)`
          )
          .run(payment.customer_id, payment.policy_id, payment.amount, payment.payment_method, refundTxn);

        if (payment.policy_id) {
          db.prepare("UPDATE policies SET policy_status = 'CANCELLED' WHERE policy_id = ?").run(payment.policy_id);
        }

        const updatedOriginal = db.prepare('SELECT * FROM payments WHERE payment_id = ?').get(paymentId);
        const refundRecord = db.prepare('SELECT * FROM payments WHERE payment_id = ?').get(refundRes.lastInsertRowid);
        sendJson(res, 200, {
          message: 'Refund processed successfully',
          payment: updatedOriginal,
          refund: refundRecord,
        });
        return;
      }

      // 7. ADMIN DASHBOARD
      if (req.method === 'GET' && pathname === '/api/admin/overview') {
        const auth = requireAdmin(req, res, db);
        if (!auth) return;
        const stats = {
          totalCustomers: db.prepare("SELECT COUNT(*) AS cnt FROM customers WHERE role = 'CUSTOMER'").get().cnt,
          totalCatalogPolicies: db.prepare('SELECT COUNT(*) AS cnt FROM policy_catalog').get().cnt,
          activeCustomerPolicies: db.prepare("SELECT COUNT(*) AS cnt FROM policies WHERE policy_status = 'ACTIVE'").get().cnt,
          pendingClaims: db.prepare("SELECT COUNT(*) AS cnt FROM claims WHERE claim_status IN ('SUBMITTED', 'UNDER_REVIEW')").get().cnt,
          totalPayments: db.prepare('SELECT COUNT(*) AS cnt FROM payments').get().cnt,
        };
        sendJson(res, 200, { stats });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/admin/policies') {
        const auth = requireAdmin(req, res, db);
        if (!auth) return;
        const policies = db.prepare('SELECT * FROM policy_catalog ORDER BY catalog_id ASC').all();
        sendJson(res, 200, { policies });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/admin/policies') {
        const auth = requireAdmin(req, res, db);
        if (!auth) return;
        const body = await readJsonBody(req);
        const policyCode = String(body.policyCode || body.policy_code || '').trim().toUpperCase();
        const policyName = String(body.policyName || body.policy_name || '').trim();
        const category = String(body.category || '').trim();
        const basePremium = Number(body.basePremium ?? body.base_premium);
        const coverageAmount = Number(body.coverageAmount ?? body.coverage_amount);
        const durationMonths = Number(body.durationMonths ?? body.duration_months ?? 12);
        const description = String(body.description || '').trim();

        if (!policyCode || !policyName || !category || !Number.isFinite(basePremium) || !Number.isFinite(coverageAmount)) {
          sendJson(res, 400, { error: 'policyCode, policyName, category, basePremium, and coverageAmount are required' });
          return;
        }
        const exists = db.prepare('SELECT catalog_id FROM policy_catalog WHERE policy_code = ?').get(policyCode);
        if (exists) {
          sendJson(res, 409, { error: 'Policy code already exists' });
          return;
        }

        const result = db
          .prepare(
            `INSERT INTO policy_catalog (policy_code, policy_name, category, base_premium, coverage_amount, duration_months, description, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
          )
          .run(policyCode, policyName, category, basePremium, coverageAmount, durationMonths, description);

        const policy = db.prepare('SELECT * FROM policy_catalog WHERE catalog_id = ?').get(result.lastInsertRowid);
        sendJson(res, 201, { message: 'Catalog policy created', policy });
        return;
      }

      if (req.method === 'PATCH' && /^\/api\/admin\/policies\/\d+$/.test(pathname)) {
        const auth = requireAdmin(req, res, db);
        if (!auth) return;
        const catalogId = Number(pathname.split('/').pop());
        const existing = db.prepare('SELECT * FROM policy_catalog WHERE catalog_id = ?').get(catalogId);
        if (!existing) {
          sendJson(res, 404, { error: 'Catalog policy not found' });
          return;
        }
        const body = await readJsonBody(req);
        const isActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : existing.is_active;
        const basePremium = body.basePremium !== undefined ? Number(body.basePremium) : existing.base_premium;

        db.prepare('UPDATE policy_catalog SET is_active = ?, base_premium = ? WHERE catalog_id = ?').run(
          isActive,
          basePremium,
          catalogId
        );
        const updated = db.prepare('SELECT * FROM policy_catalog WHERE catalog_id = ?').get(catalogId);
        sendJson(res, 200, { message: 'Catalog policy updated', policy: updated });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/admin/claims') {
        const auth = requireAdmin(req, res, db);
        if (!auth) return;
        const claims = db
          .prepare(
            `SELECT c.*, cu.full_name AS customer_name, cu.email AS customer_email, p.policy_number, p.policy_name
             FROM claims c
             JOIN customers cu ON c.customer_id = cu.customer_id
             JOIN policies p ON c.policy_id = p.policy_id
             ORDER BY c.claim_id DESC`
          )
          .all();
        sendJson(res, 200, { claims });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/admin/customer-policies') {
        const auth = requireAdmin(req, res, db);
        if (!auth) return;
        const policies = db
          .prepare(
            `SELECT p.*, cu.full_name AS customer_name, cu.email AS customer_email
             FROM policies p
             JOIN customers cu ON p.customer_id = cu.customer_id
             ORDER BY p.policy_id DESC`
          )
          .all();
        sendJson(res, 200, { policies });
        return;
      }

      if (req.method === 'PATCH' && /^\/api\/admin\/customer-policies\/\d+\/status$/.test(pathname)) {
        const auth = requireAdmin(req, res, db);
        if (!auth) return;
        const policyId = Number(pathname.split('/')[4]);
        const existing = db.prepare('SELECT * FROM policies WHERE policy_id = ?').get(policyId);
        if (!existing) {
          sendJson(res, 404, { error: 'Customer policy not found' });
          return;
        }
        const body = await readJsonBody(req);
        const status = String(body.status || '').toUpperCase();
        if (!['ACTIVE', 'EXPIRED', 'CANCELLED'].includes(status)) {
          sendJson(res, 400, { error: 'status must be ACTIVE, EXPIRED, or CANCELLED' });
          return;
        }
        db.prepare('UPDATE policies SET policy_status = ? WHERE policy_id = ?').run(status, policyId);
        const updated = db.prepare('SELECT * FROM policies WHERE policy_id = ?').get(policyId);
        sendJson(res, 200, { message: `Policy status updated to ${status}`, policy: updated });
        return;
      }

      if (req.method === 'PATCH' && /^\/api\/admin\/claims\/\d+\/review$/.test(pathname)) {
        const auth = requireAdmin(req, res, db);
        if (!auth) return;
        const claimId = Number(pathname.split('/')[4]);
        const claim = db.prepare('SELECT * FROM claims WHERE claim_id = ?').get(claimId);
        if (!claim) {
          sendJson(res, 404, { error: 'Claim not found' });
          return;
        }
        const body = await readJsonBody(req);
        const status = String(body.status || '').toUpperCase();
        const adminNotes = String(body.adminNotes || body.admin_notes || '').trim();

        if (!['UNDER_REVIEW', 'APPROVED', 'REJECTED'].includes(status)) {
          sendJson(res, 400, { error: 'status must be UNDER_REVIEW, APPROVED, or REJECTED' });
          return;
        }

        let finalStatus = status;
        let settlementPayment = null;

        if (status === 'APPROVED') {
          finalStatus = 'SETTLED';
          const existingSettlement = db
            .prepare("SELECT * FROM payments WHERE claim_id = ? AND payment_type = 'CLAIM_SETTLEMENT'")
            .get(claimId);
          if (!existingSettlement) {
            const txnRef = `TXN-SETTLE-${Date.now()}-${crypto.randomInt(100, 999)}`;
            const payRes = db
              .prepare(
                `INSERT INTO payments (customer_id, policy_id, claim_id, payment_type, amount, payment_method, payment_status, transaction_ref)
                 VALUES (?, ?, ?, 'CLAIM_SETTLEMENT', ?, 'BANK_TRANSFER', 'SUCCESS', ?)`
              )
              .run(claim.customer_id, claim.policy_id, claimId, claim.claim_amount, txnRef);
            settlementPayment = db.prepare('SELECT * FROM payments WHERE payment_id = ?').get(payRes.lastInsertRowid);
          }
        }

        db.prepare('UPDATE claims SET claim_status = ?, admin_notes = ? WHERE claim_id = ?').run(
          finalStatus,
          adminNotes || claim.admin_notes,
          claimId
        );
        const updatedClaim = db.prepare('SELECT * FROM claims WHERE claim_id = ?').get(claimId);
        sendJson(res, 200, {
          message: `Claim updated to ${finalStatus}`,
          claim: updatedClaim,
          settlementPayment,
        });
        return;
      }

      sendJson(res, 404, { error: 'API endpoint not found' });
    } catch (err) {
      const status = err.statusCode || 500;
      sendJson(res, status, { error: err.message || 'Internal server error' });
    }
  });
}

if (require.main === module) {
  const server = createAppServer();
  server.listen(PORT, HOST, () => {
    console.log(`InsureTech Demo App running at http://${HOST}:${PORT}`);
  });
}

module.exports = { createAppServer };
