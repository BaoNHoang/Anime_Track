# Visual Design

Banime is designed as an anime broadcast room: artwork and motion make the
catalog feel alive, while the controls stay compact and fast to scan.

This file defines the visual and interaction system only. It does not duplicate
the feature/setup guide in `README.md`, product scope in `PRODUCT.md`, or
implementation decisions and history in `docs/engineering-history.md`.

## Foundation

- Use ink navigation, cool neutral surfaces, candy-coral actions, broadcast
  green, sky blue, and warm yellow only where status meaning requires them.
- Use green, blue, and gold only for meaningful status categories.
- Keep corners at 8px or less and rely on borders before shadows.
- Use self-hosted Manrope Variable for headings, body copy, controls, and code
  text, with weights from 200 to 800 and a sans-serif fallback for missing glyphs.

## Layout

- Desktop uses a full-width broadcast header with the Banime mark, primary
  destinations, catalog search, shuffle control, and profile access. Account,
  settings, theme, and sign-out stay in the profile menu instead of competing
  with primary navigation.
- Mobile reduces the header to the mark, search, and profile access, with a
  five-item bottom navigation for the primary destinations.
- Home shows current-season anime and a small upcoming shelf. Four decade
  shelves reuse the current-season tile grid, with ten
  shuffled picks from each decade's top 50 and a control to reshuffle. The
  primary navigation leads to Discover instead of repeating Browse links on
  every Home shelf.
  Home also carries a sticky left-side Airing next rail with as many compact
  scheduled broadcasts as fit the viewport beside the shelves; it becomes a
  compact horizontal strip above them on narrow screens. Profile owns the
  tracking summary, activity, new-episode alerts for current-season shows
  being watched, genre distribution, and ordered favorites.
- Catalog pages use poster grids. The library uses dense poster-only tiles;
  clicking a cover opens the detail drawer for status, progress, and score
  editing.
- News uses equal-weight responsive cards; no article receives a viewport-sized
  featured treatment.
- Discovery and search use server-backed pagination plus presets for upcoming,
  classics, Studio Ghibli, family, movies, and most-favorited anime. Each
  visited page remains cached locally while another loads.

## Components

- Banime uses a first-party SVG icon set with rounded-square geometry and a
  consistent 1.8px stroke. The angular folded-page `B` is the product mark.
- Buttons, inputs, selects, and tabs use a shared 34px desktop control height.
  Compact buttons use 30px and standalone icon controls use 32px. On touch
  screens these controls expand to 44px, with the same compact icon artwork.
- Cards are reserved for individual anime, news, and tracking records.
- Settings are grouped into one divided surface instead of separate floating
  cards.
- Metadata is small but never used as decorative uppercase copy.
- The anime detail drawer overlays the page without changing the background
  layout width or interrupting its scroll position.
- The episode checklist stays inside the tracking section of the detail drawer.
  It uses native checkboxes and date inputs, shows 24 episodes at first, and
  expands in bounded groups so long-running titles do not overwhelm the drawer.
- Loading regions use layout-matched skeletons for poster grids, compact lists,
  search results, news, account forms, and route gates. Skeletons preserve the
  final content footprint, expose a concise status to assistive technology,
  and stop pulsing when reduced motion is requested.
- Favorite anime, studios, directors, and characters use one profile editor.
  Drag ordering always has equivalent move-up and move-down controls.
- Account security lives in the profile editor: passkeys use a compact device
  inventory, and session controls identify the current browser before offering
  the broader sign-out action. Destructive credential actions use explicit
  labels and never rely on icon meaning alone.

## Themes

Light mode uses a cool gray canvas with white content surfaces. Dark mode uses
deep charcoal surfaces with lighter borders rather than simple inversion.
Both themes preserve semantic accent colors and readable contrast.

## Motion

Seasonal background artwork crossfades every 12 seconds. Cards lift with a
slight cel-like tilt. Poster cards do not add a redundant
"View details" overlay because the image itself is already the detail control.
All motion stops when reduced motion is requested.
