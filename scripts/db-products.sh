#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/.."
sqlite3 ./backend/abarrotes.db "SELECT id,name,category,price,stock FROM products ORDER BY rowid DESC LIMIT 20;"
