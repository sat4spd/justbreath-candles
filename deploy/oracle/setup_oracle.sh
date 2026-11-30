#!/usr/bin/env bash
set -euo pipefail

# Oracle Cloud VM setup for justbreath.trivastu.com
# Supports both Oracle Linux (dnf/firewalld) and Ubuntu/Debian (apt-get/ufw).

DOMAIN="justbreath.trivastu.com"
WEB_ROOT="/var/www/justbreath"
APP_DIR="/opt/justbreath-candles"
REPO_URL="https://github.com/sat4spd/justbreath-candles.git"

echo "[1/5] Installing Nginx, Git, and Certbot..."
if command -v apt-get >/dev/null 2>&1; then
  apt-get update -y
  apt-get install -y nginx git certbot python3-certbot-nginx
  NGINX_USER="www-data"
  NGINX_CONF_DIR="/etc/nginx/sites-available"
  NGINX_ENABLED_DIR="/etc/nginx/sites-enabled"
elif command -v dnf >/dev/null 2>&1; then
  dnf install -y epel-release || true
  dnf install -y nginx git certbot python3-certbot-nginx
  NGINX_USER="nginx"
  NGINX_CONF_DIR="/etc/nginx/conf.d"
  NGINX_ENABLED_DIR=""
else
  echo "Unsupported OS package manager."
  exit 1
fi

echo "[2/5] Cloning / updating repository..."
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" pull --ff-only
else
  git clone "$REPO_URL" "$APP_DIR"
fi

echo "[3/5] Syncing website files to $WEB_ROOT..."
mkdir -p "$WEB_ROOT"
cp -r "$APP_DIR/website/." "$WEB_ROOT/"
chown -R "$NGINX_USER:$NGINX_USER" "$WEB_ROOT"
if command -v restorecon >/dev/null 2>&1; then
  chcon -R -t httpd_sys_content_t "$WEB_ROOT" || true
  restorecon -Rv "$WEB_ROOT" || true
fi

echo "[4/5] Configuring Nginx for $DOMAIN..."
if [ -n "$NGINX_ENABLED_DIR" ]; then
  cp "$APP_DIR/deploy/oracle/nginx.conf" "$NGINX_CONF_DIR/$DOMAIN"
  ln -sf "$NGINX_CONF_DIR/$DOMAIN" "$NGINX_ENABLED_DIR/$DOMAIN"
  rm -f "$NGINX_ENABLED_DIR/default"
else
  cp "$APP_DIR/deploy/oracle/nginx.conf" "$NGINX_CONF_DIR/$DOMAIN.conf"
fi
nginx -t
systemctl enable --now nginx
systemctl reload nginx

echo "[5/5] Opening firewall ports 80 & 443 and issuing SSL certificate..."
if command -v firewall-cmd >/dev/null 2>&1; then
  firewall-cmd --permanent --add-service=http || true
  firewall-cmd --permanent --add-service=https || true
  firewall-cmd --reload || true
fi
if command -v ufw >/dev/null 2>&1; then
  ufw allow 80/tcp || true
  ufw allow 443/tcp || true
fi

certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m candles@trivastu.com --redirect || \
  echo "Certbot deferred: ensure DNS A record for $DOMAIN points to this VM IP, then run: sudo certbot --nginx -d $DOMAIN"

echo "Done! Website ready at https://$DOMAIN"
