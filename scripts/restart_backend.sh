#!/usr/bin/env bash
set -euo pipefail

# Use correct DB URL
export DATABASE_URL="postgresql://postgres:postgres@localhost:5432/quotebot_db"
echo "Using DATABASE_URL=$DATABASE_URL"

# Kill any process listening on port 3001
PIDS=$(lsof -ti tcp:3001 || true)
if [ -n "$PIDS" ]; then
  echo "Killing pids: $PIDS"
  kill -9 $PIDS || true
else
  echo "No process on port 3001"
fi

# Ensure runlogs dir
mkdir -p .runlogs
rm -f .runlogs/backend.log .runlogs/backend.pid || true

# Apply prisma migrations and generate client
cd backend
echo "Running prisma migrate deploy..."
npx prisma migrate deploy --schema=prisma/schema.prisma

echo "Running prisma generate..."
npx prisma generate --schema=prisma/schema.prisma

# Build backend
echo "Building backend..."
npm run build

# Start backend in background and record pid
echo "Starting backend (prod)..."
nohup bash -lc 'npm run start:prod' > ../.runlogs/backend.log 2>&1 &
echo $! > ../.runlogs/backend.pid

sleep 4

echo "--- backend log (tail 200) ---"
if [ -f ../.runlogs/backend.log ]; then
  tail -n 200 ../.runlogs/backend.log
else
  echo 'no backend log yet'
fi

# Print pid file
if [ -f ../.runlogs/backend.pid ]; then
  echo "backend pid: $(cat ../.runlogs/backend.pid)"
fi
