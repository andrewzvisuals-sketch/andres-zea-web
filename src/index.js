import pesos from './pesos.json';

// Safari (iPhone y Mac) solo reproduce video si el servidor responde por rangos,
// y los archivos estáticos de Workers no lo hacen. Este código agrega esa respuesta en /video/.
export default {
  async fetch(request, env) {
    const headers = new Headers(request.headers);
    headers.delete('range');
    const res = await env.ASSETS.fetch(new Request(request, { headers }));
    const size = pesos[new URL(request.url).pathname];
    if (res.status !== 200 || !size) return res;

    const out = new Headers(res.headers);
    out.set('accept-ranges', 'bytes');
    const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
    if (!m || (!m[1] && !m[2])) {
      return new Response(res.body && res.body.pipeThrough(new FixedLengthStream(size)), { status: 200, headers: out });
    }

    const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start > end) {
      await res.body?.cancel();
      return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    }
    out.set('content-range', `bytes ${start}-${end}/${size}`);
    out.set('content-length', String(end - start + 1));
    if (request.method === 'HEAD' || !res.body) return new Response(null, { status: 206, headers: out });

    const reader = res.body.getReader();
    let pos = 0;
    const body = new ReadableStream({
      async pull(c) {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) return c.close();
          const from = Math.max(0, start - pos), to = Math.min(value.length, end + 1 - pos);
          pos += value.length;
          if (to > from) c.enqueue(value.subarray(from, to));
          if (pos > end) { c.close(); await reader.cancel(); return; }
          if (to > from) return;
        }
      },
      cancel: r => reader.cancel(r),
    });
    return new Response(body.pipeThrough(new FixedLengthStream(end - start + 1)), { status: 206, headers: out });
  },
};
