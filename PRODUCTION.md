# Production Deployment Guide

## Building for Production

### 1. Build Frontend
```bash
npm run build
```
This creates a `dist/` folder with optimized frontend files.

### 2. Serve Frontend from Backend
In production, you typically serve the frontend from the same backend server:

```bash
# Update backend/backend.js to serve static files:
app.use(express.static('dist'));

// Add catch-all route for SPA
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../dist/index.html'));
});
```

### 3. Production Environment Variables

Create `.env.production` (or system environment variables):
```
DATABASE_URL=postgresql://user:password@prod-db-host:5432/uday_beverages
PORT=5000
NODE_ENV=production
VITE_API_URL=http://your-domain.com/api
```

### 4. Update Frontend for Production

The frontend can be configured to use different API URLs based on environment:

**In src/api.js:**
```javascript
const API_BASE_URL = import.meta.env.VITE_API_URL || (
  import.meta.env.PROD ? 'http://your-domain.com/api' : '/api'
);
```

### 5. Start Production Server
```bash
npm start
```

This starts the backend server which serves both the API and the frontend files.

## Architecture in Production

```
User Browser
    ↓
http://your-domain.com
    ↓
Express Backend Server (single server)
    ├─ Serves static frontend files from dist/
    └─ Serves API endpoints (/api/*)
        ↓
    PostgreSQL Database
```

## Benefits of This Architecture

1. **Single server** - No need for separate frontend hosting
2. **No CORS issues** - Frontend and API are same origin
3. **No proxy needed** - Direct API calls work
4. **Easy scaling** - Deploy single application
5. **Better performance** - Reduced network hops

## Production Checklist

- [ ] Build frontend: `npm run build`
- [ ] Set DATABASE_URL environment variable
- [ ] Set VITE_API_URL if using CDN/different domain
- [ ] Ensure PostgreSQL is accessible
- [ ] Set NODE_ENV=production
- [ ] Use a process manager (PM2, systemd, Docker)
- [ ] Enable HTTPS/SSL
- [ ] Set up proper logging
- [ ] Configure database backups
- [ ] Set up monitoring and alerts

## Example Docker Deployment

```dockerfile
FROM node:18-alpine

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm install --production

# Build frontend
COPY . .
RUN npm run build

# Expose port
EXPOSE 5000

# Start backend
CMD ["npm", "start"]
```

```bash
# Build and run
docker build -t distributer-tracker .
docker run -p 5000:5000 -e DATABASE_URL=postgresql://... distributer-tracker
```

## Scaling Considerations

For high-traffic environments:

1. **Separate services** - Put frontend on CDN, backend on separate server
2. **Database replication** - Set up PostgreSQL replication
3. **Caching** - Add Redis for session/data caching
4. **Load balancing** - Use load balancer (nginx, HAProxy)
5. **Monitoring** - Set up performance monitoring

See [INTEGRATION.md](./INTEGRATION.md) for more technical details.
