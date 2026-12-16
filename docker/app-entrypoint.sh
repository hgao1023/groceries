#!/bin/sh
set -e

echo "Applying migrations..."
npx prisma migrate deploy

echo "Seeding if the database is empty..."
npm run db:seed

echo "Starting the app on port 3000..."
exec npm run start
