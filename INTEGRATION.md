# Backend & Frontend Integration Guide

## Setup Instructions

### Prerequisites
- Node.js (v16 or higher)
- npm or yarn
- PostgreSQL (configured with database: `uday_beverages`)

### Database Setup
Ensure your PostgreSQL database has the following tables:

```sql
CREATE TABLE distributor_performance_coverage (
  id SERIAL PRIMARY KEY,
  territory_coverage VARCHAR(255) NOT NULL,
  monthly_off_take INT NOT NULL,
  returns INT NOT NULL,
  outstanding_dues DECIMAL(10, 2) NOT NULL,
  new_outlet_additions INT NOT NULL,
  status VARCHAR(50) DEFAULT 'Active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE audit_logs (
  id SERIAL PRIMARY KEY,
  distributor_id INT REFERENCES distributor_performance_coverage(id),
  action_taken TEXT,
  status VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### Installation

```bash
# Install all dependencies (both frontend and backend)
npm install

# For development with proxy (frontend automatically proxies to backend):
npm run dev           # Frontend runs on http://localhost:5173
npm run server        # Backend runs on http://localhost:5000 (in separate terminal)

# For production:
npm run build         # Build frontend
npm start            # Start backend
```

## How It Works

### Development Mode
1. **Frontend (Vite)**: Runs on `http://localhost:5173`
   - API calls to `/api/*` are proxied to backend via Vite proxy

2. **Backend (Express)**: Runs on `http://localhost:5000`
   - Provides REST API at `http://localhost:5000/api/*`
   - Connects to PostgreSQL database

### API Communication Flow
```
Frontend (Vite)
    ↓ (http://localhost:5173)
Vite Proxy (configured in vite.config.js)
    ↓ (rewrites /api/* requests)
Backend Express (http://localhost:5000/api/*)
    ↓
PostgreSQL Database
```

## Available API Endpoints

### Distributor Management
- **GET** `/api/distributor_performance_coverage` - List distributors with pagination
- **POST** `/api/distributor_performance_coverage` - Create new distributor
- **GET** `/api/distributor_performance_coverage/:id/detail` - Get distributor with history
- **PUT** `/api/distributor_performance_coverage/:id` - Update distributor
- **PATCH** `/api/distributor_performance_coverage/:id/status` - Update status

### Reports
- **GET** `/api/reports/summary` - Get metrics and time series data

## Frontend Components

1. **EntryForm** - Add new distributor records
2. **Dashboard** - View and manage distributor records with pagination & search
3. **DetailView** - View detailed record with audit history
4. **ReportsView** - Analytics dashboard with charts (Recharts)

## Environment Variables

### Frontend (.env.development)
```
VITE_API_URL=/api
```

### Backend (Environment Variables or .env file)
```
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/uday_beverages
PORT=5000
```

## Troubleshooting

### Frontend can't connect to backend
1. Ensure backend is running on port 5000
2. Check CORS is enabled (it is in backend.js)
3. Verify Vite proxy config in vite.config.js

### Database connection errors
1. Verify PostgreSQL is running
2. Check DATABASE_URL is correct
3. Ensure database and tables exist

### Port conflicts
- Frontend: Change in Vite (default 5173)
- Backend: Set PORT environment variable (default 5000)

## Scripts

```bash
npm run dev       # Start frontend dev server (with proxy)
npm run server    # Start backend
npm run build     # Build frontend for production
npm run lint      # Run ESLint
```

## Architecture

```
distributer-tracker/
├── backend/
│   └── backend.js          # Express server
├── src/
│   ├── api.js              # API configuration and helpers
│   ├── App.jsx             # Main React app
│   ├── main.jsx            # React entry point
│   └── components/         # React components (if any)
├── package.json            # Dependencies and scripts
├── vite.config.js          # Vite configuration with proxy
└── .env.development        # Development environment variables
```
