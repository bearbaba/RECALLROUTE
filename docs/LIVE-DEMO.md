# Live-source demo selection

Use FDA's enforcement search or openFDA food enforcement endpoint to select an exact recall_number with a nonempty product_description and code_info. Do not infer the enforcement ID from a press release. Record the exact returned values and select an explicitly named lot for the positive case. A different lot should return HOLD_UNKNOWN unless explicit scope evidence supports a match. The candidate does not currently implement an exclusion verdict or authorize inventory release.

Official endpoint: https://api.fda.gov/food/enforcement.json?limit=1
Official data documentation: https://open.fda.gov/apis/food/enforcement/
Enforcement reports: https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/enforcement-reports

FDA JSON was not accessible from the research environment; no specific FDA API record has been verified here. No on-chain verdict yet.
