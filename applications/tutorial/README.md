# Getting started

`/tutorial` is the public, readable-without-JavaScript getting-started guide. Its walkthrough link opens `/studio?tutorial=writing`; Studio preserves that URL through sign-in.

The optional writing tutorial follows real Studio and editor controls. New users with an empty bookshelf get an invitation, never an automatic popup. Studio and the editor retain replay/resume controls. A book is created only through the existing Written book action; the tutorial does not publish anything.

Progress lives in `core/tutorial/progress.js`, scoped to the account on this device. Shared nonmodal rendering lives in `site-appearance/components/tutorial.js`; each application owns its screen-specific steps. The editor checks its existing save result before advancing to success.

Publishing has its own progress track. Start from `/studio?tutorial=publishing`, the Publishing tutorial button on the form, or Learn to publish after saving an online book in the writing tutorial. It covers the real form, chapter length, warnings, access, appearance, preview, draft saves, and Post work / Update. The tour only opens sections and explains controls; it never saves or posts. Its written steps are at `/tutorial#publishing`.

Validation:

```sh
node --test core/tests/tutorial/progress.test.js
# Requires jsdom installed outside the application:
JSDOM_MODULE=/path/to/jsdom/lib/api.js node --experimental-vm-modules --test applications/tutorial/tests/interactions.test.mjs
```

Interaction checks use isolated DOMs, local storage, and synthetic books and save results. They never sign in or write to production.

The guide uses the same welcome bar, workspace navigation, appearance tokens, and panel classes as existing Alysum pages. Its own CSS only supplies content layout. The public account menu uses core account helpers without requiring sign-in to read the guide.

`Tutorial guide checks` also renders the guide at desktop, phone, and narrow-phone widths, checks a saved appearance, compares the shared chrome against Resources, and saves screenshots. Run it locally with Playwright installed externally:

```sh
PLAYWRIGHT_MODULE_PATH=/path/to/playwright/index.mjs node applications/tutorial/tests/browser.mjs
```
