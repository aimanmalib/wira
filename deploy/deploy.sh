#!/usr/bin/env bash
# Puts the site on a host with Docker and a Traefik container.
#
#   ./deploy/deploy.sh vX.Y.Z      build HEAD, start it, verify it; a failed verification goes back by itself
#   ./deploy/deploy.sh --rollback  back to the previous tag
#   ./deploy/deploy.sh --route     write the proxy route again, after a change in site.conf
#   ./deploy/deploy.sh --status    what is recorded, what runs, what answers
#
# deploy/site.conf describes the site. ~/.config/wira/deploy.env, optional, describes the host:
#   BUILD_BIN   takes the arguments of `docker build`                     (default: docker build)
#   NOTIFY_BIN  called as <bin> "<message>" <info|warn|critical>          (default: none)
#   META_BIN    checks the share card and favicon of an address           (default: none)
#   PROXY_CTR, PROXY_DIR  Traefik container and its dynamic config folder (default: coolify-proxy, /traefik/dynamic)

say()    { printf '\033[1m> %s\033[0m\n' "$*"; }
warn()   { printf '\033[31mx %s\033[0m\n' "$*" >&2; }
notify() { if [ -n "$NOTIFY_BIN" ]; then "$NOTIFY_BIN" "$CTR ($HOST): $1" "$2" >/dev/null 2>&1 || true; fi; }
code()   { curl -s -o /dev/null -w '%{http_code}' -m 25 -A "$UA" "$1" || true; }
up()     { IMAGE_TAG=$1 docker compose -f "$COMPOSE" up -d --force-recreate --quiet-pull; }
record() { echo "$(date -Is) $*" >> "$HIST"; }

load() {
  ROOT=$(cd "$(dirname "$0")/.." && pwd)
  BUILD_BIN='' NOTIFY_BIN='' META_BIN='' PROXY_CTR=coolify-proxy PROXY_DIR=/traefik/dynamic
  # shellcheck source=deploy/site.conf
  . "$ROOT/deploy/site.conf"
  local host_env="${XDG_CONFIG_HOME:-$HOME/.config}/wira/deploy.env"
  # shellcheck disable=SC1090
  if [ -f "$host_env" ]; then . "$host_env"; fi
  : "${SITE_ID:?site.conf: SITE_ID}" "${SITE_URL:?site.conf: SITE_URL}"
  SITE=${SITE_URL%/} HOST=${SITE_URL#https://} CTR="$SITE_ID-web" RID="entri-$SITE_ID"
  HOST=${HOST%%/*}
  COMPOSE="$ROOT/deploy/compose.yaml" CUR="$ROOT/deploy/CURRENT_TAG" PREV="$ROOT/deploy/PREVIOUS_TAG"
  HIST="$ROOT/deploy/HISTORY.log" LOCK="$ROOT/deploy/.deploy.lock"
  MIN_FREE_GB=5 HEALTH_TRIES=45 HTTP_TRIES=6 HTTP_WAIT=10 UA='Mozilla/5.0 (deploy-check)'
}

# Cleaners delete images that no container uses. A stopped container keeps the previous one for --rollback.
hold() {
  docker rm -f "$CTR-undo" >/dev/null 2>&1 || true
  docker image inspect "$CTR:$1" >/dev/null 2>&1 || { warn "image $CTR:$1 is gone: a rollback would need a build"; return 0; }
  docker create --name "$CTR-undo" --network none --restart no "$CTR:$1" >/dev/null && say "holding $CTR:$1 for a rollback"
}

# The container runs the tag we asked for, is healthy, and the public addresses answer 200.
alive() {
  local image state=none path
  image=$(docker inspect -f '{{.Config.Image}}' "$CTR" 2>/dev/null || echo none)
  [ "$image" = "$CTR:$1" ] || { warn "$CTR runs $image, not $CTR:$1"; return 1; }
  for _ in $(seq 1 "$HEALTH_TRIES"); do
    state=$(docker inspect -f '{{.State.Health.Status}}' "$CTR" 2>/dev/null || echo none)
    [ "$state" = healthy ] && break
    sleep 2
  done
  [ "$state" = healthy ] || { warn "container not healthy ($state)"; return 1; }
  for path in / /robots.txt ${ALIVE_PATHS:-}; do
    for _ in $(seq 1 "$HTTP_TRIES"); do
      [ "$(code "$SITE$path")" = 200 ] && continue 2
      sleep "$HTTP_WAIT"   # a new route or certificate needs a moment
    done
    warn "$SITE$path did not answer 200 in $HTTP_TRIES tries"
    return 1
  done
}

# These warn and never roll back.
after() {
  local headers
  headers=$(curl -s -o /dev/null -D - -m 20 -A "$UA" -H 'Accept-Encoding: gzip, br' "$SITE/" || true)
  grep -qi '^content-encoding' <<<"$headers" || warn "/ is not compressed"
  if [ -n "${ROBOTS_TAG:-}" ]; then
    grep -qi "^x-robots-tag: $ROBOTS_TAG" <<<"$headers" || warn "/ is sent without X-Robots-Tag: $ROBOTS_TAG"
  elif grep -qi '^x-robots-tag' <<<"$headers"; then
    warn "/ is still sent with an X-Robots-Tag"
  fi
  if [ -n "${WARM_PATH:-}" ]; then
    [ "$(code "$SITE$WARM_PATH")" = 200 ] || warn "$WARM_PATH did not answer 200: check the RPC endpoints"
  fi
  if [ -n "$META_BIN" ]; then "$META_BIN" "$SITE/" || warn "share card or favicon check failed"; fi
}

ensure_route() {
  local route; route=$(mktemp)
  sed -e "s/__HOST__/$HOST/g" -e "s/__CTR__/$CTR/g" -e "s/__RID__/$RID/g" -e "s/__ROBOTS__/${ROBOTS_TAG:-}/g" \
    "$ROOT/deploy/route.traefik.tmpl.yaml" > "$route"
  if docker exec "$PROXY_CTR" cat "$PROXY_DIR/$RID.yaml" 2>/dev/null | cmp -s - "$route"; then
    rm -f "$route"
    return 0
  fi
  chmod 644 "$route"
  docker cp -q "$route" "$PROXY_CTR:$PROXY_DIR/$RID.yaml" || { rm -f "$route"; return 1; }
  rm -f "$route"
  say "route $RID.yaml written to $PROXY_CTR"
}

status() {
  echo "site     : $SITE"
  echo "recorded : $(cat "$CUR" 2>/dev/null || echo -)   previous: $(cat "$PREV" 2>/dev/null || echo -)"
  echo "running  : $(docker inspect -f '{{.Config.Image}} ({{.State.Health.Status}})' "$CTR" 2>/dev/null || echo none)"
  echo "answers  : $(code "$SITE/")"
  tail -5 "$HIST" 2>/dev/null || true
}

rollback() {
  local to from
  to=$(cat "$PREV" 2>/dev/null) || { warn "no previous tag is recorded"; return 1; }
  from=$(cat "$CUR")
  docker image inspect "$CTR:$to" >/dev/null 2>&1 || { warn "image $CTR:$to is gone: deploy its commit again (see HISTORY.log)"; return 1; }
  say "going back from $from to $to"
  up "$to"
  alive "$to" || { notify "rollback to $to failed, the site does not answer" critical; return 1; }
  echo "$from" > "$PREV"; echo "$to" > "$CUR"
  hold "$from"
  record "rollback $from -> $to"
  notify "rolled back to $to" warn
  say "$to is live"
}

# Built from an export of HEAD, so that no untracked file gets into the image.
build() {
  local context builder=(docker build) sha
  if [ -n "$BUILD_BIN" ]; then builder=("$BUILD_BIN"); fi
  sha=$(git -C "$ROOT" rev-parse HEAD)
  context=$(mktemp -d)
  say "building $CTR:$1 from ${sha:0:7}"
  if git -C "$ROOT" archive HEAD | tar -x -C "$context" \
    && "${builder[@]}" -q -t "$CTR:$1" --label "org.opencontainers.image.revision=$sha" "$context" >/dev/null; then
    rm -rf "$context"
  else
    rm -rf "$context"
    return 1
  fi
}

preflight() {
  local free
  [ -z "$(git -C "$ROOT" status --porcelain)" ] || { warn "uncommitted changes: the image is built from HEAD"; return 1; }
  grep -qF "\"url\": \"$SITE\"" "$ROOT/apps/web/site.config.json" || { warn "\"url\" in apps/web/site.config.json is not $SITE"; return 1; }
  free=$(df --output=avail -BG / | tail -1 | tr -dc 0-9)
  [ "${free:-0}" -ge "$MIN_FREE_GB" ] || { warn "${free} GB free, a build needs $MIN_FREE_GB"; return 1; }
  [ -n "$(dig +short "$HOST" 2>/dev/null)" ] || { warn "$HOST does not resolve, and its certificate needs that"; return 1; }
}

deploy() {
  local tag=$1 old
  old=$(cat "$CUR" 2>/dev/null || true)
  [ "$tag" != "$old" ] || { warn "$tag is already live"; return 1; }
  preflight || return 1
  build "$tag" || { warn "build failed, site untouched"; notify "build $tag failed, site untouched" warn; return 1; }
  ensure_route || { warn "route not written, site untouched"; return 1; }
  say "starting $tag"
  up "$tag" || true
  if alive "$tag"; then
    if [ -n "$old" ]; then echo "$old" > "$PREV"; hold "$old"; fi
    echo "$tag" > "$CUR"
    record "deploy $tag $(git -C "$ROOT" rev-parse --short HEAD)"
    after
    notify "$tag is live" info
    say "$tag is live at $SITE"
    return 0
  fi
  record "deploy $tag FAILED"
  if [ -n "$old" ] && docker image inspect "$CTR:$old" >/dev/null 2>&1; then
    warn "$tag failed verification, going back to $old"
    up "$old" || true
    if alive "$old"; then notify "$tag rejected, the site stays on $old" warn
    else notify "$tag failed and $old does not answer: see ./deploy/deploy.sh --status" critical; fi
  else
    IMAGE_TAG=$tag docker compose -f "$COMPOSE" down >/dev/null 2>&1 || true
    notify "first deploy $tag failed, container stopped" warn
  fi
  return 1
}

main() {
  set -euo pipefail
  load
  case "${1:-}" in
    --status) status; return ;;
    --rollback | --route | v[0-9]*) ;;
    *) echo "usage: $0 vX.Y.Z | --rollback | --route | --status" >&2; return 2 ;;
  esac
  exec 9>"$LOCK"
  flock -n 9 || { warn "another deploy is running"; return 1; }
  case "$1" in
    --rollback) rollback ;;
    --route) ensure_route; sleep 3; after ;;
    *) deploy "$1" ;;
  esac
}

main "$@"
