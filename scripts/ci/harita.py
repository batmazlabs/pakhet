"""Gerçek internetle harita ve rota görüntüleri (derlenmiş dist klasörüyle). Çıktı: test-out/web-*.png + web.txt"""
import asyncio, functools, http.server, os, threading
from playwright.async_api import async_playwright

OUT = os.environ.get("SMOKE_OUT", "test-out")
os.makedirs(OUT, exist_ok=True)
LOG = open(f"{OUT}/web.txt", "w", encoding="utf-8")
def log(*a):
    print(*a, flush=True); print(*a, file=LOG, flush=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
threading.Thread(target=http.server.ThreadingHTTPServer(("127.0.0.1", 4199), functools.partial(Q, directory="dist")).serve_forever, daemon=True).start()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
        c = await b.new_context(viewport={"width": 412, "height": 915}, device_scale_factor=1.5, is_mobile=True, has_touch=True, locale="tr-TR",
                                geolocation={"latitude": 40.7735, "longitude": 29.3955, "accuracy": 8}, permissions=["geolocation", "camera"])
        pg = await c.new_page()
        pg.on("pageerror", lambda e: log("HATA", str(e)[:300]))
        pg.on("console", lambda m: m.type in ("error", "warning") and log(m.type, m.text[:220]))
        await pg.add_init_script("window.PAKHET_DATA_BASE='https://batmazlabs.github.io/pakhet/';")
        await pg.goto("http://127.0.0.1:4199/")
        await pg.fill("#onbNick", "Test"); await pg.check("#kvkkOk"); await pg.click("#onbGo"); await pg.wait_for_timeout(6000)
        log("dükkan", await pg.evaluate("__pakhet.S.places.length"), await pg.evaluate("JSON.stringify(__pakhet.S.meta.counts)"))
        await pg.evaluate("__pakhet.App.setTab('explore')")
        for mode in ("city", "night", "satellite"):
            if mode != "city":
                await pg.click("#fabMapStyle"); await pg.wait_for_timeout(2500)
            for name, lon, lat, z in (("bolge", 29.38, 40.80, 11), ("mahalle", 29.3955, 40.7735, 14.6), ("sokak", 29.3935, 40.7685, 16.8)) if mode == "city" else (("mahalle", 29.3955, 40.7735, 15.2),):
                await pg.evaluate("([a,b,z])=>__pakhet.App.map.jumpTo({center:[a,b],zoom:z})", [lon, lat, z])
                await pg.wait_for_timeout(9000)
                await pg.screenshot(path=f"{OUT}/web-harita-{mode}-{name}.png")
        await pg.click("#fabMapStyle"); await pg.wait_for_timeout(2500)
        for q in ("kaşarlı poğaça", "n95 maske", "sneakers"):
            log(q, await pg.evaluate("""async q=>{const t=performance.now();await __pakhet.App.runSearch(q,{skipAd:true});const ms=Math.round(performance.now()-t);return ms+' ms | '+[...document.querySelectorAll('.res-card .t1')].slice(0,6).map(x=>x.textContent).join(' ; ')}""", q))
        await pg.evaluate("()=>__pakhet.App.runSearch('kaşarlı poğaça',{skipAd:true})"); await pg.wait_for_timeout(7000)
        await pg.screenshot(path=f"{OUT}/web-arama.png")
        await pg.click(".res-card"); await pg.wait_for_timeout(3000); await pg.screenshot(path=f"{OUT}/web-dukkan.png")
        await pg.click("#sheetBody [data-nav]"); await pg.wait_for_timeout(9000); await pg.screenshot(path=f"{OUT}/web-rota.png")
        log("rota çizgisi:", await pg.evaluate("__pakhet.App.map.queryRenderedFeatures({layers:['route-line']}).length"), "dükkan katmanı:", await pg.evaluate("!!__pakhet.App.map.getLayer('places-dots')"))
        log("rota:", (await pg.inner_text("#navui")).replace("\n", " | "))
        await pg.click("#navOverview"); await pg.wait_for_timeout(6000); await pg.screenshot(path=f"{OUT}/web-rota-tum.png")
        await pg.click("#navui [data-m=car]"); await pg.wait_for_timeout(7000); log("araç:", (await pg.inner_text("#navui")).replace("\n", " | "))
        await b.close()
asyncio.run(main())
