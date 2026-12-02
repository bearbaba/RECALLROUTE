# Historical Studionet demo — reproduction guide

A completed example lifecycle is recorded in [Project Explorer evidence](PROJECT-EXPLORER.md). The steps below describe a fresh reproduction.

Historical terminated recall; not a current recall advisory. Mirror record supplies the candidate; official openFDA response must be checked by the contract. Control lot is synthetic and does not imply safety.

Example fields in order: `F-0904-2020`, `Pure Planet Organic Parasite Cleanse 174g Glass Jar Item 52700`, `72746`.
Control: replace final field with `72747`. These are reproduction inputs. The recorded example returned HOLD_MATCH; the synthetic control remains unverified in the recorded lifecycle.

Sources: https://api.fda.gov/food/enforcement.json?search=recall_number%3A%22F-0904-2020%22&limit=2

Context: https://www.checkmyfood.net/recalls/organic-by-nature-inc

1. Connect owner on Studionet; choose a different reviewer wallet.
2. Load historical example, sign open_case, verify FINALIZED and readback.
3. Assess evidence, verify decision and revision.
4. Propose protective hold, switch reviewer and acknowledge. Use Copy reviewer handoff link to open the exact case in a separate browser, or retrieve the case ID directly in Response. The shared link is read-only and does not sign anything. This is a signed declaration, not a physical action.
5. Optional separate control test: use a fresh case and record the actual result without forcing a verdict.
