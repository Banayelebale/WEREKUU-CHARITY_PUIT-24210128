# Haven Hostel Management System — Project Report

**Prepared:** 14 November 2026  
**Project:** Haven Hostel Management System (HMS)

## 1. Executive summary

Haven HMS is a web-based hostel administration system with an accompanying Android application. It supports account registration and sign-in, role-based access, resident registration, room assignment, check-in and check-out, operational dashboards and reports, audit logging, and encrypted configuration backups.

The web client uses HTML, CSS, and browser JavaScript. A Node.js server exposes JSON APIs and serves the web application. Data is stored in SQLite through LibSQL; local development can use a SQLite file, while Vercel deployments can connect to a persistent Turso/LibSQL database. The Android app is an Expo/React Native WebView wrapper that loads the web application.

## 2. How the system works, from start to finish

### 2.1 Setup and startup

For local development, `npm run setup` prepares the local environment, runs the database migration, and seeds sample hostel data. A Main Admin account can be created with `npm run admin:create`; the server is started with `npm start` and is available at `http://localhost:3000`.

The local server in `src/server.js` serves the allowlisted files `index.html`, `styles.css`, and `app.js` from `public/`. Requests under `/api/` are passed to `src/api-handler.js`. On the first API request, the handler applies the schema and checks whether the configured initial Main Admin should be bootstrapped.

On Vercel, `api/index.js` forwards requests to the same API handler. `vercel.json` rewrites API routes and browser routes to their handlers. The database module chooses Turso/LibSQL when `TURSO_DATABASE_URL` (or `DATABASE_URL`) is configured; otherwise it uses the local database path. A persistent hosted database is required for reliable production data.

### 2.2 Account creation and access requests

The visitor chooses **Create account** and submits a username, email, password, and requested role. The server validates the values, hashes the password, creates a Student account, and records the selected Hall Master/Mistress or Hall President role as a request for Main Admin review. Main Admin access is provisioned separately.

### 2.3 Sign-in and verification

The visitor submits an email and password. The server normalizes the email, applies sign-in rate limits, loads the active account, and verifies the password hash. If valid, the server creates a random six-digit one-time code, stores only a keyed hash of it, expires it after five minutes, and invalidates earlier unused challenges.

In normal email mode, the server sends the code through the configured Resend API or SMTP provider. The code itself is not returned in the API response. The user enters the emailed code in the browser. The server checks its format, expiry, attempt count, and hash; after five invalid attempts, the challenge cannot be used.

The **Resend code** button is disabled until the countdown expires. A resend requires the account password, rate limits requests, and invalidates the previous code by issuing a replacement challenge.

When `DEMO_OTP=true`, the application deliberately skips email and returns the code in the API response so the demo user can see it on the verification screen. This bypasses email as a second factor and must not be used for accounts that require real email verification.

When verification succeeds, the server creates a random session token, stores its hash, and sends the token in an HTTP-only, SameSite=Strict cookie. The cookie expires after eight hours and is marked Secure in production. Subsequent requests use this cookie to identify the active user.

### 2.4 Role-based hostel use

After sign-in, the browser loads the appropriate dashboard and navigation for the user's role. Authorization is enforced on the API/server side as well as reflected in the interface.

| Role | Main capabilities |
|---|---|
| **Main Admin (Porter)** | Manage accounts and role requests, view operations, and create or restore encrypted configuration backups |
| **Hall Master/Mistress** | View operations and manage resident room assignments, check-ins, and check-outs |
| **Hall President** | Read-only access to operational information and reports |
| **Student** | Submit a Haven Hall registration and view their own registration status |

### 2.5 Resident registration and room operations

A signed-in Student submits their name, gender, contact details, emergency contact, and optional notes. The registration is saved with `pending` status. A Hall Master/Mistress or Main Admin reviews pending residents and assigns an active room.

The server checks that the room exists, is active, has available capacity, and is compatible with the resident's gender where the resident selected male or female. A resident must have a valid assignment before check-in. Check-in repeats the capacity and compatibility checks to prevent over-occupancy. Only checked-in residents can be checked out. Room assignment, check-in, and check-out actions are recorded in the audit log.

### 2.6 Dashboards and reports

Operational users can view active rooms, capacity, occupancy, available beds, pending registrations, checked-in residents, checked-out residents, and room details. Students see only their own registration.

The reports view summarizes registration statuses, check-ins and check-outs, room occupancy, and recent audit events. It also calculates an **estimated monthly value of occupied rooms** from the configured room rates. This is an estimate based on room rates, not a record of payments or collected revenue.

### 2.7 Main Admin account and configuration management

The Main Admin user area lists active and archived accounts. An Admin can approve or change non-admin roles, edit non-admin account details, reset passwords, archive and restore accounts, or permanently delete non-admin accounts. Main Admin accounts are protected from these operations. Permanent account deletion preserves associated hostel registration and room data.

The Backups area creates encrypted configuration snapshots containing active account roles and system settings. The snapshot is encrypted with AES-256-GCM and stored as an `.hmsb` file. Restore validates the snapshot and protects against removing the last active Main Admin. These configuration backups do **not** contain rooms or hostel registrations.

### 2.8 Android application

The Android project is built with Expo and React Native. Its primary screen opens the hosted or local web application in a WebView, so the web client provides most HMS functionality. The wrapper adds loading and connection-error states, a server URL field for reconnecting, and Android hardware back-button handling. `EXPO_PUBLIC_API_URL` selects the site to load.

## 3. Application architecture

| Component | Responsibility |
|---|---|
| `public/index.html`, `public/styles.css`, `public/app.js` | Responsive browser interface, forms, navigation, API calls, and dashboard rendering |
| `src/server.js` | Local Node.js HTTP server and static-file allowlist |
| `src/api-handler.js` | JSON request parsing, API routing, authentication checks, response handling, and security headers |
| `src/auth.js` | Registration, password hashing, OTP challenges, sessions, role and account administration |
| `src/operations.js` | Dashboard data, resident registration, room assignment, check-in/out, and reports |
| `src/email.js` | Resend API and SMTP OTP delivery configuration |
| `src/db.js`, `src/schema.sql`, `src/migrate.js` | LibSQL/SQLite connection, schema, and database initialization |
| `src/backups.js` | Encrypted configuration backup and restore |
| `api/index.js`, `vercel.json` | Vercel function entry point and route rewrites |
| `mobile-app/` | Expo/React Native WebView application |
| `test/` | Automated tests for authentication, operations, email, backups, and admin bootstrap |

## 4. Data model

The database schema is defined in `src/schema.sql`.

| Table | Purpose |
|---|---|
| `users` | Account identity, password hash and salt, current role, requested role, and active state |
| `archived_users` | Account details retained for later restoration |
| `otp_challenges` | Hashed one-time codes, expiry, attempt count, and consumption state |
| `auth_sessions` | Hashed session tokens and expiration |
| `rooms` | Room number, gender, bed capacity, monthly rate, and active state |
| `hostel_registrations` | Resident contact details, room assignment, status, and check-in/out timestamps |
| `system_settings` | System configuration values |
| `audit_logs` | Actor, action, target, details, and timestamp for important events |

## 5. Security and operational safeguards

- Passwords are hashed with Argon2id using a unique random salt and an environment-held `AUTH_PEPPER`; the pepper must be at least 32 bytes.
- OTPs are stored as keyed hashes, expire after five minutes, and are limited by attempt and request-rate controls.
- Session tokens are random and only their hashes are persisted in the database.
- API requests use parameterized database operations, input validation, JSON body-size limits, same-origin checks for state-changing requests, and security headers.
- Backend authorization checks ensure that hiding an action in the browser is not the only access control.
- `AUTH_PEPPER`, `BACKUP_ENCRYPTION_KEY`, database credentials, and email-provider credentials belong in environment configuration, not source control.
- `DEMO_OTP=true` causes OTPs to be returned to the browser and skips email delivery. This is a demonstration convenience, not secure two-factor authentication.

## 6. Deployment and configuration

Local setup uses a `.env` file and a SQLite database path. Hosted deployments should configure a persistent Turso/LibSQL database and set the required credentials in the hosting platform. For real email verification, configure `RESEND_API_KEY` and a `MAIL_FROM` address on a domain verified with Resend, or provide valid SMTP settings.

Important configuration names include:

- `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` — hosted database connection
- `AUTH_PEPPER` — password and OTP hashing secret
- `BACKUP_ENCRYPTION_KEY` — configuration backup encryption secret
- `RESEND_API_KEY`, `MAIL_FROM` or `SMTP_*` — email delivery
- `INITIAL_ADMIN_USERNAME`, `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD` — optional initial Admin bootstrap
- `DEMO_OTP` — explicitly enables demo-code responses when set to `true`

Changing Vercel environment variables requires a redeployment before the running function uses the new values.

## 7. Testing

Run the backend test suite with `npm test`. The current suite contains **35 tests** covering registration, password/OTP authentication, resend rules, provider behavior, role enforcement, resident and room operations, admin account protections, deployment bootstrap, and encrypted backup/restore behavior.

## 8. Scope and limitations

- Payment collection and payment-card storage are not implemented.
- The displayed room-value figure is an estimate, not accounting or revenue data.
- Configuration snapshots are not full database backups. Local backup files are not automatically copied to durable off-site storage.
- The Android application is a WebView wrapper rather than a separate native implementation of the web features.
- Production readiness depends on correct environment configuration, persistent database storage, verified email delivery, and secure handling of secrets.
- Demo OTP mode bypasses email verification and should only be enabled for controlled demonstrations.

## 9. Conclusion

Haven HMS connects account access, hostel operations, and administrative oversight through a shared browser application, Node.js API, and SQLite-compatible database. Students create accounts and submit registrations; staff assign rooms and manage occupancy; operational roles review dashboards and reports; and Main Admins manage accounts and configuration backups. Local development and Vercel deployment use the same application logic, with environment configuration controlling database persistence, email delivery, and demonstration behavior.
