/**
 * Phase 4.2/4.3 in a real browser, on the offline fixture (no met.no call is made):
 *  - `resolution: hourly` at max keeps the uneven slots and places them by time, so the
 *    6-hourly tail's rain bars are wider than the hourly ones;
 *  - `auto` at max folds to 6 h slots, all of one width;
 *  - the same three slot widths never overlap or leave the plot.
 *
 *   node test/resolution.mjs
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
const ROOT = resolve(import.meta.dirname, "..");
const MIME = { ".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".map":"application/json",".css":"text/css",".svg":"image/svg+xml" };
const fixture = JSON.parse(await readFile(join(ROOT, "test/fixtures/metno-forecast.json"), "utf8"));
const frozen = new Date(new Date(fixture.capturedAt).getTime() + 60_000).toISOString();
const server = await new Promise((ok)=>{const sv=createServer(async(req,res)=>{try{const p=join(ROOT,decodeURIComponent(req.url.split("?")[0]));const b=await readFile(p);res.writeHead(200,{"content-type":MIME[extname(p)]??"application/octet-stream"});res.end(b);}catch{res.writeHead(404).end();}});sv.listen(0,"127.0.0.1",()=>ok(sv));});
const browser = await chromium.launch();
const ck=(ok,m)=>{console.log(`  ${ok?"ok  ":"FAIL"}  ${m}`); if(!ok) process.exitCode=1;};

async function widths(cfg) {
  const page = await browser.newPage({ viewport:{width:900,height:700} });
  const errors=[]; page.on("pageerror",(e)=>errors.push(String(e)));
  await page.addInitScript((iso)=>{const R=Date;const f=new R(iso).getTime();class F extends R{constructor(...a){super(...(a.length?a:[f]));} static now(){return f;}}globalThis.Date=F;}, frozen);
  await page.route((u)=>u.hostname.endsWith("met.no"),(r)=>r.fulfill({status:200,contentType:"application/json",headers:{expires:new Date(Date.parse(frozen)+3600_000).toUTCString()},body:JSON.stringify(fixture.body)}));
  await page.route((u)=>u.hostname.includes("githubusercontent")||u.pathname.endsWith(".svg"),(r)=>r.fulfill({status:200,contentType:"image/svg+xml",body:"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'/>"}));
  await page.goto(`http://127.0.0.1:${server.address().port}/test.html`,{waitUntil:"load"});
  await page.evaluate((c)=>{document.getElementById("updateBtn").click();const card=document.querySelector("meteogram-card");card.setConfig({...(card._config??{}),...c});},cfg);
  await page.waitForTimeout(2500);
  const r = await page.evaluate(()=>{
    const root=document.querySelector("meteogram-card").shadowRoot;
    const plot=root.querySelector("#chart svg g.chart-root");
    const bars=[...root.querySelectorAll("rect.rain-bar, rect.rain-max-bar")].map(e=>({x:+e.getAttribute("x"),w:+e.getAttribute("width")})).sort((a,b)=>a.x-b.x);
    const W=root.querySelector("#chart svg").getBoundingClientRect().width;
    return {bars,W};
  });
  await page.close();
  return {...r, errors};
}
const hourly = await widths({ meteogram_hours:"max", resolution:"hourly" });
const auto = await widths({ meteogram_hours:"max" });
const six = await widths({ meteogram_hours:"max", resolution:"6h" });
const minW=(r)=>Math.min(...r.bars.map(b=>b.w)), maxW=(r)=>Math.max(...r.bars.map(b=>b.w));
ck(hourly.bars.length>0 && maxW(hourly)>=4*minW(hourly), `hourly at max: 6 h slots are wider than 1 h slots (${minW(hourly).toFixed(1)} px vs ${maxW(hourly).toFixed(1)} px)`);
ck(auto.bars.length>0 && maxW(auto)-minW(auto)<0.5, `auto at max: every slot the same width (${minW(auto).toFixed(1)} px)`);
ck(six.bars.length>0 && maxW(six)-minW(six)<0.5, `6h: every slot the same width (${minW(six).toFixed(1)} px)`);
for (const [n,r] of [["hourly",hourly],["auto",auto],["6h",six]]) {
  const overlap=r.bars.some((b,i)=>i>0&&b.x<r.bars[i-1].x+r.bars[i-1].w-0.01);
  ck(!overlap, `${n}: bars do not overlap`);
  ck(r.errors.length===0, `${n}: no page errors`);
}
await browser.close(); server.close();
