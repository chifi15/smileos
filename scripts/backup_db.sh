#!/usr/bin/env bash
# Respaldo cifrado de la base de datos de SmileOS.
#   BACKUP_DATABASE_URL  URI de Postgres (en Supabase: la del "Session pooler", no la directa)
#   BACKUP_PASSPHRASE    contraseña con la que se cifra el archivo (guárdala fuera de GitHub también)
#   OUT_DIR              carpeta de salida (por defecto: backups)
# Deja dos archivos: smileos-<fecha>.dump (sin cifrar, solo para verificar) y .dump.gpg (el respaldo).
set -euo pipefail

: "${BACKUP_DATABASE_URL:?Falta BACKUP_DATABASE_URL}"
: "${BACKUP_PASSPHRASE:?Falta BACKUP_PASSPHRASE}"
OUT_DIR="${OUT_DIR:-backups}"
STAMP="$(date -u +%Y%m%d-%H%M%S)"
mkdir -p "$OUT_DIR"
DUMP="$OUT_DIR/smileos-$STAMP.dump"

# Solo el esquema public: ahí viven todas las tablas de SmileOS.
pg_dump "$BACKUP_DATABASE_URL" \
  --format=custom --compress=9 --no-owner --no-privileges --schema=public \
  --file="$DUMP"

gpg --batch --yes --pinentry-mode loopback --symmetric --cipher-algo AES256 \
  --passphrase "$BACKUP_PASSPHRASE" --output "$DUMP.gpg" "$DUMP"

echo "$DUMP"
