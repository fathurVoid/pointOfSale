#!/bin/sh
set -e

cd /var/www/html

if [ -z "$APP_KEY" ]; then
  echo "APP_KEY belum diisi. Isi di .env.prod." >&2
  exit 1
fi

php artisan migrate --force --no-interaction
php artisan config:cache --no-interaction

exec php artisan serve --host=0.0.0.0 --port=8000 --no-reload