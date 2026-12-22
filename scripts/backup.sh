#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${PGSERVICE:?}" "${AGE_RECIPIENT:?}" "${OFFSITE_BUCKET:?}" "${RETENTION_DAYS:?}"
[[ "$OFFSITE_BUCKET" =~ ^[a-z0-9.-]+$ && "$RETENTION_DAYS" =~ ^[1-9][0-9]*$ ]]
# Require a configured bucket lifecycle. This job cannot delete remote objects.
aws s3api get-bucket-lifecycle-configuration --bucket "$OFFSITE_BUCKET" |
  jq -e --argjson days "$RETENTION_DAYS" '.Rules | any(.Status=="Enabled" and .Expiration.Days==$days and ((.Filter.Prefix // .Prefix)=="daily/"))' >/dev/null
base="$(date -u +%Y%m%dT%H%M%SZ)"
tmp="$(mktemp -d)"
trap 'rm -f -- "$tmp/backup.age" "$tmp/backup.sha256"; rmdir "$tmp"' EXIT
cd "$tmp"
pg_dump -Fc --no-owner | age -r "$AGE_RECIPIENT" -o backup.age
sha256sum backup.age > backup.sha256
for file in backup.age backup.sha256; do
 aws s3 cp "$file" "s3://$OFFSITE_BUCKET/daily/$base/$file" --only-show-errors
done
aws s3 cp "s3://$OFFSITE_BUCKET/daily/$base/backup.age" - --only-show-errors | sha256sum | cmp - <(cut -d' ' -f1 backup.sha256 | sed 's/$/  -/')
