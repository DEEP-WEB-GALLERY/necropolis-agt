/* NECROPOLIS.AGT — runtime config. Changing these values is a "go live" decision: see docs/DEPLOY.md. */
window.NECROPOLIS_CONFIG = {
  version: 'v0.3',
  registry: {
    // "OWNER/necropolis-agt" once the repo has a remote and Boris approves (docs/DEPLOY.md, N1).
    // null = OFFLINE: burials stay in the visitor's plot and certificates are downloaded.
    repo: null
  },
  seance: {
    // 'procedural' = echo built from the remains, offline, free (v0.1).
    // 'llm' = worker/seance-worker.js → Claude API. Needs deploy + key + Boris's yes (docs/DEPLOY.md, N2).
    engine: 'procedural',
    endpoint: null
  },
  haunting: { enabled: true, minSeconds: 50, maxSeconds: 110 }
};
