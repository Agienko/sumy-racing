import { progress } from './progress.ts';

/** Файли міста лежать стиснутими gzip з кінцівкою .z: так вони вантажаться швидко з будь-якого сервера, без його налаштувань. */
export async function fetchPacked(url: string): Promise<Response> {
  const r = await fetch(`${url}.z`);
  if (!r.ok || !r.body) throw new Error(`Немає файлу ${url}.z (${r.status})`);
  const count = new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({ transform(chunk, out) { progress.add(chunk.byteLength); out.enqueue(chunk); } });
  return new Response(r.body.pipeThrough(count).pipeThrough(new DecompressionStream('gzip')));
}
