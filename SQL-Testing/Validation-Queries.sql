-- InsureTech QA Database Validation Queries
-- Database: ../insuretech-app/data/insuretech.db (SQLite / MySQL compatible SQL)

-- 1. Verify customer registration data
SELECT customer_id, full_name, email, phone, role, created_at
FROM customers
ORDER BY customer_id DESC;

-- 2. Verify policy details
SELECT policy_id, customer_id, policy_number, policy_name, coverage_amount, premium_amount, policy_status
FROM policies;

-- 3. Verify premium amount against catalog base_premium
SELECT p.policy_number, p.policy_name, c.base_premium, p.premium_amount
FROM policies p
JOIN policy_catalog c ON p.catalog_id = c.catalog_id;

-- 4. Verify policy status counts
SELECT policy_status, COUNT(*) AS policy_count
FROM policies
GROUP BY policy_status;

-- 5. Verify claim creation
SELECT claim_id, claim_number, policy_id, incident_date, claim_amount, claim_status, created_at
FROM claims
ORDER BY claim_id DESC;

-- 6. Verify claim status distribution
SELECT claim_status, COUNT(*) AS total_claims
FROM claims
GROUP BY claim_status;

-- 7. Verify uploaded document references
SELECT d.document_id, c.claim_number, d.file_name, d.file_type, d.file_size, d.uploaded_at
FROM claim_documents d
JOIN claims c ON d.claim_id = c.claim_id;

-- 8. Verify payment records
SELECT payment_id, transaction_ref, payment_type, payment_method, amount, payment_status, created_at
FROM payments
ORDER BY payment_id DESC;

-- 9. Verify refund records
SELECT payment_id, transaction_ref, policy_id, amount, payment_status, created_at
FROM payments
WHERE payment_type = 'REFUND' OR payment_status = 'REFUNDED';

-- 10. Verify customer-policy-claim-payment relationship
SELECT cu.full_name, cu.email, p.policy_number, p.policy_status, c.claim_number, c.claim_status, pay.payment_status
FROM customers cu
JOIN policies p ON cu.customer_id = p.customer_id
LEFT JOIN claims c ON p.policy_id = c.policy_id
LEFT JOIN payments pay ON c.claim_id = pay.claim_id;
