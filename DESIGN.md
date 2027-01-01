# DESIGN.md | Visual Identity & UI/UX Source of Truth

> Read this document before creating or modifying any UI page, layout, component, or copy in this repository.
> Built in compliance with Mufath's `living-ui-craft`, `unslop`, and `design-system` skills.

## 1. Product Direction & World (Light B2B Finance & Compliance SaaS)
- **Product:** SelarasNADI is an agentic export batch optimizer and 3-way settlement reconciler for Indonesian Crude Palm Oil (CPO) exporters under PP 45/2026, Permendag 37/2026, Portal NADI (PT DSI tariff), and PP 36/2023 jo. PP 8/2025–PP 44/2026 (DHE SDA USD 250,000 Compliance & Treasury Cliff).
- **Character:** Calm, exact, approachable, operational (grounded modern B2B finance SaaS inspired by Ramp, Numeric, Mercury, and Flexport rather than dark marketing theatre).
- **World:** Modern trade-finance and customs operations workspace: crisp light paper surfaces, sharp dark ink, quiet 1px hairlines, and Deep Maritime Pine (`#16423C`) reserved as the single restrained brand accent.
- **Focal Moments:**
  1. **Interactive SaaS App Window Preview on Landing Page:** Elevated product frame with 3 clickable tabs (`Hemat Biaya & DHE` live slider + MILP split, `Cek Dana Bank (3-Way)` Numeric-style variance callout + Refusal, and `Privasi & Jejak AI` toggle comparing local vs `[BUYER_01]`/`[TAX_01]` masked JSON).
  2. **Unified `Ringkasan` (Overview) + Exception-First Action Queue:** 4 crisp tabular KPIs, Mercury-style `Perlu Tindakan Anda` queue jumping straight into Gate 1/Gate 2, Numeric-style AI Agent transparency card (`Gemini Live` vs `Fallback Lokal Deterministik`, `Tools N · PII Redacted`), and Recharts cost comparison.
- **Signature Detail:** Concise port route & manifest stamps (`IDBLW -> MYPKG · HS 1511.10.00`) paired with transparent AI indicators (`Tools · 0 PII Bocor`) and the **DHE USD 250.000 Threshold Meter**.
- **Tone of Voice:** Clear, calm, formal-friendly Indonesian ("Anda" throughout). Zero exclamation marks in UI copy, zero em-dashes (`U+2014`), and plain human wording upfront with regulatory references cleanly subordinated.

## 2. Information Architecture
- **View 1: Light SaaS Landing Page (`Beranda`):**
  - Clean 1-row solid opaque white navbar (`.sn-topbar`) with logo, 4 anchor links, quiet `Dataset 36 PO` link, and 1 primary CTA (`Buka Aplikasi`).
  - Product-first hero + live interactive `.sn-app-frame` preview -> 3 Ramp-style cropped workflow value cards -> Flexport-style synced 4-step accordion + milestone tracker -> 2x2 layperson & judge FAQ -> restrained Deep Maritime Pine closing CTA band -> seamless footer.
- **View 2: Operational SaaS Workspace (`Ruang Kerja`):**
  - **Mercury-Style Light Left Sidebar (`256px` desktop / 5-tab mobile header):** `Ringkasan`, `Pesanan & Custom`, `Gate 1 · Batch`, `Gate 2 · Dana Bank`, `Audit & Privasi`, plus on-demand `Trace & Privasi AI` slide-over drawer and persistent bottom Demo Role Switcher (zero login wall).
  - **Dataset & Custom PO Capabilities (`PipelineStage.tsx`):** Preset switcher (`ALL` 21 PO standard benchmark, `EXTENDED` 36 PO across 8 export corridors, individual scenarios `SCN-01`/`02`/`03`), visible AI Agent Command Bar with prompt presets, single Custom PO form with 1-click presets, JSON Bulk Importer, searchable/filterable ledger, and delete for `OPEN` orders.
  - **Master-Detail Gate 1 & Gate 2:** Filterable queue on left, focused decision sheet on right with Numeric-style variance banner, 3-doc checklist, dashed `Refusal: Review Manual` badge (`< 70%`), 1-click `Pecah Otomatis Jadi Aman (MILP)`, PDF Dossier download after Gate 1 lock, BFLA `403` quick role-switch notice, and SSRF-safe webhook input.

## 3. Color System & Surface Flow
- **Primary Canvas & Cross-Section Flow:**
  - Pure white cards/sidebar (`#FFFFFF`) over warm archival paper (`#FAF8F4` -> `#F7F5F0` -> `#F3EFE7` -> `#EDE8DD`) with smooth zero-seam transitions.
  - Solid opaque `.sn-topbar` wrapper resistant to third-party browser header transparency overrides.
- **Ink Hierarchy:** Primary `#171614`, Secondary `#4A4741`, Muted `#757068`.
- **Action Hierarchy:**
  - Primary CTA: Deep Maritime Pine `#16423C` (hover `#10312C`, text `#FFFFFF`, `rounded-lg` 8px radius).
  - Secondary CTA: Crisp white `#FFFFFF` with border `#D6D0C4` and ink `#171614`.
  - Semantic states: Deep Forest (`#1D6344` / `#E9F5EE`), Warm Copper (`#9A5208` / `#FDF3E3`), Deep Crimson (`#9A2226` / `#FDECEC`; `NEED_MANUAL_REVIEW` uses a `1.5px dashed` border).

## 4. Typography
- **Display / Headings:** `Newsreader` (weights `400-500`, `-0.02em` tracking on display headings).
- **UI & Body:** `IBM Plex Sans` (`12px-16px`, sentence case, weights `400-600`).
- **Numbers / IDs / Timestamps:** `IBM Plex Mono` with `font-variant-numeric: tabular-nums` and `whitespace-nowrap` on Rupiah amounts.

## 5. Motion, Controls & Pre-Handoff QA
- **Icons:** `lucide-react` consistently (`1.75px` stroke; zero `Sparkles`, zero emoji labels, zero decorative blobs or hand-drawn SVG scenes).
- **Motion Budget:** Compositor-only `transform` and `opacity` (`150ms-200ms`, `cubic-bezier(0.22, 1, 0.36, 1)`), subtle `scale(0.98)` press feedback, and full `prefers-reduced-motion` support.
- **Hard Prohibitions:** Zero em-dashes (`U+2014`), zero hardcoded hex/rgb/px/rem outside `docs/design-tokens.css` & `globals.css` (`validate-tokens.cjs` must pass with 0 violations), and mandatory localhost QA on desktop (`1440px`) + mobile (`390px`) with `0px` horizontal overflow.
