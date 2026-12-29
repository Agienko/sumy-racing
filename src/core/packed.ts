/** Файли міста лежать стиснутими gzip з кінцівкою .z: так вони вантажаться швидко з будь-якого сервера, без його налаштувань. */
export async function fetchPacked(url: string): Promise<Response> {
  const r = await fetch(`${url}.z`);
  if (!r.ok || !r.body) throw new Error(`Немає файлу ${url}.z (${r.status})`);
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip')));
}
