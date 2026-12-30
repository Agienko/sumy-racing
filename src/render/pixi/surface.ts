import type { ShaderBit } from '@pixi/3d';
import { SURFACE as S } from '../../config/surface.ts';
import { glsl, wgsl } from './water.ts';

const num = (x: number): string => x.toFixed(4);
/** Час для вершинного шейдера в кожній мові свій */
const pair = (code: string) => ({ gpu: wgsl(code.replace(/\bTIME\b/g, 'global.uTime')), gl: glsl(code.replace(/\bTIME\b/g, 'uTime')) });
const material = (name: string, textures: string[], code: string): ShaderBit => { const c = pair(code); return { name, textures, gpu: { fragment: { material: c.gpu } }, gl: { fragment: { material: c.gl } } } as ShaderBit; };
const vertex = (name: string, code: string, bindings?: ShaderBit['bindings']): ShaderBit => { const c = pair(code); return { name, level: 'shape', ...(bindings ? { bindings } : {}), gpu: { vertex: { beforeTransform: c.gpu } }, gl: { vertex: { beforeTransform: c.gl } } } as ShaderBit; };

/**
 * Асфальт: тріщини, латки, плями. Дві відстані повтору (24 і 131 м), щоб око не ловило візерунок.
 * Стоїть перед wetBit: калюжі й блиск лишаються такі, як були.
 */
export const roadBit = material('sumyRoad', ['wear'], `{
    v3 near = sampleWear($vPosition.xz / 24.0).rgb; v3 wide = sampleWear($vPosition.zx / 131.0).rgb;
    f shade = (1.0 + (near.g - 0.5) * ${num(S.road.patches)}) * (1.0 + (wide.g - 0.5) * ${num(S.road.wide)}) * (1.0 - near.r * ${num(S.road.cracks)});
    albedo *= clamp(shade, 0.35, 1.6);
  }`);

/** Розмітка стирається зерном і тріскається разом з асфальтом */
export const paintBit = material('sumyPaint', ['wear'], `{
    v3 grain = sampleWear($vPosition.xz / 3.7).rgb; v3 near = sampleWear($vPosition.xz / 24.0).rgb; v3 wide = sampleWear($vPosition.zx / 61.0).rgb;
    f gone = clamp(smoothstep(0.50, 0.78, grain.b + (wide.g - 0.5) * 1.3 + (near.b - 0.5) * 0.5) * ${num(S.road.worn)} + near.r * 0.6, 0.0, 0.92);
    albedo = mix(albedo, vec3(0.045, 0.043, 0.042), gone); roughness = mix(roughness, 0.6, gone);
  }`);

/**
 * Стіни: нерівний тиньк, патьоки згори донизу й бруд над тротуаром. Запечене світло про нормаль не знає,
 * тож нерівність додатково підфарбовуємо, ніби світло падає зверху збоку. Дахи й підлоги не чіпаємо.
 */
export const wallBit: ShaderBit = { ...material('sumyWall', ['bumps', 'streaks', 'ground'], `{
    v3 face = normalize($vNormal); f upright = 1.0 - smoothstep(0.35, 0.6, abs(face.y));
    v2 flat2 = normalize(face.xz + vec2(0.0001, 0.0001)); v2 side = vec2(flat2.y, -flat2.x); f run = dot($vPosition.xz, side);
    v3 bump = sampleBumps(vec2(run, -$vPosition.y) / 1.9).rgb * 2.0 - 1.0;
    f drip = sampleStreaks(vec2(run / 5.3, $vPosition.y / 71.0)).r; f blot = sampleStreaks(vec2(run, $vPosition.y) / 23.0).r;
    v3 land = sampleGround(($vPosition.xz - material.landBox.xy) * material.landBox.z).rgb;
    f up = $vPosition.y - material.landHigh.x - land.r * material.landHigh.y;
    f grime = (1.0 - smoothstep(0.1, 0.7 + blot * 1.1, up)) * smoothstep(-1.4, -0.4, up);
    normal = normalize(normal + (vec3(side.x, 0.0, side.y) * bump.x + vec3(0.0, 1.0, 0.0) * bump.y) * upright * 0.55);
    f tone = 1.0 + (bump.x * 0.55 + bump.y * 0.85) * ${num(S.wall.relief)} - smoothstep(0.50, 0.72, drip) * ${num(S.wall.streaks)} - smoothstep(0.42, 0.66, blot) * ${num(S.wall.blots)};
    albedo *= mix(vec3(1.0, 1.0, 1.0), vec3(tone, tone, tone) * mix(vec3(1.0, 1.0, 1.0), vec3(0.62, 0.59, 0.55), grime * ${num(S.wall.grime)}), upright);
  }`), bindings: { material: { landBox: 'vec4<f32>', landHigh: 'vec4<f32>' } } };

/** Вітер: дерево гнеться від корінця, крона й стовбур однаково, тож не розходяться */
export const swayBit = vertex('sumySway', `{
    v3 root = modelMatrix[3].xyz; f lift = max(position.y - 1.2, 0.0); f beat = TIME * ${num(S.wind.pace)} + root.x * 0.71 + root.z * 0.93;
    f gust = 0.65 + 0.35 * sin(TIME * 0.31 + root.x * 0.019 + root.z * 0.014); f push = lift * lift * ${num(S.wind.bend / 100)} * gust;
    position.x += push * (sin(beat) + 0.35 * sin(beat * 2.7 + 1.0) + 0.4); position.z += push * (cos(beat * 0.83) + 0.35 * sin(beat * 2.1));
  }`);
/** Дрібне тремтіння листя; дальнім деревам не потрібне */
export const flutterBit = vertex('sumyFlutter', `{
    f shake = TIME * 3.4 + dot(position.xyz, vec3(2.1, 1.3, 1.7)) + modelMatrix[3].x;
    position.x += sin(shake) * ${num(S.wind.flutter)}; position.y += sin(shake * 1.37 + 2.0) * ${num(S.wind.flutter * 0.7)}; position.z += cos(shake * 1.13) * ${num(S.wind.flutter)};
  }`);
/** Дерева не однакові: одні тепліші й жовтіші, інші темніші */
export const leafToneBit = material('sumyLeafTone', [], `{
    f a = sin($vPosition.x * 0.131 + sin($vPosition.z * 0.093) * 1.7) * 0.5 + 0.5; f b = sin($vPosition.z * 0.117 - $vPosition.x * 0.041 + 2.0) * 0.5 + 0.5;
    albedo *= mix(vec3(0.80, 0.92, 0.80), vec3(1.22, 1.06, 0.82), a) * (0.86 + 0.26 * b);
  }`);

/** Травинки: ростуть біля гравця, далі вкорочуються до нуля. lawn.xyz = око, w = докуди видно */
export const bladeBit = vertex('sumyBlade', `{
    f tip = uv.x;   // висота точки над землею, м; малюнок беремо той самий, що й у землі під травинкою
    f away = distance(position.xyz, material.lawn.xyz); f keep = 1.0 - smoothstep(material.lawn.w * 0.55, material.lawn.w, away);
    uv = position.xz / 3.0; f high = tip * keep; f beat = TIME * 1.9 + position.x * 0.6 + position.z * 0.8;
    position.y += high; position.x += sin(beat) * high * high * 1.6; position.z += cos(beat * 0.87) * high * high * 1.6;
  }`, { material: { lawn: 'vec4<f32>' } });
