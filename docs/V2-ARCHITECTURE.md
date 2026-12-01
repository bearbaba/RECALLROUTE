# V2 — three-contract architecture (candidate)

Deploy in order on Studionet:
1. `RecallRegistry.py`: no constructor arguments.
2. `ScopeTribunal.py`: pass the registry/anchor address.
3. `RecallActionLedger.py`: pass the same registry and tribunal addresses.

The registry binds an immutable subject, owner and distinct reviewer. The tribunal reads the scope directly from the deployed registry, independently obtains and evaluates evidence, and preserves every decision revision and digest. The third contract reads the current decision directly from both pinned contracts, rejecting a wrong scope, stale revision, wrong signer or replay. Only protective actions can be proposed. Reviewer acknowledgement is a signed declaration, not proof of physical quarantine. No clearance or automatic release.

Use two distinct testnet accounts, no real GEN. V1 contract and frontend remain available as the previously tested single-contract baseline. V2 has not yet been compiled in GenVM or tested live. Do not submit it as verified before integration and readback.
