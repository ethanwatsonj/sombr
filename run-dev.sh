#!/bin/bash
# Run once Shell is available on this Mac:
set -euo pipefail
cd "$(dirname "$0")"
npm install
npm run dev
