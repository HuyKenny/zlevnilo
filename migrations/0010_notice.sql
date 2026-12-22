-- Mandatory notice shown with a deal. 'medicine' = OTC medicinal product: an advert to the public must call on the reader
-- to read the package leaflet (zákon 40/1995 Sb., § 5d). The importer sets it from the feed category.
ALTER TABLE deals ADD COLUMN notice TEXT;
