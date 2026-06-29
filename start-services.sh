#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Load backend environment so local OAuth, LLM, and API settings stay aligned.
if [[ -f "$ROOT_DIR/backend/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  . "$ROOT_DIR/backend/.env"
  set +a
fi

export GMAIL_REDIRECT_URI="${GMAIL_REDIRECT_URI:-http://localhost:3001/api/email-integrations/oauth/callback}"
export RFQ_LLM_MAX_RETRIES="${RFQ_LLM_MAX_RETRIES:-4}"
export RFQ_LLM_RETRY_BASE_MS="${RFQ_LLM_RETRY_BASE_MS:-2000}"
export RFQ_EXTRACT_DELAY_MS="${RFQ_EXTRACT_DELAY_MS:-1000}"
export RFQ_LLM_FALLBACK_ORDER="${RFQ_LLM_FALLBACK_ORDER:-gemini,cerebras,groq}"
export BACKEND_RFQ_PIPELINE_INTERVAL_MS="${BACKEND_RFQ_PIPELINE_INTERVAL_MS:-120000}"
export FRONTEND_URL="${FRONTEND_URL:-http://localhost:3000}"
export INTERNAL_API_KEY="${INTERNAL_API_KEY:-dev-internal-key}"
export TEST_INTERNAL_TENANT_ID="${TEST_INTERNAL_TENANT_ID:-cmmvzc6z60003bze8i4uhs03l}"
export ENABLE_ITEM_INTELLIGENCE="${ENABLE_ITEM_INTELLIGENCE:-true}"
export ENABLE_SYNC_SCHEDULER="${ENABLE_SYNC_SCHEDULER:-false}"
export FOLLOW_LOGS="${FOLLOW_LOGS:-true}"

exec "$ROOT_DIR/scripts/manage-services.sh" start "$@"
