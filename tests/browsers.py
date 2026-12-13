"""Smoke-test served files and real interactions on desktop and iPhone-sized WebKit."""

import argparse
import contextlib
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietServer(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextlib.contextmanager
def serve(url, directory):
    if url:
        yield url.rstrip("/") + "/"
        return
    handler = partial(QuietServer, directory=directory)
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as http:
        thread = Thread(target=http.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{http.server_port}/"
        finally:
            http.shutdown()
            thread.join()


def check(browser, base, width, height, shots):
    mobile = width < 700
    context = browser.new_context(
        viewport={"width": width, "height": height}, is_mobile=mobile, has_touch=mobile
    )
    if not mobile:
        context.grant_permissions(["clipboard-read", "clipboard-write"])
    page = context.new_page()
    page.set_default_timeout(5000)
    q = page.locator
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on(
        "console", lambda msg: errors.append(msg.text) if msg.type == "error" else None
    )
    page.on(
        "response",
        lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None,
    )

    def goto(key):
        page.goto(base + "#" + key)
        id = key.split("?")[0].split("/")[0]
        expect(q(".left-rail [aria-current]")).to_have_attribute("data-topic", id)
        expect(q("article")).to_be_visible()
        page.evaluate("document.fonts.ready")
        assert page.evaluate(
            "document.documentElement.scrollWidth<=window.innerWidth"
        ), (key, width)
        assert page.evaluate(
            "document.fonts.check('16px Sofia')&&document.fonts.check('16px Plex')"
        )
        assert not errors, errors

    def restored(selector):
        before = q(selector).inner_text()
        link = page.url
        page.reload()
        expect(q(selector)).to_be_visible()
        assert before == q(selector).inner_text(), link
        assert page.url == link
        return link

    def click(sel):
        node = q(sel)
        node.tap() if mobile else node.click()

    # Keep the function list in flight during the first tap. A slow download
    # must not discard the query or steal focus when the article appears.
    pending = []
    page.route("**/data/functions.json", pending.append, times=1)
    with page.expect_request("**/data/functions.json"):
        page.goto(base, wait_until="domcontentloaded")
    expect(q("#menu")).to_be_disabled()
    click(".search-button")
    expect(q("#query")).to_be_focused()
    q("#query").fill("0x06003508")
    expect(q("#results")).to_contain_text("Loading")
    pending[0].continue_()
    expect(q("#results a").first).to_contain_text("f_3c88")
    expect(q("#query")).to_be_focused()
    expect(q("#query")).to_have_value("0x06003508")
    expect(q("#menu")).to_be_enabled()
    click("#dismiss")
    expect(q("#finder")).not_to_be_visible()
    page.unroute("**/data/functions.json")

    goto("speed")
    topics = q(".left-rail [data-topic]").evaluate_all(
        "(nodes)=>nodes.map(a=>a.dataset.topic)"
    )
    assert len(topics) >= 19
    citations = set()
    for topic in topics:
        goto(topic)
        assert len(q("article").inner_text()) >= 500, topic
        for href in q(".citations a").evaluate_all("(links)=>links.map(a=>a.href)"):
            assert "/tgm2p-decomp/blob/" in href and "#L" in href
            citations.add(href)
        if shots:
            page.screenshot(path=str(shots / f"{topic}-{width}.png"))
    print(
        browser.browser_type.name,
        browser.version,
        width,
        "px:",
        len(topics),
        "articles,",
        len(citations),
        "distinct C links",
        flush=True,
    )

    goto("speed")
    expect(q("#g-value")).to_have_text("20G")
    q("#level").fill("199")
    expect(q("#g-value")).to_have_text("144/256 G")
    click(".stepper [data-action=plus]")
    expect(q("#g-value")).to_have_text("4/256 G")
    click(".mode-tabs [value=death]")
    expect(q(".stats dd").first).to_have_text("26")
    click(".stepper [data-action=plus]")
    expect(q(".stats dd").first).to_have_text("22")
    click("#show-table")
    expect(q("#speed-table .current")).to_contain_text("201")
    click('#speed-table button[value="401"]')
    expect(q("#level")).to_have_value("401")
    link = restored("#detail")
    assert "view=table" in link
    expect(q("#speed-table")).to_be_visible()
    click("#show-table")
    click(".mode-tabs [value=normal]")
    expect(q("#level")).to_have_value("299")
    click(".mode-tabs [value=master]")
    plot = q("#curve").bounding_box()
    x = plot["x"] + plot["width"] * 0.72
    y = plot["y"] + plot["height"] / 2
    if mobile:
        page.touchscreen.tap(x, y)
    else:
        page.mouse.move(x - 120, y)
        page.mouse.down()
        page.mouse.move(x, y, steps=25)
        page.mouse.up()
    page.wait_for_function(
        "()=>location.hash.includes('level='+document.querySelector('#level').value)"
    )
    assert 620 < int(q("#level").input_value()) < 770, page.url
    if not mobile:
        click("#copy")
        expect(q("#notice")).to_have_text("Link copied")
        assert page.evaluate("navigator.clipboard.readText()") == page.url

    if mobile:
        click("#menu")
        click("#drawer [data-topic=rotation]")
        expect(q("#drawer")).not_to_be_visible()
    else:
        click(".left-rail [data-topic=rotation]")
    expect(q(".kick-result")).to_contain_text("middle column")
    click('.rotation [value="1"]')
    expect(q(".kick-result")).to_contain_text("Kick left")
    assert "example=1" in restored(".kick-result")
    assert q(".diagrams .hit").count() == 1
    assert q(".diagrams .overlap").count() == 1

    goto("score")
    expect(q(".outcome strong")).to_have_text("+3,280")
    click("[name=bravo]")
    expect(q(".outcome strong")).to_have_text("+820")
    q("[name=mode]").select_option("death")
    q("[name=level]").fill("401")
    expect(q("[name=lock]")).to_have_value("15")
    restored(".output")
    click("button[type=reset]")
    expect(q(".outcome strong")).to_have_text("+3,280")

    goto("grades?internal=12&lines=4&combo=9")
    expect(q(".outcome strong")).to_have_text("+0 pts")
    q("[name=combo]").fill("1")
    q("[name=lines]").select_option("3")
    expect(q(".outcome strong")).to_have_text("+60 pts")
    expect(q(".output")).to_contain_text("Promotion")

    goto("randomizer")
    expect(q(".preview")).to_contain_text("267834847")
    assert (
        len(
            set(
                q(".slots select").evaluate_all(
                    "els=>els.map(e=>e.getBoundingClientRect().top)"
                )
            )
        )
        == 1
    )
    q("[name=demo]").select_option("1")
    expect(q(".preview")).to_contain_text("836760821")
    click("#advance")
    expect(q("[name=seed]")).to_have_value("836760821")
    restored(".preview")

    goto("roll")
    expect(q("#roll-result")).to_contain_text("M-Roll qualified")
    q("[name=t5]").fill("100")
    expect(q("#roll-result")).to_contain_text("Missed M-Roll")
    click(".roll-tools [value=ticks]")
    expect(q("[name=t5]")).to_have_value("6000")
    click(".roll-tools [value=seconds]")
    expect(q("[name=t5]")).to_have_value("1:40.00")
    q("[name=t5]").fill("52.01")
    expect(q("#roll-result")).to_contain_text("1 tick over")
    q("[name=t5]").fill("52.02")
    expect(q("#roll-result .error")).to_be_visible()
    q("[name=t5]").fill("0:52.00")
    click(".roll-tools [value=ticks]")
    expect(q("[name=t5]")).to_have_value("3120")
    q("[name=f2]").fill("1")
    expect(q("#roll-result")).to_contain_text("200–299")
    restored("#roll-result")
    click("button[type=reset]")
    expect(q("#roll-result")).to_contain_text("M-Roll qualified")
    click("[name=s9]")
    expect(q("#roll-result")).to_contain_text("S9 is required")

    goto("secret")
    expect(q(".outcome strong")).to_have_text("20 / 20")
    click("[name=capped]")
    expect(q(".outcome strong")).to_have_text("18 / 20")
    goto("clock")
    expect(q(".output")).to_contain_text("3:25.00")
    click("[data-action=plus]")
    expect(q(".output")).to_contain_text("Time limit missed")
    goto("medals")
    expect(q(".outcome strong")).to_have_text("Silver")
    q("[name=time]").fill("2999")
    expect(q(".outcome strong")).to_have_text("Gold")
    goto("garbage")
    q("[name=level]").fill("900")
    expect(q(".outcome strong")).to_have_text("Row due")

    goto("items")
    expect(q("#effect strong")).to_have_text("Nega Field")
    expect(q(".items tbody a")).to_have_count(19)
    click('.items input[value="0"]')
    expect(q("#effect strong")).to_have_text("Color Block")
    restored("#effect")
    click("#refill")
    expect(q("#effect strong")).to_have_text("Nega Field")

    goto("functions")
    click(".pages:first-child [data-dir='1']")
    expect(q(".pages").first).to_contain_text("41–80")
    q("[name=filter]").fill("0600350a")
    expect(q(".symbol")).to_have_count(1)
    expect(q(".symbol")).to_contain_text("f_3c88")
    expect(q(".symbol")).to_contain_text("+0x02")
    assert q(".symbol .sym-name a").get_attribute("href").endswith("/src/f_2f68.c#L500")
    restored(".symbol")
    q("[name=filter]").fill("0x1dc76")
    expect(q(".no-results")).to_be_visible()

    if mobile:
        click(".search-button")
    else:
        q("[name=filter]").blur()
        page.keyboard.press("/")
    expect(q("#query")).to_be_focused()
    q("#query").fill("500")
    expect(q("#results a").first).to_contain_text("Master · Level 500")
    q("#query").fill("Death 301")
    expect(q("#results a").first).to_contain_text("T.A. Death · Level 301")
    if mobile:
        click("#results a:first-of-type")
    else:
        page.keyboard.press("Enter")
    expect(q("#level")).to_have_value("301")
    expect(q(".mode-tabs [value=death]")).to_have_attribute("aria-pressed", "true")
    click(".search-button")
    q("#query").fill("06003508")
    expect(q("#results a").first).to_contain_text("f_3c88")
    q("#query").fill("<a href='bad'>nosuchmechanic</a>")
    expect(q("#results .no-results")).to_be_visible()
    assert q("a[href=bad]").count() == 0
    q("#query").fill("IRS")
    expect(q("#results a").first).to_have_attribute("href", "#rotation/irs")
    if mobile:
        click("#results a:first-of-type")
    else:
        page.keyboard.press("ArrowDown")
        page.keyboard.press("Enter")
    expect(q("#finder")).not_to_be_visible()
    expect(q("#sec-irs")).to_be_in_viewport()
    assert page.url.endswith("#rotation/irs")
    page.reload()
    expect(q("#sec-irs")).to_be_in_viewport()
    assert q("#sec-irs").bounding_box()["y"] >= 55
    assert not errors, errors
    print("Controls, deep links, search, source routing and layout passed.", flush=True)
    context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url")
    parser.add_argument("--directory", type=Path, default=ROOT)
    parser.add_argument("--shots", type=Path)
    args = parser.parse_args()
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    with serve(args.url, args.directory) as base, sync_playwright() as p:
        for engine, w, h in [(p.chromium, 1440, 960), (p.webkit, 390, 844)]:
            browser = engine.launch()
            check(browser, base, w, h, args.shots)
            browser.close()


if __name__ == "__main__":
    main()
