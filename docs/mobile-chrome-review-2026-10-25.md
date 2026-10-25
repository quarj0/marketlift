# Mobile Chrome review — 25 October 2026

Source: the supplied 5m16s S20 5G screen recording. Reported browser:
Chrome 155.0.8059.84, automatic translation enabled. Desktop Firefox does
not exhibit the reported failure. The seller confirms saved changes appear
after retry/refresh.

## Observations

- In the first minute, the header disappears/reappears and form content moves
  beneath it while scrolling and focusing fields.
- The edit form briefly says “Choose a category” despite an existing category.
- Form text and secondary labels are small on the phone.
- The fixed bottom navigation occupies space during editing, including near
  the on-screen keyboard. Its Sell action can start a different task.
- Around 0:55 Chrome announces page translation. Preserve that preference;
  disabling translation is not a verified solution.
- Around 1:20–2:30 the seller searches, changes category filters and opens
  results. Some intermediate searches have zero results; the recording alone
  does not establish an incorrect backend search response.
- Around 2:40–4:20 the seller visits details, specifications, menus and
  notifications. Sticky/fixed UI continues to consume vertical space.
- Around 4:38–4:44 the seller edits the car title, scrolls through its fields,
  then the “This page couldn’t load” screen appears. Initially attributed
  to Chrome, it was subsequently identified as Next.js’s built-in global
  error screen; see the follow-up below.
- After refresh, navigation and listing pages work again. Successful persistence
  does not establish that the renderer is healthy.

## Changes

- Mobile header scrolls normally; desktop keeps its sticky header.
- Remove mobile blur from the header, bottom navigation and dialog overlay,
  reducing compositing work without claiming it is the proven crash cause.
- Mobile base text and editable controls use 16px; desktop density stays intact.
- Hide the bottom navigation on listing creation/editing routes.
- Display the current category from its details when the full tree is absent.

## Verification limits

Local Chromium emulation checks layout and saved values. It does not emulate
Samsung's GPU, physical keyboard resizing, the installed Chrome build or Google's
translation service. A physical-device retest is still needed to confirm the reported flow. Do not report this exact crash
as resolved from emulated browser passes alone.

## Local verification

- Production build passed with Webpack. Turbopack was blocked by the execution
  environment's local-port restriction, not a reported source compilation error.
- TypeScript and targeted ESLint passed.
- 12 Chromium browser checks passed against the production build: mobile search
  at four widths, menus, listing owner/buyer actions, category corrections,
  category fallback, and editor layout at 360px and 412px.
- Both editor layout checks also passed with captured screenshots, inspected
  visually for header/field overlap, readable controls and navigation clearance.
- All 26 real browser-to-API save checks passed, including reloads, combined
  edits, images/video, category specifications, consecutive saves and final
  database assertions. No API mocks are used in that save matrix.

## Translation follow-up

A regression test reproduced the same Next.js global error screen by replacing
the Save button's bare text node with a translation wrapper, then saving. React
raised `NotFoundError: Failed to execute insertBefore on Node` while adding the
loading spinner. This establishes an application DOM failure, rather than the
previously assumed native renderer crash.

The shared Button now keeps its label inside a stable element beside the loading
spinner. Automatic translation stays enabled. The regression simulates the DOM
replacement, not Google's translation service or a physical Android device.

The seller subsequently confirmed that choosing “Never translate this site” stops
the failure and that `chrome://crashes` contains no crash report. This supports
the reproduced translation/React DOM failure; disabling translation remains a
diagnostic workaround, not the application fix.

To repeat the real browser/API save matrix with translator-style label DOM
replacement before each save, set `MARKETLIFT_EDIT_SIMULATE_TRANSLATION=1` along
with `MARKETLIFT_RUN_BROWSER_TESTS=1` when running `listings.tests_edit_browser`.

Follow-up validation: the production build, TypeScript and targeted ESLint pass.
All 20 browser regression checks pass, including translated-label consecutive
saves, posting, subscriptions and mobile layouts. All 26 real API save checks
also pass with `MARKETLIFT_EDIT_SIMULATE_TRANSLATION=1`, including reloads and final
database assertions. Physical Chrome with Google's translation still needs a
post-deployment retest; its simulated DOM mutation is what is covered locally.
