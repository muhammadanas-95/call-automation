# Starts the Laravel API for local development with OPcache on (see dev/php/opcache.ini).
$env:PHP_INI_SCAN_DIR = Join-Path $PSScriptRoot "php"
Set-Location (Join-Path $PSScriptRoot "..")
php artisan serve --host=127.0.0.1 --port=8000
