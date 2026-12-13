-- 0014: M4 T4.3. Two more WDRA-registered warehouses in reach (KSWC Bangarpet
-- is already seeded). Source: WDRA registered-warehouse list (Karnataka),
-- data/warehouses/wdra-karnataka-warehouses.csv (WH ID 6702997, 6680581).
-- Capacity is stored in quintals (MT x 10): 5017 MT, 23608 MT.
-- Locations are geocoded with OpenStreetMap Nominatim at locality level, not a
-- surveyed gate position: "CWC BANGALORE-I" at Yeshwanthpur APMC Market;
-- "CWC RV LAYOUT" at the Yeshwanthpur RMC yard (street address not found in OSM,
-- so approximate, a few hundred metres).
-- charge_per_qtl_month stays null: no published tariff found, so the config
-- default (WAREHOUSE_COST_PER_QTL_MONTH, ASSUMPTION) applies.

insert into public.warehouses (name, location, wdra_registered, charge_per_qtl_month, capacity_qtl)
select 'CWC Bangalore-I, Yeshwanthpur', extensions.st_setsrid(extensions.st_makepoint(77.5451162, 13.0159579), 4326)::extensions.geography, true, null, 236080
where not exists (select 1 from public.warehouses where name = 'CWC Bangalore-I, Yeshwanthpur');

insert into public.warehouses (name, location, wdra_registered, charge_per_qtl_month, capacity_qtl)
select 'CWC RV Layout, Yeshwanthpur', extensions.st_setsrid(extensions.st_makepoint(77.5477389, 13.0218346), 4326)::extensions.geography, true, null, 50170
where not exists (select 1 from public.warehouses where name = 'CWC RV Layout, Yeshwanthpur');
