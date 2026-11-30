#!/usr/bin/env bash
set -euo pipefail

# Oracle Cloud VM setup for justbreath.trivastu.com (Ubuntu/Debian)
# Usage:
#   1. Point DNS A record for justbreath.trivastu.com -> <ORACLE_VM_PUBLIC_IP>
#   2. Ensure Oracle Cloud VCN Security List allows Ingress TCP 80 and 443
#   3. Run: sudo bash deploy/oracle/setup_oracle.sh

DOMAIN="justbreath.trivastu.com"
WEB_ROOT="/var/www/justbreath"
APP_DIR="/opt/justbreath-candles"
REPO_URL="https://github.com/sat4spd/justbreath-candles.git"

echo "[1/5] Installing Nginx, Git, and Certbot..."
apt-get update -y
apt-get install -y nginx git certbot python3-certbot-nginx

echo "[2/5] Cloning / updating repository..."
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" pull --ff-only
else
  git clone "$REPO_URL" "$APP_DIR"
fi

echo "[3/5] Syncing website files to $WEB_ROOT..."
mkdir -p "$WEB_ROOT"
cp -r "$APP_DIR/website/." "$WEB_ROOT/"
chown -R www-data:www-data "$WEB_ROOT"

echo "[4/5] Configuring Nginx for $DOMAIN..."
cp "$APP_DIR/deploy/oracle/nginx.conf" "/etc/nginx/sites-available/$DOMAIN"
ln -sf "/etc/nginx/sites-available/$DOMAIN" "/etc/nginx/sites-enabled/$DOMAIN"
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

echo "[5/5] Opening firewall ports 80 & 443 and issuing SSL certificate..."
if command -v ufw >/dev/null 2>&1; then
  ufw allow 80/tcp || true
  ufw allow 443/tcp || true
fi
iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT || true
iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT || true

certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m candles@trivastu.com --redirect || \
  echo "Certbot skipped/deferred: ensure DNS A record for $DOMAIN points to this VM IP, then run: sudo certbot --nginx -d $DOMAIN"

echo "Done! Website ready at https://$DOMAIN"
