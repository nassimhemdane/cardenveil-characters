"""Exercise the bestiary catalogue, its encounter basket and a detail page in a real Chromium browser."""

import functools
import shutil
import subprocess
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
AUDIT = b"""<pre id="result">RUNNING</pre><iframe style="width:390px;height:800px" src="/bestiaire/"></iframe>
<script>
const frame=document.querySelector('iframe');
const wait=(d,sel,n=100)=>new Promise(async(res,rej)=>{for(let i=0;i<n&&!d.querySelector(sel);i++)await new Promise(r=>setTimeout(r,50));d.querySelector(sel)?res():rej(Error('Missing '+sel));});
let step=0;
frame.onload=async function(){try{
const w=this.contentWindow,d=w.document;
if(step===0){
  step=1;
  await wait(d,'.bestiaire-item');
  const total=d.querySelectorAll('.bestiaire-item').length;if(total<48)throw Error('Expected at least 48 cards, got '+total);
  if(d.documentElement.scrollWidth>w.innerWidth+1)throw Error('Mobile overflow');
  if(!d.querySelector('.bestiaire-item .card-stats [data-stat="force"]'))throw Error('Stat profile missing');
  const search=d.querySelector('#search');search.value='gobel';search.dispatchEvent(new w.Event('input'));
  const names=[...d.querySelectorAll('.bestiaire-item h3')].map(h=>h.textContent);
  if(!names.includes('Gobelin')||names.length<1||names.length>4)throw Error('Search failed: '+names.join(','));
  if(!w.location.search.includes('q=gobel'))throw Error('URL persistence failed');
  d.querySelector('[data-add="gobelin"]').click();d.querySelector('[data-add="gobelin"]').click();
  const link=d.querySelector('.encounter-bar .button.primary');
  if(!link||!link.href.includes('pnj=gobelin%3A2'))throw Error('Encounter link wrong: '+(link&&link.href));
  if(d.querySelector('.encounter-bar').classList.contains('is-empty'))throw Error('Bar hidden');
  search.value='';search.dispatchEvent(new w.Event('input'));
  d.querySelector('[data-rank="5"]').click();
  const bosses=[...d.querySelectorAll('.bestiaire-item h3')].map(h=>h.textContent);
  if(!bosses.includes('Dragon bleu adulte')||bosses.includes('Gobelin'))throw Error('Rank filter failed: '+bosses.join(','));
  d.querySelector('[data-add="dragon-bleu-adulte"]').click();
  d.querySelector('#reset-search').click();
  if(d.querySelectorAll('.bestiaire-item').length!==total)throw Error('Reset failed');
  w.location.href='/bestiaire/gobelin/';
  return;
}
if(step===1){
  await wait(d,'.encounter-bar');
  if(!d.querySelector('h1')||d.querySelector('h1').textContent!=='Gobelin')throw Error('Detail title missing');
  if(d.documentElement.scrollWidth>w.innerWidth+1)throw Error('Detail overflow');
  if(!d.querySelector('.code-badge.code-n'))throw Error('N badge missing');
  if(!d.querySelector('.detail-stats [data-stat="agilite"]'))throw Error('Detail stats missing');
  const href=d.querySelector('.encounter-bar .button.primary').href;
  if(!href.includes('gobelin%3A2')||!href.includes('dragon-bleu-adulte'))throw Error('Basket not persisted: '+href);
  d.querySelector('.encounter-bar [data-clear]').click();
  if(!d.querySelector('.encounter-bar').classList.contains('is-empty'))throw Error('Clear failed');
  document.querySelector('#result').textContent='PASS';
}
}catch(e){document.querySelector('#result').textContent='FAIL '+e.message;}};
</script>"""


def test_bestiaire_browser(tmp_path):
    """Cards, filters, basket persistence and the detail page work offline in a narrow viewport."""
    browser = next(
        (str(p) for p in [Path("C:/Program Files/Google/Chrome/Application/chrome.exe"),
                          Path("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe")] if p.is_file()),
        shutil.which("chromium"),
    )
    if not browser or not (ROOT / "web/public/bestiaire/index.html").is_file():
        pytest.skip("Build the site and install Chromium for the browser check")

    class Handler(SimpleHTTPRequestHandler):
        """Serve the in-memory harness next to the generated site."""

        def do_GET(self):
            """Return the harness for /audit and static files otherwise."""
            if self.path != "/audit":
                return super().do_GET()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(AUDIT)

        def log_message(self, *args):
            """Keep test output focused on assertions."""

    server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=str(ROOT / "web/public")))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        result = subprocess.run(
            [browser, "--headless", "--disable-gpu", "--no-first-run", f"--user-data-dir={tmp_path / 'browser'}",
             "--virtual-time-budget=20000", "--dump-dom", f"http://127.0.0.1:{server.server_port}/audit"],
            capture_output=True, encoding="utf-8", errors="replace", timeout=90,
        )
        assert '<pre id="result">PASS</pre>' in result.stdout, result.stdout[-3000:]
    finally:
        server.shutdown()
        server.server_close()
