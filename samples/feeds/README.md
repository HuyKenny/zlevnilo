# Sample feeds (local test data only)

Invented prices for the importer tests and `npm run import:sample`. Not real offers, never used in production builds.
EANs are valid (checksum) so matching works like with real feeds. Each file covers edge cases:

| File | Format | Cases |
|---|---|---|
| google-alza.xml | Google RSS | sale price, expired sale window, unknown shipping, out of stock, last-check drop, implausible drop |
| google-bscom.xml | Google RSS | regular prices, "999.00 CZK" format, Atom-free RSS |
| heureka-legenio.xml | Heureka | cheapest LEGO 42172 (7 990 Kč), voucher already in price, "rozbalené" item (excluded) |
| heureka-pompo.xml | Heureka | next offer 9 490 Kč, voucher NOT in price (subtracted once), several delivery prices |
| snapshot-prev.json | snapshot | previous check prices for the last-check rule |
