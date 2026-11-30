#!/usr/bin/env bash
# macOS / Linux launcher: builds the frontend and starts the single LAN server.
set -e
cd "$(dirname "$0")"
echo "Army Leave Management System - starting LAN server on port 5050..."
if [ ! -d backend/node_modules ] || [ ! -d frontend/node_modules ]; then
  npm run setup
fi
npm start
