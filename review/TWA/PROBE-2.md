# Probe 2 — the four things only your machine can settle

Everything readable from the repository is now settled; the working tree here
matches your base on 30 of 33 checked files. What is left needs network access
or a human eye. Read-only throughout.

Paste the whole block, then paste the output back.

```powershell
cd C:\Users\Dell\Omkar-App-repo
function Sec($t){ Write-Host ""; Write-Host "===== $t =====" -ForegroundColor Cyan }

Sec "A does an unknown path 404, or does Vercel's vite preset fall back to index.html?"
foreach($u in 'https://omkarsamithi.com/','https://omkarsamithi.com/manifest.webmanifest','https://omkarsamithi.com/sw.js','https://omkarsamithi.com/definitely-not-a-real-path-9x7'){
  try {
    $r = Invoke-WebRequest -Uri $u -Method Head -UseBasicParsing -TimeoutSec 25 -MaximumRedirection 0
    "{0,-58} {1}  {2}" -f $u,$r.StatusCode,$r.Headers['Content-Type']
  } catch {
    $resp = $_.Exception.Response
    if($resp){ "{0,-58} {1}  -> {2}" -f $u,$resp.StatusCode.value__,$resp.Headers['Location'] }
    else { "{0,-58} UNREACHABLE  {1}" -f $u,$_.Exception.Message }
  }
}

Sec "B CANONICAL HOST — the decision that fixes the Bubblewrap host"
foreach($u in 'https://omkarsamithi.com/','https://www.omkarsamithi.com/'){
  try {
    $r = Invoke-WebRequest -Uri $u -Method Head -UseBasicParsing -TimeoutSec 25 -MaximumRedirection 0
    "{0,-40} SERVES DIRECTLY  {1}" -f $u,$r.StatusCode
  } catch {
    $resp = $_.Exception.Response
    if($resp){ "{0,-40} {1} -> {2}" -f $u,$resp.StatusCode.value__,$resp.Headers['Location'] }
    else { "{0,-40} UNREACHABLE" -f $u }
  }
}

Sec "C after you deploy the fix pack — assetlinks must be 200, JSON, and unredirected"
foreach($u in 'https://omkarsamithi.com/.well-known/assetlinks.json','https://www.omkarsamithi.com/.well-known/assetlinks.json','https://omkarsamithi.com/privacy','https://omkarsamithi.com/account-deletion'){
  try {
    $r = Invoke-WebRequest -Uri $u -UseBasicParsing -TimeoutSec 25 -MaximumRedirection 0
    "{0,-58} {1}  {2}  {3} bytes" -f $u,$r.StatusCode,$r.Headers['Content-Type'],$r.RawContentLength
  } catch {
    $resp = $_.Exception.Response
    if($resp){ "{0,-58} {1}  -> {2}" -f $u,$resp.StatusCode.value__,$resp.Headers['Location'] }
    else { "{0,-58} UNREACHABLE  {1}" -f $u,$_.Exception.Message }
  }
}

Sec "D did Vite copy the dot-directory into dist?"
npm run build
foreach($f in 'dist\.well-known\assetlinks.json','dist\privacy\index.html','dist\account-deletion\index.html','dist\manifest.webmanifest'){
  $p = Join-Path (Get-Location).Path $f
  if(Test-Path -LiteralPath $p){ "{0,-46} PRESENT  {1} bytes" -f $f,(Get-Item -LiteralPath $p).Length }
  else { "{0,-46} *** MISSING FROM DIST ***" -f $f }
}
```

---

## Reading the results

**Section B is now settled — run it only to confirm.** PWABuilder reached
`https://omkarsamithi.com` directly and reported every URL on the apex with no
`www`, so the apex is canonical and the TWA is generated against
`https://omkarsamithi.com`. The `round46-pwa.test.js:36-37` comment describing an
external apex→www hop is stale. Section B is kept because it costs two lines and
a redirect PWABuilder followed silently would show up here as a `301`/`308`:

- If **www serves directly** and apex redirects to it → generate the TWA against
  `https://www.omkarsamithi.com`, and confirm section C's www row is 200.
- If **apex serves directly** → generate against `https://omkarsamithi.com`, and
  the `round46` comment is describing an external setup that has since changed.
  Say so and I will note that the test's rationale is stale, though its
  assertion — never add a second opposing hop — remains correct either way.
- If **both serve directly** with no redirect, both origins work and both carry
  the same `assetlinks.json` from the same deployment. Pick one and stay on it;
  the other will still verify.
- If **both redirect to each other**, stop — that is the
  `ERR_TOO_MANY_REDIRECTS` circle round 48 died of, and no TWA will verify until
  it is broken at the registrar or in the Vercel domain settings.

**Section A** tells us what `/nonexistent` returns. A `404` means there is no SPA
fallback and every pathname other than the ones that exist as files is a dead
end; a `200` with `text/html` means Vercel's `vite` preset adds one. This does
not affect `/privacy` or `/account-deletion`, which are filesystem hits and win
over any fallback — it only tells us whether a mistyped URL lands on the app or
on an error page.

**Section C** must be run after the fix pack is deployed. `assetlinks.json` has
to come back `200`, `application/json`, and with **no** `-> Location`. A 301 or
308 there is the single most common cause of a TWA that installs but shows the
URL bar forever.

**Section D** checks that Vite's `public/` copy carried the dot-directory into
`dist/`. It should, but a missing `.well-known` in `dist` produces a deployment
that looks correct locally and 404s in production, so it is worth the ten
seconds.

## The one check that needs your eyes

`public/icon-maskable-512.png` is confirmed to be a real 512×512 PNG. What
cannot be measured from bytes is whether the artwork sits inside the **inner
80%** — adaptive launchers crop to a circle, squircle or rounded square chosen by
the OEM, and a logo drawn edge-to-edge loses its corners.

Open it and check that the mark occupies roughly the centre two-thirds, with
clear background around it:

```powershell
Start-Process (Join-Path (Get-Location).Path 'public\icon-maskable-512.png')
```

Or paste it into `https://maskable.app/editor`, which renders every OEM shape at
once. If the logo touches the edges, it needs re-exporting on a 512×512 canvas
with the subject scaled to about 340×340 — and `tests/manifest-icons.test.js`
will then catch the size change, because it reads the real IHDR bytes rather than
trusting the manifest.
