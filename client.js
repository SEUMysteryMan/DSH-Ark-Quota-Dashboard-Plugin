window.__ModuleLoader__.load({
  id: '@local/ark-usage-hud',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'arkUsage'
    const REFRESH_MS = 60_000

    const EN = {
      badgeTitle: 'Ark usage',
      panelTitle: 'Ark usage',
      expand: 'Show Ark usage details',
      collapse: 'Hide Ark usage details',
      refresh: 'Refresh',
      refreshing: 'Refreshing',
      close: 'Close',
      loading: 'Loading Ark usage…',
      unavailable: 'Ark data unavailable',
      retry: 'Retry',
      errorTitle: 'Could not read Ark data',
      errorHint: 'Check that Ark CLI is signed in: arkcli auth status',
      pillMonth: 'this month',
      pillRemaining: 'plan left',
      pillBalance: 'balance',
      tokensShort: 'tok',
      monthTokens: 'This month tokens',
      planRemaining: 'Plan remaining (month)',
      accountBalance: 'Account balance',
      freeQuota: 'Free quota',
      available: 'available',
      remaining: 'remaining',
      used: 'used',
      reset: 'resets',
      today: 'Today',
      fiveHours: '5 hours',
      weekly: 'Weekly',
      monthly: 'Billing cycle',
      session: 'Session',
      planPeriods: 'Plan periods',
      agentPlan: 'Agent Plan',
      codingPlan: 'Coding Plan',
      tokenBreakdown: 'Token breakdown',
      input: 'Input',
      output: 'Output',
      cacheHit: 'Cache hit (of input)',
      requests: 'Requests',
      topModels: 'Top models',
      otherModels: 'Other models',
      freeQuotaTitle: 'Free inference quota',
      modelsCovered: 'models covered',
      updated: 'Checked',
      autoRefresh: 'Refreshes every 60s',
      warnings: 'Partial data',
      stale: 'Refresh failed; showing last data',
      noData: 'No data yet',
      quotaNote: 'Quota units differ from tokens and reset on the subscription cycle.',
      monthHint: 'Monthly quota follows the subscription cycle; the reset date is shown above.',
      tier: 'tier',
      personal: 'personal',
      enterprise: 'enterprise',
    }

    const ZH = {
      badgeTitle: '方舟额度',
      panelTitle: '方舟额度看板',
      expand: '展开方舟额度明细',
      collapse: '收起方舟额度明细',
      refresh: '刷新',
      refreshing: '刷新中',
      close: '关闭',
      loading: '正在加载方舟数据…',
      unavailable: '方舟数据不可用',
      retry: '重试',
      errorTitle: '无法读取方舟数据',
      errorHint: '请确认 Ark CLI 已登录：arkcli auth status',
      pillMonth: '本月',
      pillRemaining: '套餐剩余',
      pillBalance: '余额',
      tokensShort: 'tok',
      monthTokens: '本月 Tokens',
      planRemaining: '套餐剩余（月）',
      accountBalance: '账户余额',
      freeQuota: '免费额度',
      available: '可用',
      remaining: '剩余',
      used: '已用',
      reset: '重置',
      today: '今天',
      fiveHours: '5 小时',
      weekly: '本周',
      monthly: '计费周期',
      session: '会话',
      planPeriods: '套餐周期',
      agentPlan: 'Agent Plan',
      codingPlan: 'Coding Plan',
      tokenBreakdown: 'Token 明细',
      input: '输入',
      output: '输出',
      cacheHit: '缓存命中（输入内）',
      requests: '请求数',
      topModels: '模型用量',
      otherModels: '其他模型',
      freeQuotaTitle: '免费推理额度',
      modelsCovered: '个模型',
      updated: '检查于',
      autoRefresh: '每 60 秒自动刷新',
      warnings: '部分数据未取到',
      stale: '刷新失败，显示上次数据',
      noData: '暂无数据',
      quotaNote: '额度单位不同于 Tokens，且按订阅周期重置。',
      monthHint: '月额度按订阅周期计算，重置日期见上方；它与自然月统计的本月 Tokens 不一定同步。',
      tier: '档位',
      personal: '个人版',
      enterprise: '企业版',
    }

    function useTranslate(ctx) {
      const locale = ctx.get('locale')
      const [, setRevision] = React.useState(0)
      React.useEffect(() => {
        if (!locale) return undefined
        return locale.subscribe(() => setRevision((value) => value + 1))
      }, [locale])
      return React.useMemo(() => {
        if (!locale) return (key) => ZH[key] ?? key
        return locale.bind(NS)
      }, [locale])
    }

    function useUsage() {
      const [state, setState] = React.useState({ data: null, error: null, loading: true, refreshing: false })
      const controllerRef = React.useRef(null)

      const load = React.useCallback((force) => {
        const previous = controllerRef.current
        if (previous) previous.abort()
        const controller = new AbortController()
        controllerRef.current = controller
        setState((current) => ({
          ...current,
          loading: current.data === null,
          refreshing: true,
          error: null,
        }))
        fetch(`/ark-usage${force ? '?refresh=1' : ''}`, {
          signal: controller.signal,
          cache: 'no-store',
          headers: { accept: 'application/json' },
        })
          .then(async (response) => {
            const body = await response.json().catch(() => null)
            if (!response.ok) {
              throw new Error(body?.fatal || body?.error || `HTTP ${response.status}`)
            }
            if (!body) throw new Error('Empty response')
            return body
          })
          .then((data) => {
            setState({ data, error: null, loading: false, refreshing: false })
          })
          .catch((error) => {
            if (error && error.name === 'AbortError') return
            setState((current) => ({
              ...current,
              loading: false,
              refreshing: false,
              error: (error && error.message) ? error.message : String(error),
            }))
          })
      }, [])

      React.useEffect(() => {
        load(false)
        const interval = setInterval(() => {
          if (document.visibilityState === 'visible') load(false)
        }, REFRESH_MS)
        const onVisibility = () => {
          if (document.visibilityState === 'visible') load(false)
        }
        document.addEventListener('visibilitychange', onVisibility)
        return () => {
          clearInterval(interval)
          document.removeEventListener('visibilitychange', onVisibility)
          if (controllerRef.current) controllerRef.current.abort()
        }
      }, [load])

      return [state, load]
    }

    function compact(value) {
      if (value == null || !Number.isFinite(value)) return '—'
      const abs = Math.abs(value)
      let divisor = 1
      let suffix = ''
      if (abs >= 1e9) {
        divisor = 1e9
        suffix = 'B'
      } else if (abs >= 1e6) {
        divisor = 1e6
        suffix = 'M'
      } else if (abs >= 1e3) {
        divisor = 1e3
        suffix = 'K'
      }
      const scaled = value / divisor
      const text = scaled >= 100
        ? scaled.toFixed(0)
        : scaled >= 10
          ? scaled.toFixed(1)
          : scaled.toFixed(2)
      return `${text.replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1')}${suffix}`
    }

    function numberText(value) {
      if (value == null || !Number.isFinite(value)) return '—'
      return new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(value)
    }

    function percentText(value) {
      if (value == null || !Number.isFinite(value)) return '—'
      return `${Number(value).toFixed(1)}%`
    }

    function currencyText(balance) {
      if (!balance || balance.available == null) return '—'
      const symbol = balance.currency === 'CNY' ? '¥' : balance.currency === 'USD' ? '$' : `${balance.currency} `
      return `${symbol}${balance.available.toFixed(2)}`
    }

    function timeText(iso) {
      if (!iso) return '—'
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return '—'
      return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    }

    function resetText(iso, t) {
      if (!iso) return ''
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return ''
      const now = new Date()
      const sameDay = date.getFullYear() === now.getFullYear()
        && date.getMonth() === now.getMonth()
        && date.getDate() === now.getDate()
      const clock = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
      if (sameDay) return `${t('today')} ${clock}`
      return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${clock}`
    }

    function toneForPercent(percent) {
      if (percent == null || !Number.isFinite(percent)) return 'var(--dsw-alias-brand-primary)'
      if (percent >= 90) return 'var(--dsw-alias-state-error-primary)'
      if (percent >= 70) return 'var(--dsw-alias-state-warn-primary)'
      return 'var(--dsw-alias-brand-primary)'
    }

    function periodKey(label) {
      if (label === '5h') return 'fiveHours'
      if (label === 'weekly') return 'weekly'
      if (label === 'monthly') return 'monthly'
      if (label === 'session') return 'session'
      return label
    }

    function productLabel(item, t) {
      if (item.product === 'agent-plan') return t('agentPlan')
      if (item.product === 'coding-plan') return t('codingPlan')
      return item.product
    }

    function editionLabel(item, t) {
      if (item.edition === 'personal') return t('personal')
      if (item.edition === 'enterprise') return t('enterprise')
      return item.edition
    }

    function primaryPlanOf(plan) {
      const items = plan?.items ?? []
      return items.find((item) => item.product === 'agent-plan') ?? items[0] ?? null
    }

    function monthlyPeriodOf(plan) {
      const primary = primaryPlanOf(plan)
      return primary?.periods?.find((period) => period.label === 'monthly') ?? null
    }

    function remainingValue(period) {
      if (!period) return '—'
      if (period.remaining != null) return compact(period.remaining)
      if (period.percent != null) return `${Math.max(0, 100 - period.percent).toFixed(1)}%`
      return '—'
    }

    function Progress({ percent, color, label, decorative }) {
      const value = percent == null || !Number.isFinite(percent) ? 0 : Math.max(0, Math.min(100, percent))
      const accessibility = decorative
        ? { 'aria-hidden': true }
        : {
          role: 'progressbar',
          'aria-label': label,
          'aria-valuemin': 0,
          'aria-valuemax': 100,
          'aria-valuenow': Math.round(value),
          'aria-valuetext': `${Math.round(value)}%`,
        }
      return h('div', {
        ...accessibility,
        style: {
          height: 5,
          marginTop: 5,
          borderRadius: 999,
          overflow: 'hidden',
          background: 'var(--dsw-alias-bg-layer-2)',
        },
      }, h('div', {
        style: {
          width: `${value}%`,
          height: '100%',
          borderRadius: 999,
          background: color || 'var(--dsw-alias-brand-primary)',
          transition: 'width 240ms ease',
        },
      }))
    }

    function MetricTile({ label, value, sub, tone }) {
      return h('div', {
        style: {
          boxSizing: 'border-box',
          minWidth: 0,
          padding: '8px 9px',
          borderRadius: 8,
          border: '1px solid var(--dsw-alias-border-l1)',
          background: 'var(--dsw-alias-bg-layer-1)',
        },
      },
      h('div', {
        style: {
          fontSize: 10.5,
          lineHeight: '14px',
          color: 'var(--dsw-alias-label-secondary)',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        },
      }, label),
      h('div', {
        style: {
          marginTop: 3,
          fontSize: 17,
          lineHeight: '20px',
          fontWeight: 600,
          color: tone || 'var(--dsw-alias-label-primary)',
          fontVariantNumeric: 'tabular-nums',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        },
      }, value),
      sub ? h('div', {
        style: {
          marginTop: 2,
          fontSize: 10,
          lineHeight: '13px',
          color: 'var(--dsw-alias-label-secondary)',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        },
      }, sub) : null)
    }

    function SectionTitle({ children, aside }) {
      return h('div', {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          marginTop: 12,
          marginBottom: 6,
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: '0.02em',
          color: 'var(--dsw-alias-label-secondary)',
          textTransform: 'uppercase',
        },
      },
      h('span', { style: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, children),
      aside ? h('span', {
        style: {
          flex: '0 0 auto',
          fontSize: 10,
          fontWeight: 500,
          letterSpacing: 0,
          textTransform: 'none',
          color: 'var(--dsw-alias-label-secondary)',
        },
      }, aside) : null)
    }

    function PeriodRow({ period, t }) {
      const color = toneForPercent(period.percent)
      return h('div', { style: { marginTop: 8 } },
        h('div', {
          style: {
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: 8,
            fontSize: 11.5,
            lineHeight: '15px',
          },
        },
        h('span', {
          style: {
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            color: 'var(--dsw-alias-label-primary)',
          },
        }, t(periodKey(period.label))),
        h('span', {
          style: {
            flex: '0 0 auto',
            color: 'var(--dsw-alias-label-secondary)',
            fontVariantNumeric: 'tabular-nums',
          },
        },
        period.total != null
          ? `${numberText(period.used)} / ${numberText(period.total)} · ${percentText(period.percent)}`
          : percentText(period.percent))),
        h(Progress, {
          percent: period.percent,
          color,
          label: `${t(periodKey(period.label))} ${percentText(period.percent)}`,
        }),
        period.resetAt
          ? h('div', {
            style: {
              marginTop: 2,
              fontSize: 10,
              lineHeight: '13px',
              color: 'var(--dsw-alias-label-secondary)',
            },
          }, `${t('reset')} ${resetText(period.resetAt, t)}`)
          : null)
    }

    function PlanSection({ plan, t }) {
      const items = plan?.items ?? []
      if (items.length === 0) {
        return h('div', {
          style: { fontSize: 11.5, color: 'var(--dsw-alias-label-secondary)', padding: '6px 0' },
        }, t('noData'))
      }
      return h('div', null, items.map((item) => h('div', { key: `${item.product}-${item.edition}` },
        h('div', {
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            marginTop: 8,
          },
        },
        h('span', {
          style: {
            fontSize: 12,
            fontWeight: 600,
            color: 'var(--dsw-alias-label-primary)',
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          },
        }, productLabel(item, t)),
        h('span', {
          style: {
            flex: '0 0 auto',
            fontSize: 9.5,
            lineHeight: '15px',
            padding: '1px 6px',
            borderRadius: 999,
            color: 'var(--dsw-alias-label-secondary)',
            border: '1px solid var(--dsw-alias-border-l1)',
            background: 'var(--dsw-alias-bg-layer-1)',
            whiteSpace: 'nowrap',
          },
        }, [editionLabel(item, t), item.tier].filter(Boolean).join(' · '))),
        (item.periods ?? []).map((period) => h(PeriodRow, { key: period.label, period, t })))))
    }

    function TokenBreakdown({ month, t }) {
      if (!month) return null
      const models = month.topModels ?? []
      const totals = month.totals ?? {}
      const max = models.reduce((value, item) => Math.max(value, item.tokens), 0)
      return h('div', null,
        h(SectionTitle, null, t('tokenBreakdown')),
        h('div', {
          style: {
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 6,
          },
        },
        h(MetricTile, { label: t('input'), value: compact(totals.input) }),
        h(MetricTile, { label: t('output'), value: compact(totals.output) }),
        h(MetricTile, { label: t('cacheHit'), value: compact(totals.cacheHit) }),
        h(MetricTile, { label: t('requests'), value: numberText(totals.requests) })),
        h(SectionTitle, { aside: `${month.start} → ${month.end}` }, t('topModels')),
        h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
        models.map((item) => h('div', { key: item.model },
          h('div', {
            style: {
              display: 'flex',
              justifyContent: 'space-between',
              gap: 8,
              fontSize: 11,
              lineHeight: '14px',
              color: 'var(--dsw-alias-label-secondary)',
            },
          },
          h('span', {
            style: {
              minWidth: 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              color: 'var(--dsw-alias-label-primary)',
            },
          }, item.model),
          h('span', {
            style: { flex: '0 0 auto', fontVariantNumeric: 'tabular-nums' },
          }, `${compact(item.tokens)} · ${numberText(item.requests)}`)),
          h(Progress, { percent: max ? item.tokens / max * 100 : 0, decorative: true }))),
        month.otherModels > 0
          ? h('div', {
            style: {
              display: 'flex',
              justifyContent: 'space-between',
              gap: 8,
              fontSize: 11,
              color: 'var(--dsw-alias-label-secondary)',
            },
          },
          h('span', null, t('otherModels')),
          h('span', { style: { fontVariantNumeric: 'tabular-nums' } }, compact(month.otherModels)))
          : null))
    }

    function ErrorBlock({ message, hint, t, onRetry, retrying }) {
      return h('div', {
        style: {
          marginTop: 10,
          padding: 9,
          borderRadius: 8,
          border: '1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent)',
          background: 'color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, var(--dsw-alias-bg-layer-1))',
        },
      },
      h('div', {
        style: {
          fontSize: 12,
          fontWeight: 600,
          color: 'var(--dsw-alias-state-error-primary)',
        },
      }, t('errorTitle')),
      h('div', {
        style: {
          marginTop: 3,
          fontSize: 10.5,
          lineHeight: '15px',
          color: 'var(--dsw-alias-label-secondary)',
          wordBreak: 'break-word',
        },
      }, message || t('unavailable')),
      hint ? h('div', {
        style: {
          marginTop: 4,
          fontSize: 10,
          lineHeight: '14px',
          color: 'var(--dsw-alias-label-secondary)',
        },
      }, hint) : null,
      h('button', {
        type: 'button',
        onClick: onRetry,
        disabled: retrying,
        style: {
          marginTop: 7,
          padding: '4px 9px',
          borderRadius: 6,
          border: '1px solid var(--dsw-alias-border-l1)',
          background: 'var(--dsw-alias-bg-layer-2)',
          color: 'var(--dsw-alias-label-primary)',
          font: 'inherit',
          fontSize: 11,
          cursor: retrying ? 'default' : 'pointer',
          opacity: retrying ? 0.6 : 1,
        },
      }, retrying ? t('refreshing') : t('retry')))
    }

    function sourceLabel(source, t) {
      if (source === 'month') return t('monthTokens')
      if (source === 'plan') return t('planRemaining')
      if (source === 'balance') return t('accountBalance')
      if (source === 'freeQuota') return t('freeQuota')
      if (source === 'refresh') return t('refresh')
      return source
    }

    function Warnings({ errors, t, onRetry, retrying, stale }) {
      if (!errors || errors.length === 0) return null
      return h('div', {
        style: {
          marginTop: 10,
          padding: '7px 9px',
          borderRadius: 8,
          border: '1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 30%, transparent)',
          background: 'color-mix(in srgb, var(--dsw-alias-state-warn-primary) 7%, var(--dsw-alias-bg-layer-1))',
          color: 'var(--dsw-alias-label-secondary)',
          fontSize: 10,
          lineHeight: '14px',
        },
      },
      h('div', {
        style: { color: 'var(--dsw-alias-state-warn-primary)', fontWeight: 600, fontSize: 10.5 },
      }, stale ? t('stale') : t('warnings')),
      errors.map((item) => h('div', {
        key: item.source,
        style: { marginTop: 2, wordBreak: 'break-word' },
      }, `${sourceLabel(item.source, t)}: ${item.message}`)),
      onRetry
        ? h('button', {
          type: 'button',
          onClick: onRetry,
          disabled: retrying,
          style: {
            marginTop: 6,
            padding: '3px 8px',
            borderRadius: 6,
            border: '1px solid var(--dsw-alias-border-l1)',
            background: 'var(--dsw-alias-bg-layer-2)',
            color: 'var(--dsw-alias-label-primary)',
            font: 'inherit',
            fontSize: 10,
            cursor: retrying ? 'default' : 'pointer',
            opacity: retrying ? 0.6 : 1,
          },
        }, retrying ? t('refreshing') : t('retry'))
        : null)
    }

    function Panel({ ctx, t, state, load, panelRef }) {
      const data = state.data
      const month = data?.month ?? null
      const plan = data?.plan ?? null
      const balance = data?.balance ?? null
      const free = data?.freeQuota ?? null
      const primary = primaryPlanOf(plan)
      const monthly = monthlyPeriodOf(plan)
      const errors = [
        ...(data?.errors ?? []),
        ...(state.error ? [{ source: 'refresh', message: state.error }] : []),
      ]

      return h('section', {
        id: 'ark-usage-hud-panel',
        ref: panelRef,
        tabIndex: -1,
        'aria-label': t('panelTitle'),
        style: {
          boxSizing: 'border-box',
          width: 348,
          maxWidth: 'calc(100vw - 24px)',
          maxHeight: 'min(72vh, 620px)',
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          padding: 12,
          borderRadius: 12,
          border: '1px solid var(--dsw-alias-border-l1)',
          background: 'var(--dsw-alias-bg-overlay)',
          color: 'var(--dsw-alias-label-primary)',
          pointerEvents: 'auto',
          outline: 'none',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
        },
      },
      h('div', {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        },
      },
      h('div', {
        style: { display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 },
      },
      h('span', {
        style: {
          fontSize: 13,
          fontWeight: 600,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        },
      }, t('panelTitle')),
      primary ? h('span', {
        style: {
          flex: '0 0 auto',
          fontSize: 9.5,
          lineHeight: '15px',
          padding: '1px 6px',
          borderRadius: 999,
          border: '1px solid var(--dsw-alias-border-l1)',
          background: 'var(--dsw-alias-bg-layer-1)',
          color: 'var(--dsw-alias-label-secondary)',
          whiteSpace: 'nowrap',
        },
      }, [primary.tier, editionLabel(primary, t)].filter(Boolean).join(' · ')) : null),
      h('div', { style: { display: 'flex', gap: 4, flex: '0 0 auto' } },
        h('button', {
          type: 'button',
          onClick: () => load(true),
          disabled: state.refreshing,
          title: t('refresh'),
          'aria-label': t('refresh'),
          style: {
            width: 25,
            height: 25,
            padding: 0,
            borderRadius: 6,
            border: '1px solid var(--dsw-alias-border-l1)',
            background: 'var(--dsw-alias-bg-layer-1)',
            color: 'var(--dsw-alias-label-primary)',
            font: 'inherit',
            fontSize: 14,
            lineHeight: '1',
            cursor: state.refreshing ? 'default' : 'pointer',
            opacity: state.refreshing ? 0.55 : 1,
          },
        }, state.refreshing ? '…' : '↻'),
        h('button', {
          type: 'button',
          onClick: () => ctx.closeHud?.(),
          title: t('close'),
          'aria-label': t('close'),
          style: {
            width: 25,
            height: 25,
            padding: 0,
            borderRadius: 6,
            border: '1px solid var(--dsw-alias-border-l1)',
            background: 'var(--dsw-alias-bg-layer-1)',
            color: 'var(--dsw-alias-label-secondary)',
            font: 'inherit',
            fontSize: 14,
            lineHeight: '1',
            cursor: 'pointer',
          },
        }, '×'))),

      state.loading && !data
        ? h('div', {
          style: {
            marginTop: 12,
            fontSize: 11.5,
            color: 'var(--dsw-alias-label-secondary)',
          },
        }, t('loading'))
        : null,

      state.error && !data
        ? h(ErrorBlock, { message: state.error, hint: t('errorHint'), t, onRetry: () => load(true), retrying: state.refreshing })
        : null,

      data
        ? h(React.Fragment, null,
          h('div', {
            style: {
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: 8,
              marginTop: 10,
            },
          },
          h(MetricTile, {
            label: t('monthTokens'),
            value: compact(month?.totals?.tokens),
            sub: month ? `${month.start} → ${month.end}` : null,
          }),
          h(MetricTile, {
            label: t('planRemaining'),
            value: remainingValue(monthly),
            sub: monthly ? `${t('used')} ${numberText(monthly.used)} / ${numberText(monthly.total)}` : t('noData'),
          }),
          h(MetricTile, {
            label: t('accountBalance'),
            value: currencyText(balance),
            sub: balance ? `${t('available')} · ${balance.currency}` : t('noData'),
            tone: balance && balance.available != null && balance.available <= 0
              ? 'var(--dsw-alias-state-error-primary)'
              : null,
          }),
          free
            ? h(MetricTile, {
              label: t('freeQuota'),
              value: compact(free.remaining),
              sub: `${free.modelsCovered} ${t('modelsCovered')}`,
            })
            : h(MetricTile, {
              label: t('freeQuota'),
              value: '—',
              sub: t('noData'),
            })),

          h(SectionTitle, null, t('planPeriods')),
          h('div', {
            style: {
              marginBottom: 4,
              fontSize: 9.5,
              lineHeight: '13px',
              color: 'var(--dsw-alias-label-secondary)',
            },
          }, t('quotaNote')),
          h(PlanSection, { plan, t }),

          h(TokenBreakdown, { month, t }),

          h(Warnings, {
            errors,
            t,
            onRetry: () => load(true),
            retrying: state.refreshing,
            stale: Boolean(state.error) || errors.length >= 4,
          }),

          h('div', {
            style: {
              display: 'flex',
              justifyContent: 'space-between',
              gap: 8,
              marginTop: 10,
              paddingTop: 7,
              borderTop: '1px solid var(--dsw-alias-border-l1)',
              fontSize: 10,
              lineHeight: '14px',
              color: 'var(--dsw-alias-label-secondary)',
            },
          },
          h('span', { style: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
            `${t('updated')} ${timeText(data.updatedAt)}`),
          h('span', { style: { flex: '0 0 auto' } }, t('autoRefresh'))),

          monthly
            ? h('div', {
              style: {
                marginTop: 5,
                fontSize: 9.5,
                lineHeight: '13px',
                color: 'var(--dsw-alias-label-secondary)',
              },
            }, t('monthHint'))
            : null)
        : null)
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const locale = ctx.get('locale')
        const t = locale ? locale.bind(NS) : (key) => ZH[key] ?? key

        if (locale) {
          const disposers = [
            locale.register(NS, 'en', EN),
            locale.register(NS, 'zh', ZH),
          ]
          ctx.effect(() => () => {
            for (const dispose of disposers) dispose()
          }, 'ark usage locale dictionaries')
        }

        function Hud() {
          const translate = useTranslate(ctx)
          const [state, load] = useUsage()
          const [open, setOpen] = React.useState(false)
          const rootRef = React.useRef(null)
          const pillRef = React.useRef(null)
          const panelRef = React.useRef(null)
          const wasOpenRef = React.useRef(false)
          const restoreFocusRef = React.useRef(false)

          React.useEffect(() => {
            if (!open) return undefined
            const onPointerDown = (event) => {
              const root = rootRef.current
              if (root && !root.contains(event.target)) setOpen(false)
            }
            const onKeyDown = (event) => {
              if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                restoreFocusRef.current = true
                setOpen(false)
              }
            }
            document.addEventListener('pointerdown', onPointerDown, true)
            document.addEventListener('keydown', onKeyDown)
            return () => {
              document.removeEventListener('pointerdown', onPointerDown, true)
              document.removeEventListener('keydown', onKeyDown)
            }
          }, [open])

          React.useEffect(() => {
            if (open) {
              if (panelRef.current) panelRef.current.focus()
            } else if (wasOpenRef.current && restoreFocusRef.current && pillRef.current) {
              pillRef.current.focus()
            }
            if (!open) restoreFocusRef.current = false
            wasOpenRef.current = open
          }, [open])

          const data = state.data
          const month = data?.month ?? null
          const plan = data?.plan ?? null
          const balance = data?.balance ?? null
          const primary = primaryPlanOf(plan)
          const monthly = monthlyPeriodOf(plan)

          const sourceErrors = data?.errors?.length ?? 0
          const degraded = Boolean(state.error) || sourceErrors > 0
          const statusColor = degraded
            ? 'var(--dsw-alias-state-error-primary)'
            : state.loading || state.refreshing
              ? 'var(--dsw-alias-state-warn-primary)'
              : 'var(--dsw-alias-state-success-primary)'

          const pill = h('button', {
            type: 'button',
            ref: pillRef,
            onClick: () => setOpen((value) => !value),
            'aria-expanded': open,
            'aria-controls': open ? 'ark-usage-hud-panel' : undefined,
            title: translate('badgeTitle'),
            style: {
              boxSizing: 'border-box',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 9,
              padding: '7px 11px',
              borderRadius: 999,
              border: '1px solid var(--dsw-alias-border-l1)',
              background: 'var(--dsw-alias-bg-layer-1)',
              color: 'var(--dsw-alias-label-primary)',
              font: 'inherit',
              fontWeight: 400,
              fontSize: 11.5,
              lineHeight: '16px',
              cursor: 'pointer',
              pointerEvents: 'auto',
              flexWrap: 'wrap',
              rowGap: 2,
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)',
              fontVariantNumeric: 'tabular-nums',
              maxWidth: 'calc(100vw - 24px)',
            },
          },
          h('svg', {
            width: 15,
            height: 15,
            viewBox: '0 0 36 36',
            'aria-hidden': true,
            style: { flex: '0 0 auto', display: 'block' },
          },
          h('path', {
            d: 'M6 25a12 12 0 0 1 24 0',
            style: { fill: 'none', stroke: 'var(--dsw-alias-brand-primary)', strokeWidth: 2.6 },
          }),
          h('path', {
            d: 'M18 22l6-8',
            style: { fill: 'none', stroke: 'var(--dsw-alias-state-warn-primary)', strokeWidth: 2.2 },
          }),
          h('circle', { cx: 18, cy: 22, r: 1.8, style: { fill: 'var(--dsw-alias-state-warn-primary)' } })),
          h('span', { style: { fontWeight: 600, letterSpacing: '0.02em' } }, 'Ark'),
          h('span', {
            'aria-hidden': true,
            style: { width: 1, height: 12, background: 'var(--dsw-alias-border-l1)', flex: '0 0 auto' },
          }),
          data
            ? h(React.Fragment, null,
              h('span', { style: { display: 'inline-flex', gap: 4, alignItems: 'baseline', whiteSpace: 'nowrap' } },
                h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, translate('pillMonth')),
                h('span', { style: { fontWeight: 600 } }, `${compact(month?.totals?.tokens)} ${translate('tokensShort')}`)),
              h('span', { style: { display: 'inline-flex', gap: 4, alignItems: 'baseline', whiteSpace: 'nowrap' } },
                h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, translate('pillRemaining')),
                h('span', { style: { fontWeight: 600 } }, remainingValue(monthly))),
              h('span', { style: { display: 'inline-flex', gap: 4, alignItems: 'baseline', whiteSpace: 'nowrap' } },
                h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, translate('pillBalance')),
                h('span', { style: { fontWeight: 600 } }, currencyText(balance))))
            : h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } },
              state.loading ? translate('loading') : translate('unavailable')),
          h('span', {
            'aria-hidden': true,
            style: {
              flex: '0 0 auto',
              width: 6,
              height: 6,
              borderRadius: 999,
              background: statusColor,
            },
          }),
          h('span', {
            'aria-hidden': true,
            style: { flex: '0 0 auto', color: 'var(--dsw-alias-label-secondary)', fontSize: 10 },
          }, open ? '▾' : '▴'))

          return h('div', {
            ref: rootRef,
            style: {
              position: 'fixed',
              right: 14,
              bottom: 14,
              zIndex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              gap: 8,
              pointerEvents: 'none',
              fontFamily: 'inherit',
              color: 'var(--dsw-alias-label-primary)',
            },
          },
          open
            ? h(Panel, {
              ctx: {
                closeHud: () => {
                  restoreFocusRef.current = true
                  setOpen(false)
                },
              },
              t: translate,
              state,
              load,
              panelRef,
            })
            : null,
          pill)
        }

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'ark-usage-hud',
          order: 50,
          label: () => t('badgeTitle'),
        }, Hud))
      },
    }
  },
})
