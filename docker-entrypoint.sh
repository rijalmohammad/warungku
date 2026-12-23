#!/bin/sh
set -e

echo "=== WarungKu Startup ==="

# 1. Wait for database to be ready (optional, Railway usually handles this)
echo "Waiting for database..."
for i in $(seq 1 30); do
  if npx prisma db execute --schema server/prisma/schema.prisma --stdin <<< "SELECT 1" 2>/dev/null; then
    echo "Database is ready."
    break
  fi
  echo "Database not ready yet, retrying... ($i/30)"
  sleep 2
done

# 2. Run Prisma migrations
echo "Running Prisma migrations..."
npx prisma migrate deploy --schema server/prisma/schema.prisma

# 3. Run seed (idempotent)
echo "Running seed..."
npx tsx server/prisma/seed.ts

# 4. Start the application
echo "Starting WarungKu server..."
exec node server/dist/main.js
