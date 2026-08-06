#!/bin/bash
# Clawd ONESHOT gate test script
# Usage:
#   bash test-oneshot-gate.sh               # test all 5 states, 6s apart
#   bash test-oneshot-gate.sh error         # test error only
#   bash test-oneshot-gate.sh notification
#   bash test-oneshot-gate.sh sweeping
#   bash test-oneshot-gate.sh attention
#   bash test-oneshot-gate.sh carrying
#   bash test-oneshot-gate.sh all 10        # test all, 10s apart
#
# Test scenarios:
#   1) Turn the matching row off in the Animation Map → run the script → the
#      pet should NOT play that animation (gate works)
#   2) Turn the switch back on → run the script → the pet should play it
#      again (reverse check)

STATE=${1:-all}
DELAY=${2:-6}
AGENT=${3:-claude-code}
URL="http://127.0.0.1:23333/state"

# state → event mapping (matches the event names in agents/claude-code.js)
get_event() {
  case $1 in
    error)        echo "PostToolUseFailure" ;;
    notification) echo "Notification" ;;
    sweeping)     echo "PreCompact" ;;
    attention)    echo "Stop" ;;
    carrying)     echo "WorktreeCreate" ;;
    *) echo "" ;;
  esac
}

send_state() {
  local state=$1
  local event=$(get_event "$state")
  local sid="test-${state}-$(date +%s)"
  local payload="{\"state\":\"$state\",\"event\":\"$event\",\"session_id\":\"$sid\",\"agent_id\":\"$AGENT\"}"
  printf "→ [%-13s] event=%-20s " "$state" "$event"
  curl -s -X POST "$URL" -H "Content-Type: application/json" -d "$payload" -w "HTTP %{http_code}\n"
}

# Health check
if ! curl -s "$URL" | grep -q '"ok":true'; then
  echo "✗ Clawd service is not running (expected 127.0.0.1:23333). Run npm start first"
  exit 1
fi

if [ "$STATE" = "all" ]; then
  echo "=== Clawd ONESHOT gate full test: 5 states, ${DELAY}s apart ==="
  for s in error notification sweeping attention carrying; do
    send_state "$s"
    sleep "$DELAY"
  done
  echo "=== Done ==="
else
  event=$(get_event "$STATE")
  if [ -z "$event" ]; then
    echo "✗ Unknown state: $STATE"
    echo "  Valid values: error | notification | sweeping | attention | carrying | all"
    exit 1
  fi
  send_state "$STATE"
fi
