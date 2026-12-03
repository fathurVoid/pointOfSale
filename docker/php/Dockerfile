FROM php:8.5-cli

RUN apt-get update && apt-get install -y --no-install-recommends \
      git \
      unzip \
      curl \
      libpq-dev \
      libzip-dev \
      libicu-dev \
      libcurl4-openssl-dev \
      libonig-dev \
      libxml2-dev \
    && docker-php-ext-install pdo_pgsql pgsql mbstring xml intl bcmath zip \
    && rm -rf /var/lib/apt/lists/*

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

COPY docker/php/php.ini /usr/local/etc/php/conf.d/99-pos.ini
COPY docker/php/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

WORKDIR /var/www/html

ENTRYPOINT ["entrypoint.sh"]
