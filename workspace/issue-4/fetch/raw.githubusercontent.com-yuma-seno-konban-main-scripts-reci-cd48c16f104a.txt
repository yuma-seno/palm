// レシピ配信の配信物を作り、Cloudflare R2 へ上げる。
//
// `scripts/recipes-cd.sh` から呼ばれる(呼び出し元は .github/atomaton/config.yaml の
// `deploy.on_merge`)。トークンが無くても `check-version` と `build` は動くので、
// 実アップロードの代わりに配信物の形(ファイルの存在・manifest のキー・dbUrl)を
// ここまでで確かめられる。
//
// 配信先(バケットの公開ドメイン)は `base-url` が Cloudflare API から取る。バケットが
// 無ければそこで作り、公開が無効なら有効にする(初回の配信はバケット作成から始まる)。
// 端末に焼き込む `src/config.ts` の `recipesManifestUrl` は、CD からは書き換えられない
// (main は PR 経由の ruleset)ので、設定済みなら API のドメインと一致するかだけを見る。
//
// 版の正は src/db/recipes/version.ts。ただ「いま配るものの版」は生成された db の
// `PRAGMA user_version` を見る。両者が一致することは src/db/schema.test.ts が見張って
// いるので、ここでは「実際に配るファイル」の側を見て、版を埋め損ねた db を上げない。
import { Buffer } from 'node:buffer';
import { closeSync, copyFileSync, mkdirSync, openSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const builtDbPath = join(root, 'assets', 'db', 'recipes.db');
const configPath = join(root, 'src', 'config.ts');
const MANIFEST_NAME = 'manifest.json';
const DEFAULT_BUCKET = 'konban-recipes';
// 端末は日本から取得する。location はバケットを最初に作るときしか効かず、消して同じ
// 名前で作り直しても最初の場所が使われる(Cloudflare の API リファレンス)。作成の口は
// CD が開けるので、ここで決めておく。違う場所で作ってしまうと、あとからは直せない。
const BUCKET_LOCATION = 'apac';
const DEFAULT_ENDPOINT = 'https://api.cloudflare.com';
const DEFAULT_OUT = 'build/recipes-release';

function fail(message) {
  console.error(message);
  process.exit(1);
}

/** 生成されたレシピDBの版。無ければ「先に生成しろ」と言って落ちる。 */
function readBuiltVersion() {
  let db;
  try {
    db = new DatabaseSync(builtDbPath, { readOnly: true });
  } catch {
    fail('assets/db/recipes.db を開けません。先に npm run db:recipes を走らせてください');
  }
  try {
    const version = Number(db.prepare('PRAGMA user_version').get()?.user_version);
    if (!Number.isInteger(version) || version < 1) {
      fail('assets/db/recipes.db の PRAGMA user_version が読めません');
    }
    return version;
  } finally {
    db.close();
  }
}

/** version.ts のテキストから版を読む。前のコミットの版と比べるのに使う。 */
function readVersionSource(path) {
  let source;
  try {
    source = readFileSync(path, 'utf8');
  } catch {
    fail(`${path} が読めません`);
  }
  const match = source.match(/RECIPES_DB_VERSION = (\d+)/);
  if (!match) {
    fail(`${path} の RECIPES_DB_VERSION が読めません`);
  }
  return Number(match[1]);
}

/**
 * アプリが読む `manifest.json` の URL。未設定なら空文字列。
 *
 * `src/config.ts` は TS なので評価せず、1 行のリテラルだけを見る。
 */
function readManifestUrl(path) {
  let source;
  try {
    source = readFileSync(path, 'utf8');
  } catch {
    fail(`${path} が読めません`);
  }
  const match = source.match(/recipesManifestUrl:\s*(['"])([^'"]*)\1/);
  if (!match) {
    fail(`${path} の recipesManifestUrl が読めません(文字列リテラルで書いてください)`);
  }
  return match[2].trim();
}

/** 配信物を置くディレクトリの URL。https だけを受ける。 */
function normalizeBaseUrl(value) {
  const trimmed = (value ?? '').trim().replace(/\/+$/, '');
  if (trimmed === '') {
    fail('配信先の URL がありません');
  }
  let url;
  try {
    url = new URL(trimmed);
  } catch {
    fail(`配信先が URL として読めません: ${value}`);
  }
  if (url.protocol !== 'https:') {
    fail(`配信先は https にしてください: ${value}`);
  }
  return trimmed;
}

/** `.../manifest.json` の URL から、配信物を置くディレクトリの URL を作る。 */
function baseUrlFromManifest(manifestUrl) {
  const trimmed = (manifestUrl ?? '').trim().replace(/\/+$/, '');
  if (!trimmed.endsWith(`/${MANIFEST_NAME}`)) {
    fail(`manifest の URL は .../${MANIFEST_NAME} を指している必要があります(いま: ${manifestUrl})`);
  }
  return normalizeBaseUrl(trimmed.slice(0, -`/${MANIFEST_NAME}`.length));
}

/** deploy のジョブが渡す 2 つのシークレット。無ければ何を入れればよいかを言って落ちる。 */
function credentials() {
  const token = (process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
  const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
  if (token === '') {
    fail('CLOUDFLARE_API_TOKEN がありません。R2 書き込み権限つきの API トークンを環境変数で渡してください');
  }
  if (accountId === '') {
    fail('CLOUDFLARE_ACCOUNT_ID がありません。Cloudflare のアカウント ID を環境変数で渡してください');
  }
  return { token, accountId };
}

/** バケットの公開ドメインが取れなかったときの、原因別の言い方。 */
function domainProblem(status, bucket) {
  if (status === 401 || status === 403) {
    return [
      `R2 のバケット設定を読めませんでした(HTTP ${status})。`,
      'API トークンに R2 の編集(R2:Edit)権限が要ります。',
      `または手動で R2 > ${bucket} > Settings > Public Development URL を有効にしてください。`,
    ].join('\n');
  }
  return `R2 の公開ドメインを取得できませんでした(HTTP ${status})。`;
}

/** `{success, result: {domain, enabled}}` を読む。公開が無効なら `enabled` が false。 */
async function readManagedDomain(response, bucket) {
  const body = await response.text();
  if (!response.ok) {
    fail(`${domainProblem(response.status, bucket)}\n${body}`);
  }
  let payload;
  try {
    payload = JSON.parse(body);
  } catch {
    fail(`R2 の公開ドメインの応答が JSON として読めません\n${body}`);
  }
  const domain = payload?.result?.domain;
  if (typeof domain !== 'string' || domain === '') {
    fail(`R2 の公開ドメインの応答に result.domain がありません\n${body}`);
  }
  return { domain, enabled: payload.result.enabled !== false };
}

/**
 * バケットを作る。公開ドメインの読み出しが 404 のとき(バケットが無いとき)に呼ぶ。
 *
 * 「既にある」は失敗ではないので、ここでは成否を決めない。作ったあとに公開ドメインを
 * 読み直し、それで判断する。既存バケットへの作成がどの形で返るか(409 とエラーコード、
 * という想定)は実機で確かめられていないため、応答はそのままログに出す。判定を応答の
 * 形に頼らせないのは、形が違っていても初回の配信が止まらないようにするため。
 *
 * 401/403 だけは待っても直らないので、権限の話をして落とす。
 *
 * 場所(`BUCKET_LOCATION`)はここでしか決められない。応答の `result.location` に実際の
 * 値が出るので、body ごとログに残す。
 */
async function createBucket({ endpoint, token, accountId, bucket }) {
  const url = `${endpoint}/client/v4/accounts/${encodeURIComponent(accountId)}/r2/buckets`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: bucket, locationHint: BUCKET_LOCATION }),
  });
  const body = await response.text();

  if (response.status === 401 || response.status === 403) {
    fail(
      [
        `バケット ${bucket} を作れませんでした(HTTP ${response.status})。`,
        'API トークンに R2 の編集(R2:Edit)権限が要ります。',
        `ダッシュボードの R2 > Create bucket で ${bucket} を手で作ることもできます(そのあと、もう一度実行してください)。`,
        body,
      ].join('\n'),
    );
  }

  const verb = response.ok ? '作成しました' : '作成を試みました';
  console.error(`バケット ${bucket} が無かったので${verb}(HTTP ${response.status})。応答: ${body}`);
  return { status: response.status, body };
}

/**
 * バケットの公開ドメイン(`https://pub-<ID>.r2.dev`)。バケットが無ければ作り、公開が
 * 無効なら有効にしてから返す。
 *
 * `GET .../r2/buckets/<bucket>/domains/managed` が `{domain, enabled}` を返し、
 * 同じ URL への `PUT {enabled: true}` で有効にできる。初回の CD はバケットが無い状態
 * から始まるので、404 のときは `POST .../r2/buckets` で作って読み直す。
 */
async function managedDomain({ endpoint, bucket }) {
  const { token, accountId } = credentials();
  const url = `${endpoint}/client/v4/accounts/${encodeURIComponent(accountId)}/r2/buckets/${encodeURIComponent(bucket)}/domains/managed`;
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  let response = await fetch(url, { headers });
  if (response.status === 404) {
    const created = await createBucket({ endpoint, token, accountId, bucket });
    response = await fetch(url, { headers });
    if (response.status === 404) {
      fail(
        [
          `バケット ${bucket} を作ろうとしましたが、まだ見つかりません(HTTP 404)。`,
          `作成 API の応答: HTTP ${created.status} ${created.body}`,
          '少し待ってからもう一度実行してください。',
        ].join('\n'),
      );
    }
  }

  const current = await readManagedDomain(response, bucket);
  if (current.enabled) {
    return current.domain;
  }
  // stdout は呼び出し側が読む URL だけ。経過は stderr に出す。
  console.error(`R2 の公開ドメインが無効だったので有効にします: ${current.domain}`);
  const enabled = await readManagedDomain(
    await fetch(url, { method: 'PUT', headers, body: JSON.stringify({ enabled: true }) }),
    bucket,
  );
  if (!enabled.enabled) {
    fail(`R2 の公開ドメインを有効にできませんでした: ${enabled.domain}`);
  }
  return enabled.domain;
}

/**
 * 配信先を決める。
 *
 * `src/config.ts` の `recipesManifestUrl` が未設定なら、API で取ったドメインをそのまま
 * 使い、人が設定できるよう URL を notice に出す。設定済みなら、API のドメインと
 * 食い違っていないかを見る(端末が取りに行く先と CD が上げる先を同じに保つ)。
 */
async function baseUrl({ config, endpoint, bucket }) {
  const domain = await managedDomain({ endpoint, bucket });
  const resolved = normalizeBaseUrl(`https://${domain}`);
  const configured = readManifestUrl(config);

  if (configured === '') {
    console.error(
      [
        `::notice title=配信先::${resolved}/${MANIFEST_NAME} を src/config.ts の`,
        'recipesManifestUrl に入れてください。端末はここからレシピDBを取りに来ます。',
      ].join(' '),
    );
    return resolved;
  }

  const configuredBase = baseUrlFromManifest(configured);
  if (configuredBase !== resolved) {
    fail(
      [
        '配信先が 2 か所で食い違っています。',
        `  src/config.ts の recipesManifestUrl: ${configuredBase}/${MANIFEST_NAME}`,
        `  R2 のバケット ${bucket} の公開ドメイン: ${resolved}/${MANIFEST_NAME}`,
        '端末が取りに行く先と CD が上げる先を同じにするため、配信しません。',
        `R2 のドメインに合わせるなら src/config.ts を ${resolved}/${MANIFEST_NAME} にしてください。`,
      ].join('\n'),
    );
  }
  return configuredBase;
}

/** `recipes-<版>.db` が SQLite で、manifest と同じ版を持っているか。 */
function dbProblems(dbPath, version) {
  const problems = [];
  const header = Buffer.alloc(16);
  const fd = openSync(dbPath, 'r');
  try {
    readSync(fd, header, 0, 16, 0);
  } finally {
    closeSync(fd);
  }
  if (header.toString('latin1') !== 'SQLite format 3\u0000') {
    problems.push(`${basename(dbPath)} が SQLite ファイルではありません`);
    return problems;
  }
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const actual = Number(db.prepare('PRAGMA user_version').get()?.user_version);
    if (actual !== version) {
      problems.push(
        `${basename(dbPath)} の PRAGMA user_version が ${actual} で、manifest.version の ${version} と違います`,
      );
    }
  } finally {
    db.close();
  }
  return problems;
}

/**
 * 配信物の形を確かめる。
 *
 * `build` が書いた直後と `upload` が上げる直前の両方がここを通るので、スタブで
 * 確かめた形と実際に上げるものが同じになる。`baseUrl` を渡すと dbUrl が公開 URL と
 * 一致するかまで見る(渡さないときはファイル名まで)。
 */
function verifyRelease(dir, baseUrl) {
  const manifestPath = join(dir, MANIFEST_NAME);
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch (error) {
    fail(`${manifestPath} が manifest.json として読めません: ${error.message}`);
  }

  const keys = Object.keys(manifest).sort();
  if (keys.join(',') !== 'dbUrl,version') {
    fail(`${MANIFEST_NAME} のキーは version と dbUrl だけにしてください(いま: ${keys.join(', ') || 'なし'})`);
  }
  const version = manifest.version;
  if (!Number.isInteger(version) || version < 1) {
    fail(`manifest.version は 1 以上の整数にしてください(いま: ${JSON.stringify(version)})`);
  }

  const problems = [];
  const dbName = `recipes-${version}.db`;
  const dbPath = join(dir, dbName);
  let dbSize = -1;
  try {
    dbSize = statSync(dbPath).size;
  } catch {
    problems.push(`${dbPath} がありません`);
  }
  if (dbSize === 0) {
    problems.push(`${dbName} が空です`);
  }
  if (dbSize > 0) {
    problems.push(...dbProblems(dbPath, version));
  }

  const dbUrl = manifest.dbUrl;
  if (typeof dbUrl !== 'string' || dbUrl === '') {
    problems.push('manifest.dbUrl が空です');
  } else {
    if (dbUrl.split('/').pop() !== dbName) {
      problems.push(`manifest.dbUrl のファイル名が ${dbName} ではありません(${dbUrl})`);
    }
    try {
      new URL(dbUrl);
    } catch {
      problems.push(`manifest.dbUrl が絶対 URL ではありません(${dbUrl})`);
    }
    if (baseUrl && dbUrl !== `${baseUrl}/${dbName}`) {
      problems.push(`manifest.dbUrl が公開 URL と違います(期待 ${baseUrl}/${dbName} / いま ${dbUrl})`);
    }
  }

  if (problems.length > 0) {
    fail(`配信物の形が想定と違います:\n  - ${problems.join('\n  - ')}`);
  }
}

function checkVersion({ previousVersionFile }) {
  const current = readBuiltVersion();
  if (!previousVersionFile) {
    console.log(`版: ${current}(前の版とは比べていません)`);
    return;
  }
  const previous = readVersionSource(previousVersionFile);
  if (current <= previous) {
    fail(
      [
        `レシピDBの版が上がっていません(前 ${previous} / いま ${current})。`,
        'recipes/*.yaml を変えたら src/db/recipes/version.ts の RECIPES_DB_VERSION を上げてください。',
        '端末は manifest.json の版を比べて取りに来るので、版が同じままだと新しいレシピは配られません。',
        '版上げを CI に書かせないのは、version.ts が「手書きの正」で schema.test.ts が見張っているからです。',
      ].join('\n'),
    );
  }
  console.log(`OK: 版が ${previous} から ${current} に上がっています`);
}

function build({ baseUrl: target, out }) {
  const base = normalizeBaseUrl(target);
  const version = readBuiltVersion();

  mkdirSync(out, { recursive: true });
  const dbName = `recipes-${version}.db`;
  copyFileSync(builtDbPath, join(out, dbName));
  const dbUrl = `${base}/${dbName}`;
  writeFileSync(join(out, MANIFEST_NAME), `${JSON.stringify({ version, dbUrl }, null, 2)}\n`);
  verifyRelease(out, base);

  console.log(`配信物を作りました: ${out}`);
  console.log(`  ${dbName} (${statSync(join(out, dbName)).size} bytes)`);
  console.log(`  ${MANIFEST_NAME} {version: ${version}, dbUrl: "${dbUrl}"}`);
}

async function upload({ dir, endpoint, bucket }) {
  const { token, accountId } = credentials();

  verifyRelease(dir, null);
  const manifest = JSON.parse(readFileSync(join(dir, MANIFEST_NAME), 'utf8'));
  const dbName = `recipes-${manifest.version}.db`;

  const objects = [
    { key: dbName, path: join(dir, dbName), contentType: 'application/octet-stream' },
    // manifest は最後。先に上げると、まだ R2 に無い db を指す版を端末が読む。
    { key: MANIFEST_NAME, path: join(dir, MANIFEST_NAME), contentType: 'application/json' },
  ];

  for (const object of objects) {
    const url = `${endpoint}/client/v4/accounts/${encodeURIComponent(accountId)}/r2/buckets/${encodeURIComponent(bucket)}/objects/${encodeURIComponent(object.key)}`;
    const body = readFileSync(object.path);
    const response = await fetch(url, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': object.contentType },
      body,
    });
    if (!response.ok) {
      fail(`R2 へのアップロードに失敗しました: ${object.key} (HTTP ${response.status})\n${await response.text()}`);
    }
    console.log(`uploaded ${bucket}/${object.key} (${body.length} bytes)`);
  }
}

function parseArgs(argv) {
  const options = { command: argv[0] ?? '' };
  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith('--')) {
      fail(`引数の形が違います: ${arg}`);
    }
    options[arg.slice(2)] = argv[index + 1] ?? '';
    index += 1;
  }
  return options;
}

const usage = [
  '使い方:',
  '  node scripts/recipes-release.mjs check-version [--previous-version-file <path>]',
  '  node scripts/recipes-release.mjs manifest-url [--config <path>]',
  '  node scripts/recipes-release.mjs base-url [--config <path>] [--endpoint <URL>] [--bucket <name>]',
  '  node scripts/recipes-release.mjs build --base-url <URL> [--out <dir>]',
  '  node scripts/recipes-release.mjs upload [--dir <dir>] [--endpoint <URL>] [--bucket <name>]',
].join('\n');

const options = parseArgs(process.argv.slice(2));
switch (options.command) {
  case 'check-version':
    checkVersion({ previousVersionFile: options['previous-version-file'] });
    break;
  case 'manifest-url':
    // 端末に焼き込んだ配信先。空なら、この実行が初回の配信(config 側が決める番)。
    console.log(readManifestUrl(options.config ?? configPath));
    break;
  case 'base-url':
    console.log(
      await baseUrl({
        config: options.config ?? configPath,
        endpoint: options.endpoint ?? DEFAULT_ENDPOINT,
        bucket: options.bucket ?? DEFAULT_BUCKET,
      }),
    );
    break;
  case 'build':
    build({ baseUrl: options['base-url'], out: options.out ?? DEFAULT_OUT });
    break;
  case 'upload':
    await upload({
      dir: options.dir ?? DEFAULT_OUT,
      endpoint: options.endpoint ?? DEFAULT_ENDPOINT,
      bucket: options.bucket ?? DEFAULT_BUCKET,
    });
    break;
  default:
    fail(usage);
}
