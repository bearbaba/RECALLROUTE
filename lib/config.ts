export const config={
  "name": "RECALLROUTE",
  "file": "RecallRoute",
  "headline": "Know which lot is covered.",
  "description": "Review an exact food inventory lot against an FDA recall notice. Keep a versioned consensus record of the evidence, without treating missing evidence as safety.",
  "source": "https://open.fda.gov/apis/food/enforcement/",
  "warning": "Recall applicability research only. HOLD_UNKNOWN is not clearance. Follow official notices and qualified recall procedures.",
  "fields": [
    {
      "key": "recall_number",
      "label": "FDA recall number",
      "placeholder": "Exact FDA recall identifier",
      "max": 32
    },
    {
      "key": "product",
      "label": "Product identity",
      "placeholder": "Exact public product description",
      "max": 200
    },
    {
      "key": "lot",
      "label": "Lot code",
      "placeholder": "Exact lot or batch identifier",
      "max": 100
    }
  ]
};
