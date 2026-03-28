#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/.."
sqlite3 ./backend/abarrotes.db "SELECT description,saleAmount,date FROM movements ORDER BY date DESC LIMIT 20;"
