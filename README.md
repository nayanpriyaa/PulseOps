# PulseOps

**A MERN-based service registry and automated HTTP health-monitoring platform.**

PulseOps provides a centralized dashboard to register externally hosted services, monitor their availability through automated HTTP health checks, track response times, and inspect historical check results.

It is designed as a lightweight monitoring platform inspired by tools such as UptimeRobot.

## Screenshots

### Service Monitoring Dashboard

The dashboard provides an overview of registered services, their current monitoring status, last-check timestamps, and response times.

![PulseOps Dashboard](docs/screenshots/dashboard.png)

### Service Health History

The history panel displays recorded health-check results, including timestamps, HTTP status codes, response times, and success or failure outcomes.

![PulseOps Service History](docs/screenshots/service-history.png)

## Features

### Service Registry
- Register services with a name, URL, and optional description.
- Retrieve individual services or list all registered services.
- Delete registered services.
- Validate service registration requests.
- Prevent duplicate service URLs.

### Automated Health Monitoring
- Perform an initial health-check sweep when the backend starts.
- Automatically repeat health checks every five minutes.
- Send HTTP GET requests to registered service URLs.
- Classify 2xx responses as successful and non-2xx responses as failed.
- Record response times and HTTP status codes.
- Distinguish HTTP errors from network errors and timeouts.
- Prevent overlapping checks for the same service.

### Monitoring History
- Persist health-check results in MongoDB.
- View recent health-check history for individual services.
- Display timestamps, HTTP status codes, response times, and check outcomes.
- Refresh service information and selected service history.

### Security
- Validate HTTP and HTTPS URLs.
- Resolve and validate DNS addresses before connecting.
- Block private, loopback, link-local, and other non-public addresses.
- Pin connections to validated IP addresses.
- Revalidate redirect destinations.
- Enforce request timeouts and response-size limits.
- Avoid storing monitored service response bodies.

## Screenshot

![PulseOps Dashboard](docs/screenshots/dashboard.png)

![PulseOps Service History](docs/screenshots/service-history.png)

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, JavaScript, Vite 8, CSS |
| Backend | Node.js, Express 5 |
| Database | MongoDB Atlas, Mongoose 9 |
| Validation | Zod 4 |
| Scheduling | node-cron 4 |
| Network Security | Node.js HTTP/HTTPS and DNS APIs, ipaddr.js |
| Testing | Jest 30, Supertest |

## Architecture

PulseOps follows a client-server architecture.

The React frontend communicates with the Express REST API. The backend uses Mongoose to interact with MongoDB, while a scheduled monitoring service performs health checks and persists their results.

### Architecture Diagram

```text
                 ┌─────────────────────────┐
                 │     React Frontend      │
                 │                         │
                 │  Service Dashboard      │
                 │  Service Registry       │
                 │  Health History         │
                 └────────────┬────────────┘
                              │
                         HTTP Requests
                              │
                 ┌────────────▼────────────┐
                 │      Express API        │
                 │                         │
                 │  Service Routes         │
                 │  Health History Routes  │
                 │  Controllers            │
                 └────────────┬────────────┘
                              │
                         Mongoose
                              │
                 ┌────────────▼────────────┐
                 │        MongoDB          │
                 │                         │
                 │  Monitored Services     │
                 │  Health Check Records   │
                 └────────────▲────────────┘
                              │
                    Read Service URLs
                              │
                 ┌────────────┴────────────┐
                 │  Health Check Scheduler │
                 │                         │
                 │  Initial Sweep          │
                 │  Five-Minute Schedule   │
                 │  Overlap Protection     │
                 └────────────┬────────────┘
                              │
                    Secure HTTP Checks
                              │
                 ┌────────────▼────────────┐
                 │   External Services     │
                 └─────────────────────────┘
```

### Monitoring Data Flow

1. A user registers a service through the React dashboard.
2. The frontend sends the request to the Express API.
3. The backend validates the request and stores the service in MongoDB.
4. After the database connection is established, the monitoring scheduler starts.
5. The scheduler performs an initial health-check sweep and schedules subsequent checks every five minutes.
6. The health checker validates the destination before making an HTTP request.
7. The result, including status, timestamp, and response time, is stored in MongoDB.
8. The service's current monitoring status is updated.
9. The frontend retrieves the latest service information and historical check records.

## Project Structure

```text
PulseOps/
│
├── .gitignore
├── README.md
├── CODE0_USAGE.md
│
├── docs/
│   └── screenshots/
│       ├── dashboard.png
│       └── service-history.png
│
├── client/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── ServiceForm.jsx
│   │   │   ├── ServiceHistoryPanel.jsx
│   │   │   ├── ServiceTable.jsx
│   │   │   ├── StatusBadge.jsx
│   │   │   └── SummaryCards.jsx
│   │   │
│   │   ├── services/
│   │   │   └── api.js
│   │   │
│   │   ├── App.jsx
│   │   ├── App.css
│   │   ├── index.css
│   │   └── main.jsx
│   │
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.js
│
└── server/
    ├── src/
    │   ├── config/
    │   │   └── database.js
    │   │
    │   ├── controllers/
    │   │   ├── healthCheckController.js
    │   │   └── serviceController.js
    │   │
    │   ├── middleware/
    │   │   ├── errorHandler.js
    │   │   └── validateRequest.js
    │   │
    │   ├── models/
    │   │   ├── HealthCheck.js
    │   │   └── MonitoredService.js
    │   │
    │   ├── routes/
    │   │   ├── healthCheckRoutes.js
    │   │   └── serviceRoutes.js
    │   │
    │   ├── services/
    │   │   ├── healthCheckScheduler.js
    │   │   ├── healthCheckService.js
    │   │   └── safeHttpCheck.js
    │   │
    │   ├── validators/
    │   │   └── serviceValidator.js
    │   │
    │   ├── app.js
    │   └── server.js
    │
    ├── tests/
    │   ├── healthCheckRoutes.test.js
    │   ├── healthCheckScheduler.test.js
    │   ├── healthCheckService.test.js
    │   ├── safeHttpCheck.test.js
    │   └── services.test.js
    │
    ├── package.json
    └── package-lock.json
```

There is no root-level `package.json`. Frontend and backend dependencies are managed independently.

## Prerequisites

Install the following before running the project:

- Node.js `^20.19.0` or `>=22.12.0`
- npm
- MongoDB Atlas account or another reachable MongoDB deployment
- Git

## Installation and Setup

### 1. Clone the repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd PulseOps
```

### 2. Configure the backend

Navigate to the server directory:

```bash
cd server
npm ci
```

Create a `.env` file inside `server/`:

```dotenv
MONGODB_URI=<YOUR_MONGODB_CONNECTION_URI>
PORT=5000
```

`MONGODB_URI` is required. `PORT` is optional and defaults to `5000`.

### 3. Configure the frontend

Open another terminal:

```bash
cd client
npm ci
```

The frontend defaults to:

```text
http://localhost:5000
```

For a different backend address, create `client/.env.development`:

```dotenv
VITE_API_BASE_URL=<YOUR_BACKEND_BASE_URL>
```

Do not commit real database credentials or private environment files.

## Running the Application

### Start the backend

From the `server/` directory:

```bash
npm run dev
```

The backend starts on port `5000` by default and connects to MongoDB before starting the monitoring scheduler.

### Start the frontend

From the `client/` directory:

```bash
npm run dev
```

Vite prints the local development URL in the terminal.

Open that URL in your browser to access PulseOps.

## Testing and Verification

### Backend Tests

From the `server/` directory:

```bash
npm test
```

The backend test suite uses Jest and Supertest.

### Frontend Linting

From the `client/` directory:

```bash
npm run lint
```

### Frontend Production Build

```bash
npm run build
```

The frontend package does not currently include a separate automated test script.

## API Documentation

The backend API uses JSON for requests and responses.

Default API base URL:

```text
http://localhost:5000
```

### Response Format

Successful service and history API responses use:

```json
{
  "success": true,
  "data": {}
}
```

Error responses use:

```json
{
  "success": false,
  "error": {
    "message": "Error description"
  }
}
```

Validation errors may also include an `error.details` array.

### Available Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | API welcome response |
| GET | `/api/health` | Check API process health |
| POST | `/api/services` | Register a monitored service |
| GET | `/api/services` | Retrieve all registered services |
| GET | `/api/services/:id` | Retrieve a specific service |
| DELETE | `/api/services/:id` | Delete a registered service |
| GET | `/api/services/:id/history` | Retrieve health-check history |

### Register a Service

**POST** `/api/services`

Example request:

```json
{
  "name": "Example Domain",
  "url": "https://example.com",
  "description": "Reserved domain for documentation and testing."
}
```

### Retrieve Health-Check History

**GET** `/api/services/:id/history?limit=20`

The history endpoint:
- Returns the newest checks first.
- Defaults to 20 records.
- Accepts a positive limit.
- Caps the maximum result count at 100.

Each check record contains monitoring metadata such as:

- `serviceId`
- `checkedAt`
- `statusCode`
- `success`
- `responseTime`
- `errorDetails`

A `null` HTTP status code indicates that no HTTP response was received.

### API Error Handling

| HTTP Status | Meaning |
|---|---|
| 400 | Invalid request or service ID |
| 404 | Service not found |
| 409 | Duplicate service URL |
| 500 | Internal server error |

## Health-Check Behavior and Security

Because PulseOps makes server-side HTTP requests to user-registered URLs, the health-check implementation includes protections against Server-Side Request Forgery (SSRF).

### URL and DNS Validation

- Only HTTP and HTTPS URLs are accepted.
- URLs containing credentials are rejected.
- Local hostnames are rejected.
- DNS results are checked before establishing connections.
- Private, loopback, link-local, and other non-public addresses are blocked.
- Explicit metadata-service addresses are blocked.

### Connection Safety

- Connections are pinned to validated IP addresses.
- The original hostname is preserved for HTTP Host headers and HTTPS certificate verification.
- Redirects are handled manually rather than followed automatically.
- Every redirect destination undergoes URL and DNS validation.
- A maximum of three redirects is allowed.

### Request and Response Limits

- Health checks use fixed HTTP GET requests.
- User-controlled request headers and arbitrary proxy endpoints are not supported.
- Requests have timeout limits.
- Responses exceeding 64 KiB are aborted.
- Response bodies are not stored in MongoDB.
- Only monitoring metadata and bounded error details are persisted.

### Scheduler Safety

- Checks for the same service cannot overlap.
- The scheduler stops future cron ticks during shutdown.
- Active checks are given a bounded period to finish.
- Remaining checks are aborted after the shutdown timeout.

These protections reduce SSRF risk but do not eliminate the need for security review when network behavior changes.

## Current Limitations

PulseOps currently focuses on service registration and automated HTTP health monitoring.

The following features are not implemented:

- User authentication and role-based access control.
- Incident management and incident history.
- Email, SMS, or push notifications.
- Uptime percentage calculations.
- SLA reporting.
- Advanced monitoring analytics and charts.
- Production deployment automation.

The dashboard displays actual recorded health-check results. It does not calculate uptime percentages.

The `/api/health` endpoint reports the API process health, not the availability of registered services.

### Validation Note

The browser form currently applies stricter input limits than the backend:

| Field | Frontend | Backend |
|---|---:|---:|
| Service name | 2–60 characters | 1–120 characters |
| Description | Up to 250 characters | Up to 1,000 characters |

Both validate HTTP and HTTPS URLs. The backend remains responsible for request validation.

## Development and AI Tooling

CodeZero was used during development to assist with architecture inspection, service registry implementation, secure HTTP monitoring, scheduled health-check persistence, and React dashboard integration.

For a detailed record of the actual development activities, see [CODE0_USAGE.md](CODE0_USAGE.md).

## Project Status

PulseOps includes a working service registry, automated health-check scheduler, persistent monitoring history, and React dashboard.

Backend automated tests and frontend linting and production-build checks have been run successfully in the development environment.

