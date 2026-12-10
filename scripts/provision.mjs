#!/usr/bin/env node
/**
 * Provides the two things `wrangler deploy` cannot make for itself.
 *
 * A Worker, its Durable Objects and its assets are declared in wrangler.jsonc, so
 * `wrangler deploy` creates them. A D1 database is not: it is made through the
 * account API and its id has to be in the configuration the deploy reads. This
 * script finds the database or creates it, writes its id — and the account the
 * token belongs to, or the one `CLOUDFLARE_ACCOUNT_ID` names — into the built
 * configuration, and applies the migrations.
 *
 * An account's workers.dev subdomain is the other. `wrangler deploy` asks a
 * first-time account whether to register one instead of registering it, and a
 * deploy with nobody at the prompt takes the default answer, which is no. The
 * question is asked by `deploy` itself, so no wrangler command here can answer
 * it; the account API registers the subdomain instead, through the same token.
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
const API = 'https://api.cloudflare.com/client/v4'

/**
 * The alphabet worker/rooms.ts draws room codes from, in lower case: a subdomain
 * is a DNS name and cannot be upper. The letters and digits a person reads as one
 * another are absent from it, which is the whole point of the set.
 */
const SUFFIX_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'

// The Cloudflare error codes this endpoint answers with, and the meaning wrangler
// gives them (`getWorkersDevSubdomainInternal` and `registerSubdomain` in
// wrangler-dist/cli.js read the same three): the account has no subdomain, and
// the name asked for is another account's. The statuses are not checked —
// wrangler does not check them either, and the code is the answer's meaning.
const NO_SUBDOMAIN = 10007
const NAME_UNAVAILABLE = 10031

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

const NOT_ASSOCIATED =
  'the API token is not associated with an account. Give it Account Settings Read (the ' +
  '"Edit Cloudflare Workers" template has it) or use an account-scoped token for the account.'

/**
 * The account `wrangler whoami --json` lists first. That answers with
 * `{"loggedIn": true, "accounts": [{"id": "...", "name": "..."}], ...}`.
 *
 * whoami is the second path to this answer, not the first: it assembles the list
 * from the user's memberships, which needs `User Memberships Read` — a permission
 * a token issued from the template without it does not carry, which is how a
 * deploy came to fail holding a valid token.
 */
function firstAccount(whoami) {
  const [account] = whoami?.accounts ?? []
  if (typeof account?.id !== 'string' || account.id === '') throw new Error(NOT_ASSOCIATED)
  return account
}

export function accountIdOf(whoami) {
  return firstAccount(whoami).id
}

/**
 * The one account a `GET /accounts` response lists, and a refusal for any other
 * number: `{ result: [{ id, name }, ...] }`.
 *
 * That endpoint is answered within the token's own account scope, so
 * `Account Settings Read` is enough for it. Two accounts is not a choice this
 * script may make — the account decides which D1 database and which workers.dev
 * subdomain the deploy goes to — so the second one is a refusal that names them
 * rather than the first one quietly taken.
 */
function singleAccountOf(body) {
  const accounts = Array.isArray(body?.result) ? body.result : []
  if (accounts.length === 0) throw new Error(NOT_ASSOCIATED)
  if (accounts.length > 1) {
    const named = accounts.map((account) => `${account?.name ?? '(unnamed)'} (${account?.id ?? '(no id)'})`)
    throw new Error(
      `the API token can read ${accounts.length} accounts — ${named.join(', ')} — and provision deploys to ` +
        'one. Reissue the token with Account Resources limited to that account; a token that may not read ' +
        '`/accounts` is left to `wrangler whoami`, which takes the first account it lists.',
    )
  }
  const [account] = accounts
  if (typeof account?.id !== 'string' || account.id === '') {
    throw new Error(`GET /accounts listed an account without an id: ${JSON.stringify(account)}`)
  }
  return account
}

/**
 * The account the token belongs to: `GET /accounts` first and `wrangler whoami`
 * only when that is refused.
 *
 * The two ask for the same answer under different permissions. `/accounts` needs
 * `Account Settings Read`, which the "Edit Cloudflare Workers" template carries;
 * whoami needs `User Memberships Read`, which the template has and a token issued
 * without it does not. Asking the account API first is what lets a valid token
 * with the membership permission missing still deploy.
 *
 * Both refusals are reported together, because which one to fix is the reader's
 * question and each names a different permission. `readWhoami` stands in for the
 * subprocess so a test can answer in its place.
 */
export async function accountOfToken(
  token,
  fetchImpl = fetch,
  readWhoami = () => JSON.parse(wrangler(['whoami', '--json'])),
) {
  const url = `${API}/accounts`
  const read = await call(fetchImpl, url, { method: 'GET', headers: { Authorization: `Bearer ${token}` } })
  if (read.ok) return singleAccountOf(read.body)
  try {
    return firstAccount(readWhoami())
  } catch (error) {
    const whoamiMessage = error instanceof Error ? error.message : String(error)
    throw new Error(
      `the API token could not be resolved to an account. GET ${url} ${read.reason}\n` +
        `wrangler whoami --json said: ${whoamiMessage}`,
    )
  }
}

/**
 * The account this deployment is for, as `{ id, name }`. `CLOUDFLARE_ACCOUNT_ID`
 * answers it when it is set, and then nothing is discovered: a named account
 * needs no discovery, and every discovery path needs a permission the token may
 * not carry — `Account Settings Read` for `/accounts`, `User Memberships Read`
 * for whoami — so a valid token can fail to name its own account.
 *
 * Only the id is known from the variable, so an account named this way is
 * `{ id }` with no `name`, and the caller falls back to the Worker's name.
 *
 * Empty leaves the account to be found as it was: the account API when there is a
 * token to call it with, whoami otherwise. `env` is an argument rather than
 * `process.env` so both answers are testable without the suite's environment.
 */
export async function accountOfEnv(
  env,
  fetchImpl = fetch,
  readWhoami = () => JSON.parse(wrangler(['whoami', '--json'])),
) {
  const named = env.CLOUDFLARE_ACCOUNT_ID ?? ''
  if (named !== '') return { id: named }
  const token = env.CLOUDFLARE_API_TOKEN ?? ''
  return token === '' ? firstAccount(readWhoami()) : accountOfToken(token, fetchImpl, readWhoami)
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
 * `name` as the shape a workers.dev subdomain takes: lower-case letters and
 * digits, which is all a DNS label may carry here. The 32 characters leave the
 * four random ones room under a label's 63-byte limit, and keep a URL a person
 * can still read out.
 */
export function subdomainSlug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 32)
}

/** Four characters from {@link SUFFIX_ALPHABET}, which only have to be unlikely to repeat. */
export function randomSuffix() {
  let suffix = ''
  for (let index = 0; index < 4; index += 1) {
    suffix += SUFFIX_ALPHABET[Math.floor(Math.random() * SUFFIX_ALPHABET.length)]
  }
  return suffix
}

/** The subdomain a `workers/subdomain` response carries, or null when it carries none. */
export function subdomainOf(body) {
  const subdomain = body?.result?.subdomain
  return typeof subdomain === 'string' && subdomain !== '' ? subdomain : null
}

/** The Cloudflare error code a body carries, or null when it carries none. */
function errorCodeOf(body) {
  const [error] = body?.errors ?? []
  return typeof error?.code === 'number' ? error.code : null
}

/** What a body adds to a log line: enough of it to name the refusal, never the whole of it. */
function summarised(body) {
  if (body === null) return '(no JSON body)'
  const text = JSON.stringify(body)
  return text.length > 300 ? `${text.slice(0, 300)}…` : text
}

/**
 * One request to the account API, as a value rather than an exception.
 *
 * Nothing this returns throws: a deploy that stopped here would report a
 * subdomain's problem as a failed deployment, and the `reason` is what the
 * warning says about it — the status, or why there was none, which is all a
 * request that never reached Cloudflare has to show for itself.
 */
async function call(fetchImpl, url, init) {
  let response
  try {
    response = await fetchImpl(url, init)
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    return { ok: false, status: null, body: null, reason: `could not be sent: ${reason}` }
  }
  let body = null
  try {
    body = await response.json()
  } catch {
    // Not every failure has a JSON body; the status in the log line still names it.
  }
  return { ok: response.ok, status: response.status, body, reason: `answered ${response.status} ${summarised(body)}` }
}

/**
 * Whether a failed read means the account has no subdomain.
 *
 * Cloudflare answers "this account has none" with an error rather than an empty
 * result, and wrangler reads it by the code alone: 10007, whichever status it
 * arrives with. 404 is here for the same answer in its HTTP form. Every other
 * failure — 10000, a 5xx, a request that never left — says nothing about whether
 * one exists, and a PUT on that guess would register a second name over a live one.
 */
function absent({ status, body }) {
  return status === 404 || errorCodeOf(body) === NO_SUBDOMAIN
}

/**
 * The account's workers.dev subdomain, registering `subdomain` when the account
 * has none.
 *
 * Answers null rather than throwing when the API refuses, because the two things
 * that make it refuse — a token missing the permission and a name somebody else
 * already holds — are the person's to fix, and a deploy that stopped for them
 * would report them once, here, instead of where they are actionable. `wrangler
 * deploy` names the same problem in its own words when the subdomain it needs is
 * still not there.
 */
export async function ensureSubdomain({ accountId, subdomain, token, fetch: fetchImpl = fetch, log, warn }) {
  const url = `${API}/accounts/${accountId}/workers/subdomain`
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }

  const read = await call(fetchImpl, url, { method: 'GET', headers })
  const existing = subdomainOf(read.body)
  if (existing !== null) return existing
  if (!read.ok && !absent(read)) {
    warn(`could not read the workers.dev subdomain of the account ${accountId}: GET ${url} ${read.reason}`)
    return null
  }

  log(`the account ${accountId} has no workers.dev subdomain: registering ${subdomain}`)
  // workers.dev names are held by one account in the world, so a common name is
  // taken before its owner arrives. One retry with four random characters apart
  // is as far as this goes: a second collision is not what another retry fixes.
  let written = await call(fetchImpl, url, { method: 'PUT', headers, body: JSON.stringify({ subdomain }) })
  let registered = subdomain
  if (written.status === 409 || errorCodeOf(written.body) === NAME_UNAVAILABLE) {
    registered = `${subdomain}${randomSuffix()}`
    log(`the workers.dev subdomain ${subdomain} is taken by another account: registering ${registered} instead`)
    written = await call(fetchImpl, url, { method: 'PUT', headers, body: JSON.stringify({ subdomain: registered }) })
  }
  if (!written.ok) {
    warn(`could not register a workers.dev subdomain for the account ${accountId}: PUT ${url} ${written.reason}`)
    return null
  }
  // The answer to a successful PUT carries the name that was registered; the one
  // that was asked for is the fallback for a body that carries nothing.
  return subdomainOf(written.body) ?? registered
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

async function main() {
  const configPath = builtConfigPath()
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  const databaseName = config.d1_databases?.[0]?.database_name
  if (typeof databaseName !== 'string' || databaseName === '') {
    throw new Error(`the built configuration ${configPath} declares no database_name to provision`)
  }

  const token = process.env.CLOUDFLARE_API_TOKEN ?? ''
  const account = await accountOfEnv(process.env)
  const accountId = account.id
  log(
    account.name === undefined
      ? `the account is ${accountId} (from CLOUDFLARE_ACCOUNT_ID)`
      : `the API token belongs to the account ${account.name} (${accountId})`,
  )

  // Said in the environment from here on: a person can belong to more than one
  // account, and every later command has to act on the token's own.
  const listed = () => databaseIdOf(JSON.parse(wrangler(['d1', 'list', '--json'], accountId)), databaseName)
  let databaseId = listed()
  if (databaseId === null) {
    log(`the account has no D1 database ${databaseName}: creating it`)
    wrangler(['d1', 'create', databaseName], accountId)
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

  if (token === '') {
    // `wrangler login` leaves no token behind, and the person at that deploy can
    // answer the question provision is here to take off a CI deploy's hands.
    log('no CLOUDFLARE_API_TOKEN to call the account API with: leaving the workers.dev subdomain to wrangler')
  } else {
    // The account's own name is the one the person recognises in the URL. The
    // Worker's name is the fallback for an account named in characters a DNS
    // label cannot hold — a name in Japanese, say — and the only name there is
    // when CLOUDFLARE_ACCOUNT_ID named the account.
    const subdomain = subdomainSlug(account.name ?? '') || subdomainSlug(config.name)
    const registered = await ensureSubdomain({
      accountId,
      subdomain,
      token,
      log,
      warn: (message) => console.error(`provision: ${message}`),
    })
    if (registered !== null) log(`the workers.dev subdomain is ${registered}`)
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`provision: ${error instanceof Error ? error.message : error}`)
    process.exitCode = 1
  })
}
