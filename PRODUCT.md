# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

FPO operators use the dashboard to inspect farmer sale requests, prices, pools,
weather information and loan leads. Farmers primarily interact through phone
calls and SMS; they do not use the operator login.

## Product Purpose

Show farmers what selling options leave after costs, with confidence and future
price ranges, and help operators coordinate nearby requests for shared
transport and storage/loan access. Options are ranked, never chosen for farmers.

## Operating Context

Next.js operator website, Supabase Auth/Postgres/PostGIS, Bolna/Sarvam calls,
Android SMS Gate and ingested public market data. English and Kannada are
existing supported website languages. Dashboard records are FPO-scoped.

## Capabilities and Constraints

Preserve current operator routes and legitimate authentication. The user
requested removal of public demo login; real accounts are admin-provisioned.
Read-only authorization remains a security boundary.

Every farmer-facing amount comes from the pure calculation engine, not an LLM.
Never invent market locations, prices, testimonials or impact claims.

## Brand Commitments

Mandi Saathi name, existing agricultural green identity, photographic assets and
Kannada support remain. The approved work is a targeted refinement, not a rebrand.

## Accessibility & Inclusion

Screens must work at 360 px and with keyboard input. Preserve Kannada
legibility, visible focus, semantic controls and reduced-motion preferences.
Animation must not hide content or delay operator tasks.

## Current Release Boundary

Website hardening and visual refinement are authorized. Live voice/SMS testing,
production account changes and deployment are not part of this execution.
Deployment acceptance requires separately verified test-account isolation and
operator workflows; public browser tests do not prove live RLS.
