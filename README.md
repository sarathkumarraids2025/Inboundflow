# InboundFlow – Smart Material Tracking & Production Readiness

**Code Variant National Level Hackathon | Protocol 03 | Problem Statement: CV-P03-043**

InboundFlow is a smart material tracking and production readiness management system designed to improve visibility across the manufacturing supply chain.

It tracks materials throughout the complete inbound process, from Purchase Order (PO) creation to production readiness, ensuring accurate stock updates, traceability, and real-time operational visibility.

> **Project Type:** Hackathon Demo Build  
> **Data:** Synthetic Demo Data Only  
> **Status:** Demonstration System – Not intended for production use.

---

## 1. Key Features

- **End-to-End Material Tracking:** Tracks materials across the complete inbound supply chain.
- **Purchase Order Management:** Monitors ordered quantities and outstanding PO balances.
- **Dispatch Tracking:** Records material dispatch details.
- **Gate Arrival Management:** Logs physical material arrivals without automatically updating stock.
- **Stores Receipt Verification:** Records physical, damaged, rejected, and accepted quantities.
- **Automated Stock Ledger:** Maintains a transaction-based stock history.
- **Production Readiness Analysis:** Identifies whether production orders are READY, PARTIALLY READY, or NOT READY.
- **Smart Procurement Suggestions:** Calculates material shortages and suggests procurement quantities.
- **Real-Time Updates:** Uses Socket.IO with role-based rooms and automatic polling fallback.
- **Audit & Alerts:** Records rejected transactions and important operational events.
- **CSV Export:** Supports exporting relevant operational data.

## 2. Complete Material Tracking Workflow

```text
Purchase Order (PO)
        |
        v
Material Dispatch
        |
        v
Gate Arrival
        |
        v
Stores Receipt
        |
        v
Accepted Quantity Calculation
        |
        v
Stock Ledger Update
        |
        v
Production Readiness Analysis
        |
        v
Procurement Suggestions
```

### Material Receipt Calculation

Accepted Quantity is calculated using:

**Accepted = Physical Quantity − Damaged Quantity − Rejected Quantity**

Only accepted quantities are added to available stock.

Every accepted stock update generates an immutable stock ledger entry containing the previous and updated stock quantities.

## 3. Technology Stack

| Component | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Styling | Tailwind CSS |
| Backend | Node.js, Express.js |
| Database | SQLite |
| Real-Time Communication | Socket.IO |
| Authentication | JWT |
| Testing | Automated End-to-End API Tests |
| Development Tools | VS Code, Git, GitHub |

## 4. User Roles

| Role | Demo Email |
|---|---|
| Supply Chain Manager | manager@inboundflow.demo |
| Gate & Stores Staff | gate@inboundflow.demo |
| Production Supervisor | production@inboundflow.demo |
| Plant Leader | leader@inboundflow.demo |

**Demo Password:** `Demo@123`

The Gate & Stores Staff account also supports `gate2@inboundflow.demo`.

## 5. Core Business Rules

1. Gate arrival only records an arrival event; it does not increase stock.
2. Only accepted material quantities are added to stock.
3. Each accepted stock update creates an immutable ledger entry.
4. A stores receipt requires a valid gate arrival.
5. Duplicate receipts for the same dispatch and lot are prevented.
6. Receipt quantities cannot exceed dispatched quantities or outstanding PO balances.
7. Negative quantities and invalid transactions are rejected.
8. Rejected attempts generate alerts and audit records.
9. Receipts, stock ledger entries, and audit logs are append-only.
10. Database triggers prevent UPDATE and DELETE operations on protected records.

### Production Readiness Calculation

- **READY:** Every required material is fully available.
- **PARTIALLY READY:** At least one required material is fully available, while other materials have shortages.
- **NOT READY:** No required material is fully available.

**Suggested Procurement = Material Shortage Quantity**

Stock is not reserved between production orders.

## 6. Installation and Execution – Windows

### Prerequisites

- Node.js 18 or later.
- npm.
- Visual Studio Code.
- Git.

### Step 1: Clone the Repository

```bash
git clone https://github.com/sarathkumarraids2025/Inboundflow.git
```

### Step 2: Open the Project

```bash
cd Inboundflow
```

### Step 3: Install Dependencies

```bash
npm.cmd run install:all
```

### Step 4: Initialize Demo Database

```bash
npm.cmd run seed
```

This command creates or resets the SQLite database with synthetic demo data.

### Step 5: Start the Application

```bash
npm.cmd run dev
```

The application starts with:

- Frontend: http://localhost:5173
- Backend API: http://localhost:5000/api
- API Health Check: http://localhost:5000/api/health

Open **http://localhost:5173** in your browser.

### Alternative: Run Frontend and Backend Separately

Open two terminals.

**Terminal 1 – Backend**

```bash
npm.cmd run server
```

**Terminal 2 – Frontend**

```bash
npm.cmd run client
```

## 7. Automated Testing

Run the test suite using:

```bash
npm.cmd test
```

The project includes **26 end-to-end API checks** covering:

- Complete material receipt workflow.
- Accepted stock calculations.
- Duplicate receipt prevention.
- Production readiness calculations.
- Role-based access restrictions.
- Invalid quantity validation.
- CSV export.
- Audit and ledger immutability.

Tests execute against a temporary database.

## 8. Project Structure

```text
InboundFlow/
│
├── client/
│   ├── public/
│   │   └── images/
│   └── src/
│       ├── pages/
│       ├── components/
│       ├── layouts/
│       ├── context/
│       ├── services/
│       ├── hooks/
│       ├── types/
│       └── utils/
│
├── server/
│   ├── routes/
│   ├── controllers/
│   ├── services/
│   ├── middleware/
│   ├── sockets/
│   ├── database/
│   │   ├── schema/
│   │   └── seed/
│   └── data/
│
├── package.json
└── README.md
```

## 9. Troubleshooting

**1. PowerShell blocks npm commands**

Use `npm.cmd` instead of `npm`.

**2. SQLite native binary mismatch**

The application automatically falls back to Node.js built-in `node:sqlite` (`DatabaseSync`) when the native `better-sqlite3` binary is unavailable.

**3. Port already in use**

Change the `PORT` value in `server/.env` and update the frontend proxy target in `client/vite.config.ts`.

**4. Blank data or database reset**

Stop the server and execute:

```bash
npm.cmd run seed
```

**5. Application login**

Use the demo accounts and shared demo password provided above.

## 10. Security and Demo Limitations

- Uses synthetic demonstration data only.
- JWT authentication is used for session authorization.
- Only the JWT is stored in the browser.
- Business data is stored in the server-side SQLite database.
- Change `JWT_SECRET` in `server/.env` before any deployment beyond the demonstration environment.
- This project is not a production-ready enterprise system.

## 11. Project Objective

InboundFlow aims to improve manufacturing supply chain transparency by connecting procurement, dispatch, gate operations, stores management, inventory tracking, and production planning into one integrated workflow.

By maintaining accurate stock records and identifying material shortages early, the system helps teams make better operational decisions and improve production preparedness.

---

**Project:** InboundFlow – Smart Material Tracking & Production Readiness  
**Hackathon:** Code Variant National Level Hackathon  
**Protocol:** 03  
**Problem Statement:** CV-P03-043

**GitHub Repository:** https://github.com/sarathkumarraids2025/Inboundflow
