---
"@santi020k/site": patch
---

The back-to-top button in `SiteDocument` now floats in the bottom corner. Before, it sat below the footer and left an empty strip there. Remove any `position` rule you added for `.ui-back-to-top`, or keep it: your own styles still win.
