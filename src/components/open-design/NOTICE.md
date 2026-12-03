ForteX AI Studio adapts the OpenDesign entry and studio interface patterns and
layout declarations from nexu-io/open-design, commit ae321ab2e6097e15d42f41412a40e82540ecba79.
Source: https://github.com/nexu-io/open-design
Reference files: apps/web/src/styles/home/home-hero.css,
apps/web/src/styles/home/entry-layout.css, components/ChatComposer.tsx,
components/ComposerPlusMenu.tsx, components/DeckThumbnailRail.tsx,
components/HomeHero.tsx, components/chat/ExecutionShell.tsx,
components/chat/primitives/record.module.css, src/edit-mode/bridge.ts
(plain text editing, Enter/Escape session behavior).
Modifications: Next.js/React 18 integration; restyled with the ForteX UI components and Tailwind tokens
(the upstream CSS is no longer copied; only the slide stylesheet slide-sheet.css remains custom); ForteX tokens; teacher authorization;
Viettel AI server provider; structured slides and quiz artifacts; personal skills; direct text editing backed by structured slide data.
Licensed under Apache-2.0; see OPEN-DESIGN-LICENSE.
The complete upstream reference checkout is kept in ../open-design at workspace root.
