# Design System Guide | SelarasNADI

This guide complements the root [DESIGN.md](../DESIGN.md) (Single Source of Truth) and specifies how Afriza and Mufath consume the compiled W3C DTCG tokens (`docs/design-tokens.json` -> `docs/design-tokens.css`) built with Mufath's `living-ui-craft` and `design-system` skills.

---

## 1. Visual Philosophy (No AI Slop, No Sterile Unslop)

- **No AI Slop:** Zero neon purple/blue glows, zero gradient headlines, zero decorative `Sparkles` icons or version pills (`v1.0`), and zero em-dashes (`U+2014`) in copy or docs.
- **No Sterile Unslop:** Avoid flat pure-white/gray boilerplate with all-black buttons everywhere. SelarasNADI uses warm archival paper surfaces (`#FAF8F4` -> `#F7F5F0` -> `#EDE8DD` with seamless background flow), rich charcoal ink (`#171614`), and **Deep Maritime Pine (`#16423C`)** for primary brand actions so the interface feels unmistakably designed for Indonesian agro-maritime export finance.

---

## 2. Three-Layer Token Workflow

Never edit `docs/design-tokens.css` manually. Update `docs/design-tokens.json` (W3C DTCG `$value` / `$type`) and regenerate using the `design-system` compiler:

```powershell
node "$env:USERPROFILE\.gemini\config\skills\design-system\scripts\generate-tokens.cjs" `
  --config "docs/design-tokens.json" -o "docs/design-tokens.css"

node "$env:USERPROFILE\.gemini\config\skills\design-system\scripts\validate-tokens.cjs" `
  --dir "frontend/src"
```

---

## 3. Component States & Variants

### A. Buttons (Differentiated Action Hierarchy)
| Variant | Default | Hover | Active | Disabled |
| --- | --- | --- | --- | --- |
| **Primary (Brand Pine)** | `--button-bg` (`#16423C`) / `#FFFFFF` | `--button-hover-bg` (`#10312C`) | `#0A211E` + `scale(0.98)` | `#EFECE4` / `#757068` |
| **Secondary (Warm Parchment)** | `--button-secondary-bg` (`#EFECE4`) / `#171614` | `#E4DFD5` | `#D6D0C4` + `scale(0.98)` | `#F3EFE7` / `#757068` |
| **Semantic Approve (Gate 1/2)** | `--color-status-ok-fg` (`#1D6344`) / `#FFFFFF` | `#164F36` | `#113D2A` | `#EFECE4` / `#757068` |
| **Semantic Danger / Dispute** | `--color-status-danger-bg` (`#FDECEC`) / `#9A2226` | `#F9D8DA` | `#F3C3C7` | `#EFECE4` / `#757068` |

### B. Status Badges (Dual-Encoded: Text + Tinted Surface + Border Style)
| Backend Status | UI Label (Indonesian) | Token Set | Border Style |
| --- | --- | --- | --- |
| `PENDING_GATE1` / `PENDING_GATE2` | `Menunggu Gate 1` / `Menunggu Gate 2` | `status-warn-*` | `1px solid` |
| `LOCKED_GATE1` / `RECONCILED` | `Terkunci (Gate 1)` / `Terekonsiliasi` | `status-ok-*` | `1px solid` |
| `SPLIT_RECOMMENDED` | `Pecah Batch (DHE / Penalti)` | `status-warn-*` | `1px dashed` |
| `ANOMALY_FLAGGED_GATE2` | `Anomali ML (Perlu Gate 2)` | `status-danger-*` | `1px solid` |
| `NEED_MANUAL_REVIEW` | `Refusal: Review Manual` | `status-danger-*` | `1.5px dashed` |

---

## 4. Layout Rhythm, Card Variety & Localhost Visual QA

1. **Three Distinct Container Patterns (Anti-Card-Clone):**
   - *Unified Metric Strip:* Single horizontal hairline-divided bar for the 4 top KPIs.
   - *Split Decision Card:* Two-zone card pairing deterministic Rupiah breakdown (left) with ML Delay Risk / DHE Cliff / Compliance inset (right).
   - *Peeking Ledger Sheet:* Tinted outer container framing crisp sticky-header tables for POs, 3-Way Match, and Audit Hash Chain.
2. **Modern Interactive Controls:** Custom accessible dropdown popovers (no raw browser `<select>`), sliding tab indicator pills, and 1-click scenario loader.
3. **Mandatory Localhost QA Before Deploy:** Inspect both desktop (`1280px-1440px`) and mobile (`375px-414px`) across empty (0 rows), single-item, and full 3-scenario states. Check zero overflow, zero clipped Rupiah numbers, smooth 60fps transitions, and `prefers-reduced-motion` support.
