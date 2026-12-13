-- Storage charges for the two CWC warehouses, from the CWC storage tariff
-- circular effective 1 Apr 2026 (cewacor.nic.in, REVISEDstorageTARIFFFY2627.pdf),
-- Annexure I (warehouse category) and Annexure II (ragi, bag up to 50 kg, per month,
-- insurance included). Per quintal = 2 bags. Published rates, before the 30%
-- rebate for farmers storing their own produce (clause 13).
-- KSWC Bangarpet stays null: no public KSWC tariff found; the config default applies.
update public.warehouses set charge_per_qtl_month = 25.18 -- category 1090, 1,259 paise per bag
where name = 'CWC Bangalore-I, Yeshwanthpur';
update public.warehouses set charge_per_qtl_month = 35.22 -- category 1530, 1,761 paise per bag
where name = 'CWC RV Layout, Yeshwanthpur';
