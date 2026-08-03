#!/bin/bash
set -e

echo "=========================================="
echo "Starting Clean DSR Deployment"
echo "=========================================="

echo "Stopping existing services in PM2..."
pm2 delete ems-frontend 2>/dev/null || true
pm2 delete ems-backend 2>/dev/null || true
pm2 delete dsr-frontend 2>/dev/null || true
pm2 delete dsr-backend 2>/dev/null || true

echo "Freeing ports 3004 and 5002..."
npx --yes kill-port 3004 5002 2>/dev/null || true

echo "Installing node dependencies..."
pnpm install --frozen-lockfile || pnpm install

echo "Building the frontend application..."
pnpm build

echo "Starting applications in PM2 using ecosystem configuration..."
pm2 start ecosystem.config.js --env production

echo "Saving PM2 list..."
pm2 save

echo "Checking PM2 status..."
pm2 status

