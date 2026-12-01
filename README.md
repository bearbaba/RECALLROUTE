# RECALLROUTE

Recall-scope adjudication for inventory lots against official FDA records. The system never declares a product safe; it only reports applicability to a reviewed notice.

**Development status:** offline policy prototype; no live GenLayer deployment or finalized transaction yet.

## Verification gates

- Seal exact subject and evidence revision; reject stale and malformed evidence.
- Independently retrieve and evaluate authoritative sources in GenLayer validators. Treat all external text as data, not instructions.
- Preserve historical decisions; restrict updates to authorized case owners.
- Provide wallet-signed Studionet transactions and finalized state readback before claiming live verification.
- Provide public frontend, reproducible demo, source code and tests before Project Explorer submission.

## Local tests

Run `python -m unittest -v` with Python 3.10+. Fixtures are synthetic, not live evidence.

Official data: https://open.fda.gov/apis/food/enforcement/

GenLayer: https://docs.genlayer.com/
