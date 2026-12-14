# Getting started

`/tutorial` is the public, readable-without-JavaScript getting-started guide. Its walkthrough link opens `/studio?tutorial=writing`; Studio preserves that URL through sign-in.

The optional writing tutorial follows real Studio and editor controls. New users with an empty bookshelf get an invitation, never an automatic popup. Studio and the editor retain replay/resume controls. A book is created only through the existing Written book action; the tutorial does not publish anything.

Progress lives in `core/tutorial/progress.js`, scoped to the account on this device. Shared nonmodal rendering lives in `site-appearance/components/tutorial.js`; each application owns its screen-specific steps. The editor checks its existing save result before advancing to success.

Validation:

```sh
node --test core/tests/tutorial/progress.test.js
# Requires jsdom installed outside the application:
JSDOM_MODULE=/path/to/jsdom/lib/api.js node --experimental-vm-modules --test applications/tutorial/tests/interactions.test.mjs
```

Interaction checks use isolated DOMs, local storage, and synthetic books and save results. They never sign in or write to production.
