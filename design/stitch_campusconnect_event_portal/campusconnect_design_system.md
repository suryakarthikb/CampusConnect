---
name: "CampusConnect Dark"
description: "A sleek, nocturnal glassmorphic design system with deep charcoal surfaces, electric-blue ambient glows, and crisp geometric typography for frictionless campus event discovery and management."
---

## Overview

CampusConnect is a zero-friction, role-adaptive campus events platform built for university students, event organizers, and campus administrators. The aesthetic pairs deep charcoal-obsidian surfaces with subtle radial electric-blue ambient glows, frosted glassmorphic pill controls, and bold media-forward cards. Every surface feels effortless and immediate—no login walls, no visual clutter, and instant role-switching.

- **Brand Personality:** Energetic, nocturnal, crisp, and community-driven.
- **Design Style:** Dark-mode Glassmorphism & Media-Forward Minimalism—deep neutral canvases punctuated by translucent pill surfaces, subtle hairline borders, and vibrant event photography.

## Colors

The palette is anchored in deep charcoal-obsidian neutrals (`#0B0E14` to `#272A31`) to prevent light-text halation while letting event photography and electric-blue (`#2563EB`) interactive accents command attention. Semantic roles are tuned for WCAG AA contrast across all dark surfaces.

- **Primary & Primary Container:** Electric Blue (`#2563EB`) drives primary CTAs, active role pills, and ambient radial glows, paired with crisp `#EEEFFF` text. `primary` (`#B4C5FF`) handles high-contrast interactive links and active icons on dark surfaces.
- **Surfaces:** Layered charcoal-obsidian tiers (`surface-container-lowest` `#0B0E14` for the main canvas, `surface-container-low` `#191C22` for cards, `surface-container` `#1D2026` for elevated panels, and `surface-container-high` `#272A31` for interactive controls).
- **Status:** Emerald (`#4EDEA3`), Amber (`#FFB95F`), and Coral (`#FFB4AB`) are reserved strictly for capacity, draft/featured states, and archive/warning indicators.

```yaml
colors:
  primary: "#B4C5FF"
  on-primary: "#002A78"
  primary-container: "#2563EB"
  on-primary-container: "#EEEFFF"
  secondary: "#7BD0FF"
  on-secondary: "#00354A"
  secondary-container: "#00A6E0"
  on-secondary-container: "#00374D"
  tertiary: "#FFB596"
  on-tertiary: "#581E00"
  tertiary-container: "#BC4800"
  on-tertiary-container: "#FFEDE6"
  error: "#FFB4AB"
  on-error: "#690005"
  error-container: "#93000A"
  on-error-container: "#FFDAD6"
  background: "#0B0E14"
  on-background: "#E1E2EB"
  surface: "#10131A"
  surface-dim: "#10131A"
  surface-bright: "#363940"
  surface-container-lowest: "#0B0E14"
  surface-container-low: "#191C22"
  surface-container: "#1D2026"
  surface-container-high: "#272A31"
  surface-container-highest: "#32353C"
  on-surface: "#E1E2EB"
  surface-variant: "#434655"
  on-surface-variant: "#C3C6D7"
  outline: "#8D90A0"
  outline-variant: "#434655"
  inverse-surface: "#E1E2EB"
  inverse-on-surface: "#2E3037"
  inverse-primary: "#0053DB"
  shadow: "#000000"
  scrim: "#000000"
  success: "#4EDEA3"
  on-success: "#003824"
  success-container: "#005236"
  on-success-container: "#6FFBBE"
  warning: "#FFB95F"
  on-warning: "#472A00"
  warning-container: "#653E00"
  on-warning-container: "#FFDDB8"
  pure-white: "#FFFFFF"
```

## Typography

A technical, modern pairing of **Sora** for geometric display and section headlines, **Ubuntu** for high-legibility UI body copy and metadata, and **Fira Code** for student IDs, timestamps, and live KPI counters.

```yaml
typography:
  display-lg:
    fontFamily: "Sora"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 46px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Sora"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Sora"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.4px
  headline-lg-mobile:
    fontFamily: "Sora"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.3px
  headline-md:
    fontFamily: "Sora"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.2px
  title-lg:
    fontFamily: "Sora"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.15px
  title-md:
    fontFamily: "Ubuntu"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Ubuntu"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Ubuntu"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Ubuntu"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Ubuntu"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Ubuntu"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Ubuntu"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "Fira Code"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Fira Code"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.2px
```

## Layout & Spacing

CampusConnect uses a **Fluid Single-Column Grid** on mobile (`390px`, `16px` page margins, `16px` gutters) that expands into a **12-Column Centered Max-Width Grid** (`max-w-7xl`, `32px` page margins, `24px` gutters) on desktop (`1280px`). On mobile, a floating translucent bottom navigation dock sits `16px` above the viewport bottom with `96px` bottom content clearance; on desktop, navigation expands cleanly into the top header bar alongside the role-switcher.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 20px
```

## Elevation & Depth

Depth is achieved through **Tonal Layering** and **Glassmorphic Translucent Surfaces** rather than heavy drop shadows:
- Primary canvas uses `surface-container-lowest` (`#0B0E14`) with a subtle radial electric-blue ambient glow anchored near the top hero.
- Media cards sit on `surface-container-low` (`#191C22`) with `1px` `outline-variant/40` ghost borders.
- Floating navigation docks, role-switchers, and overlaid badges use translucent `surface-container-high/80` with `backdrop-blur-xl` and crisp `1px` `outline-variant/50` borders.
- Media card titles and metadata sit over a smooth bottom-to-top dark scrim (`from-surface-container-lowest via-surface-container-lowest/75 to-transparent`) so white typography remains effortlessly legible over bold photography.

## Shapes

Generous, approachable pill and rounded-card geometry defines the system:
- Buttons, role-switcher segments, filter chips, KPI badges, and the floating navigation dock use `full` (`9999px`) pill radii.
- Event media cards, modals, and detail hero containers use `xl` (`24px`) or `lg` (`16px`) corners.
- Nested elements step down in radius (`md` `12px` inside `xl` `24px` containers).

```yaml
rounded:
  sm: 6px
  DEFAULT: 12px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, responsive, and restrained. Interactive pills and cards respond immediately, while drawers, modals, and role-view transitions decelerate smoothly into place.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Direct, energetic, and welcoming—built for busy students and organizers. Avoid corporate jargon ("streamline", "leverage") and avoid any login/auth terminology.
- **Capitalisation:** Title Case for event titles, navigation labels, and primary CTA buttons (`Register Now`, `Create Event`, `Export CSV`). Sentence case for descriptions and empty states.
- **Terminology:** Use "Events", "Register" / "Registered", "Organizer", "Participants", and "Admin" consistently.
- **Numbers & Dates:** Use `tabular-nums` for all attendee counts, capacities, roll numbers, and timestamps (e.g., `Oct 24 · 6:30 PM`, `+240 Registered`, `18 Events Available`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Modal** → `@components/modal.html` — `modal-standard`, `modal-alert`, `modal-drawer`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
