# Stampify — Deployment Guide

This project uses **Next.js `output: 'standalone'`** for self-contained Node.js server deployment.

---

## 1. Prerequisites

- **Node.js 20+** (LTS)
- **Supabase project** (PostgreSQL + Realtime)
- **Server** with public IP / domain (HTTPS required for PWA, Wallet, Service Worker)

---

## 2. Supabase Setup (One-time)

1. Create Supabase project at https://supabase.com
2. Go to **SQL Editor** → run `supabase-migration.sql` (creates tables, RLS, triggers, RPC functions)
3. Get credentials from **Settings → API**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`

---

## 3. Environment Variables

Create `.env.local` on the server (or in your CI/CD secrets):

```bash
# === REQUIRED ===
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...

# Base URL of your deployed app (HTTPS!)
NEXT_PUBLIC_BASE_URL=https://stampify.yourdomain.cz

# Staff/Admin PINs (change from defaults!)
NEXT_PUBLIC_STAFF_PIN=1234
NEXT_PUBLIC_ADMIN_PIN=9999

# === EMAIL (Newsletter / Welcome) ===
# Using Seznam Email Profi (smtp.seznam.cz)
SMTP_HOST=smtp.seznam.cz
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=info@yourdomain.cz
SMTP_PASS=your-email-password
SMTP_FROM_NAME="Stampify"
SMTP_FROM_EMAIL=info@yourdomain.cz

# === OPTIONAL: Apple Wallet (.pkpass signing) ===
# Get from Apple Developer → Certificates → Pass Type ID
APPLE_PASS_TYPE_ID=pass.cz.yourdomain.stampify
APPLE_TEAM_ID=YOUR_TEAM_ID
APPLE_PASS_CERT_PEM="-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----"
APPLE_PASS_KEY_PEM="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
APPLE_WWDR_CERT_PEM="-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----"

# === OPTIONAL: Google Wallet ===
# Google Cloud → Wallet API → Service Account
GOOGLE_WALLET_ISSUER_ID=3388000000000000000
GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL=wallet@project.iam.gserviceaccount.com
GOOGLE_WALLET_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
```

> **⚠️ Security**: Never commit `.env.local`. Use your server's secret manager or CI/CD encrypted vars.

---

## 4. Build Locally (or in CI)

```bash
cd /path/to/karticky
npm ci
npm run build
```

This produces:
```
.next/
├── standalone/          ← 🎯 DEPLOY THIS FOLDER
│   ├── server.js        ← Node entry point
│   ├── .next/           ← Static assets + server bundles
│   └── node_modules/    ← Production deps only
├── static/              ← Static files (copy to CDN or serve via nginx)
└── public/              ← manifest.json, sw.js, icons
```

---

## 5. Deploy to Server

### Option A: Manual (scp/rsync)

```bash
# On your local machine
rsync -avz --delete .next/standalone/ user@server:/var/www/stampify/
rsync -avz --delete public/ user@server:/var/www/stampify/public/
rsync -avz --delete .next/static/ user@server:/var/www/stampify/.next/static/
scp .env.local user@server:/var/www/stampify/.env.local
```

### Option B: GitHub Actions → Server (example)

```yaml
# .github/workflows/deploy.yml
name: Deploy
on:
  push:
    branches: [main]
jobs:
  build-deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20', cache: 'npm' }
      - run: npm ci && npm run build
      - name: Deploy via rsync
        uses: burnett01/rsync-deployments@6.0.0
        with:
          switches: -avz --delete
          path: .next/standalone/
          remote_path: /var/www/stampify/
          remote_host: ${{ secrets.SSH_HOST }}
          remote_user: ${{ secrets.SSH_USER }}
          remote_key: ${{ secrets.SSH_KEY }}
      - name: Copy static assets
        run: |
          rsync -avz --delete public/ ${{ secrets.SSH_USER }}@${{ secrets.SSH_HOST }}:/var/www/stampify/public/
          rsync -avz --delete .next/static/ ${{ secrets.SSH_USER }}@${{ secrets.SSH_HOST }}:/var/www/stampify/.next/static/
```

---

## 6. Run on Server (systemd)

Create `/etc/systemd/system/stampify.service`:

```ini
[Unit]
Description=Stampify Next.js App
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/var/www/stampify
Environment=NODE_ENV=production
EnvironmentFile=/var/www/stampify/.env.local
ExecStart=/usr/bin/node server.js
Restart=on-failure
RestartSec=5
StandardOutput=journal
StandardError=journal

# Security hardening
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/var/www/stampify

[Install]
WantedBy=multi-user.target
```

Enable and start:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now stampify
sudo systemctl status stampify
```

App runs on **http://localhost:3000** (internal).

---

## 7. Reverse Proxy (Nginx + HTTPS)

```nginx
# /etc/nginx/sites-available/stampify
server {
    listen 80;
    server_name stampify.yourdomain.cz;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name stampify.yourdomain.cz;

    ssl_certificate /etc/letsencrypt/live/stampify.yourdomain.cz/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/stampify.yourdomain.cz/privkey.pem;

    # Security headers
    add_header X-Content-Type-Options nosniff;
    add_header X-Frame-Options DENY;
    add_header Referrer-Policy strict-origin-when-cross-origin;

    # PWA / Service Worker
    location /sw.js {
        proxy_pass http://127.0.0.1:3000;
        add_header Cache-Control "no-cache, no-store, must-revalidate";
        add_header Content-Type "application/javascript; charset=utf-8";
    }

    # Static assets (Next.js build output)
    location /_next/static/ {
        alias /var/www/stampify/.next/static/;
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # Public folder (manifest, icons, etc.)
    location /public/ {
        alias /var/www/stampify/public/;
        expires 1y;
        add_header Cache-Control "public";
    }

    # Everything else → Next.js server
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        
        # WebSocket support for Supabase Realtime
        proxy_read_timeout 86400;
    }
}
```

Enable:

```bash
sudo ln -s /etc/nginx/sites-available/stampify /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d stampify.yourdomain.cz
```

---

## 8. Verify Deployment

| URL | Should Work |
|-----|-------------|
| `https://stampify.yourdomain.cz/` | Homepage with demo cards |
| `https://stampify.yourdomain.cz/register` | New card registration |
| `https://stampify.yourdomain.cz/find` | Find existing card |
| `https://stampify.yourdomain.cz/staff` | POS scanner (PIN: 1234) |
| `https://stampify.yourdomain.cz/admin` | Admin dashboard (PIN: 9999) |
| `https://stampify.yourdomain.cz/12345` | Customer card view |
| `https://stampify.yourdomain.cz/manifest.json` | PWA manifest |
| `https://stampify.yourdomain.cz/sw.js` | Service Worker |

---

## 9. Apple/Google Wallet Notes

- **Apple**: Requires paid Apple Developer Account ($99/yr), Pass Type ID certificate, WWDR intermediate cert. Without these, Apple Wallet shows JSON preview only.
- **Google**: Requires Google Cloud project with Wallet API enabled, Service Account with `wallet_object.issuer` role. Without these, shows save URL template only.
- **Both**: Need `NEXT_PUBLIC_BASE_URL` set to your **HTTPS** production URL for logo/hero image endpoints.

---

## 10. Common Issues

| Problem | Fix |
|---------|-----|
| `supabase-migration.sql` not run | Run in Supabase SQL Editor |
| Realtime not working | Check Nginx `proxy_read_timeout` and WebSocket upgrade headers |
| Service Worker 404 | Ensure `/sw.js` served with `Content-Type: application/javascript` |
| Wallet pass fails | Verify certs/keys in `.env.local`, check server logs |
| Offline queue not syncing | Verify HTTPS (required for SW), check browser DevTools → Application → Service Worker |
| `NEXT_PUBLIC_BASE_URL` wrong | Must match exact production URL (no trailing slash) |

---

## 11. Updates

```bash
# On server
cd /var/www/stampify
git pull origin main   # if using git deploy
# OR replace .next/standalone/, public/, .next/static/ via rsync
sudo systemctl restart stampify
```

---

## 12. Monitoring

```bash
# Logs
sudo journalctl -u stampify -f

# Health check
curl -f https://stampify.yourdomain.cz/api/staff/auth  # should return 401 (unauthenticated)
```

---

**That's it!** Your Stampify instance should now run as a production web app with PWA, offline support, Wallet passes, and full multi-tenant admin.