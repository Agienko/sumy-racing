/** Обидві мови з одного тексту: `f x`, `v2 x`, `v3 x` = сталі, `mut f x`, `mut v3 x` = змінні, vec2/vec3/vec4 без типу, $назва = вхід фрагментного шейдера */
export const wgsl = (s: string): string => s.replace(/\bmut (f|v2|v3) /g, 'var ').replace(/\b(f|v2|v3) (?=\w+ =)/g, 'let ').replace(/\bvec([234])\(/g, 'vec$1<f32>(').replace(/\$/g, 'input.');
export const glsl = (s: string): string => s.replace(/\bmut (?=(f|v2|v3) )/g, '').replace(/\bf (?=\w+ =)/g, 'float ').replace(/\bv([23]) (?=\w+ =)/g, 'vec$1 ').replace(/\$/g, '');
