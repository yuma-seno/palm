import { env } from 'cloudflare:test'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { accountIdOf, databaseIdOf, provisioned } from '../scripts/provision.mjs'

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
