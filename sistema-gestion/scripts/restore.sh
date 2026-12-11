#!/usr/bin/env bash
# Restaura una copia de seguridad hecha con scripts/backup.sh.
#
# Uso:   scripts/restore.sh archivo.dump [--si]
# REEMPLAZA todo el contenido de la base indicada por DATABASE_URL (o .env) con el de la copia.
# Pide confirmación escribiendo el nombre de la base, salvo que se use --si.
# Recomendación: probar primero en una base vacía de prueba, nunca directamente en la de producción.
set -euo pipefail
cd "$(dirname "$0")/.."

ARCHIVO="${1:-}"
CONFIRMADO="${2:-}"
[ -n "$ARCHIVO" ] && [ -f "$ARCHIVO" ] || { echo "Uso: scripts/restore.sh archivo.dump [--si]" >&2; exit 1; }

if [ -z "${DATABASE_URL:-}" ] && [ -f .env ]; then
  DATABASE_URL="$(grep -E '^DATABASE_URL=' .env | head -n1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//')"
fi
[ -n "${DATABASE_URL:-}" ] || { echo "Falta DATABASE_URL." >&2; exit 1; }
command -v pg_restore >/dev/null 2>&1 || { echo "No se encontró pg_restore." >&2; exit 1; }

URL="$(printf '%s' "$DATABASE_URL" | sed -E 's/([?&])schema=[^&]*&?/\1/; s/[?&]$//')"
# Nombre de la base y servidor, sin mostrar la contraseña.
SIN_CLAVE="$(printf '%s' "$URL" | sed -E 's#^[a-z]+://[^@]*@##; s#\?.*$##')"
BASE="${SIN_CLAVE##*/}"

echo "Se va a REEMPLAZAR el contenido de la base «$BASE» (servidor: ${SIN_CLAVE%%/*})"
echo "con la copia: $ARCHIVO"
if [ "$CONFIRMADO" != "--si" ]; then
  printf 'Para continuar escribí el nombre de la base (%s): ' "$BASE"
  read -r RESP
  [ "$RESP" = "$BASE" ] || { echo "Cancelado. No se cambió nada."; exit 1; }
fi

pg_restore --clean --if-exists --no-owner --no-privileges --exit-on-error --single-transaction --dbname="$URL" "$ARCHIVO"
echo "Listo: la base «$BASE» quedó como estaba cuando se hizo la copia."
