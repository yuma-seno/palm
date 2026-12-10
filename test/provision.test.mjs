import { env } from 'cloudflare:test'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  accountIdOf,
  accountOfEnv,
  databaseIdOf,
  ensureSubdomain,
  provisioned,
  subdomainOf,
  subdomainSlug,
} from '../scripts/provision.mjs'

// The shapes below are wrangler's own: `wrangler whoami --json` answers with
// this object and `wrangler d1 list --json` with this array, and the
// configuration is what `vite build` writes to dist/palm_poker/wrangler.json.

const WHOAMI = {
  loggedIn: true,
  authType: 'User API Token',
  email: 'someone@example.com',
  accounts: [{ id: '023e105f4ecef8ad9ca31a8372d0c353', name: 'Someone' }],
  tokenPermissions: {},
}

const PALM_POKER = { uuid: '5a1b1f5e-1f0e-4a5e-9a8c-2f1f6b3c4d5e', name: 'palm-poker' }

const BUILT_CONFIG = {
  name: 'palm-poker',
  main: 'index.js',
  compatibility_date: '2026-12-01',
  assets: { not_found_handling: 'single-page-application', run_worker_first: ['/api/*'], directory: '../client' },
  durable_objects: { bindings: [{ name: 'ROOM', class_name: 'Room' }] },
  migrations: [{ tag: 'v1', new_sqlite_classes: ['Room'] }],
  d1_databases: [
    {
      binding: 'DB',
      database_name: 'palm-poker',
      database_id: '00000000-0000-0000-0000-000000000000',
      migrations_dir: '../../migrations',
    },
  ],
}

describe('the D1 database this deployment needs', () => {
  it('is the one the account already has', () => {
    expect(databaseIdOf([{ uuid: 'other-id', name: 'some-other-project' }, PALM_POKER], 'palm-poker')).toBe(
      PALM_POKER.uuid,
    )
  })

  it('does not exist yet on an account that has none', () => {
    expect(databaseIdOf([], 'palm-poker')).toBeNull()
    expect(databaseIdOf([{ uuid: 'other-id', name: 'some-other-project' }], 'palm-poker')).toBeNull()
  })

  it('is refused when the listing carries no id to deploy to', () => {
    expect(() => databaseIdOf([{ name: 'palm-poker' }], 'palm-poker')).toThrow(/without a uuid/)
  })
})

describe('the account the deployment goes to', () => {
  it('is the one the API token belongs to', () => {
    expect(accountIdOf(WHOAMI)).toBe(WHOAMI.accounts[0].id)
  })

  it('is refused rather than guessed when the token belongs to none', () => {
    expect(() => accountIdOf({ loggedIn: true, accounts: [] })).toThrow(/Account Settings Read/)
  })
})

describe('the configuration that is deployed', () => {
  // The migrations path is the one the real build writes (checked against
  // dist/palm_poker/wrangler.json): wrangler resolves it relative to the config
  // file's directory, so ../../migrations from dist/palm_poker is the
  // repository's migrations/.
  it('carries the account and the database id', () => {
    const deployed = provisioned(BUILT_CONFIG, {
      accountId: WHOAMI.accounts[0].id,
      databaseId: PALM_POKER.uuid,
    })

    expect(deployed.account_id).toBe(WHOAMI.accounts[0].id)
    expect(deployed.d1_databases).toEqual([
      expect.objectContaining({ binding: 'DB', database_name: 'palm-poker', database_id: PALM_POKER.uuid }),
    ])
  })

  it('keeps what the build wrote, the assets directory and the migrations included', () => {
    const deployed = provisioned(BUILT_CONFIG, { accountId: 'account', databaseId: 'database' })

    expect(deployed.assets).toEqual(BUILT_CONFIG.assets)
    expect(deployed.main).toBe('index.js')
    expect(deployed.d1_databases[0].migrations_dir).toBe(BUILT_CONFIG.d1_databases[0].migrations_dir)
  })

  it('applies the repository migrations from the built configuration, as wrangler resolves them', () => {
    // wrangler resolves `migrations_dir` against the directory of the config file
    // it is given, and provision hands it the built one in dist/palm_poker. The
    // value the build writes there has to land on this repository's migrations/:
    // both sides below are resolved the same way, so this holds wherever the
    // build runs, and needs no build output to check.
    const migrationsDir = provisioned(BUILT_CONFIG, { accountId: 'account', databaseId: 'database' })
      .d1_databases[0].migrations_dir

    expect(resolve('dist/palm_poker', migrationsDir)).toBe(resolve('migrations'))
  })

  it('finds the migration the deploy applies in that directory', () => {
    // Not a fixture: the suite's config reads ./migrations from the repository
    // (vitest.config.ts) and the runner hands the result over as TEST_MIGRATIONS,
    // so this says the directory the check above resolves to holds the migration.
    expect(env.TEST_MIGRATIONS.map((migration) => migration.name)).toContain('0001_auth.sql')
  })

  it('leaves the placeholder in wrangler.jsonc alone, so local dev needs no account', () => {
    provisioned(BUILT_CONFIG, { accountId: 'account', databaseId: 'database' })

    expect(BUILT_CONFIG.d1_databases[0].database_id).toBe('00000000-0000-0000-0000-000000000000')
    expect('account_id' in BUILT_CONFIG).toBe(false)
  })
})

// The subdomain and the account list are both read through the account API, so
// the stub below answers as that API does and records what was asked of it: the
// request is the whole of what this code contributes to a call nobody here can
// make for real.

const SUBDOMAIN_URL = `https://api.cloudflare.com/client/v4/accounts/${WHOAMI.accounts[0].id}/workers/subdomain`
const ACCOUNTS_URL = 'https://api.cloudflare.com/client/v4/accounts'

function stub(responses) {
  const calls = []
  const fetchImpl = async (url, init = {}) => {
    const method = init.method ?? 'GET'
    calls.push({
      url,
      method,
      headers: init.headers,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    })
    const [next] = responses.splice(0, 1)
    if (next === undefined) throw new Error(`no response left for ${method} ${url}`)
    return new Response(JSON.stringify(next.body), { status: next.status ?? 200 })
  }
  return { fetchImpl, calls }
}

function ensure(overrides) {
  const log = []
  const warn = []
  const recorder = {
    accountId: WHOAMI.accounts[0].id,
    subdomain: 'someone',
    token: 'token',
    log: (message) => log.push(message),
    warn: (message) => warn.push(message),
    ...overrides,
  }
  return { recorder, log, warn, run: () => ensureSubdomain(recorder) }
}

// `GET /accounts` is the first path to the account, so these tests answer it with
// the stub above and stand in for whoami with a function: the fallback would
// otherwise run `npx wrangler` against whatever credential the machine has.

function fromEnv(env, responses, whoami) {
  const { fetchImpl, calls } = stub(responses)
  const asked = []
  const readWhoami = () => {
    asked.push(true)
    if (whoami instanceof Error) throw whoami
    return whoami
  }
  return { calls, asked, run: () => accountOfEnv(env, fetchImpl, readWhoami) }
}

/** The environment a deploy has when nothing names the account: the token is the only way to it. */
const discover = (responses, whoami) => fromEnv({ CLOUDFLARE_API_TOKEN: 'token' }, responses, whoami)

const ACCOUNT_NOT_LISTED = {
  status: 403,
  body: { success: false, errors: [{ code: 10000, message: 'Authentication error' }] },
}

describe('the account a token belongs to', () => {
  it('is the one GET /accounts lists, without asking whoami', async () => {
    const { calls, asked, run } = discover([{ body: { success: true, result: [WHOAMI.accounts[0]] } }], WHOAMI)

    await expect(run()).resolves.toEqual(WHOAMI.accounts[0])
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe(ACCOUNTS_URL)
    expect(calls[0].method).toBe('GET')
    expect(calls[0].headers.Authorization).toBe('Bearer token')
    expect(asked).toEqual([])
  })

  it('is refused rather than guessed when the token is associated with none', async () => {
    const { asked, run } = discover([{ body: { success: true, result: [] } }], WHOAMI)

    await expect(run()).rejects.toThrow(/not associated with an account/)
    expect(asked).toEqual([])
  })

  it('is refused when the token can read more than one, and the refusal names them', async () => {
    // Taking the first of these is the deployment that lands on an account nobody
    // named, so the listing has to be the person's to narrow.
    const accounts = [
      { id: '023e105f4ecef8ad9ca31a8372d0c353', name: 'Someone' },
      { id: '1f3b7c2d4a5e4f8b9c0d1e2f3a4b5c6d', name: 'Somewhere Else' },
    ]
    const { asked, run } = discover([{ body: { success: true, result: accounts } }], WHOAMI)

    const error = await run().catch((thrown) => thrown)
    expect(error.message).toContain('2 accounts')
    for (const account of accounts) expect(error.message).toContain(`${account.name} (${account.id})`)
    expect(error.message).toMatch(/Reissue the token/)
    expect(asked).toEqual([])
  })

  it('is read from whoami when GET /accounts is refused', async () => {
    const { calls, asked, run } = discover([ACCOUNT_NOT_LISTED], WHOAMI)

    await expect(run()).resolves.toEqual(WHOAMI.accounts[0])
    expect(calls.map((call) => call.url)).toEqual([ACCOUNTS_URL])
    expect(asked).toHaveLength(1)
  })

  it('is refused with both answers when neither path can name one', async () => {
    // The two paths need different permissions, so a message carrying only one of
    // them leaves the reader to guess which permission to add.
    const whoami = new Error(
      'npx wrangler whoami --json failed:\n' +
        '✘ [ERROR] Failed to automatically retrieve account IDs for the logged in user.',
    )
    const { run } = discover([ACCOUNT_NOT_LISTED], whoami)

    const error = await run().catch((thrown) => thrown)
    expect(error.message).toContain(`GET ${ACCOUNTS_URL} answered 403`)
    expect(error.message).toContain('Authentication error')
    expect(error.message).toContain('Failed to automatically retrieve account IDs')
  })
})

// A deploy job that names the account does not ask for it: the id is the whole
// answer, and the only thing left unknown is the name the subdomain is made from.

const NOT_ASKED = new Error('the account must not be discovered')

describe('the account CLOUDFLARE_ACCOUNT_ID names', () => {
  it('is that id, with no request to the account API and no whoami', async () => {
    const { calls, asked, run } = fromEnv(
      { CLOUDFLARE_ACCOUNT_ID: WHOAMI.accounts[0].id, CLOUDFLARE_API_TOKEN: 'token' },
      [],
      NOT_ASKED,
    )

    await expect(run()).resolves.toEqual({ id: WHOAMI.accounts[0].id })
    expect(calls).toEqual([])
    expect(asked).toEqual([])
  })

  it('is that id even with no token, as the deploy after a `wrangler login` has none', async () => {
    const { calls, asked, run } = fromEnv({ CLOUDFLARE_ACCOUNT_ID: 'env-account' }, [], NOT_ASKED)

    await expect(run()).resolves.toEqual({ id: 'env-account' })
    expect(calls).toEqual([])
    expect(asked).toEqual([])
  })

  it('is discovered from the token when the variable is empty', async () => {
    const { calls, asked, run } = fromEnv(
      { CLOUDFLARE_ACCOUNT_ID: '', CLOUDFLARE_API_TOKEN: 'token' },
      [{ body: { success: true, result: [WHOAMI.accounts[0]] } }],
      WHOAMI,
    )

    await expect(run()).resolves.toEqual(WHOAMI.accounts[0])
    expect(calls.map((call) => call.url)).toEqual([ACCOUNTS_URL])
    expect(asked).toEqual([])
  })

  it('is read from whoami when neither the variable nor a token is there', async () => {
    const { calls, asked, run } = fromEnv({}, [], WHOAMI)

    await expect(run()).resolves.toEqual(WHOAMI.accounts[0])
    expect(calls).toEqual([])
    expect(asked).toHaveLength(1)
  })
})

describe('the workers.dev subdomain a first deploy needs', () => {
  it('is the one the account already has, and is not registered a second time', async () => {
    const { fetchImpl, calls } = stub([{ body: { success: true, result: { subdomain: 'someone' } } }])
    const { run, warn } = ensure({ fetch: fetchImpl })

    await expect(run()).resolves.toBe('someone')
    expect(calls.map((call) => call.method)).toEqual(['GET'])
    expect(calls[0].url).toBe(SUBDOMAIN_URL)
    expect(calls[0].headers.Authorization).toBe('Bearer token')
    expect(warn).toEqual([])
  })

  it('is registered from the account name when the account has none', async () => {
    // Cloudflare answers "this account has none" as an error, not as an empty
    // result: 10007, which is what wrangler reads to decide the same thing.
    const { fetchImpl, calls } = stub([
      { status: 404, body: { success: false, errors: [{ code: 10007, message: 'subdomain not found' }] } },
      { body: { success: true, result: { subdomain: 'someone' } } },
    ])
    const { run, warn } = ensure({ fetch: fetchImpl })

    await expect(run()).resolves.toBe('someone')
    expect(calls.map((call) => call.method)).toEqual(['GET', 'PUT'])
    expect(calls[1].url).toBe(SUBDOMAIN_URL)
    expect(calls[1].body).toEqual({ subdomain: 'someone' })
    expect(warn).toEqual([])
  })

  it('is a warning and no failure when the registration is refused', async () => {
    const { fetchImpl } = stub([
      { status: 404, body: { success: false, errors: [{ code: 10007, message: 'subdomain not found' }] } },
      { status: 403, body: { success: false, errors: [{ code: 10000, message: 'Authentication error' }] } },
    ])
    const { run, warn } = ensure({ fetch: fetchImpl })

    await expect(run()).resolves.toBeNull()
    expect(warn).toHaveLength(1)
    expect(warn[0]).toContain('403')
    expect(warn[0]).toContain('Authentication error')
  })

  it('is registered under four random characters when another account holds the name, whatever status says so', async () => {
    for (const taken of [
      { status: 409, body: { success: false, errors: [{ code: 10031, message: 'subdomain is unavailable' }] } },
      { status: 400, body: { success: false, errors: [{ code: 10031, message: 'subdomain is unavailable' }] } },
    ]) {
      const { fetchImpl, calls } = stub([
        { status: 404, body: { success: false, errors: [{ code: 10007, message: 'subdomain not found' }] } },
        taken,
        { body: { success: true, result: null } },
      ])
      const { run, warn } = ensure({ fetch: fetchImpl, subdomain: 'palm-poker' })

      const registered = await run()
      expect(registered).toMatch(/^palm-poker[a-z0-9]{4}$/)
      expect(calls.map((call) => call.method)).toEqual(['GET', 'PUT', 'PUT'])
      expect(calls[2].body).toEqual({ subdomain: registered })
      expect(warn).toEqual([])
    }
  })

  it('is left unregistered when the current one cannot be read', async () => {
    // 10000 is "this token may not read the subdomain": the account may well have
    // one, so registering over the guess would add a second name.
    const { fetchImpl, calls } = stub([
      { status: 403, body: { success: false, errors: [{ code: 10000, message: 'Authentication error' }] } },
    ])
    const { run, warn } = ensure({ fetch: fetchImpl })

    await expect(run()).resolves.toBeNull()
    expect(calls.map((call) => call.method)).toEqual(['GET'])
    expect(warn[0]).toContain('403')
  })

  it('is a warning rather than a failed deploy when the request never leaves', async () => {
    const { run, warn } = ensure({
      fetch: async () => {
        throw new TypeError('fetch failed')
      },
    })

    await expect(run()).resolves.toBeNull()
    expect(warn[0]).toContain('could not be sent')
    expect(warn[0]).toContain('fetch failed')
  })
})

describe('the subdomain name the account name becomes', () => {
  it('carries lower-case letters and digits only', () => {
    expect(subdomainSlug('Someone')).toBe('someone')
    expect(subdomainSlug("Yuma Seno's Account")).toBe('yumasenosaccount')
  })

  it('is short enough to leave the random characters room in a DNS label', () => {
    expect(subdomainSlug('a'.repeat(80))).toHaveLength(32)
  })

  it('is the empty string for a name a DNS label cannot hold, so the caller can fall back', () => {
    expect(subdomainSlug('ユマ')).toBe('')
  })
})

describe('the subdomain a workers.dev response carries', () => {
  it('is read from the result', () => {
    expect(subdomainOf({ success: true, result: { subdomain: 'someone' } })).toBe('someone')
  })

  it('is absent from a body that carries none, whichever way the API says so', () => {
    expect(subdomainOf({ success: true, result: null })).toBeNull()
    expect(subdomainOf({ success: true, result: {} })).toBeNull()
    expect(subdomainOf({ success: false, errors: [{ message: 'not found' }] })).toBeNull()
    expect(subdomainOf(null)).toBeNull()
  })
})
