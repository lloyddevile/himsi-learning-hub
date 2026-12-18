#!/bin/sh
set -eu

PORT="${PORT:-10000}"
export SERVER_HOST="${SERVER_HOST:-0.0.0.0}"
export SERVER_PORT="${SERVER_PORT:-$PORT}"
export APP_URL="${APP_URL:-${RENDER_EXTERNAL_URL:-http://localhost:3000}}"

exec ./rust-backend/target/release/himsi-learning-hub
