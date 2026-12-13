# [TGM2+ Reference](https://masonc15.github.io/tgm2p-reference/)

Why does [adding a block let a J rotate](https://masonc15.github.io/tgm2p-reference/#rotation?example=1)? Which section cost you [the M-Roll](https://masonc15.github.io/tgm2p-reference/#roll)? What does [the Free Play code](https://masonc15.github.io/tgm2p-reference/#debug) unlock?

This is a searchable guide to *Tetris: The Absolute The Grand Master 2 PLUS* (TAP). Each explanation links to the relevant lines in the [matching C decompilation](https://github.com/masonc15/tgm2p-decomp). **Copy link** saves your calculator inputs in the URL so someone else can see the same example.

Tap search or press `/`. Try `IRS`, `Death 301`, `f_3c88` or `0x06003508`. The [function index](https://masonc15.github.io/tgm2p-reference/#functions) covers all 731 routines and understands ROM offsets and relocated SH-2 addresses.

## Run locally

From this directory, run `python3 -m http.server 8000 --bind 127.0.0.1` and open [localhost:8000](http://localhost:8000/). The browser does all the work. You can use the guide without a ROM, a compiler or a package install.

Edit [topics.mjs](site/topics.mjs) to change an explanation or its citations. The calculations live in [rules.mjs](site/rules.mjs), [cases.mjs](site/cases.mjs) and [items.mjs](site/items.mjs). The two JSON files in `data/` hold the measured values and source locations. To regenerate both, use `python3 tools/audit.py ../tgm2p-decomp --write` after verifying the build below.

## Verification

Run the unit tests with Node.js 22 or later. The browser checks use Playwright with desktop Chromium and iPhone-sized WebKit.

```sh
node --test tests/*.test.mjs
uv run --with playwright python -m playwright install chromium webkit
uv run --with playwright python tests/browsers.py
```

To check the arcade results, [build the decomp at `da1aede8`](https://github.com/masonc15/tgm2p-decomp/tree/da1aede80fc3fc182b36657d968d11df8382e756#building) with your own program ROMs. After `make split check report`, run these commands here with Python 3.10+ and Node.js.

```sh
python3 tools/audit.py ../tgm2p-decomp
node tools/citations.mjs ../tgm2p-decomp
python3 tools/probe.py ../tgm2p-decomp
```

The audit checks the rebuilt ROMs, linked image, matching report and both data files. The citation check resolves every source range at the pinned revision. The probe compares 9,000 JavaScript results with individual routines running in the decomp's SH-2 interpreter. Some tests construct unusual game states and skip sound or drawing calls. [What the checks cover](https://masonc15.github.io/tgm2p-reference/#about/checks).

For the title-screen code, run `python3 tools/title_test.py /path/to/roms` with MAME 0.289 and your own `tgm2p` set. It uses temporary settings and sends button inputs through the service menu and title screen.

GitHub Pages serves the root of `main`. [Changelog](CHANGELOG.md) · [Sofia Sans license](site/fonts/sofia-sans-LICENSE.txt) · [IBM Plex Mono license](site/fonts/ibm-plex-mono-LICENSE.txt)
