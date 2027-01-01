# PETOOH Playground 🐓

In the [PETOOH Playground](https://petooh.perd.dev/), the rooster draws his portrait on the first visit. The editor keeps one draft in the browser, including the input. Choosing an example replaces both. Undo brings them back together. Opening a shared link also replaces the draft, without running it. Anyone with the full link can read the code and any input you include.

## Run locally

Use the [flock’s Node.js version](../JavaScript/.node-version) and the pnpm version in [package.json](package.json). Run these commands from `playground/`.

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

Set a breakpoint with F9 or Alt + click. Use Ctrl + F10 to run to the cursor. In `KoKo`, each `Ko` has its own stop. The buttons next to **Code** work on a touch screen too.

## Check the build

```sh
pnpm run browsers
pnpm run check
pnpm run preview
```

The checks run all [shared cases](../tests/cases.txt) through the browser. The [JavaScript machine](../JavaScript/petooh.js) runs in a Web Worker. Its output pauses before the next write after 1 MiB. Downloading keeps the bytes on screen. **Clear & resume** continues with that pending write.

The [workflow](../.github/workflows/tests.yml) checks the built files in Chromium, Firefox and WebKit. Pull requests need no deployment credentials.

## Publish the rooster

Create the `petooh-playground` Worker and attach `petooh.perd.dev` in Cloudflare once. Give the [account API token](https://developers.cloudflare.com/workers/authorization/workers/) the Editor role for this Worker only. Store `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in the GitHub environment `playground`, restricted to `master`.

After the flock passes on `master`, the publish job checks the branch before uploading the checked files and again before switching traffic. If a newer commit has landed, the job skips the remaining steps. Otherwise, it sends all traffic to the tagged version. Routes and domains stay unchanged.
