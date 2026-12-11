#!/usr/bin/env bash
# Copia de seguridad de la base de datos (formato comprimido de PostgreSQL).
#
# Uso:   scripts/backup.sh [carpeta_destino]
# Toma la conexión de la variable DATABASE_URL (o del archivo .env) y guarda
#   <carpeta>/gestion-AAAA-MM-DD_HHMM.dump
# y conserva solo las últimas BACKUP_CONSERVAR copias (por defecto 30).
#
# Necesita pg_dump instalado, de la misma versión de PostgreSQL que la base o más nueva
# (Neon indica su versión en el panel del proyecto).
set -euo pipefail
cd "$(dirname "$0")/.."

DESTINO="${1:-backups}"
CONSERVAR="${BACKUP_CONSERVAR:-30}"

if [ -z "${DATABASE_URL:-}" ] && [ -f .env ]; then
  DATABASE_URL="$(grep -E '^DATABASE_URL=' .env | head -n1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//')"
fi
if [ -z "${DATABASE_URL:-}" ]; then
  echo "Falta DATABASE_URL (definila en el entorno o en el archivo .env)." >&2
  exit 1
fi
command -v pg_dump >/dev/null 2>&1 || { echo "No se encontró pg_dump. Instalá las herramientas de cliente de PostgreSQL." >&2; exit 1; }

# pg_dump no entiende el parámetro ?schema=... que usa Prisma: se lo sacamos.
URL="$(printf '%s' "$DATABASE_URL" | sed -E 's/([?&])schema=[^&]*&?/\1/; s/[?&]$//')"

mkdir -p "$DESTINO"
chmod 700 "$DESTINO" 2>/dev/null || true
ARCHIVO="$DESTINO/gestion-$(date +%F_%H%M).dump"

pg_dump --format=custom --no-owner --no-privileges --file="$ARCHIVO.tmp" "$URL"
mv "$ARCHIVO.tmp" "$ARCHIVO"
chmod 600 "$ARCHIVO" 2>/dev/null || true

# Verificación: el archivo tiene que poder leerse y tener las tablas principales.
if ! pg_restore --list "$ARCHIVO" | grep -q 'TABLE public ventas '; then
  echo "La copia se generó pero no parece completa. Revisala: $ARCHIVO" >&2
  exit 1
fi

# Dejar solo las últimas N copias.
ls -1t "$DESTINO"/gestion-*.dump 2>/dev/null | tail -n +"$((CONSERVAR + 1))" | while read -r viejo; do rm -f -- "$viejo"; done

echo "Copia guardada: $ARCHIVO ($(du -h "$ARCHIVO" | cut -f1))"
