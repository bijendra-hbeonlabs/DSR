#!/bin/bash
# =============================================================
# HBEONLABS - Production Deployment Script
# Server: 66.116.227.217
# Frontend: http://66.116.227.217:3004
# Backend:  http://66.116.227.217:5002
# =============================================================

set -e  # Exit immediately if any command fails

echo ""
echo "=============================================="
echo "  HBEONLABS Production Deployment"
echo "=============================================="
echo ""

# ── Step 1: Install dependencies ──────────────────
echo "[1/5] Installing dependencies..."
npm install
echo "✓ Dependencies installed"

# ── Step 2: Stop existing PM2 processes ───────────
echo ""
echo "[2/5] Stopping any running PM2 processes..."
pm2 stop ems-backend ems-frontend 2>/dev/null || echo "  (no running processes to stop)"
pm2 delete ems-backend ems-frontend 2>/dev/null || echo "  (no processes to delete)"

# ── Step 3: Seed database (if first time) ─────────
echo ""
echo "[3/5] Seeding database if needed..."
npm run seed 2>/dev/null || node server/seeds/seedDatabase.js 2>/dev/null || echo "  (seed skipped or already done)"

# ── Step 4: Build Next.js frontend ────────────────
echo ""
echo "[4/5] Building Next.js frontend..."
# NEXT_PUBLIC_API_URL must be set here — it gets baked into the JS bundle
NEXT_PUBLIC_API_URL=http://66.116.227.217:5002/api NODE_ENV=production npm run build
echo "✓ Frontend build complete"

# ── Step 5: Start with PM2 ────────────────────────
echo ""
echo "[5/5] Starting services with PM2..."
pm2 start ecosystem.config.js --env production

echo ""
echo "── Saving PM2 process list ──"
pm2 save

echo ""
echo "=============================================="
echo "  ✅ Deployment Complete!"
echo "=============================================="
echo ""
echo "  Frontend: http://66.116.227.217:3004"
echo "  Backend:  http://66.116.227.217:5002"
echo "  Health:   http://66.116.227.217:5002/health"
echo ""
echo "  Default credentials:"
echo "    Super Admin: superadmin / Hbeonlabs@2026"
echo "    Admin:       admin / Hbeonlabs@2026"
echo "    Manager:     manager / Hbeonlabs@2026"
echo "    Employee:    employee / Hbeonlabs@2026"
echo ""
echo "  PM2 commands:"
echo "    pm2 logs          - view live logs"
echo "    pm2 status        - check service health"
echo "    pm2 restart all   - restart all services"
echo ""
