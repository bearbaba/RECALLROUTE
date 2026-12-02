# RECALLROUTE — V1.0 release candidate

Deploy two Intelligent Contracts in order on Studionet:
1. `contracts/RecallTribunal.py` — no constructor parameters. Anchors immutable scope and reviewer, evaluates official FDA evidence through validator consensus, and preserves revisions.
2. `contracts/RecallActionLedger.py` — constructor `tribunal_address` is the deployed first contract address. Checks pinned tribunal, scope and decision digests, signer roles, stale revisions and replay.

Set NEXT_PUBLIC_TRIBUNAL_ADDRESS and NEXT_PUBLIC_GATE_ADDRESS and rebuild. Use two distinct testnet wallets and the website root. No real GEN. See [Project Explorer evidence](PROJECT-EXPLORER.md) for the recorded 2026-12-02 live lifecycle and limitations. Hold acknowledgement is a signed declaration, not proof of physical quarantine. Missing evidence never authorizes release.

Run python -m unittest -v, npm install, npm run typecheck, npm run build. See docs/LIVE-DEMO.md. Mock tests are not GenVM proof. Earlier single-contract prototype retained in prototypes/ for regression testing; earlier three-contract experiments remain in Git history.
