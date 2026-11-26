import { execFile } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

const PACKAGE_DIR = dirname(fileURLToPath(import.meta.url))
const BUNDLED_CLI = join(PACKAGE_DIR, 'bin', 'arkcli.exe')
const ROUTE_PATH = '/ark-usage'

const CLI_TIMEOUT_MS = 25_000
const MONTH_TTL_MS = 30_000
const PLAN_TTL_MS = 30_000
const BALANCE_TTL_MS = 5 * 60_000
const FREE_QUOTA_TTL_MS = 5 * 60_000
const CACHE_TTL_MS = 30_000
const FORCE_REFRESH_INTERVAL_MS = 15_000

const sourceCache = new Map()
let responseCache = null
let responseCacheAt = 0
let responseInflight = null
let lastForcedAt = 0
let stagedCliPath = null
let cliReady = null

export const inject = ['webServer', 'connection']

export function apply(ctx) {
  const routeDisposer = ctx.webServer.register({
    kind: 'exact',
    path: ROUTE_PATH,
    resource: (request, peer) => handleRequest(ctx, request, peer),
  })
  ctx.effect(() => () => routeDisposer(), 'ark-usage route')

  // Warm the first response so an opening page can render immediately.
  ctx.effect(() => {
    const timer = setTimeout(() => {
      collect(false).catch(() => {})
    }, 1_200)
    return () => clearTimeout(timer)
  }, 'ark-usage warmup')
}

async function handleRequest(ctx, request, peer) {
  // Direct HTTP requests have no Peer and must pass the same Host, Origin and
  // browser-authentication checks as DSH's own API. IPC readers are admitted
  // by their caller and supply an authenticated Peer instead.
  if (!peer) {
    const rejection = ctx.connection.requestRejection(request)
    if (rejection) {
      return jsonResponse({ error: rejection === 401 ? 'Authentication required' : 'Forbidden' }, rejection)
    }
  }
  if (request.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }
  let force = false
  try {
    force = new URL(request.url, 'http://localhost').searchParams.get('refresh') === '1'
  } catch {
    force = false
  }
  try {
    const data = await collect(force)
    const hasAny = Boolean(data.month || data.plan || data.balance || data.freeQuota)
    if (!hasAny) {
      return jsonResponse({
        ...data,
        fatal: 'All Ark data sources failed',
      }, 502)
    }
    return jsonResponse(data)
  } catch (error) {
    return jsonResponse({
      updatedAt: new Date().toISOString(),
      fatal: failureMessage(error),
      month: null,
      plan: null,
      balance: null,
      freeQuota: null,
      errors: [{ source: 'hud', message: failureMessage(error) }],
    }, 502)
  }
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  })
}

async function collect(force) {
  const now = Date.now()
  if (!force && responseCache && now - responseCacheAt < CACHE_TTL_MS) {
    return responseCache
  }
  // An authenticated user can still ask for a refresh, but cannot make every
  // browser request spawn another set of CLI calls.
  if (force && responseCache && now - lastForcedAt < FORCE_REFRESH_INTERVAL_MS) {
    return responseCache
  }
  if (responseInflight) return responseInflight
  if (force) lastForcedAt = now

  responseInflight = (async () => {
    const [month, plan, balance, freeQuota] = await Promise.all([
      readSource('month', MONTH_TTL_MS, force, loadMonth),
      readSource('plan', PLAN_TTL_MS, force, loadPlan),
      readSource('balance', BALANCE_TTL_MS, force, loadBalance),
      readSource('freeQuota', FREE_QUOTA_TTL_MS, force, loadFreeQuota),
    ])

    const data = {
      updatedAt: new Date().toISOString(),
      month: month.value ?? null,
      plan: plan.value ?? null,
      balance: balance.value ?? null,
      freeQuota: freeQuota.value ?? null,
      errors: [
        ...(month.ok ? [] : [{ source: 'month', message: month.error }]),
        ...(plan.ok ? [] : [{ source: 'plan', message: plan.error }]),
        ...(balance.ok ? [] : [{ source: 'balance', message: balance.error }]),
        ...(freeQuota.ok ? [] : [{ source: 'freeQuota', message: freeQuota.error }]),
      ],
    }
    responseCache = data
    responseCacheAt = Date.now()
    return data
  })().finally(() => {
    responseInflight = null
  })

  return responseInflight
}

function readSource(key, ttlMs, force, loader) {
  const entry = sourceCache.get(key)
  if (!force && entry?.ok && entry.value !== undefined && Date.now() - entry.at < ttlMs) {
    return Promise.resolve({ ok: true, value: entry.value })
  }
  if (entry?.inflight) return entry.inflight

  const next = entry ?? {}
  sourceCache.set(key, next)
  next.inflight = (async () => {
    try {
      const value = await loader()
      next.ok = true
      next.value = value
      next.at = Date.now()
      next.error = undefined
      return { ok: true, value }
    } catch (error) {
      next.ok = false
      next.error = failureMessage(error)
      return {
        ok: false,
        error: next.error,
        value: next.value,
        at: next.at,
      }
    }
  })().finally(() => {
    next.inflight = undefined
  })
  return next.inflight
}

const CLI_ENV_EXACT = new Set([
  'ALL_PROXY', 'APPDATA', 'COMSPEC', 'HOME', 'HOMEDRIVE', 'HOMEPATH',
  'HTTP_PROXY', 'HTTPS_PROXY', 'LOCALAPPDATA', 'NO_PROXY', 'PATH',
  'PATHEXT', 'SYSTEMDRIVE', 'SYSTEMROOT', 'TEMP', 'TMP', 'USERPROFILE',
])

function cliEnvironment() {
  const env = {}
  for (const [key, value] of Object.entries(process.env)) {
    const upper = key.toUpperCase()
    // Ark/Volcengine credentials are relevant to this CLI. Unrelated DSH and
    // model-provider secrets must not leak into a bundled third-party process.
    if (CLI_ENV_EXACT.has(upper) || /^(ARK|ARKCLI|VOLC|VOLCENGINE)_/.test(upper)) {
      env[key] = value
    }
  }
  return env
}

async function runJson(args) {
  const cli = resolveCli()
  await prepareCli(cli)
  const { stdout } = await execFileAsync(cli, args, {
    timeout: CLI_TIMEOUT_MS,
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
    encoding: 'utf8',
    env: cliEnvironment(),
  })
  const text = String(stdout).trim()
  if (!text) throw new Error('Ark CLI returned no output')
  try {
    return JSON.parse(text)
  } catch {
    throw new Error('Ark CLI returned non-JSON output')
  }
}

function prepareCli(cli) {
  // The first business command can migrate the CLI's state files. Run one
  // preflight so four parallel metric reads never race that migration.
  if (cliReady && cliReady.cli === cli) return cliReady.promise
  const promise = execFileAsync(cli, ['auth', 'status'], {
    timeout: CLI_TIMEOUT_MS,
    maxBuffer: 4 * 1024 * 1024,
    windowsHide: true,
    encoding: 'utf8',
    env: cliEnvironment(),
  }).then(() => undefined, () => undefined)
  cliReady = { cli, promise }
  return promise
}

function resolveCli() {
  const override = process.env.ARKCLI_PATH
  if (override && existsSync(override)) return override
  if (!existsSync(BUNDLED_CLI)) return 'arkcli'

  // DSH confines executables launched from the workspace. A binary living
  // inside the workspace cannot create the CLI's state under the user profile,
  // so stage the bundled CLI in the system temp directory before executing it.
  if (stagedCliPath && existsSync(stagedCliPath)) return stagedCliPath

  const size = statSync(BUNDLED_CLI).size
  const runtimeDir = join(tmpdir(), 'dsh-ark-usage-hud')
  const runtimeCli = join(runtimeDir, `arkcli-1.0.64-${size}.exe`)
  if (!existsSync(runtimeCli) || statSync(runtimeCli).size !== size) {
    mkdirSync(runtimeDir, { recursive: true })
    copyFileSync(BUNDLED_CLI, runtimeCli)
  }
  stagedCliPath = runtimeCli
  return runtimeCli
}

function loadMonth() {
  const range = monthRange()
  return runJson([
    'usage', 'stats',
    '--start', range.start,
    '--end', range.end,
    '--interval', 'Day',
    '--by', 'model',
    '--format', 'json',
  ]).then((raw) => {
    const records = Array.isArray(raw.records) ? raw.records : []
    const byModel = new Map()
    let requests = 0
    let input = 0
    let output = 0
    let cacheHit = 0
    let total = 0

    for (const record of records) {
      const tokens = number(record.TotalTokens)
      const model = String(record.ModelName || 'unknown')
      const item = byModel.get(model) ?? { model, tokens: 0, requests: 0 }
      item.tokens += tokens
      item.requests += number(record.ReqCnt)
      byModel.set(model, item)
      requests += number(record.ReqCnt)
      input += number(record.InputTokens)
      output += number(record.OutputTokens)
      cacheHit += number(record.CacheTokensHit)
      total += tokens
    }

    const models = [...byModel.values()].sort((a, b) => b.tokens - a.tokens)
    const topModels = models.slice(0, 8)
    const other = models.slice(8).reduce((sum, item) => sum + item.tokens, 0)

    return {
      start: range.start,
      end: range.end,
      totals: {
        tokens: total || number(raw.totals?.TotalTokens),
        input,
        output,
        cacheHit,
        requests,
      },
      topModels,
      otherModels: other,
    }
  })
}

function loadPlan() {
  return runJson(['usage', 'plan', '--format', 'json']).then((raw) => {
    const items = (Array.isArray(raw.items) ? raw.items : []).map((item) => ({
      product: String(item.product || 'unknown'),
      edition: item.edition ? String(item.edition) : null,
      tier: item.tier ? String(item.tier) : null,
      periods: (Array.isArray(item.periods) ? item.periods : []).map((period) => {
        const total = period.total == null ? null : number(period.total)
        const used = number(period.used)
        return {
          label: String(period.label || ''),
          used,
          total,
          remaining: total == null ? null : Math.max(0, total - used),
          percent: period.percent == null ? (total ? used / total * 100 : null) : number(period.percent),
          resetAt: period.reset_at ? String(period.reset_at) : null,
        }
      }),
    }))
    return { items }
  })
}

function loadBalance() {
  return runJson(['api', 'billing.query_balance_acct', '--params', '{}']).then((raw) => {
    const result = raw?.Result ?? {}
    return {
      available: money(result.AvailableBalance),
      cash: money(result.CashBalance),
      currency: String(result.Currency || 'CNY'),
      arrears: money(result.ArrearsBalance),
      creditLimit: money(result.CreditLimit),
      freeze: money(result.FreezeAmount),
    }
  })
}

function loadFreeQuota() {
  return runJson([
    'usage', 'balance',
    '--type', 'free-quota',
    '--format', 'json',
    '--page-size', '50',
  ]).then((raw) => {
    const items = Array.isArray(raw.items) ? raw.items : []
    const models = []
    let remaining = 0
    let total = 0
    let consumed = 0

    for (const item of items) {
      const packs = Array.isArray(item.resource_packs)
        ? item.resource_packs.filter((pack) => pack.type === 'FreeInference')
        : []
      if (packs.length === 0) continue
      const modelRemaining = packs.reduce((sum, pack) => sum + number(pack.remaining), 0)
      const modelTotal = packs.reduce((sum, pack) => sum + number(pack.total), 0)
      const modelConsumed = packs.reduce((sum, pack) => sum + number(pack.consumed), 0)
      remaining += modelRemaining
      total += modelTotal
      consumed += modelConsumed
      models.push({
        model: String(item.model || 'unknown'),
        displayName: String(item.display_name || item.model || 'unknown'),
        remaining: modelRemaining,
        total: modelTotal,
      })
    }

    models.sort((a, b) => b.remaining - a.remaining)
    return {
      remaining,
      total,
      consumed,
      modelsCovered: models.length,
      topModels: models.slice(0, 5),
    }
  })
}

function monthRange(now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), 1)
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return { start: dateKey(start), end: dateKey(end) }
}

function dateKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

function number(value) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function money(value) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function failureMessage(error) {
  let text = ''
  if (error && typeof error.stderr === 'string' && error.stderr.trim()) text = error.stderr
  else if (error && typeof error.message === 'string') text = error.message
  else text = String(error)
  try {
    const parsed = JSON.parse(text.trim())
    const message = parsed?.error?.message || parsed?.message
    if (typeof message === 'string' && message) text = message
  } catch {
    // Not a CLI JSON error envelope; keep the raw text.
  }
  text = text
    .replace(/ark-[0-9a-f]{8,}-[0-9a-f]+/gi, 'ark-***')
    .replace(/ark-[0-9a-f-]{8,}/gi, 'ark-***')
    .replace(/\bBearer\s+[A-Za-z0-9._~+\/-]+/gi, 'Bearer ***')
    .replace(/([A-Z]:\\Users\\|\/home\/|\/Users\/)[^\\\s/]+/gi, '$1***')
    .replace(/\b(sk-[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9]+|github_pat_[A-Za-z0-9_]+)\b/g, '***')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-2)
    .join(' ')
  return text.slice(0, 240) || 'Unknown Ark CLI failure'
}
