/**
 * Turns Herdr's live data into the state file of the helper (HerdrState in src/herdr-state.ts).
 * Titles and messages of agents never leave this function: only whether a message is there.
 */
export function buildState({ focus, spaces, agents, panes, terminals, enabled, incognito }) {
  const space = spaces.find(s => s.id === focus?.space) ?? spaces.find(s => s.active);
  const here = agents.filter(a => a.space === space?.id);
  const agent = here.find(a => a.focused) ?? here.reduce((best, a) => best && best.seq >= a.seq ? best : a, null);
  // Herdr's key joins the names of one agent ("claude-code" is "claude"); "agent" means it has no entry.
  const id = agent && (agent.program.key === "agent" ? agent.app ?? agent.program.name : agent.program.key);
  return {
    version: 1,
    enabled,
    incognito,
    closed: false,
    agent: agent && {
      id,
      name: agent.program.name,
      status: agent.status,
      since: agent.since,
      // Oh My Pi names its current activity from the first tool of a turn on. Others do not tell.
      tool: id !== "omp" || Boolean(terminals.find(t => t.address === agent.address)?.report?.msg),
    },
    // Files on another machine are out of reach for the helper.
    cwd: agent && space.machine === null ? panes.find(p => p.terminal === agent.address)?.cwd ?? null : null,
    project: space?.name ?? null,
    agentCount: agents.length,
    spaceCount: new Set(agents.map(a => a.space)).size,
  };
}
