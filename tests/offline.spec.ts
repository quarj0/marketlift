import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import vm from "node:vm";

test("offline HTML is used only for document navigation",async()=>{
  const listeners:Record<string,(event:unknown)=>void>={};
  const seen: RequestCache[] = [];
  const offline=new Response("offline page",{headers:{"Content-Type":"text/html"}});
  vm.runInNewContext(readFileSync("public/sw.js","utf8"),{
    self:{addEventListener:(name:string,callback:(event:unknown)=>void)=>{listeners[name]=callback;}},
    fetch:(_request: Request, init: RequestInit) => {
      seen.push(init.cache!);
      return Promise.reject(new Error("offline"));
    },
    caches:{match:async()=>offline,open:async()=>({match:async()=>offline})}, Response,
  });
  let handled:Promise<Response>|undefined;
  for(const mode of ["cors","same-origin"]) {
    listeners.fetch({request:{method:"GET",mode,url:"https://api.example.invalid/graphql/"},respondWith:(value:Promise<Response>)=>{handled=value;}});
    expect(handled).toBeUndefined();
  }
  listeners.fetch({request:{method:"GET",mode:"navigate",url:"https://example.invalid/search"},respondWith:(value:Promise<Response>)=>{handled=value;}});
  expect(await (await handled)?.text()).toBe("offline page");
  expect(seen).toEqual(["no-cache"]);
});

test("PWA installs a fresh offline fallback and skips waiting without fetching the manifest", async () => {
  const listeners: Record<string, (event: unknown) => void> = {};
  const added: Request[] = [];
  let activated = false;
  vm.runInNewContext(readFileSync("public/sw.js", "utf8"), {
    Request: class {
      constructor(public url: string, public options: RequestInit) {}
    },
    self: {
      skipWaiting: async () => { activated = true; },
      addEventListener: (name: string, callback: (event: unknown) => void) => {
        listeners[name] = callback;
      },
    },
    caches: {
      open: async () => ({
        add: async (request: Request) => { added.push(request); },
      }),
    },
  });

  let install: Promise<void> | undefined;
  listeners.install({
    waitUntil: (promise: Promise<void>) => { install = promise; },
  });
  await expect(install).resolves.toBeUndefined();
  expect(added).toMatchObject([{ url: "/offline", options: { cache: "reload" } }]);
  expect(activated).toBe(true);
});

test("manifest has stable standalone identity and icons for home screen", () => {
  const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")) as {
    id: string;
    display: string;
    lang: string;
    icons: Array<{ sizes: string; src: string }>;
  };
  expect(manifest.id).toBe("/");
  expect(manifest.display).toBe("standalone");
  expect(manifest.lang).toBe("pt-BR");
  expect(manifest.icons.some((icon) => icon.sizes === "192x192")).toBeTruthy();
  expect(manifest.icons.some((icon) => icon.sizes === "512x512")).toBeTruthy();
});
