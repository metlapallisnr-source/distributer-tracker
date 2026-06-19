# Quick Start Guide

## 🚀 Running the Application

### Option 1: Run Both Services Together (Recommended)
```bash
./start.sh
```

This will:
- Start the backend on `http://localhost:5000`
- Start the frontend dev server on `http://localhost:5173`
- Frontend automatically proxies API calls to backend

### Option 2: Run Services Separately

**Terminal 1 - Backend:**
```bash
npm run server
# Or: npm start
```

**Terminal 2 - Frontend:**
```bash
npm run dev
```

Then open: `http://localhost:5173`

## 📋 Prerequisites

1. **Node.js** (v16+) - [Download](https://nodejs.org)
2. **PostgreSQL** - Running with database `uday_beverages`
3. **Dependencies** - Run `npm install` in project root

## 🔧 Configuration

### Database Setup
Ensure your PostgreSQL has these tables:
```sql
CREATE TABLE distributor_performance_coverage (
  id SERIAL PRIMARY KEY,
  territory_coverage VARCHAR(255) NOT NULL,
  monthly_off_take INT NOT NULL,
  returns INT NOT NULL,
  outstanding_dues DECIMAL(10, 2) NOT NULL,
  new_outlet_additions INT NOT NULL,
  status VARCHAR(50) DEFAULT 'Active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE audit_logs (
  id SERIAL PRIMARY KEY,
  distributor_id INT REFERENCES distributor_performance_coverage(id),
  action_taken TEXT,
  status VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### Environment Variables
Backend needs database connection - set in environment or `.env`:
```
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/uday_beverages
PORT=5000
```

## 🎯 Features

✅ **Add Distributor Records** - Form validation & audit logging  
✅ **View Dashboard** - Paginated list with search & filters  
✅ **Detailed Records** - View full history with audit trail  
✅ **Analytics** - 30-day trend charts with Recharts  
✅ **Status Management** - Update distributor status

## 🔗 How It Works

```
Browser (http://localhost:5173)
    ↓ API Request to /api/...
Vite Dev Server (with proxy)
    ↓ Forwards to /api/... → http://localhost:5000/api/...
Express Backend (http://localhost:5000)
    ↓ Query database
PostgreSQL
```

## 🐛 Troubleshooting

**Backend won't start?**
- Ensure PostgreSQL is running
- Check DATABASE_URL environment variable
- Port 5000 might be in use - set PORT=5001

**Frontend can't reach API?**
- Ensure backend is running on port 5000
- Check Vite proxy config in `vite.config.js`
- Browser console should show API calls

**Database connection errors?**
- Verify database exists: `uday_beverages`
- Check tables are created
- Test connection: `psql -U postgres -d uday_beverages`

## 📚 API Documentation

See [INTEGRATION.md](./INTEGRATION.md) for complete API documentation and troubleshooting.

## 💡 Tips

- Frontend code is in `src/`
- Backend code is in `backend/backend.js`
- API configuration is in `src/api.js`
- Components are modular and self-contained

Happy tracking! 🎉
