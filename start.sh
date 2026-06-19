#!/bin/bash

# Script to start both frontend and backend servers
# Requires: Node.js installed, PostgreSQL running

echo "🚀 Starting Uday Food & Beverages Distributer Tracker"
echo ""

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
    echo "📦 Installing dependencies..."
    npm install
    echo ""
fi

# Check for .env file
if [ ! -f ".env" ]; then
    echo "⚠️  Warning: No .env file found"
    echo "   Creating from .env.example..."
    cp .env.example .env
    echo ""
fi

echo "📋 Environment:"
echo "   Frontend: http://localhost:5173"
echo "   Backend API: http://localhost:5000"
echo "   Database: uday_beverages (ensure PostgreSQL is running)"
echo ""

echo "Starting services..."
echo ""

# Start backend in background
echo "🔧 Starting Backend Server (port 5000)..."
npm run server &
BACKEND_PID=$!

# Wait a moment for backend to start
sleep 2

# Start frontend
echo "⚡ Starting Frontend Dev Server (port 5173)..."
npm run dev &
FRONTEND_PID=$!

echo ""
echo "✅ Both services are starting!"
echo ""
echo "Press Ctrl+C to stop both services"
echo ""

# Wait for both processes
wait
