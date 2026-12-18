# Design

Approved mockup: https://claude.ai/artifact/WMGWAtjGJwf4mbEUuMTUsv (private, owner only). It has three screens: landing page, operator dashboard and login.

## Tokens

| Token | Value | Use |
|---|---|---|
| ink | `#0F1F17` | Body text, dark sections (FPO band, login panel, dashboard sidebar, phone mockup) |
| ink-2 | `#1A2E23` / `#1F3A2B` | Cards on dark, active nav item |
| line-dark | `#2B4436` | Borders on dark |
| on-dark | `#F9FAFB`, muted `#C9D3CD`, faint `#A7B3AC` | Text on dark |
| primary | `#166534` (hover `#14532D`) | Buttons, links, badges |
| primary-tint | `#ECFDF3` | Badge and stat-card backgrounds |
| accent | `#B45309` on `#FEF3C7` | Icons, "Pooled" badge, warning stats |
| surface | `#FFFFFF`, section `#F6F8F7` | Page and alternate sections |
| line | `#E5E7EB`, input border `#D1D5DB` | Borders |
| muted | `#374151`, `#4B5563` | Secondary text (meets AA on white) |

Fonts (`next/font`): Space Grotesk for headings and numbers, Inter for body text, Noto Sans Kannada for crop names (`crops.name_kn`).

Shape: radius 8 (inputs and buttons), 14 (cards), 24 (phone mockup); all touch targets at least 44 px.

## Rules

- No invented numbers. Use only real data or figures from the docs and config (e.g. the problem statement, `lib/calc/config.ts`). Show anything unknown as a placeholder.
- Every screen must work at 360 px: the sidebar stacks above the content and wide tables scroll horizontally.
- Build with shadcn/ui components themed with the tokens above (see the 2026-12-01 version of `docs/AGENT_PLAN.md` in git history, frontend section; the file was removed 18 Dec).

## Build order

1. Tailwind theme tokens and fonts.
2. Dashboard shell (sidebar layout).
3. Login.
4. Requests data table.
5. Pools.
6. Prices with charts.
7. Map (Leaflet).
8. Public landing page at `/`. Signed-in operators go to `/requests`.
