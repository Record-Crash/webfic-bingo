#!/usr/bin/env bash
#
# Rebuilds public/heatmap.json from the Umami analytics database.
#
# The SQL runs inside the umami-db container and returns raw per-work counts.
# Scoring, the join against the canonical work list, and validation all happen
# in scripts/build-heatmap.mjs, where they are readable.
#
# Nothing needs to be exposed on the network: psql runs server-side and only
# JSON comes back on stdout.
#
# Usage:
#   scripts/generate-heatmap.sh                  # from the repo, over ssh
#   scripts/generate-heatmap.sh --sql            # print the query, run nothing
#   scripts/generate-heatmap.sh -o /tmp/hm.json
#
# Config (env, or scripts/.env.heatmap):
#   WEBSITE_ID   Umami website uuid                             (required)
#   SSH_HOST     run the query over ssh, e.g. user@server
#                (omit when running on the server itself)
#   DB_USER      psql user, default umami
#   DB_NAME      psql database, default umami
#   EVENT_NAME   default statusMapUpdate
#   DOCKER_CMD   default "docker"; set to "sudo docker" if the ssh user is not
#                in the docker group
#   MAX_COLD     refuse to write if more than this many works have no data,
#                default 20 — raise on the first run after adding a year row
#   PSQL_CMD     escape hatch: a command that reads SQL on stdin and writes
#                the result to stdout, replacing the docker/ssh plumbing

set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

# Let anything already in the environment win over the file, so a one-off
# `MAX_COLD=30 scripts/generate-heatmap.sh` is not silently reverted.
CONFIG_KEYS=(WEBSITE_ID SSH_HOST DB_USER DB_NAME EVENT_NAME DOCKER_CMD MAX_COLD
             PSQL_CMD)
declare -A PRESET=()
for k in "${CONFIG_KEYS[@]}"; do
  [[ -n "${!k+set}" ]] && PRESET[$k]="${!k}"
done
# shellcheck source=/dev/null
[[ -f scripts/.env.heatmap ]] && source scripts/.env.heatmap
for k in "${!PRESET[@]}"; do printf -v "$k" '%s' "${PRESET[$k]}"; done

DB_USER="${DB_USER:-umami}"
DB_NAME="${DB_NAME:-umami}"
EVENT_NAME="${EVENT_NAME:-statusMapUpdate}"
DOCKER_CMD="${DOCKER_CMD:-docker}"
MAX_COLD="${MAX_COLD:-20}"
OUT="public/heatmap.json"
PRINT_SQL=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    -o|--out) OUT="$2"; shift 2 ;;
    --sql)    PRINT_SQL=1; shift ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

: "${WEBSITE_ID:?set WEBSITE_ID (see scripts/.env.heatmap)}"

# Interpolated into SQL below, so reject anything that is not a uuid.
if [[ ! "$WEBSITE_ID" =~ ^[0-9a-fA-F-]{36}$ ]]; then
  echo "WEBSITE_ID is not a uuid: '$WEBSITE_ID'" >&2
  echo "Find it with: docker compose exec -T umami-db psql -U ${DB_USER} -d ${DB_NAME} -c 'SELECT website_id, name, domain FROM website;'" >&2
  exit 2
fi

# ---------------------------------------------------------------------------
# One board per visit — the last one submitted. Someone who hits Copy, tweaks a
# cell, then hits Download should count once, with what they ended up with.
#
# Filtering string_value to the three real statuses drops both the __v table-
# version tag and pre-2025-06 boolean-era events, which would otherwise land in
# popularity while matching neither likes nor drops.
# ---------------------------------------------------------------------------
read -r -d '' SQL <<SQL_EOF || true
WITH boards AS (
    SELECT DISTINCT ON (visit_id) event_id
      FROM website_event
     WHERE website_id = '${WEBSITE_ID}'::uuid
       AND event_name = '${EVENT_NAME}'
       AND visit_id IS NOT NULL
     ORDER BY visit_id, created_at DESC, event_id
),
picks AS (
    SELECT ed.data_key AS work_title, ed.string_value AS status
      FROM boards b
      JOIN event_data ed ON ed.website_event_id = b.event_id
     WHERE ed.string_value IN ('completed', 'inprogress', 'dropped')
)
SELECT COALESCE(json_agg(json_build_object(
         'work_title', work_title, 'likes', likes, 'drops', drops
       )), '[]'::json)::text
  FROM (
    SELECT work_title,
           COUNT(*) FILTER (WHERE status <> 'dropped') AS likes,
           COUNT(*) FILTER (WHERE status =  'dropped') AS drops
      FROM picks
     GROUP BY work_title
  ) s;
SQL_EOF

if [[ $PRINT_SQL -eq 1 ]]; then
  printf '%s\n' "$SQL"
  exit 0
fi

# Locate the container by compose service label and pipe the SQL into psql.
# \$C stays escaped so it is expanded on whichever host actually runs this.
REMOTE_CMD="C=\$(${DOCKER_CMD} ps -q -f label=com.docker.compose.service=umami-db)
if [ -z \"\$C\" ]; then echo 'no running umami-db container' >&2; exit 1; fi
${DOCKER_CMD} exec -i \"\$C\" psql -U ${DB_USER} -d ${DB_NAME} -t -A"

if [[ -n "${PSQL_CMD:-}" ]]; then
  printf '%s' "$SQL" | eval "$PSQL_CMD" | node scripts/build-heatmap.mjs "$OUT" "$MAX_COLD"
elif [[ -n "${SSH_HOST:-}" ]]; then
  printf '%s' "$SQL" | ssh "$SSH_HOST" "$REMOTE_CMD" | node scripts/build-heatmap.mjs "$OUT" "$MAX_COLD"
else
  printf '%s' "$SQL" | bash -c "$REMOTE_CMD" | node scripts/build-heatmap.mjs "$OUT" "$MAX_COLD"
fi
