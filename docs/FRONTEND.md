# Frontend verification

Install dependencies with npm install, then npm run typecheck and npm run build. Deploy the candidate contract in GenLayer Studio first, then set NEXT_PUBLIC_CONTRACT_ADDRESS to the exact deployed address and rebuild. The app disables writes when no address is configured. Connect a Studionet wallet; open a new uniquely identified case; wait for accepted finalized execution and matched readback; assess the case; read revision history. A saved pending hash can be resumed without re-signing. No verified live case is claimed yet. Never send real GEN.

The UI reuses the transaction compatibility approach previously used in BRIEFBOUND. Actual SDK build and Studio compatibility remain release gates.
