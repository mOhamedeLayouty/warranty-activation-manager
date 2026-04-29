#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVICE_DIR="$HOME/.config/systemd/user"
SERVICE_FILE="$SERVICE_DIR/wam.service"
ENV_FILE="$ROOT/.env"

say() {
  printf '%s\n' "$*"
}

ask_yes_no() {
  local prompt="$1"
  local default="${2:-y}"
  local suffix="[y/n]"
  local reply=""

  if [[ "$default" == "y" ]]; then
    suffix="[Y/n]"
  elif [[ "$default" == "n" ]]; then
    suffix="[y/N]"
  fi

  while true; do
    read -r -p "$prompt $suffix " reply || true
    reply="${reply:-$default}"
    case "${reply,,}" in
      y|yes) return 0 ;;
      n|no) return 1 ;;
      *) say "Please answer y or n." ;;
    esac
  done
}

ask_value() {
  local prompt="$1"
  local default="${2:-}"
  local reply=""

  if [[ -n "$default" ]]; then
    read -r -p "$prompt [$default] " reply || true
    printf '%s\n' "${reply:-$default}"
  else
    while true; do
      read -r -p "$prompt " reply || true
      if [[ -n "$reply" ]]; then
        printf '%s\n' "$reply"
        return 0
      fi
      say "A value is required."
    done
  fi
}

rand_secret() {
  openssl rand -hex 16
}

sql_escape() {
  printf "%s" "$1" | sed "s/'/''/g"
}

require_sudo() {
  if ! sudo -n true >/dev/null 2>&1; then
    sudo -v
  fi
}

install_node() {
  local need_node=0

  if ! command -v node >/dev/null 2>&1; then
    need_node=1
  else
    local major
    major="$(node -p 'process.versions.node.split(".")[0]')"
    if [[ "$major" -lt 20 ]]; then
      need_node=1
    fi
  fi

  if [[ "$need_node" -eq 0 ]]; then
    return 0
  fi

  say "Installing Node.js 20 from NodeSource."
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
}

install_postgres() {
  sudo apt-get install -y postgresql postgresql-contrib
  sudo systemctl enable --now postgresql
}

install_tesseract() {
  sudo apt-get install -y tesseract-ocr tesseract-ocr-eng tesseract-ocr-ara
}

write_env() {
  local public_base_url="$1"
  local whatsapp_number="$2"
  local database_url="$3"
  local admin_key="$4"
  local auditor_key="$5"
  local pdi_key="$6"
  local sales_key="$7"
  local staff_session_secret="$8"
  local port_value="$9"

  cat > "$ENV_FILE" <<EOF
HOST=0.0.0.0
PORT=$port_value
PUBLIC_BASE_URL=$public_base_url
WHATSAPP_NUMBER=$whatsapp_number
ADMIN_KEY=$admin_key
AUDITOR_KEY=$auditor_key
PDI_KEY=$pdi_key
SALES_KEY=$sales_key
STAFF_SESSION_SECRET=$staff_session_secret
STAFF_SESSION_SECONDS=43200
CLIENT_PRESENCE_TTL_MS=45000
EOF

  if [[ -n "$database_url" ]]; then
    printf 'DATABASE_URL=%s\n' "$database_url" >> "$ENV_FILE"
  fi
}

install_service() {
  mkdir -p "$SERVICE_DIR"
  cat > "$SERVICE_FILE" <<EOF
[Unit]
Description=Warranty Activation Manager
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory="$ROOT"
EnvironmentFile="$ENV_FILE"
ExecStart=/usr/bin/node "$ROOT/server.js"
Restart=always
RestartSec=5
NoNewPrivileges=true

[Install]
WantedBy=default.target
EOF

  systemctl --user daemon-reload
  systemctl --user enable wam.service >/dev/null
}

main() {
  local port_value="3000"
  local public_base_url
  local whatsapp_number
  local use_funnel=1
  local use_postgres=0
  local use_tesseract=0
  local database_url=""
  local db_name="wam"
  local db_user="wam_user"
  local db_password=""
  local admin_key
  local auditor_key
  local pdi_key
  local sales_key
  local staff_session_secret

  say "Warranty Activation Manager installer"
  say "Repo path: $ROOT"

  require_sudo
  sudo apt-get update
  sudo apt-get install -y curl ca-certificates git build-essential

  if ask_yes_no "Install Node.js 20+ if needed?" y; then
    install_node
  fi

  if ask_yes_no "Use Tailscale Funnel for public access?" y; then
    use_funnel=1
  else
    use_funnel=0
  fi

  public_base_url="$(ask_value "Public base URL" "https://your-public-url.example")"
  whatsapp_number="$(ask_value "WhatsApp number" "201001234567")"

  if ask_yes_no "Install PostgreSQL on this machine?" y; then
    use_postgres=1
    install_postgres

    db_name="$(ask_value "PostgreSQL database name" "wam")"
    db_user="$(ask_value "PostgreSQL username" "wam_user")"
    db_password="$(ask_value "PostgreSQL password (leave blank to auto-generate)" "")"
    if [[ -z "$db_password" ]]; then
      db_password="$(rand_secret)"
    fi

    local db_name_sql db_user_sql db_password_sql
    db_name_sql="$(sql_escape "$db_name")"
    db_user_sql="$(sql_escape "$db_user")"
    db_password_sql="$(sql_escape "$db_password")"

    sudo -u postgres psql -v ON_ERROR_STOP=1 <<SQL
DO \$\$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '$db_user_sql') THEN
    EXECUTE format('ALTER ROLE %I WITH LOGIN PASSWORD %L', '$db_user_sql', '$db_password_sql');
  ELSE
    EXECUTE format('CREATE ROLE %I WITH LOGIN PASSWORD %L', '$db_user_sql', '$db_password_sql');
  END IF;
END
\$\$;
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = '$db_name_sql') THEN
    EXECUTE format('CREATE DATABASE %I OWNER %I', '$db_name_sql', '$db_user_sql');
  END IF;
END
\$\$;
SQL

    database_url="postgresql://$db_user:$db_password@localhost:5432/$db_name"
  fi

  if ask_yes_no "Install Tesseract OCR with Arabic language support?" y; then
    use_tesseract=1
    install_tesseract
  fi

  admin_key="$(ask_value "Admin key" "$(rand_secret)")"
  auditor_key="$(ask_value "Auditor key" "$(rand_secret)")"
  pdi_key="$(ask_value "PDI key" "$(rand_secret)")"
  sales_key="$(ask_value "Sales key" "$(rand_secret)")"
  staff_session_secret="$(ask_value "Staff session secret" "$(rand_secret)")"

  write_env "$public_base_url" "$whatsapp_number" "$database_url" "$admin_key" "$auditor_key" "$pdi_key" "$sales_key" "$staff_session_secret" "$port_value"

  say "Installing app dependencies."
  npm --prefix "$ROOT" ci

  if ask_yes_no "Install and enable the systemd user service?" y; then
    install_service
    if ask_yes_no "Enable lingering so the service can start at boot without login?" y; then
      loginctl enable-linger "$USER" >/dev/null 2>&1 || true
    fi
    systemctl --user restart wam.service
  fi

  say ""
  say "Installation complete."
  say "Environment file: $ENV_FILE"
  say "Admin key: $admin_key"
  say "Auditor key: $auditor_key"
  say "PDI key: $pdi_key"
  say "Sales key: $sales_key"
  if [[ -n "$database_url" ]]; then
    say "DATABASE_URL: $database_url"
  fi
  if [[ "$use_postgres" -eq 1 ]]; then
    say "PostgreSQL installed locally."
  fi
  if [[ "$use_tesseract" -eq 1 ]]; then
    say "Tesseract OCR installed locally."
  fi
  if [[ "$use_funnel" -eq 1 ]]; then
    say "Funnel selected. Make sure the public base URL matches the Funnel URL."
  fi
}

main "$@"
