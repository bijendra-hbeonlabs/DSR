# HBEONLABS Production Deployment Guide
**Server:** `66.116.227.217`
**Frontend:** http://66.116.227.217:3004
**Backend API:** http://66.116.227.217:5002

---

## Prerequisites (install on server once)

```bash
# Node.js 20.x
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# PM2 process manager
npm install -g pm2

# MySQL Server
sudo apt-get install -y mysql-server
sudo systemctl start mysql
```

---

## Step 1: Setup MySQL Database

```bash
sudo mysql -u root -p
```

```sql
CREATE DATABASE IF NOT EXISTS hbeonlabs_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'hbeonuser'@'localhost' IDENTIFIED BY 'Bijendra@2026';
GRANT ALL PRIVILEGES ON hbeonlabs_db.* TO 'hbeonuser'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

---

## Step 2: Upload Your Code

Upload the project folder to the server (e.g. via FileZilla, `scp`, or `git clone`).

```bash
# Or clone from your repo:
git clone <your-repo-url> /var/www/hbeonlabs
cd /var/www/hbeonlabs
```

---

## Step 3: Install Dependencies

```bash
npm install
```

---

## Step 4: Build the Frontend

> ⚠️ **CRITICAL**: The `NEXT_PUBLIC_API_URL` is **baked into the JS bundle at build time**. You MUST set it before running `npm run build`.

```bash
NEXT_PUBLIC_API_URL=http://66.116.227.217:5002/api NODE_ENV=production npm run build
```

---

## Step 5: Start with PM2

```bash
pm2 start ecosystem.config.js --env production
pm2 save
pm2 startup   # Copy & run the output command to auto-start on reboot
```

---

## Step 6: Verify

| Check | URL |
|-------|-----|
| Frontend | http://66.116.227.217:3004 |
| Backend health | http://66.116.227.217:5002/health |

### Default Credentials
| Role | Username | Password |
|------|----------|----------|
| Super Admin | `superadmin` | `Hbeonlabs@2026` |
| Admin | `admin` | `Hbeonlabs@2026` |
| Manager | `manager` | `Hbeonlabs@2026` |
| Employee | `employee` | `Hbeonlabs@2026` |

---

## Quick Redeploy (after code changes)

```bash
# Pull latest code
git pull

# Rebuild frontend (always include the env var!)
NEXT_PUBLIC_API_URL=http://66.116.227.217:5002/api NODE_ENV=production npm run build

# Restart services
pm2 restart all
```

Or use the included script:
```bash
chmod +x deploy.sh
./deploy.sh
```

---

## PM2 Commands

```bash
pm2 status          # Check service health
pm2 logs            # View live logs
pm2 logs ems-backend    # View backend logs only
pm2 logs ems-frontend   # View frontend logs only
pm2 restart all     # Restart all services
pm2 stop all        # Stop all services
```

---

## How the API Connection Works

```
Browser (port 3004)
    │
    │  fetch("http://66.116.227.217:5002/api/...")
    │  (NEXT_PUBLIC_API_URL baked in at build time)
    │
    └──► Express Backend (port 5002)
              │
              └──► MySQL Database (port 3306)
```

The `NEXT_PUBLIC_API_URL=http://66.116.227.217:5002/api` value is embedded into
the JavaScript bundle during `npm run build`. All browser-side API calls go
directly to the backend port 5002.

The Next.js rewrite proxy (`/api/*` → port 5002) in `next.config.mjs` acts as 
a server-side fallback for SSR requests that happen on the Next.js server itself.

---

## Troubleshooting

### Data not showing in browser
1. Check backend is running: `pm2 status`
2. Check backend logs: `pm2 logs ems-backend`
3. Confirm MySQL is running: `sudo systemctl status mysql`
4. Test the API directly: `curl http://66.116.227.217:5002/health`
5. Make sure the build was done with the correct `NEXT_PUBLIC_API_URL`

### CORS errors in browser console
- Ensure the frontend URL `http://66.116.227.217:3004` is in the CORS whitelist in `server/server.js`

### Port already in use
```bash
sudo lsof -i :5002   # find process using port 5002
sudo lsof -i :3004   # find process using port 3004
pm2 delete all && pm2 start ecosystem.config.js --env production
```
