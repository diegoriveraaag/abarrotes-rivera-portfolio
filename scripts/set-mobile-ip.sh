#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/.."

ip="$(ipconfig getifaddr en0 || ipconfig getifaddr en1)"
if [[ -z "$ip" ]]; then
  echo "No se pudo detectar IP local."
  exit 1
fi

sed -i '' -E "s|const API_BASE_URL = \"http://[^\"]+:4000\";|const API_BASE_URL = \"http://${ip}:4000\";|" ./mobile-app/App.js

echo "API móvil actualizada a: http://${ip}:4000"
