import { villageShop } from "./day27-shop.mjs";
import { build } from "esbuild";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { walkthroughData } from "./code-walkthroughs.mjs";
const root = resolve(import.meta.dirname, "..");
const web = "examples/day-27-live/web";
const read = (file) => readFile(resolve(root, file), "utf8");
const bundle = await build({
  absWorkingDir: root,
  entryPoints: [web + "/app.js"],
  write: false,
  bundle: true,
  plugins: [
    {
      name: "local-room",
      setup(b) {
        b.onResolve({ filter: /^\.\/motion\.js$/ }, () => ({
          path: resolve(root, web, "../lib/motion.js"),
        }));
        b.onLoad({ filter: /transport\.js$/ }, () => ({
          resolveDir: resolve(root, web),
          contents: `
 import {initial,update} from '../lib/room.js'
 const key='advent-day27-preview-v3'
 const channel=new BroadcastChannel(key)
 export function listen(refresh){channel.onmessage=refresh}
 export function request(q){
 return navigator.locks.request(key,()=>{
 const now=Date.now()
 const state=JSON.parse(localStorage.getItem(key))||{room:initial(now),peers:{}}
 let result
 try{result=update(state.room,q,now)}catch(e){throw Object.assign(e,{validation:true})}
 state.peers[q.viewer]=now
 for(const k in state.peers)if(now-state.peers[k]>12000)delete state.peers[k]
 result.viewers=Object.keys(state.peers).length
 localStorage.setItem(key,JSON.stringify(state))
 if(q.text)channel.postMessage(true)
 return result
 })
 }`,
        }));
      },
    },
  ],
});
const data = JSON.stringify(await walkthroughData(27));
const code = (await read("hub/walkthrough/code.js")).replace(
  / let data;try.*$/m,
  () => " const data=" + data + ";",
);
const css = (
  await Promise.all(
    [
      "shared/daily-frame.css",
      "hub/walkthrough/code.css",
      web + "/style.css",
    ].map(read),
  )
)
  .join("\n")
  .replace(/@import[^\n]+/g, "");
const html = villageShop(
  await read(web + "/index.html"),
  await read("examples/day-15-christmas-market/web/index.html"),
)
  .replace(
    /<link rel="stylesheet"[\s\S]*?<\/head>/,
    () => "<style>" + css + "</style></head>",
  )
  .replace('href="/"', 'href="https://2026.devmaxx-advent.harperfabric.com/"')
  .replace(
    "</body>",
    () =>
      "<script>" +
      (bundle.outputFiles[0].text + ";\n" + code).replace(
        /<\/script/gi,
        "<\\/script",
      ) +
      "</script></body>",
  );
await mkdir(resolve(root, "output/day27"), { recursive: true });
await writeFile(resolve(root, "output/day27/North-Pole-Live.html"), html);
