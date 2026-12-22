/* Only byte-for-byte public, build-listed material can enter Cache Storage. */
(() => {
  const root = new URL('.', typeof document === 'undefined' ? self.location.href : new URL('post-v3/', document.baseURI));
  const cacheName = 'star-letter:' + root.pathname;
  let cachePromise;
  function store() {
    return cachePromise ??= (async () => {
      try { return await caches.open(cacheName) } catch { return null }
    })();
  }
  async function once(name, expected, signal, report, retry) {
    const address = new URL(name, root).href;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if(signal?.aborted)throw Error('cancel');
    signal?.addEventListener('abort', cancel, {once:true});
    let timer, timedOut = false;
    const tick = () => {
      clearTimeout(timer);
      timer = setTimeout(() => { timedOut = true; cancel() }, 15000);
    };
    tick();
    try {
      const cache = await store();
      const saved = !retry && await cache?.match(address);
      const response = saved || await fetch(address, {
        credentials:'omit', referrerPolicy:'no-referrer', cache:retry?'reload':'default', signal:controller.signal
      });
      if (!response.ok || !response.body) throw Error('asset');
      const bytes = new Uint8Array(expected);
      const reader = response.body.getReader();
      const stopRead = () => { reader.cancel().catch(()=>{}) };
      controller.signal.addEventListener('abort', stopRead, {once:true});
      let count = 0, last = 0;
      try {
        for (;;) {
          if (controller.signal.aborted) throw Error('stall');
          const {done,value} = await reader.read();
          if (done) break;
          if (count+value.length>expected) throw Error('asset');
          bytes.set(value,count); count+=value.length; tick();
          const now=performance.now();
          if (now-last>110 || count===expected) {
            report?.({kind:'asset',name,count,total:expected,cached:!!saved});
            last=now;
          }
        }
      } finally { controller.signal.removeEventListener('abort',stopRead); reader.releaseLock() }
      if (count!==expected) throw Error('asset');
      clearTimeout(timer);
      if (!saved && cache && !signal?.aborted) {
        try { await cache.put(address, new Response(bytes)) } catch { /* private mode or disk full */ }
      }
      return bytes;
    } catch (e) {
      if (signal?.aborted) throw Error('cancel');
      throw Error(timedOut?'stall':'asset');
    } finally {
      clearTimeout(timer); signal?.removeEventListener('abort',cancel);
    }
  }
  self.readPublicAsset = async (name, signal, report) => {
    const expected = self.STAR_ASSETS[name];
    if (!Object.hasOwn(self.STAR_ASSETS,name) || !Number.isSafeInteger(expected) ||
        !/^[a-z0-9.-]+$/.test(name)) throw Error('asset');
    try { return await once(name,expected,signal,report,false) }
    catch (e) {
      if (signal?.aborted || e.message==='cancel') throw e;
      report?.({kind:'retry',name,count:0,total:expected});
      return once(name,expected,signal,report,true);
    }
  };
  self.unpackPublic = async bytes => {
    const blob = new Blob(Array.isArray(bytes)?bytes:[bytes]);
    const body = blob.stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(body).arrayBuffer();
  };
})();
