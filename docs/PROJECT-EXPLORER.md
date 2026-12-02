# RECALLROUTE V1.0 — Project Explorer evidence

## Recorded Studionet lifecycle — 2026-12-02

One complete wallet-signed case, recorded through the application UI. The operator supplied the transaction links and UI readback showing FINALIZED, CONSENSUS ACCEPTED, EXECUTION SUCCESS and STATE VERIFIED for each step. This documentation records that observed application output; the links allow independent inspection. It is not an independent audit.

- Application: https://recallroute-iota.vercel.app
- Case ID: `62b5d032541349a6b4e34ddff4929d4c`
- Recall: `F-0904-2020` (historical terminated recall)
- Product: Pure Planet Organic Parasite Cleanse 174g Glass Jar Item 52700
- Lot: `72746`
- Owner: `0x4c7cb73ac8f8999af21cfc9ff4cf2333a9508dcb`
- Reviewer: `0xd6b8a3a5eb329410d9504784812b8569afa8c2af`
- Revision: 1
- Decision: `HOLD_MATCH`
- Recorded evidence excerpt: `Lot codes: 72746`
- Final response: `ACKNOWLEDGED`
- Contract linkage: Verified in application.

| Step | Recorded result | Transaction |
| --- | --- | --- |
| Owner: open_case | Inventory registered, revision 0 | [Explorer](https://explorer-studio.genlayer.com/tx/0xcfe8d4b033c849220dda18b8039442c3f7d72cd0a16dc410a3d6dcba98140eef) |
| Owner: assess | Revision 1, HOLD_MATCH | [Explorer](https://explorer-studio.genlayer.com/tx/0x58009cdc879287f193419d8b33344770165262b3c920b45a40c503e0eed12820) |
| Owner: propose_hold | PROPOSED | [Explorer](https://explorer-studio.genlayer.com/tx/0x018419c4d4f8b296d29a91cd4a896147bb7656a08bebce01c23e54c93ad71548) |
| Reviewer: acknowledge_hold | ACKNOWLEDGED, all four timeline stages completed | [Explorer](https://explorer-studio.genlayer.com/tx/0xeed7c5408360af1c2fd302fcf23984186b4b0943c1698746e9a03d40678467c7) |

Total displayed fee estimates: 0.001514629 test GEN; not an independently reconciled fee total.

## Reproduce or inspect

Connect a Studionet wallet and assign a different reviewer wallet. In Register lot, load Example and sign registration. In Assess notice, sign assessment and inspect the evidence. In Response, propose the hold. Switch to the assigned reviewer, retrieve the same case if necessary, return to Response and acknowledge. Wait for final execution and state readback after each write. To inspect the recorded case without writing, retrieve the case ID above and open Assess notice, Response and Evidence archive.

- [RecallTribunal](https://explorer-studio.genlayer.com/address/0x6596C963058A98F42498f7970B2f18da6B249eCb)
- [RecallActionLedger](https://explorer-studio.genlayer.com/address/0xB607e25b3Ca549aA1eFffC1e2568C9b94A2A4558)
- [Official openFDA source](https://api.fda.gov/food/enforcement.json?search=recall_number%3A%22F-0904-2020%22&limit=2)
- [Prior code verification CI — successful](https://github.com/bearbaba/RECALLROUTE/actions/runs/46616122572)

## Limitations

Historical demo only; not a current recall advisory or a safety determination. An acknowledgement is a signed declaration, not evidence of physical quarantine. No release authorization exists. The synthetic control lot and negative-path live tests are not part of this recorded lifecycle. Mock tests are not GenVM proof. Video link has not yet been supplied.
