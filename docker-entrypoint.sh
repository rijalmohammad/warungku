#!/bin/sh
set -e

echo "=== WarungKu Startup ==="

# Run Prisma migrations
echo "Running Prisma migrations..."
npx prisma migrate deploy --schema server/prisma/schema.prisma

# Run seed (idempotent)
echo "Running seed..."
npx tsx server/prisma/seed.ts

# Start the application
echo "Starting WarungKu server..."
exec node server/dist/main.js
