# Motion sources and boundaries

- ReactBits MCP `get_component("fade-content", style:"tailwind")` and
  `get_component_demo("animated-content")`, fetched in this work session.
  Reference project: https://github.com/DavidHDev/react-bits .
- `components/motion/landing-sequence.tsx` adapts its scoped GSAP context,
  ScrollTrigger once-only entrance and teardown pattern, not the upstream
  invisible wrapper, noise filters or full feature surface.
- ReactBits upstream `LICENSE.md` was checked: MIT + Commons Clause. Application/
  website use is permitted; standalone component/tool redistribution is restricted.
  Required notice is retained in `docs/licenses/react-bits.md`.
- GSAP is under its Standard “no charge” license, **not MIT**:
  https://gsap.com/standard-license/ .
- `motion` is MIT; used for the dashboard active-navigation background only.
  It does not control GSAP elements or animate data/financial amounts.
- GSAP is dynamically imported inside the landing client boundary. Content is
  server-rendered visible, including when imports fail or JavaScript is off.
- Reduced motion skips the reveal; media/context cleanup removes listeners and
  animation effects when preferences change or the page unmounts.
- Motion durations: landing 500 ms; active navigation 160 ms (0 with reduced
  motion). No scroll hijacking or numeric count-up.
