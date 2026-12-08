#!/bin/sh
# Serve dist/local: the desk on 8100 and each call on its own port, as in sites.json.
cd "$(dirname "$0")/.." || exit 1
node scripts/serve_site.mjs dist/local/desk --host 127.0.0.1 --port 8100 &
node scripts/serve_site.mjs dist/local/agenticweb --host 127.0.0.1 --port 8114 &
node scripts/serve_site.mjs dist/local/hackout --host 127.0.0.1 --port 8115 &
node scripts/serve_site.mjs dist/local/teensinai --host 127.0.0.1 --port 8116 &
node scripts/serve_site.mjs dist/local/harborline --host 127.0.0.1 --port 8101 &
node scripts/serve_site.mjs dist/local/northfield --host 127.0.0.1 --port 8102 &
node scripts/serve_site.mjs dist/local/riverton --host 127.0.0.1 --port 8103 &
node scripts/serve_site.mjs dist/local/lantern --host 127.0.0.1 --port 8104 &
node scripts/serve_site.mjs dist/local/builder --host 127.0.0.1 --port 8105 &
node scripts/serve_site.mjs dist/local/lab --host 127.0.0.1 --port 8106 &
node scripts/serve_site.mjs dist/local/fixtures/broken_rulecard --host 127.0.0.1 --port 8107 &
node scripts/serve_site.mjs dist/local/fixtures/loop_a --host 127.0.0.1 --port 8108 &
node scripts/serve_site.mjs dist/local/fixtures/loop_b --host 127.0.0.1 --port 8109 &
node scripts/serve_site.mjs dist/local/fixtures/mirror_rulecard --host 127.0.0.1 --port 8110 &
node scripts/serve_site.mjs dist/local/fixtures/denied_rulecard --host 127.0.0.1 --port 8111 &
node scripts/serve_site.mjs dist/local/fixtures/loop_c --host 127.0.0.1 --port 8112 &
trap 'kill $(jobs -p) 2>/dev/null' INT TERM EXIT
wait
