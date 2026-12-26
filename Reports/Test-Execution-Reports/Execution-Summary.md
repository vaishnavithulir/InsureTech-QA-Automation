# InsureTech QA Execution Summary Report

- **Target Application:** `insuretech-app` (local Node.js + SQLite demo server)
- **Scope Executed:** 50 functional & negative scenarios (`TC_001`–`TC_050`) executed via HTTP API against an isolated SQLite test database (`insuretech-exec-50.db`)
- **Total Executed:** 50
- **Passed:** 50
- **Failed:** 0

## Module Breakdown

| Module | Cases (`TC_001`–`TC_050`) | Passed | Failed |
| :--- | :--- | :---: | :---: |
| Registration and Login | `TC_001`–`TC_008` (8) | 8 | 0 |
| Policy Management | `TC_009`–`TC_016` (8) | 8 | 0 |
| Premium Calculation | `TC_017`–`TC_023` (7) | 7 | 0 |
| Claims Management | `TC_024`–`TC_033` (10) | 10 | 0 |
| Document Upload | `TC_034`–`TC_038` (5) | 5 | 0 |
| Payment and Refund | `TC_039`–`TC_045` (7) | 7 | 0 |
| Admin Dashboard | `TC_046`–`TC_050` (5) | 5 | 0 |

## Artifacts
- Detailed per-case results: `Manual-Testing/Execution-Results.csv`
- Selenium UI suite (`Automation/testng.xml`): Ready to run with `mvn clean test` once Maven or IntelliJ IDEA / Eclipse is available.
