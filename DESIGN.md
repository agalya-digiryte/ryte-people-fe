---
name: Ryte People
description: Employee self-service and people operations workspace.
colors:
  navigation: "#101021"
  navigation-raised: "#202033"
  workspace: "#F5F5EE"
  surface: "#FFFFFF"
  text: "#171722"
  muted-text: "#5F5F64"
  border: "#E7E7DF"
  accent: "#F5A34B"
  accent-hover: "#E89537"
  accent-soft: "#FFF2DF"
  focus: "#956015"
  danger: "#B83248"
typography:
  display:
    fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif'
    fontSize: "clamp(26px, 2.2vw, 32px)"
    fontWeight: 700
    lineHeight: "1.2"
    letterSpacing: "-0.035em"
  title:
    fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif'
    fontSize: "20px"
    fontWeight: 700
    lineHeight: "1.3"
  body:
    fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif'
    fontSize: "16px"
---

# Ryte People design system

Ryte People is an operational workspace. Its interface uses midnight navy navigation, warm ivory workspace backgrounds, white surfaces and restrained amber accents. Keep existing features and data authoritative; presentation must not suggest records or statuses that are not present.

## Colors

The light workspace pairs midnight navy navigation and primary actions with warm ivory, white surfaces and restrained amber emphasis.

### Primary
- **Midnight navy** (#101021): navigation, primary actions and high-contrast workspace surfaces.
- **Amber** (#F5A34B): brand accents and selected navigation states; the soft amber (#FFF2DF) marks selected or highlighted surfaces.

### Neutral
- **Warm ivory** (#F5F5EE): workspace canvas.
- **White** (#FFFFFF): cards and form surfaces.
- **Ink** (#171722): primary text; **muted ink** (#5F5F64) supports secondary text.
- **Soft border** (#E7E7DF): surface boundaries and dividers.

### Semantic
- **Focus** (#956015) and **danger** (#B83248) provide keyboard-focus and error states.

## Typography

**Display Font:** Segoe UI (with system-ui, -apple-system, sans-serif fallback)  
**Body Font:** Segoe UI (with system-ui, -apple-system, sans-serif fallback)

The shared interface uses a neutral sans-serif for readable employee and operational workflows.

### Hierarchy
- **Display** (700, clamp(26px, 2.2vw, 32px), 1.2 line-height): page headings.
- **Title** (700, 20px, 1.3 line-height): section headings.
- **Body** (400, 16px): page copy and form content.
- **Labels** (typically 13–14px): form and control labels.

## Foundations

- Navigation: midnight navy (#101021), with a raised surface (#202033) and amber selected icon.
- Workspace: warm ivory (#F5F5EE), white surfaces and subtle neutral borders (#E7E7DF).
- Brand: dark primary actions and restrained amber (#F5A34B); soft amber (#FFF2DF) for selection. Keep existing semantic status colours.
- Typography: one system sans-serif stack, with 28–32px page titles, 18–20px section headings, and 13–15px body and control text.
- Spacing: multiples of 4px, with 24px standard section spacing and 16–24px surface padding.
- Controls: 40–44px minimum height, visible keyboard focus and consistent borders.
- Motion: short feedback transitions; respect reduced motion.

## Layout

Use the existing application shell and navigation. Keep the sidebar 232px wide on desktop and use the existing drawer on smaller screens. Align headings, controls and surfaces to a common content grid. Use horizontal scrolling for genuinely wide tables and stack forms and cards at narrow widths.

## Components

Shared rules live in `src/design-system.css` after the feature styles. Reuse existing button, form, tab, status, table, dialog and empty-state classes. Feature-specific adjustments belong under their existing feature classes. Keep labels, access restrictions, routes and interaction behaviour unchanged.
