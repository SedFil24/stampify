#!/bin/bash
set -euo pipefail

echo "📦 Instaluji závislosti..."
npm ci

echo "🏗️ Builduju produkci..."
npm run build

echo "🚀 Spouštím server na portu 3000..."
exec npm start