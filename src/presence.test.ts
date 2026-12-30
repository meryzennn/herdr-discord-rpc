import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { buildActivity } from './presence.ts'
import { createAgentRegistry } from './agent-registry.ts'
import { FORMAT } from './presence-format.ts'

const base = {
  projectName: 'sample', agentType: 'claude', runningAgentCount: 2, activeWorkspaceCount: 1,
  startedAt: new Date('2026-11-06T00:00:00Z')
}
const ART = FORMAT.artBaseUrl
/** With the u flag this matches only an unpaired surrogate, i.e. a character cut in half. */
const LONE_SURROGATE = /[\uD800-\uDFFF]/u

describe('card layout', () => {
  it('puts agent, other panes and status on line 1 and the folder on line 2', () => {
    assert.deepEqual(buildActivity({ ...base, repoUrl: 'https://user:secret@github.com:443/owner/repo?token=secret#anchor' }), {
      details: 'Claude · 2 agents · Working', state: '📁 sample · 1 space', startTimestamp: base.startedAt,
      largeImageUrl: `${ART}/status/working.gif`, largeImageText: 'Herdr',
      smallImageUrl: `${ART}/icons/working.gif`, smallImageText: 'Claude',
      buttons: [{ label: 'View Repository', url: 'https://github.com/owner/repo' }]
    })
  })

  it('renders zero, singular and plural global totals', () => {
    for (const [runningAgentCount, activeWorkspaceCount, details, state] of [
      [0, 0, 'Claude · 0 agents · Working', '📁 sample · 0 spaces'],
      [1, 1, 'Claude · 1 agent · Working', '📁 sample · 1 space'],
      [3, 2, 'Claude · 3 agents · Working', '📁 sample · 2 spaces']
    ] as const) {
      const activity = buildActivity({ ...base, runningAgentCount, activeWorkspaceCount })
      assert.equal(activity.details, details)
      assert.equal(activity.state, state)
    }
  })

  it('keeps status on line 1 while line 2 is the folder', () => {
    const activity = buildActivity({ ...base, runningAgentCount: 0, activeWorkspaceCount: 0 })
    assert.equal(activity.details, 'Claude · 0 agents · Working')
    assert.equal(activity.state, '📁 sample · 0 spaces')
  })

  it('shows the status on line 2 only when there is no folder', () => {
    assert.equal(buildActivity({ ...base, projectName: null }).state, '1 space')
    assert.equal(buildActivity({ ...base, projectName: 'x' }).state, '1 space')
  })

  it('keeps the application presence and session timer when no agent is open', () => {
    for (const projectName of [null, 'private-project']) {
      for (const incognito of [false, true]) {
        assert.deepEqual(buildActivity({
          ...base, projectName, agentType: null, model: 'private-model',
          repoUrl: 'https://github.com/private/repo', incognito
        }), { details: '', state: '', startTimestamp: base.startedAt })
      }
    }
  })

  it('normalizes whitespace in a folder name', () => {
    assert.equal(buildActivity({ ...base, projectName: ' sample\n  name ' }).state, '📁 sample name · 1 space')
  })

  it('does not strip a folder name that looks like a label', () => {
    assert.equal(buildActivity({ ...base, projectName: 'Folder: sample' }).state, '📁 Folder: sample · 1 space')
  })
})

describe('Incognito', () => {
  it('shows the private folder, hides the repository, and keeps agent and model', () => {
    const activity = buildActivity({ ...base, repoUrl: 'https://github.com/secret-owner/secret-repo',
      model: ' Claude\n Opus 5.5 ', incognito: true })
    assert.equal(activity.details, 'Working on Herdr')
    assert.equal(activity.state, 'Claude · 2 agents · Working')
    assert.equal(activity.smallImageText, 'Claude Opus 5.5')
    assert.equal(activity.buttons, undefined)
    assert.ok(!JSON.stringify(activity).includes('secret-'))
  })

  it('uses the model tooltip and the badge in both modes', () => {
    for (const incognito of [false, true]) {
      const activity = buildActivity({ ...base, incognito,
        model: ' Claude\n Opus 5.5 ', repoUrl: 'https://github.com/owner/repo' })
      assert.equal(activity.smallImageUrl, `${ART}/icons/working.gif`)
      assert.equal(activity.smallImageText, 'Claude Opus 5.5')
      assert.equal(activity.state, incognito ? 'Claude · 2 agents · Working' : '📁 sample · 1 space')
      assert.equal(activity.buttons?.[0]?.label, incognito ? undefined : 'View Repository')
    }
  })
})

describe('agent icon and tooltip', () => {
  it('names the agent in the tooltip when no model is known', () => {
    assert.equal(buildActivity({ ...base, agentType: 'omp' }).smallImageText, 'Oh My Pi')
    assert.equal(buildActivity({ ...base, agentType: 'codex', model: 'GPT-6.1 Sol' }).smallImageText, 'GPT-6.1 Sol')
  })

  it('shows the effort and the session totals in the tooltips, also in Incognito', () => {
    for (const incognito of [false, true]) {
      const activity = buildActivity({ ...base, incognito, model: 'Claude Opus 5.6', effort: 'high', tokens: 42_000, prompts: 11 })
      assert.equal(activity.largeImageText, 'This session: 11 prompts · 42k tokens')
      assert.equal(activity.smallImageText, 'Claude Opus 5.6 · high')
    }
  })

  it('shows the scene and badge of the status', () => {
    const activity = buildActivity({ ...base, status: 'waiting' })
    assert.equal(activity.details, 'Claude · 2 agents · Your turn')
    assert.equal(activity.largeImageUrl, `${ART}/status/waiting.gif`)
    assert.equal(activity.largeImageText, 'Herdr')
    assert.equal(activity.smallImageUrl, `${ART}/icons/waiting.gif`)
  })

  it('names an unknown agent as Herdr does, else after its id', () => {
    for (const [reportedName, name] of [['newAgent CLI', 'newAgent CLI'], [null, 'New Agent'], [' ', 'New Agent']] as const) {
      const activity = buildActivity({ ...base, agentType: 'new-agent', reportedName })
      assert.equal(activity.details, `${name} · 2 agents · Working`)
      assert.equal(activity.smallImageUrl, `${ART}/icons/working.gif`)
      assert.equal(activity.smallImageText, name)
    }
    assert.equal(buildActivity({ ...base, agentType: 'omp', reportedName: 'oh-my-pi' }).smallImageText, 'Oh My Pi')
  })

  it('has no small icon when no agent is open', () => {
    for (const incognito of [false, true]) {
      const activity = buildActivity({ ...base, agentType: null, incognito })
      assert.equal(activity.smallImageUrl, undefined)
      assert.equal(activity.smallImageText, undefined)
    }
  })

  it('applies a user override from the registry', () => {
    const registry = createAgentRegistry({ overrides: {
      'new-agent': { name: 'Brand New', imageUrl: 'https://example.com/new.png' },
      claude: { name: 'Claude Code' }
    } })
    const custom = buildActivity({ ...base, agentType: 'new-agent', registry })
    assert.equal(custom.details, 'Brand New · 2 agents · Working')
    assert.equal(custom.smallImageUrl, 'https://example.com/new.png')
    const renamed = buildActivity({ ...base, registry })
    assert.equal(renamed.details, 'Claude Code · 2 agents · Working')
  })
})

describe('limits and unicode', () => {
  it('drops a ZWJ sequence whole at the folder boundary instead of splitting it', () => {
    const family = '👨‍👩‍👧'
    const activity = buildActivity({ ...base, projectName: `${'a'.repeat(94)}${family}` })
    assert.equal(activity.state, `📁 ${'a'.repeat(94)} · 1 space`)
  })

  it('drops a flag whole at the folder boundary', () => {
    const family = '👨‍👩‍👧'
    const activity = buildActivity({ ...base, projectName: `${'a'.repeat(95)}🇯🇵` })
    assert.equal(activity.state, `📁 ${'a'.repeat(95)} · 1 space`)
  })

  it('keeps a whole emoji that fits exactly', () => {
    const activity = buildActivity({ ...base, projectName: `${'a'.repeat(95)}😀` })
    assert.equal(activity.state, `📁 ${'a'.repeat(95)}😀 · 1 space`)
  })

  it('limits very long and non-ASCII folder names without breaking characters', () => {
    for (const name of ['😀'.repeat(300), '日本語'.repeat(80), 'é'.repeat(500)]) {
      const activity = buildActivity({ ...base, projectName: name })
      assert.ok(activity.state.length <= 128, `${activity.state.length}`)
      assert.ok(activity.state.startsWith('📁 '))
      assert.doesNotMatch(activity.state, LONE_SURROGATE)
    }
  })

  it('keeps the count and status when the agent name is too long', () => {
    const registry = createAgentRegistry({ overrides: { claude: { name: '😀'.repeat(200) } } })
    const activity = buildActivity({ ...base, runningAgentCount: 3, activeWorkspaceCount: 1, registry })
    assert.ok(activity.details.endsWith(' · 3 agents · Working'))
    assert.ok(activity.details.length <= 128)
    assert.doesNotMatch(activity.details, LONE_SURROGATE)
  })

  it('limits an overlong model tooltip without splitting a character', () => {
    const model = buildActivity({ ...base, model: `a${'😀'.repeat(100)}` }).smallImageText!
    assert.ok(model.length <= 128)
    assert.doesNotMatch(model, LONE_SURROGATE)
  })

  it('never emits a one-character field', () => {
    const registry = createAgentRegistry({ overrides: { claude: { name: 'Q' } } })
    const activity = buildActivity({ ...base, projectName: 'x', registry })
    assert.equal(activity.details, '')
    assert.equal(activity.state, '1 space')
  })
})

describe('repository button', () => {
  it('rejects invalid or local origins at the final button boundary', () => {
    for (const repoUrl of ['javascript:alert(1)', 'file:///secret/repo', 'https://', '/local/repo', 'https://github.com',
      'https://github.com/owner\\repo', 'https://github.com/o/%zz', 'https://github.com/o/%00repo',
      'ssh://git@github.com/owner/repo', 'git@github.com:owner/repo.git']) {
      assert.equal(buildActivity({ ...base, repoUrl }).buttons, undefined, repoUrl)
    }
  })

  it('redacts a web repository URL without mutating its legitimate Git suffix', () => {
    assert.deepEqual(buildActivity({ ...base,
      repoUrl: 'https://user:secret@example.com:8443/owner/repo.git?token=secret#anchor'
    }).buttons, [{ label: 'View Repository', url: 'https://example.com/owner/repo.git' }])
  })
})
