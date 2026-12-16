/**
 * Rain range bars: rounded, inside the plot, with an expected-amount marker, and a
 * shrinking range animates without NaN.
 *
 *   node test/rain-range.mjs
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
const ROOT = resolve(import.meta.dirname, "..");
const MIME = { ".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".map":"application/json",".css":"text/css",".svg":"image/svg+xml" };
const server = await new Promise((ok)=>{const sv=createServer(async(req,res)=>{try{const p=join(ROOT,decodeURIComponent(req.url.split("?")[0]));const b=await readFile(p);res.writeHead(200,{"content-type":MIME[extname(p)]??"application/octet-stream"});res.end(b);}catch{res.writeHead(404).end();}});sv.listen(0,"127.0.0.1",()=>ok(sv));});
const browser = await chromium.launch();
const page = await browser.newPage({ viewport:{width:900,height:700} });
const errors=[]; page.on("pageerror",(e)=>errors.push(String(e)));
await page.goto(`http://127.0.0.1:${server.address().port}/dev.html`,{waitUntil:"load"});
await page.waitForFunction(()=>document.querySelector("meteogram-card")?.shadowRoot?.querySelectorAll("#chart svg *").length>50,null,{timeout:30000});
await page.evaluate(()=>{const a=document.getElementById("auto");a.checked=false;a.dispatchEvent(new Event("change"));});
await page.click("#reset"); await page.waitForTimeout(1200);
const info = await page.evaluate(()=>{
  const r=document.querySelector("meteogram-card").shadowRoot;
  const rects=[...r.querySelectorAll("rect.rain-bar, rect.rain-max-bar")];
  const bad=rects.filter(e=>["x","y","width","height"].some(a=>!Number.isFinite(+e.getAttribute(a))||+e.getAttribute(a)<0&&a!=="x"&&a!=="y")).length;
  const ranged=r.querySelectorAll("rect.rain-max-bar").length;
  return { bars:rects.length, ranged, bad, rounded:rects.every(e=>+e.getAttribute("rx")>0),
           minH:Math.min(...rects.map(e=>+e.getAttribute("height"))),
           markers:r.querySelectorAll("line.rain-expected").length };
});
const ck=(ok,m)=>{console.log(`  ${ok?"ok  ":"FAIL"}  ${m}`); if(!ok) process.exitCode=1;};
ck(info.bars>0,`rain bars drawn (${info.bars}, ${info.ranged} with range)`);
ck(info.bad===0,"no NaN or negative geometry");
ck(info.rounded,"every bar is rounded");
ck(info.minH>=2,`trace floor ≥ 2px (min ${info.minH})`);
ck(info.markers===info.ranged,`one expected marker per range bar (${info.markers})`);
for(let i=0;i<6;i++){await page.click("#step");await page.waitForTimeout(250);}
await page.waitForTimeout(1200);
const nan = await page.evaluate(()=>[...document.querySelector("meteogram-card").shadowRoot.querySelectorAll("rect.rain-bar, rect.rain-max-bar, line.rain-expected")].filter(e=>/NaN/.test(e.outerHTML)).length);
ck(nan===0,"no NaN after enter/exit steps");
ck(errors.length===0,"no page errors");
await browser.close(); server.close();
