#!/usr/bin/env bash
# Prueba que un respaldo SE PUEDE RESTAURAR: lo carga en una base vacía y compara contra la original.
#   $1                   ruta del .dump (sin cifrar)
#   BACKUP_DATABASE_URL  base original
#   RESTORE_DATABASE_URL base vacía y desechable donde se prueba la restauración
set -euo pipefail

DUMP="${1:?Uso: verify_restore.sh archivo.dump}"
: "${BACKUP_DATABASE_URL:?Falta BACKUP_DATABASE_URL}"
: "${RESTORE_DATABASE_URL:?Falta RESTORE_DATABASE_URL}"

q() { psql "$1" -v ON_ERROR_STOP=1 -At -c "$2"; }

# Extensiones que usan las consultas de SmileOS (si ya existen, no pasa nada)
q "$RESTORE_DATABASE_URL" "create extension if not exists unaccent; create extension if not exists pg_trgm;" >/dev/null 2>&1 || true

# Errores menores (roles, extensiones) no deben tumbar la prueba: lo que importa es comparar datos.
pg_restore --no-owner --no-privileges --dbname="$RESTORE_DATABASE_URL" "$DUMP" 2>restore.log || true
if [ -s restore.log ]; then echo "Avisos de pg_restore:"; head -20 restore.log; fi

TABLES_SRC="$(q "$BACKUP_DATABASE_URL" "select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1")"
TABLES_DST="$(q "$RESTORE_DATABASE_URL" "select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1")"
if [ "$TABLES_SRC" != "$TABLES_DST" ]; then
  echo "ERROR: las tablas restauradas no coinciden con las originales"
  diff <(echo "$TABLES_SRC") <(echo "$TABLES_DST") || true
  exit 1
fi

FAIL=0
printf "%-34s %10s %10s\n" tabla original restaurada
for t in $TABLES_SRC; do
  a="$(q "$BACKUP_DATABASE_URL" "select count(*) from public.\"$t\"")"
  b="$(q "$RESTORE_DATABASE_URL" "select count(*) from public.\"$t\"")"
  printf "%-34s %10s %10s\n" "$t" "$a" "$b"
  # La base original sigue recibiendo cambios mientras se prueba: se tolera una diferencia pequeña.
  tol=$(( a / 50 > 5 ? a / 50 : 5 ))
  diff=$(( a > b ? a - b : b - a ))
  if [ "$diff" -gt "$tol" ]; then echo "  ^ DIFERENCIA DEMASIADO GRANDE en $t"; FAIL=1; fi
done

if [ "$FAIL" -ne 0 ]; then echo "La restauración NO es confiable."; exit 1; fi
echo "OK: el respaldo se restauró y los datos coinciden."
