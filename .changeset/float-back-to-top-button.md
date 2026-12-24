---
"@santi020k/site": patch
---

The back-to-top button in `SiteDocument` now floats in the bottom corner. Before, it sat below the footer and left an empty strip there. If you already position `.ui-back-to-top` in your own stylesheet, your rule still wins unless it is inside a CSS layer.
