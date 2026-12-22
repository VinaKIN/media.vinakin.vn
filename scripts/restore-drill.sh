#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${DRILL_CLUSTER_ID:?}" "${SOURCE_CLUSTER_ID:?}" "${AGE_IDENTITY_FILE:?}" "${CHECKPOINT_FILE:?}"
[[ "${CRM_ENV:-}" == drill && "$SOURCE_CLUSTER_ID" != "$DRILL_CLUSTER_ID" && "${NODE_ENV:-}" != production ]]
unset PGSERVICE PGSERVICEFILE PGOPTIONS PGHOSTADDR
export PGHOST=127.0.0.1 PGPORT=55439 PGDATABASE=postgres
cluster="$(psql -XAtc 'select system_identifier from pg_control_system()')"
[[ "$cluster" == "$DRILL_CLUSTER_ID" && "$cluster" != "$SOURCE_CLUSTER_ID" ]]
[[ "$(psql -XAtc "select current_setting('cluster_name')")" == vk_restore_drill ]]
sha256sum backup.age | cmp - backup.sha256
export PGDATABASE="vk_drill_$(date -u +%Y%m%d%H%M%S)"
createdb "$PGDATABASE"
age -d -i "$AGE_IDENTITY_FILE" backup.age | pg_restore --exit-on-error --single-transaction --no-owner --dbname="$PGDATABASE"
node_modules/.bin/tsx scripts/check-restore.ts
