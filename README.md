# InsureTech — Insurance Policy & Claims Management QA Automation Framework

Portfolio QA project following the **InsureTech QA Automation Project Handbook**, covering **Manual Testing**, **Postman API Testing**, **Selenium WebDriver + TestNG + Maven UI Automation**, **Jira Bug Tracking**, and **SQL Database Validation** against the local `insuretech-app` demo application.

## Repository Structure

```text
InsureTech-QA-Automation/
|-- README.md
|-- Manual-Testing/
|   |-- Test-Cases.csv
|   |-- Test-Scenarios.csv
|-- API-Testing/
|   |-- Postman-Collection.json
|   |-- Environment.json
|-- Automation/
|   |-- src/main/java/{base,pages,utilities}/
|   |-- src/test/java/{tests,listeners}/
|-- SQL-Testing/
|   |-- Validation-Queries.sql
|-- Jira-Bug-Reports/
|   |-- Bug-Evidence/
|-- Reports/
|   |-- Test-Execution-Reports/
|-- Screenshots/
```

## Application Under Test

Start the local InsureTech demo application in `../insuretech-app`:

```powershell
cd "..\insuretech-app"
npm start
```

- **Web Portal:** `http://127.0.0.1:3000`
- **Customer Demo:** `test@example.com` / `TestPassword123`
- **Admin Demo:** `admin@insuretech.local` / `Admin@123`
