const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('./auth');

const DATA_DIR = path.join(__dirname, '..', 'data');
const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');
const DB_PATH = process.env.INSURETECH_DB_PATH || path.join(DATA_DIR, 'insuretech.db');

let dbInstance = null;

function getDb() {
  if (!dbInstance) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    dbInstance = new DatabaseSync(DB_PATH);
    dbInstance.exec('PRAGMA foreign_keys = ON;');
  }
  return dbInstance;
}

function initDb() {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS customers (
      customer_id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      phone TEXT,
      role TEXT NOT NULL DEFAULT 'CUSTOMER' CHECK (role IN ('CUSTOMER', 'ADMIN')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS policy_catalog (
      catalog_id INTEGER PRIMARY KEY AUTOINCREMENT,
      policy_code TEXT NOT NULL UNIQUE,
      policy_name TEXT NOT NULL,
      category TEXT NOT NULL,
      base_premium REAL NOT NULL,
      coverage_amount REAL NOT NULL,
      duration_months INTEGER NOT NULL DEFAULT 12,
      description TEXT,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS policies (
      policy_id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      catalog_id INTEGER NOT NULL,
      policy_number TEXT NOT NULL UNIQUE,
      policy_name TEXT NOT NULL,
      coverage_amount REAL NOT NULL,
      premium_amount REAL NOT NULL,
      policy_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (policy_status IN ('ACTIVE', 'EXPIRED', 'CANCELLED')),
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (customer_id) REFERENCES customers(customer_id) ON DELETE CASCADE,
      FOREIGN KEY (catalog_id) REFERENCES policy_catalog(catalog_id)
    );

    CREATE TABLE IF NOT EXISTS claims (
      claim_id INTEGER PRIMARY KEY AUTOINCREMENT,
      policy_id INTEGER NOT NULL,
      customer_id INTEGER NOT NULL,
      claim_number TEXT NOT NULL UNIQUE,
      incident_date TEXT NOT NULL,
      claim_amount REAL NOT NULL,
      description TEXT NOT NULL,
      claim_status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (claim_status IN ('SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'SETTLED')),
      admin_notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (policy_id) REFERENCES policies(policy_id) ON DELETE CASCADE,
      FOREIGN KEY (customer_id) REFERENCES customers(customer_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS claim_documents (
      document_id INTEGER PRIMARY KEY AUTOINCREMENT,
      claim_id INTEGER NOT NULL,
      file_name TEXT NOT NULL,
      file_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      file_path TEXT NOT NULL,
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (claim_id) REFERENCES claims(claim_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payments (
      payment_id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      policy_id INTEGER,
      claim_id INTEGER,
      payment_type TEXT NOT NULL CHECK (payment_type IN ('PREMIUM', 'CLAIM_SETTLEMENT', 'REFUND')),
      amount REAL NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'CARD',
      payment_status TEXT NOT NULL DEFAULT 'SUCCESS' CHECK (payment_status IN ('SUCCESS', 'FAILED', 'PENDING', 'REFUNDED')),
      transaction_ref TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (customer_id) REFERENCES customers(customer_id) ON DELETE CASCADE,
      FOREIGN KEY (policy_id) REFERENCES policies(policy_id) ON DELETE SET NULL,
      FOREIGN KEY (claim_id) REFERENCES claims(claim_id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS revoked_tokens (
      token TEXT PRIMARY KEY,
      revoked_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const countCustomers = db.prepare('SELECT COUNT(*) AS cnt FROM customers').get().cnt;
  if (countCustomers === 0) {
    seedData(db);
  }

  return db;
}

function seedData(db) {
  const insertCustomer = db.prepare(
    'INSERT INTO customers (full_name, email, password_hash, phone, role) VALUES (?, ?, ?, ?, ?)'
  );
  const adminRes = insertCustomer.run(
    'InsureTech Admin',
    'admin@insuretech.local',
    hashPassword('Admin@123'),
    '9999900001',
    'ADMIN'
  );
  const custRes = insertCustomer.run(
    'Test Customer',
    'test@example.com',
    hashPassword('TestPassword123'),
    '9876543210',
    'CUSTOMER'
  );
  const customerId = custRes.lastInsertRowid;

  const insertCatalog = db.prepare(
    `INSERT INTO policy_catalog (policy_code, policy_name, category, base_premium, coverage_amount, duration_months, description, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
  );
  const catHealth = insertCatalog.run(
    'POL-HLTH-01',
    'Health Shield Plus',
    'Health',
    450.0,
    50000.0,
    12,
    'Comprehensive hospitalization, diagnostic, and emergency medical coverage.'
  ).lastInsertRowid;
  const catAuto = insertCatalog.run(
    'POL-AUTO-01',
    'Auto Protect Comprehensive',
    'Vehicle',
    320.0,
    25000.0,
    12,
    'Collision, theft, third-party liability, and roadside assistance coverage.'
  ).lastInsertRowid;
  insertCatalog.run(
    'POL-LIFE-01',
    'Term Life Secure',
    'Life',
    600.0,
    200000.0,
    12,
    'Long-term family financial protection with accidental death rider.'
  );
  insertCatalog.run(
    'POL-HOME-01',
    'Home Guard Standard',
    'Property',
    380.0,
    100000.0,
    12,
    'Protection against fire, natural disasters, and household content theft.'
  );

  const insertPolicy = db.prepare(
    `INSERT INTO policies (customer_id, catalog_id, policy_number, policy_name, coverage_amount, premium_amount, policy_status, start_date, end_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const activePolicyId = insertPolicy.run(
    customerId,
    catHealth,
    'INS-2026-1001',
    'Health Shield Plus',
    50000.0,
    495.0,
    'ACTIVE',
    '2026-01-01',
    '2026-12-31'
  ).lastInsertRowid;

  const expiredPolicyId = insertPolicy.run(
    customerId,
    catAuto,
    'INS-2024-0888',
    'Auto Protect Comprehensive',
    25000.0,
    340.0,
    'EXPIRED',
    '2024-01-01',
    '2024-12-31'
  ).lastInsertRowid;

  const insertClaim = db.prepare(
    `INSERT INTO claims (policy_id, customer_id, claim_number, incident_date, claim_amount, description, claim_status, admin_notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const claim1Id = insertClaim.run(
    activePolicyId,
    customerId,
    'CLM-2026-5001',
    '2026-03-15',
    1200.0,
    'Emergency outpatient clinic visit and diagnostic blood panel.',
    'APPROVED',
    'Verified medical invoice and policy coverage.'
  ).lastInsertRowid;

  const insertPayment = db.prepare(
    `INSERT INTO payments (customer_id, policy_id, claim_id, payment_type, amount, payment_method, payment_status, transaction_ref)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertPayment.run(
    customerId,
    activePolicyId,
    null,
    'PREMIUM',
    495.0,
    'CARD',
    'SUCCESS',
    'TXN-PREM-1001'
  );
  insertPayment.run(
    customerId,
    expiredPolicyId,
    null,
    'PREMIUM',
    340.0,
    'CARD',
    'FAILED',
    'TXN-PREM-0888'
  );
  insertPayment.run(
    customerId,
    activePolicyId,
    claim1Id,
    'CLAIM_SETTLEMENT',
    1200.0,
    'BANK_TRANSFER',
    'SUCCESS',
    'TXN-SETTLE-5001'
  );

  void adminRes;
}

module.exports = {
  getDb,
  initDb,
  DB_PATH,
  UPLOADS_DIR,
};
