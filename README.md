# RECALLROUTE — V1.0

**Evidence-driven food recall response governance on GenLayer Studionet.**

[Live application](https://recallroute-iota.vercel.app) · [Project Explorer evidence](docs/PROJECT-EXPLORER.md) · [Live demo guide](docs/LIVE-DEMO.md) · [Watch the narrated demo](https://youtu.be/GOiv390Mauk)

RECALLROUTE binds an inventory lot and an independent reviewer to an official FDA recall notice. Decentralized AI consensus assesses exact product and lot scope; deterministic signer and revision checks govern protective responses. Missing evidence never authorizes release.

## Architecture

| Intelligent Contract | Responsibility | Live Studionet |
| --- | --- | --- |
| RecallTribunal | Sealed inventory scope, official evidence, consensus assessment and revisions | [Explorer](https://explorer-studio.genlayer.com/address/0x6596C963058A98F42498f7970B2f18da6B249eCb) |
| RecallActionLedger | Pinned tribunal, scope and decision digests, owner/reviewer roles, stale-revision and replay checks | [Explorer](https://explorer-studio.genlayer.com/address/0xB607e25b3Ca549aA1eFffC1e2568C9b94A2A4558) |

## Recorded Studionet evidence — December 2, 2026

| Case | Lot | Assessment | Protective action | Final application readback |
| --- | --- | --- | --- | --- |
| `62b5d032541349a6b4e34ddff4929d4c` | 72746 | HOLD_MATCH | Quarantine | ACKNOWLEDGED |
| `5b05092bd40145d4ac86f99e6095fa1d` | 72747 (synthetic control) | HOLD_UNKNOWN | Escalation | ACKNOWLEDGED |

Both recorded normal-path lifecycles use distinct owner and reviewer wallets. The transaction links, source-video timestamps for the control, and UI-observed finalized receipts are in [Project Explorer evidence](docs/PROJECT-EXPLORER.md). These records are not an independent security audit. [Reviewer handoff CI](https://github.com/bearbaba/RECALLROUTE/actions/runs/46863569021) passed; mock tests are not GenVM proof, and adversarial live negative-path tests have not been demonstrated here.

## Try it

1. Connect a Studionet wallet and register the product, notice, lot and distinct reviewer.
2. Sign the official-notice assessment and inspect the resulting evidence and revision.
3. Propose a protective response (quarantine or escalation as appropriate).
4. Switch to the assigned reviewer and retrieve the same case, then acknowledge the current response.
5. Inspect the evidence archive, transaction receipts and chain linkage. Wait for final execution and state readback after every write.

Use testnet GEN only. To inspect without writing, retrieve either recorded case ID.

## Development and deployment

For a fresh deployment, deploy two Intelligent Contracts in order on Studionet:
1. `contracts/RecallTribunal.py` — no constructor parameters.
2. `contracts/RecallActionLedger.py` — constructor `tribunal_address` is the deployed first contract address.

Set `NEXT_PUBLIC_TRIBUNAL_ADDRESS` and `NEXT_PUBLIC_GATE_ADDRESS` and rebuild. Run:

```bash
python -m unittest -v
npm install
npm run typecheck
npm run build
```

Earlier single-contract prototype retained in prototypes/ for regression testing; earlier three-contract experiments remain in Git history.

## Limitations

Historical terminated FDA recall F-0904-2020 is used for demonstration only. HOLD_UNKNOWN does not mean safe; HOLD_MATCH does not establish the current physical condition of a lot. Acknowledgement is a signed declaration, not proof of physical quarantine. No release authorization exists. This is not FDA certification. The [narrated demo](https://youtu.be/GOiv390Mauk) presents the synthetic control lifecycle and compares the prior matched case; transaction waiting periods are shortened for presentation.
