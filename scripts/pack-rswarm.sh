#!/usr/bin/env bash
# Build a private Web bundle outside the DSH monorepo, without its link: dev dependencies.
set -euo pipefail
umask 077
destination=$(cd "${1:?supply an existing output directory}" && pwd -P)
source_root=$(cd "$(dirname "$0")/.." && pwd -P)
build=$(mktemp -d)
trap 'rm -rf -- "$build"' EXIT
mkdir -p "$build/plugins/dsh-together"
cd "$build/plugins/dsh-together"
cp -R "$source_root"/{src,assets,mcp-server,scripts,package.json,tsconfig.json,cordis.patch.yml,LICENSE,THIRD_PARTY_NOTICES.md} .
printf '%s\n' '{"compilerOptions":{"target":"es2024","jsx":"react-jsx"}}' > ../../tsconfig.base.json
node --input-type=module <<'JS'
import {readFileSync, writeFileSync} from 'node:fs'
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
pkg.version += '-rswarm.4'
pkg.private = true
for (const key of ['devDependencies', 'scripts', 'publishConfig', 'types', 'packageManager']) delete pkg[key]
for (const entry of Object.values(pkg.exports)) if (typeof entry === 'object') delete entry.types
writeFileSync('package.json', JSON.stringify(pkg, null, 2))
JS
npm install --prefix "$build" --ignore-scripts --no-audit --no-fund esbuild@0.25.12 zod@4.4.3
node scripts/build.mjs --runtime-only
npm pack --ignore-scripts --silent --pack-destination "$destination"
