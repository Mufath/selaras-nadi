# DESIGN.md | Visual Identity & UI/UX Source of Truth

> Read this document before creating or modifying any UI page, layout, component, or copy in this repository.
> Built in compliance with Mufath's `living-ui-craft` and `design-system` skills.

## 1. Product Identity & Character
- **Product:** SelarasNADI is an agentic export batch optimizer and settlement reconciler for Indonesian CPO exporters responding to PP 45/2026 (Portal NADI / PT DSI). It is NOT a generic chatbot wrapper, NOT a stock/commodity trading bot, and NOT a replacement for government portals.
- **Audience & Primary Device:** Commercial Managers (Gate 1) and Finance Controllers (Gate 2) at mid-to-large CPO exporters, plus Tech League judges on desktop (`1280px-1440px`) and mobile (`375px-414px`) during QR preview voting.
- **Visual Direction:** Warm archival financial editorial meets calm maritime-agro precision. Grounded warm paper surfaces (`#FAF8F4`), deep maritime pine primary actions (`#16423C`), rich warm charcoal ink (`#171614`), hairline translucent borders (`rgba(23, 22, 20, 0.10)`), and disciplined muted status tints. Escapes both purple-neon AI slop and sterile all-black monochrome templates.
- **Tone of Voice:** Clear, calm, professional Indonesian using consistent formal-friendly register ("Anda" in user-facing export ops copy; never mixing "kamu" and "Anda"). Concrete dates/times (`6 Januari 2027 pukul 23.59 WIB`), non-blaming error explanations, and zero cryptography/SQL jargon on front summary cards (deep security specs live inside the dedicated Privacy & Audit tab).

## 2. Color System & Surface Flow
- **Primary Canvas & Cross-Section Flow:**
  - Public / Landing & Overview Band: Continuous warm alabaster paper (`#FAF8F4`) transitioning smoothly into soft parchment (`#F3EFE7`) with zero harsh `border-t` cuts or abrupt pure-white drop-offs, flowing continuously into the footer tone (`#EDE8DD`).
  - Utility / Operator Workspace (Gate 1, Gate 2, Live Agent Trace): Calm, anti-fatigue neutral canvas (`#F7F5F0`) with elevated crisp ivory cards (`#FFFFFF`) and subtle warm borders (`#E4DFD5`), preserving identical typography, radius, and button craft as the top overview.
- **Ink / Text Hierarchy:** Primary `#171614`, Secondary `#4A4741`, Muted `#757068` (WCAG AA contrast >= 7:1 on primary text).
- **Action Hierarchy (Avoid All-Black Monotony):**
  - Primary CTA: Deep Maritime Pine `#16423C` (hover `#10312C`, text `#FFFFFF`), used once per focal decision group (e.g., Run Agent, Approve Gate).
  - Secondary CTA: Soft warm parchment `#EFECE4` with border `#D6D0C4` and ink text `#171614` (e.g., Load Sample Scenario, Download PDF Dossier, Verify Chain).
  - Semantic states (Success / Warning / Danger):
    - Approved / Net Saving: Deep Forest `#1D6344` on `#E9F5EE` (border `#B6DEC7`).
    - Pending Gate / DHE Cliff Alert: Warm Copper `#9A5208` on `#FDF3E3` (border `#EBD0A4`).
    - Anomaly / Refusal / Reject: Deep Crimson `#9A2226` on `#FDECEC` (border `#EBBBC0`); Refusal (`NEED_MANUAL_REVIEW`) uses a dashed border for dual visual encoding.

## 3. Typography
- **Display / Headings:** `Newsreader` (editorial serif, tight `-0.02em` tracking, selective *italic* emphasis on 1-2 focal keywords in page headers to break flat monotony).
- **UI & Body:** `IBM Plex Sans` (`14px-16px`, line-height `1.5-1.6`, sentence case for headings, buttons, and table labels; avoid shouting ALL CAPS with wide tracking).
- **Numbers / IDs / Timestamps:** `IBM Plex Mono` with `font-variant-numeric: tabular-nums` reserved strictly for Rupiah amounts, `Batch ID`, SHA-256 hashes, ML risk scores, and timestamps.

## 4. Layout, Card Rhythm & Controls
- **Desktop / Mobile Balance:** Max-width `1360px` centered. Desktop uses balanced asymmetric `64% / 36%` split (left: operational workspace; right: sticky Live Agent Trace + Privacy Payload Preview) that stacks cleanly into single-column accordion/drawer on mobile (`375px-414px`) with touch targets `>= 44px` height and zero horizontal page overflow.
- **Card Variations (Anti-Monotony):**
  1. **Unified Metric Band (Top):** Seamless hairline-divided 4-column horizontal KPI bar (not 4 identical floating boxed cards).
  2. **Layered Decision Card (Gate 1 & Gate 2):** Split-body card pairing deterministic Rupiah breakdown on the left with ML Risk / DHE Cliff / Compliance callout inset on the right.
  3. **Peeking Ledger Sheet (Orders, 3-Way Match & Audit Chain):** Structured ledger table emerging cleanly from a softly tinted container with sticky header and dynamic adaptive height (tested for 0, 1, 3, and 25+ rows).
- **Interactive Controls:**
  - Replace raw native `<select>` elements with custom accessible ARIA listboxes for Scenario Picker (`ALL`, `SCN-01`, `SCN-02`, `SCN-03`) and Demo Role Switcher (`Commercial Manager` / `Finance Controller`).
  - Use sliding active pill indicators on main workspace tabs (`Optimizer & Gate 1`, `Reconciler & Gate 2`, `Audit Chain & Policy`) and inside the Live Agent Trace (`Execution Steps` / `Privacy Payload`).
  - Keep priority alerts (`SPLIT_DHE_CLIFF`, `ANOMALY_FLAGGED_GATE2`, `NEED_MANUAL_REVIEW`) surfaced directly in the unified operational queue so operators never miss them.
- **Navigation & Footer Rules:** Context-aware top bar (adapts action CTA based on active workflow step). Clean footer flowing seamlessly from the main background with zero harsh `border-t` seam, zero fake version pills, and zero filler taglines.

## 5. Assets & Motion Performance
- **Approved Visual Assets:** Crisp vector icons from `lucide-react` (1.5px-1.75px stroke, strictly functional; zero `Sparkles` or emoji badges) plus clean data-driven charts where needed. Any animated micro-icons must be hosted locally in `public/animations/` (e.g., UseAnimations MIT).
- **Motion Budget:** Compositor-only `transform` and `opacity` transitions (`150ms-220ms`, `cubic-bezier(0.22, 1, 0.36, 1)`). Subtle `scale(0.98)` press feedback on buttons, sliding tab indicator transitions, and staggered entrance for Live Agent Trace steps. Zero full-viewport SVG turbulence filters, zero heavy `backdrop-blur` across scrolling tables, and full `@media (prefers-reduced-motion: reduce)` support.
- **Spatial Coherence:** Zero overlapping sticky bars, zero truncated Rupiah values, and explicit breathing padding (`pb-8`) beneath expandable trace panels and ledger tables on both desktop and mobile.

## 6. Hard Prohibitions (Anti-Slop)
1. Zero em-dashes (`U+2014`) anywhere in UI copy, labels, READMEs, or docs. Use colons, commas, parentheses, pipes (`|`), or short hyphens (`-`).
2. No decorative version pills (`v1.0`), `New` emoji badges, `Sparkles` icons, or emoji-stuffed status labels.
3. No neon purple-blue glows, gradient headline text, all-black-button monotony, fake metrics, or dead links (`href="#"`).
4. No hand-coded complex SVG illustrations or unverified AI slop images.
5. No abrupt section seams (`border-t` cuts) or mismatched generic admin templates.
6. No hardcoded hex values inside frontend components (always consume compiled CSS custom properties from `docs/design-tokens.css`).
7. Verify every UI screen on localhost (desktop `1280px-1440px` + mobile `375px-414px`) before deploying to production.
