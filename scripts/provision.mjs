#!/usr/bin/env node
/**
 * Provides the one thing `wrangler deploy` cannot make for itself.
 *
 * A Worker, its Durable Objects and its assets are declared in wrangler.jsonc, so
 * `wrangler deploy` creates them. A D1 database is not: it is made through the
 * account API and its id has to be in the configuration the deploy reads. This
 * script finds the database or creates it, writes its id — and the account the
 * token belongs to — into the built configuration, and applies the migrations.
 *
 * It patches dist/palm_poker/wrangler.json, which is the file `wrangler deploy`
 * reads (the Vite plugin points wrangler at it), rather than wrangler.jsonc, so
 * the repository keeps its placeholder id and local dev keeps working with no
 * account at all.
 */

import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const DIST = 'dist'

function log(message) {
  console.log(`provision: ${message}`)
}

/**
 * Wrangler, against the account this deployment is for. Its `--json` commands
 * print the value alone on stdout; errors and prompts go to stderr.
 */
function wrangler(args, accountId) {
  const env = accountId === undefined ? process.env : { ...process.env, CLOUDFLARE_ACCOUNT_ID: accountId }
  const result = spawnSync('npx', ['wrangler', ...args], { encoding: 'utf8', env })
  if (result.error !== undefined) throw result.error
  if (result.status !== 0) {
    throw new Error(`npx wrangler ${args.join(' ')} failed:\n${(result.stderr || result.stdout).trim()}`)
  }
  return result.stdout
}

/**
 * The account the token can read. `wrangler whoami --json` answers with
 * `{"loggedIn": true, "accounts": [{"id": "...", "name": "..."}], ...}`.
 */
export function accountIdOf(whoami) {
  const [account] = whoami?.accounts ?? []
  if (typeof account?.id !== 'string' || account.id === '') {
    throw new Error(
      'the API token is not associated with an account. Give it Account Settings Read (the ' +
        '"Edit Cloudflare Workers" template has it) or use an account-scoped token for the account.',
    )
  }
  return account.id
}

/**
 * The id of `name` among `wrangler d1 list --json`'s databases, or null when the
 * account has no such database yet. That listing answers with `[{uuid, name, ...}]`.
 */
export function databaseIdOf(databases, name) {
  const database = databases.find((candidate) => candidate.name === name)
  if (database === undefined) return null
  if (typeof database.uuid !== 'string' || database.uuid === '') {
    throw new Error(`wrangler listed the database ${name} without a uuid: ${JSON.stringify(database)}`)
  }
  return database.uuid
}

/**
 * The configuration to deploy: the built one, carrying the account and the
 * database id that were just resolved. Every other field, the assets directory
 * included, is the build's and is kept as it is.
 */
export function provisioned(config, { accountId, databaseId }) {
  const databases = config.d1_databases ?? []
  if (databases.length !== 1) {
    throw new Error(
      `the built configuration must declare one D1 database to provision, and declares ${databases.length}`,
    )
  }
  const [database] = databases
  return { ...config, account_id: accountId, d1_databases: [{ ...database, database_id: databaseId }] }
}

/**
 * The configuration the build wrote. Its directory is derived from the Worker
 * name (`palm-poker` becomes `palm_poker`), so it is found rather than spelled.
 */
function builtConfigPath() {
  const built = readdirSync(DIST, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(DIST, entry.name, 'wrangler.json'))
    .filter((path) => existsSync(path))
  if (built.length !== 1) {
    throw new Error(`expected one built Worker configuration under ${DIST}/ and found ${built.length}: run \`npm run build\` first`)
  }
  return built[0]
}

function main() {
  const configPath = builtConfigPath()
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  const databaseName = config.d1_databases?.[0]?.database_name
  if (typeof databaseName !== 'string' || databaseName === '') {
    throw new Error(`the built configuration ${configPath} declares no database_name to provision`)
  }

  const accountId = accountIdOf(JSON.parse(wrangler(['whoami', '--json'])))

  // Said in the environment from here on: a person can belong to more than one
  // account, and every later command has to act on the token's own.
  const listed = () => databaseIdOf(JSON.parse(wrangler(['d1', 'list', '--json'], accountId)), databaseName)
  let databaseId = listed()
  if (databaseId === null) {
    log(`the account has no D1 database ${databaseName}: creating it`)
    // --no-update-config keeps wrangler from prompting to patch wrangler.jsonc,
    // which must stay on its placeholder.
    wrangler(['d1', 'create', databaseName, '--no-update-config'], accountId)
    databaseId = listed()
    if (databaseId === null) throw new Error(`wrangler created the D1 database ${databaseName} but d1 list does not show it`)
  }
  log(`the D1 database ${databaseName} is ${databaseId}, in the account ${accountId}`)

  writeFileSync(configPath, `${JSON.stringify(provisioned(config, { accountId, databaseId }), null, 2)}\n`)
  log(`wrote the account and the database id into ${configPath}`)

  // --remote and no --force: a person running this by hand is asked to confirm,
  // and the confirmation is skipped where there is nobody to ask (CI).
  wrangler(['d1', 'migrations', 'apply', databaseName, '--remote', '--config', configPath], accountId)
  log(`applied the migrations to ${databaseName}`)
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main()
  } catch (error) {
    console.error(`provision: ${error instanceof Error ? error.message : error}`)
    process.exitCode = 1
  }
}
