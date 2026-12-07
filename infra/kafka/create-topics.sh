#!/usr/bin/env bash
# Topic layout. Keep in sync with backend/src/messaging/topics.ts.
set -euo pipefail
K=/opt/kafka/bin/kafka-topics.sh
create() { # name partitions retention-ms [cleanup]
  $K --bootstrap-server "$BOOTSTRAP" --create --if-not-exists --topic "$1" \
    --partitions "$2" --replication-factor 1 \
    --config retention.ms="$3" --config cleanup.policy="${4:-delete}"
}
DAY=86400000
# One message per ingest job, keyed by source: all jobs of a source land on one
# partition, so one consumer at a time talks to each API (rate limits hold).
create market-data.ingest-requests 12 $((7 * DAY))
# Jobs that failed every retry, for inspection and replay.
create market-data.ingest-requests.dlq 1 $((30 * DAY))
# One event per series written, keyed by series id.
create market-data.series-updated 12 $((7 * DAY))
# One event when every job of a run has finished, keyed by run id.
create market-data.ingest-runs 3 $((30 * DAY))
$K --bootstrap-server "$BOOTSTRAP" --list
