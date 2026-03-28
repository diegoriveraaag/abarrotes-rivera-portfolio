#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

cleanup() {
  if [[ -n "${BACKEND_PID:-}" ]]; then
    kill "$BACKEND_PID" >/dev/null 2>&1 || true
  fi
}

if curl -s -o /dev/null http://localhost:4000/api/health; then
  echo "Backend ya está activo en http://localhost:4000"
else
  echo "Iniciando backend..."
  npm --prefix ./backend run start &
  BACKEND_PID=$!

  echo "Esperando backend en puerto 4000..."
  for _ in {1..20}; do
    if curl -s -o /dev/null http://localhost:4000/api/health; then
      break
    fi
    sleep 1
  done

  if ! curl -s -o /dev/null http://localhost:4000/api/health; then
    echo "No se pudo iniciar el backend en puerto 4000."
    cleanup
    exit 1
  fi
fi

trap cleanup EXIT INT TERM

echo "Iniciando Expo (mobile)..."
npm run mobile:start
