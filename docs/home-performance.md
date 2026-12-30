# Home mobile performance baseline

Run `npm run build`, start `npm run preview -- --host 127.0.0.1 --port 4173`,
then run `npm run perf:home -- http://127.0.0.1:4173/ 3`. The script opens a
fresh Pixel 7 browser context for each run, disables the browser cache and
service worker, applies 4x CPU throttling and a 150 ms / 1.6 Mbps connection,
waits six seconds after Home loads, and times navigation to Discover. Keep this
profile unchanged when comparing code changes.

Baseline on `main` at `5bfa165` (three cold runs, median):

| Measure | Baseline |
| --- | ---: |
| First contentful paint | 1,652 ms |
| Largest contentful paint | 4,316 ms |
| Cumulative layout shift | 0.263 |
| Long-task blocking, TBT-like proxy | 188 ms |
| Discover navigation readiness | 497 ms |
| Home requests during sample | 29 total, 3 catalog |
| Main JavaScript output | 408.19 kB, 126.32 kB gzip |

After deferring the anime detail panel (same three-run profile):

| Measure | Baseline | Deferred panel |
| --- | ---: | ---: |
| First contentful paint | 1,652 ms | 1,632 ms |
| Largest contentful paint | 4,316 ms | 4,288 ms |
| Cumulative layout shift | 0.263 | 0.254 |
| Long-task blocking, TBT-like proxy | 188 ms | 194 ms |
| Discover navigation readiness | 497 ms | 603 ms |
| Home requests during sample | 29 total, 3 catalog | 30 total, 3 catalog |
| Main JavaScript output | 408.19 kB, 126.32 kB gzip | 397.77 kB, 123.61 kB gzip |

The panel is now a separate 11.17 kB chunk (3.68 kB gzip), downloaded only
when a title is opened. The main chunk shrank by 10.42 kB (2.71 kB gzip).
The small metric differences are within the noise of these three local runs;
this experiment shows a bundle reduction, not a proven loading improvement.

The first navigation sample was an outlier at 10.7 seconds; the other two were
434 and 497 ms. These are local lab values, not real-user Core Web Vitals or
Interaction to Next Paint (INP). The navigation timing includes automation
overhead. Catalog data and images can vary between runs; compare several
samples and inspect their request counts before attributing a change to code.
The elevated lab LCP and CLS merit investigation, but a bundle-size reduction
alone is not proof that either metric improved.

## Home loading fixes

The P1 audit at `daa59b5` reproduced a mobile layout shift when the five-row
airing placeholder became a horizontal strip. A trace attributed a 302 px
upward movement of the Home feed to that transition. The placeholder now shares
the real airing list's responsive geometry, and partial, empty, and error states
reserve the same rail footprint on mobile and tablet. Unused compact news and
ranking skeleton variants were removed; search and favorite skeletons remain.

The first two Current season posters now use eager loading and high fetch
priority through the existing image component. Other posters remain lazy. These
two posters can sit below recommendations for signed-in users, so the policy is
bounded rather than a guarantee that they are always above the fold.

Same three-run cold mobile profile, before and after the two loading fixes:

| Measure | P1 audit | Loading fixes |
| --- | ---: | ---: |
| First contentful paint | 2,144 ms | 1,588 ms |
| Largest contentful paint | 4,124 ms | 3,884 ms |
| Cumulative layout shift | 0.241 | 0.010 |
| Long-task blocking, TBT-like proxy | 329 ms | 74 ms |
| Discover navigation readiness | 922 ms | 416 ms |
| Home catalog requests | 3 | 3 |

The deterministic delayed-response browser checks also confirm stable shelf
position through a partial or empty airing response on mobile and tablet.
All three new lab samples reported CLS 0.010. LCP still needs improvement;
the smaller LCP change and other timing differences are not proof of an isolated
image-priority benefit because catalog, image, CPU, and network timing vary.
These results do not establish real-user INP or production Core Web Vitals.

## Decade-shelf request check

The desktop and Pixel 7 browser checks now count the four shelves' catalog
requests. They observed zero decade requests on initial Home load, eight unique
requests after scrolling through all four shelves (two pages per decade), no
additional requests from Shuffle, and no repeat requests after reloading and
scrolling again in the same browser. The responses are stored in local cache
for six hours. The full-scroll cold cost is real, but it does not delay the
initial Home view or repeat during a typical return visit, so the current
600 px prefetch trigger and cache policy remain unchanged. Revisit this if
field network traces show users hitting rate limits or waiting on a shelf.

For field data, check the deployed Home URL in Chrome DevTools or PageSpeed
Insights and compare the 75th percentile before prioritizing further work.
See [Google's Web Vitals measurement guide](https://web.dev/articles/vitals-measurement-getting-started).

## Service worker install footprint

Build and serve a production preview, then run
`npm run perf:pwa -- http://127.0.0.1:4173/`. This opens a fresh Pixel 7
browser context, waits for the service worker to take control, and measures the
decoded responses in Cache Storage.

Compared with the build after request prioritization (`b00b1c1`):

| Precache measure | Before | Core screens only |
| --- | ---: | ---: |
| Cached entries | 47 | 31 |
| JavaScript files | 37 | 21 |
| JavaScript, decoded | 548.0 KiB | 487.8 KiB |
| Total cache, decoded | 716.8 KiB | 656.6 KiB |

The installed cache shrank by 60.2 KiB (8.4%). Home, Discover, Library,
Profile, Watch Calendar, Notifications, the account screen, and the anime
drawer precache their code and shared dependencies. Secondary screen code
is cached as it is loaded online. A production-preview browser check
opened Library and its detail drawer offline, then revisited an already
loaded News tab offline.
