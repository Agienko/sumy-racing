import type { ShaderBit } from '@pixi/3d';
import { glsl, wgsl } from './water.ts';

/**
 * Власні шейдерні вставки. Кожна написана двічі: WGSL для WebGPU та GLSL для WebGL2.
 *
 * Навіщо bakedBit, якщо в рушії є lightMap: вбудований варіант додає запечене світло ДО неба й сонця сцени,
 * тож статика освітлювалася б двічі. Тут запечене світло замінює небо, а сонце береться з окремої карти
 * й множиться на динамічну тінь. Так тінь машини лягає на запечену вулицю правильно.
 */
export const bakedBit: ShaderBit = {
  name: 'sumyBaked',
  textures: ['bakedLight', 'bakedSun'],
  // sky: наскільки поверхня відбиває небо (шибки, дахи)
  // carSpot: xz машини, sin/cos повороту. М'яка пляма під машиною, бо запечене світло про неї не знає.
  bindings: { material: { bakedScale: 'f32', sky: 'f32', carSpot: 'vec4<f32>', carGround: 'f32' } },
  gpu: {
    fragment: {
      lobePreLighting: /* wgsl */ `
  let bakedSunV = sampleBakedSun(bakedSunUV).r;
  let spotD = input.vPosition.xz - material.carSpot.xy;
  let spotL = vec2<f32>(spotD.x * material.carSpot.w - spotD.y * material.carSpot.z, spotD.x * material.carSpot.z + spotD.y * material.carSpot.w);
  let spotQ = max(abs(spotL) - vec2<f32>(0.55, 1.7), vec2<f32>(0.0));
  let spot = 1.0 - 0.82 * (1.0 - smoothstep(0.0, 0.75, length(spotQ))) * (1.0 - smoothstep(0.1, 1.0, input.vPosition.y - material.carGround));
  ambient = sampleBakedLight(bakedLightUV).rgb * material.bakedScale * albedo * spot;
  if (material.sky > 0.0) {
    ambient += sampleEnvironment(reflect(-viewDir, normal), roughness) * (0.10 + 0.90 * pow(1.0 - max(dot(normal, viewDir), 0.0), 5.0)) * material.sky * (1.0 - roughness);
  }
`,
      lobePerLight: /* wgsl */ `
    if (light.kind == LIGHT_DIRECTIONAL) {
      directLight -= (diffuseWeight * albedoOverPI + specular) * radiance * nDotL * shadow;
      directLight += (albedoOverPI * bakedSunV + specular * nDotL * smoothstep(0.02, 0.15, bakedSunV)) * radiance * shadow;
    }
`,
    },
  },
  gl: {
    fragment: {
      lobePreLighting: /* glsl */ `
  float bakedSunV = sampleBakedSun(bakedSunUV).r;
  vec2 spotD = vPosition.xz - material.carSpot.xy;
  vec2 spotL = vec2(spotD.x * material.carSpot.w - spotD.y * material.carSpot.z, spotD.x * material.carSpot.z + spotD.y * material.carSpot.w);
  vec2 spotQ = max(abs(spotL) - vec2(0.55, 1.7), vec2(0.0));
  float spot = 1.0 - 0.82 * (1.0 - smoothstep(0.0, 0.75, length(spotQ))) * (1.0 - smoothstep(0.1, 1.0, vPosition.y - material.carGround));
  ambient = sampleBakedLight(bakedLightUV).rgb * material.bakedScale * albedo * spot;
  if (material.sky > 0.0) {
    ambient += sampleEnvironment(reflect(-viewDir, normal), roughness) * (0.10 + 0.90 * pow(1.0 - max(dot(normal, viewDir), 0.0), 5.0)) * material.sky * (1.0 - roughness);
  }
`,
      lobePerLight: /* glsl */ `
    if (light.type == LIGHT_DIRECTIONAL) {
      directLight -= (diffuseWeight * albedoOverPI + specular) * radiance * nDotL * shadow;
      directLight += (albedoOverPI * bakedSunV + specular * nDotL * smoothstep(0.02, 0.15, bakedSunV)) * radiance * shadow;
    }
`,
    },
  },
};

/** Мокра дорога: калюжі за маскою, рівніша нормаль у воді, відбиття з дзеркальної камери з розмиттям по вертикалі */
export const wetBit: ShaderBit = {
  name: 'sumyWet',
  textures: ['puddles', 'mirror'],
  bindings: { material: { wetness: 'f32', puddleBias: 'f32', mirrorOn: 'f32', shine: 'f32', mirrorPlane: 'vec4<f32>' } },
  gpu: {
    fragment: {
      material: /* wgsl */ `
  var rip = vec3<f32>(0.0);   // хвилі: заповнює poolBit фонтана
  let slopeN = normalize(input.vNormal);   // нахил дороги: на схилі вода стікає, калюж менше
  let puddle = smoothstep(0.50, 0.60, samplePuddles(input.vPosition.xz / 13.0).r * 0.75 + samplePuddles(input.vPosition.zx / 47.0).r * 0.25 + material.puddleBias - 0.16 * smoothstep(0.02, 0.08, length(slopeN.xz))) * material.wetness;
  normal = normalize(mix(normal, slopeN, puddle * 0.97));
  roughness = mix(mix(0.62, 0.42, material.shine), mix(0.2, 0.06, material.shine), puddle);
  albedo *= mix(0.86, 0.5, puddle);
`,
      lobePostLighting: /* wgsl */ `{
    // відбитий промінь від справжнього схилу: беремо точку за 25 м на ньому й шукаємо, де вона в дзеркалі
    let hitP = input.vPosition + reflect(-viewDir, normalize(slopeN + rip)) * 25.0;
    let mc = camera.uViewProjectionMatrix * vec4<f32>(hitP - 2.0 * (dot(material.mirrorPlane.xyz, hitP) + material.mirrorPlane.w) * material.mirrorPlane.xyz, 1.0);
    let muv = mc.xy / max(mc.w, 0.1) * 0.5 + 0.5 + (normal - slopeN).xz * vec2<f32>(0.05, 0.10) * (1.0 - puddle * 0.7);
    let blur = mix(0.055, 0.0025, puddle);
    let jit = fract(52.9829189 * fract(dot(floor(muv * vec2<f32>(1600.0, 900.0)), vec2<f32>(0.06711056, 0.00583715))));
    var refl = vec3<f32>(0.0);
    for (var i = 0; i < 6; i++) {
      let o = (f32(i) + jit) / 3.0 - 1.0;
      refl += sampleMirrorDirect(muv + vec2<f32>(o * blur * 0.2, o * blur * 2.0)).rgb / 6.0;
    }
    let fr = 0.03 + 0.97 * pow(1.0 - max(dot(normal, viewDir), 0.0), 5.0);
    finalColor += mix(vec3<f32>(0.38, 0.28, 0.26), refl, material.mirrorOn) * fr * mix(0.42, 1.0, puddle) * material.shine;   // без дзеркала калюжа бере колір неба
  }`,
    },
  },
  gl: {
    fragment: {
      material: /* glsl */ `
  vec3 rip = vec3(0.0);
  vec3 slopeN = normalize(vNormal);   // нахил дороги: на схилі вода стікає, калюж менше
  float puddle = smoothstep(0.50, 0.60, samplePuddles(vPosition.xz / 13.0).r * 0.75 + samplePuddles(vPosition.zx / 47.0).r * 0.25 + material.puddleBias - 0.16 * smoothstep(0.02, 0.08, length(slopeN.xz))) * material.wetness;
  normal = normalize(mix(normal, slopeN, puddle * 0.97));
  roughness = mix(mix(0.62, 0.42, material.shine), mix(0.2, 0.06, material.shine), puddle);
  albedo *= mix(0.86, 0.5, puddle);
`,
      lobePostLighting: /* glsl */ `{
    vec3 hitP = vPosition + reflect(-viewDir, normalize(slopeN + rip)) * 25.0;
    vec4 mc = uViewProjectionMatrix * vec4(hitP - 2.0 * (dot(material.mirrorPlane.xyz, hitP) + material.mirrorPlane.w) * material.mirrorPlane.xyz, 1.0);
    vec2 muv = mc.xy / max(mc.w, 0.1) * 0.5 + 0.5 + (normal - slopeN).xz * vec2(0.05, 0.10) * (1.0 - puddle * 0.7);
    float blur = mix(0.055, 0.0025, puddle);
    float jit = fract(52.9829189 * fract(dot(floor(muv * vec2(1600.0, 900.0)), vec2(0.06711056, 0.00583715))));
    vec3 refl = vec3(0.0);
    for (int i = 0; i < 6; i++) {
      float o = (float(i) + jit) / 3.0 - 1.0;
      refl += sampleMirrorDirect(muv + vec2(o * blur * 0.2, o * blur * 2.0)).rgb / 6.0;
    }
    float fr = 0.03 + 0.97 * pow(1.0 - max(dot(normal, viewDir), 0.0), 5.0);
    finalColor += mix(vec3(0.38, 0.28, 0.26), refl, material.mirrorOn) * fr * mix(0.42, 1.0, puddle) * material.shine;
  }`,
    },
  },
};

/**
 * Рухоме й дрібне (машина, дерева, ліхтарі): беремо світло з проби, запеченої вздовж землі.
 * rgb = світло ліхтарів (корінь), a = скільки сонця. probeSun: 1 = сонце з проби, 0 = з uniform sunVis.
 * leaf: наскільки листя просвічує проти сонця.
 */
const probeCode = (v: string, sample: string, height: string, kind: string, fv: string, vec3: string) => ({
  lobePreLighting: `
  ${fv} probeV = ${sample}((${v}vPosition.xz - material.probeBox.xy) * material.probeBox.zw);
  ${fv} reliefV = ${height}((${v}vPosition.xz - material.probeBox.xy) * material.probeBox.zw);
  ${kind} above = ${v}vPosition.y - material.reliefBox.x - reliefV.r * material.reliefBox.y;
  ${kind} cave = smoothstep(0.4, 0.6, reliefV.g) * (1.0 - smoothstep(-2.2, -0.9, above));   // у підземному переході немає ні неба, ні сонця, лише лампи
  ${kind} sunV = mix(material.sunVis, probeV.a, material.probeSun) * (1.0 - cave);
  ambient *= 1.0 - 0.8 * cave;
  ambient += mix(probeV.rgb * probeV.rgb * material.probeScale * exp(-max(above - 3.0, 0.0) * 0.22), ${vec3}(0.62, 0.50, 0.36), cave) * albedo;
`,
  lobePerLight: `if (light.${v ? 'kind' : 'type'} == LIGHT_DIRECTIONAL) { directLight -= (diffuseWeight * albedoOverPI + specular) * radiance * nDotL * shadow * (1.0 - sunV); }`,
  lobePostLighting: `{
    ${kind} through = pow(max(dot(-viewDir, material.toSun.xyz), 0.0), 3.0) * 0.8 + 0.2 * max(dot(-normal, material.toSun.xyz), 0.0);
    finalColor += albedo * ${vec3}(1.7, 1.25, 0.35) * through * sunV * material.leaf;
  }`,
});
export const probeBit: ShaderBit = {
  name: 'sumyProbe',
  textures: ['probe', 'relief'],
  bindings: { material: { probeBox: 'vec4<f32>', reliefBox: 'vec4<f32>', toSun: 'vec4<f32>', probeScale: 'f32', probeSun: 'f32', sunVis: 'f32', leaf: 'f32' } },
  gpu: { fragment: probeCode('input.', 'sampleProbe', 'sampleRelief', 'let', 'let', 'vec3<f32>') },
  gl: { fragment: probeCode('', 'sampleProbe', 'sampleRelief', 'float', 'vec4', 'vec3') },
};

/**
 * Машини потоку: один матеріал на всі. Зону (фарба, скло, фари, ліхтарі) задає UV.x, порядок ZONES у tools/blender/traffic.py.
 * instance.paint = колір, instance.lamps = гальма, лівий і правий поворотник, w = 1: стоїть без водія, вогні погашені.
 */
const trafficCode = `{
    f zone = floor($vUV.x * 16.0); v2 at = vec2(clamp((fract($vUV.x * 16.0) - 0.05) / 0.9, 0.0, 1.0), clamp($vUV.y, 0.0, 1.0));   // at = місце на фарі, ліхтарі чи номері
    f pick = floor(fract(dot(instance.paint.rgb, vec3(17.31, 43.77, 71.13)) + instance.paint.a * 0.618) * 8.0);
    v3 number = samplePlates((vec2(floor(pick / 4.0), pick - floor(pick / 4.0) * 4.0) + at) * vec2(0.5, 0.25)).rgb;
    f round = length((at - vec2(0.5, 0.5)) * vec2(1.5, 1.0)); f lens = 1.0 - smoothstep(0.30, 0.40, round); f rib = 0.85 + 0.15 * sin(at.x * 75.0);
    f gap = smoothstep(0.02, 0.05, abs(at.y - 0.52)) * smoothstep(0.0, 0.05, at.x) * smoothstep(0.0, 0.05, 1.0 - at.x) * smoothstep(0.0, 0.07, at.y) * smoothstep(0.0, 0.07, 1.0 - at.y);
    if (zone < 0.5) { albedo = instance.paint.rgb; metallic = 0.25; roughness = 0.3; }
    else if (zone < 1.5) { albedo = vec3(0.012, 0.016, 0.018); roughness = 0.05; }
    else if (zone < 2.5) { albedo = vec3(0.014, 0.014, 0.014); roughness = 0.75; }
    else if (zone < 3.5) { albedo = vec3(0.30, 0.31, 0.33); metallic = 0.8; roughness = 0.35; }
    else if (zone < 4.5) { albedo = mix(vec3(0.32, 0.33, 0.35) * rib, vec3(0.85, 0.85, 0.83), lens); metallic = 0.6 * (1.0 - lens); roughness = 0.15; emissive += vec3(3.4, 2.75, 1.75) * (0.16 + 1.7 * lens) * (1.0 - instance.lamps.w); }
    else if (zone < 5.5) { albedo = vec3(0.20, 0.004, 0.003) * (0.3 + 0.7 * gap); roughness = 0.2; emissive += vec3(1.0, 0.02, 0.01) * mix(0.42, 4.2, instance.lamps.x) * (1.0 - instance.lamps.w) * gap * rib * mix(1.0, 0.45, step(0.52, at.y) * step(0.55, at.x)); }
    else if (zone < 7.5) { albedo = vec3(0.42, 0.11, 0.005); roughness = 0.2; emissive += vec3(4.2, 1.35, 0.06) * mix(instance.lamps.y, instance.lamps.z, step(6.5, zone)); }
    else if (zone < 8.5) { albedo = number; roughness = 0.5; }
    else if (zone > 9.5 && zone < 10.5) { albedo = vec3(0.74, 0.73, 0.68); roughness = 0.35; }
    else { albedo = vec3(0.62, 0.62, 0.63); metallic = 1.0; roughness = 0.08; }
  }`;
export const trafficBit: ShaderBit = {
  name: 'sumyTraffic',
  textures: ['plates'],
  bindings: { instance: { paint: 'vec4<f32>', lamps: 'vec4<f32>' } },
  gpu: { fragment: { material: wgsl(trafficCode) } },
  gl: { fragment: { material: glsl(trafficCode) } },
};

/**
 * Перехожі: кісток немає, суглоби згинає вершинний шейдер. UV.x = зона кольору, UV.y = частина тіла (порядок у tools/blender/people.py).
 * instance.anim = фаза кроку, розмах, стрибок, присідання. instance.top і bottom = кольори; top.w: рюкзак; bottom.w: волосся.
 * armL, armR = де долоня (w = 1: рука тягнеться туди). act = сидить, кивок, нахил уперед, зсув убік.
 * Кут > 0 несе звислу кінцівку вперед (+z).
 */
const poseCode = (gpu: boolean) => {
  const f = gpu ? 'let' : 'float', int = gpu ? 'let' : 'int', cast = gpu ? 'i32' : 'int', v3 = gpu ? 'vec3<f32>' : 'vec3', vec = gpu ? 'var' : 'vec3', v3l = gpu ? 'let' : 'vec3', v = gpu ? 'let' : 'vec4', pick = (c: string, a: string, b: string) => (gpu ? `select(${b}, ${a}, ${c})` : `(${c} ? ${a} : ${b})`);
  // поворот навколо осі x у суглобі на висоті y, зсув z
  const bend = (angle: string, y: string) => `{ ${f} c = cos(${angle}); ${f} s = sin(${angle}); ${f} h = p.y - ${y}; p = ${v3}(p.x, ${y} + h * c + p.z * s, p.z * c - h * s); n = ${v3}(n.x, n.y * c + n.z * s, n.z * c - n.y * s); }`;
  return `{
    ${int} part = ${cast}(uv.y * 8.0);
    ${vec} p = position.xyz; ${vec} n = normal;
    ${f} amp = instance.anim.y; ${f} leap = instance.anim.z; ${f} crouch = instance.anim.w;
    ${f} left = ${pick('part == 1 || part == 3', '1.0', '-1.0')};
    ${f} ph = instance.anim.x + ${pick('left > 0.0', '0.0', '3.14159265')};
    ${f} seat = instance.act.x * 1.35;
    ${f} hipSwing = 0.42 * amp * sin(ph); ${f} fold = crouch * 0.85;
    ${f} low = 0.92 * (1.0 - cos(0.42 * amp * sin(instance.anim.x))) + 0.83 * (1.0 - cos(fold)) + 0.43 * (1.0 - cos(seat));
    if (part == 1 || part == 2) {
      ${f} knee = (0.06 * amp + 0.95 * amp * max(0.0, cos(ph + 0.3))) * (1.0 - leap) + 2.0 * fold + leap * ${pick('left > 0.0', '0.35', '1.05')};
      ${f} k = -(knee + seat) * (1.0 - smoothstep(0.42, 0.55, p.y));
      ${f} foot = (knee * 0.45 - fold * 0.9 - hipSwing * 0.55) * (1.0 - smoothstep(0.07, 0.12, p.y));
      ${bend('foot', '0.09')}
      ${bend('k', '0.49')}
      ${f} h = (hipSwing * (1.0 - leap) + fold + leap * ${pick('left > 0.0', '0.75', '-0.35')} + seat) * (1.0 - smoothstep(0.80, 0.98, p.y));
      ${bend('h', '0.92')}
      p.x += left * max(0.0, p.z) * 0.42 * instance.act.x;   // сидячи розводить коліна
    } else if (part == 5) {   // спідниця йде за стегнами й розширюється на кроці
      ${f} k = 1.0 - smoothstep(0.70, 0.98, p.y); ${f} side = clamp(p.x * 4.0, -1.0, 1.0);
      ${f} h = (0.30 * amp * sin(instance.anim.x) * side * (1.0 - leap) + fold * 0.8 + leap * 0.35 * side) * k;
      ${bend('h', '0.92')}
      p.z *= 1.0 + k * (0.16 * amp * abs(sin(instance.anim.x)) + 0.3 * leap);
    } else {
      if (part == 6 && instance.top.w < 0.5) { p = ${v3}(0.0, 1.2, 0.0); }
      if (part == 3 || part == 4) {
        ${f} e = (0.18 + 0.3 * amp * max(0.0, -sin(ph)) + 0.5 * leap + 0.8 * crouch) * (1.0 - smoothstep(1.07, 1.19, p.y));
        ${bend('e', '1.13')}
        ${f} a = (0.02 - 0.40 * amp * sin(ph)) * (1.0 - leap) + crouch * 0.5 + leap * 0.5; ${f} w = 1.0 - smoothstep(1.36, 1.44, p.y) * 0.75; ${f} aw = a * w;
        ${bend('aw', '1.40')}
        ${f} up = left * leap * 1.35 * w; ${f} c = cos(up); ${f} s = sin(up); ${f} x = p.x - left * 0.18; ${f} y = p.y - 1.40;   // руки в боки
        p = ${v3}(left * 0.18 + x * c - y * s, 1.40 + x * s + y * c, p.z); n = ${v3}(n.x * c - n.y * s, n.x * s + n.y * c, n.z);
      }
      ${v} grip = ${pick('part == 3', 'instance.armL', 'instance.armR')};
      if ((part == 3 || part == 4) && grip.w > 0.5) {   // долоня в заданій точці: лікоть знаходимо з двох довжин
        ${v3l} S = ${v3}(left * 0.18, 1.40, 0.0); ${v3l} E0 = ${v3}(left * 0.229, 1.13, 0.003); ${v3l} H0 = ${v3}(left * 0.236, 0.82, -0.008);
        ${f} a1 = distance(S, E0); ${f} a2 = distance(E0, H0); ${v3l} D = grip.xyz + ${v3}(0.0, low, 0.0) - S; ${f} d = clamp(length(D), 0.12, a1 + a2 - 0.004); ${v3l} u = normalize(D);
        ${v3l} hint = ${v3}(left * 0.55, -1.0, -0.35); ${v3l} v = normalize(hint - u * dot(hint, u)); ${f} along = (a1 * a1 - a2 * a2 + d * d) / (2.0 * d);
        ${v3l} E = S + u * along + v * sqrt(max(0.0, a1 * a1 - along * along)); ${v3l} H = S + u * d;
        ${v3l} r1 = normalize(E0 - S); ${v3l} r2 = normalize(H0 - E0); ${v3l} b1 = normalize(E - S); ${v3l} b2 = normalize(H - E);
        ${v3l} c1 = cross(r1, b1); ${v3l} c2 = cross(r2, b2); ${f} k1 = dot(r1, b1); ${f} k2 = dot(r2, b2); ${v3l} o = position.xyz - S; ${v3l} q = position.xyz - E0;
        ${v3l} upper = S + o * k1 + cross(c1, o) + c1 * dot(c1, o) / max(0.05, 1.0 + k1); ${v3l} fore = E + q * k2 + cross(c2, q) + c2 * dot(c2, q) / max(0.05, 1.0 + k2);
        ${v3l} n1 = normal * k1 + cross(c1, normal) + c1 * dot(c1, normal) / max(0.05, 1.0 + k1); ${v3l} n2 = normal * k2 + cross(c2, normal) + c2 * dot(c2, normal) / max(0.05, 1.0 + k2);
        ${f} m = 1.0 - smoothstep(1.09, 1.17, position.y); ${f} w = 1.0 - smoothstep(1.36, 1.46, position.y) * 0.75;
        p = mix(mix(position.xyz, upper, w), fore, m); n = normalize(mix(mix(normal, n1, w), n2, m));
      }
      if (part == 0) { ${f} nod = -instance.act.y * smoothstep(1.46, 1.58, p.y); ${bend('nod', '1.47')} }
      ${f} lean = -(instance.act.z + 0.03 * amp + 0.55 * crouch + 0.12 * leap) * smoothstep(0.86, 1.05, p.y);
      ${bend('lean', '0.92')}
    }
    p.x += instance.act.w * p.y; p.y -= low;
    ${gpu ? 'position = vec4<f32>(p, position.w)' : 'position = vec4(p, position.w)'}; normal = n;
  }`;
};
export const poseBit: ShaderBit = {
  name: 'sumyPose', level: 'shape',
  bindings: { instance: { anim: 'vec4<f32>', top: 'vec4<f32>', armL: 'vec4<f32>', armR: 'vec4<f32>', act: 'vec4<f32>' } },
  gpu: { vertex: { beforeTransform: poseCode(true) } },
  gl: { vertex: { beforeTransform: poseCode(false) } },
};
const clothesCode = (gpu: boolean) => {
  const v3 = gpu ? 'vec3<f32>' : 'vec3', int = gpu ? 'let' : 'int', f = gpu ? 'let' : 'float', cast = gpu ? 'i32' : 'int', uv = gpu ? 'input.vUV' : 'vUV';
  return `{
    ${int} zone = ${cast}(${uv}.x * 8.0); ${f} tan = fract(instance.bottom.w * 7.3); roughness = 0.85;
    if (zone == 0) { albedo = mix(${v3}(0.55, 0.32, 0.22), ${v3}(0.40, 0.21, 0.13), tan); roughness = 0.6; }
    else if (zone == 1) { albedo = instance.top.rgb; }
    else if (zone == 2) { albedo = instance.bottom.rgb; }
    else if (zone == 3) { albedo = mix(${v3}(0.02, 0.018, 0.018), ${v3}(0.42, 0.40, 0.37), step(0.6, tan)); roughness = 0.6; }
    else if (zone == 4) { ${f} h = floor(instance.bottom.w); albedo = mix(mix(${v3}(0.020, 0.012, 0.008), ${v3}(0.10, 0.045, 0.018), min(h, 1.0)), mix(${v3}(0.30, 0.18, 0.07), ${v3}(0.36, 0.35, 0.34), max(h - 2.0, 0.0)), step(2.0, h)); roughness = 0.55; }
    else if (zone == 5) { albedo = mix(instance.bottom.rgb * 0.6 + 0.02, ${v3}(0.16, 0.035, 0.025), step(0.5, fract(tan * 5.0))); }
    else if (zone == 6) { albedo = ${v3}(0.015, 0.012, 0.012); roughness = 0.25; }
    else { albedo = ${v3}(0.36, 0.12, 0.10); roughness = 0.5; }
  }`;
};
export const clothesBit: ShaderBit = {
  name: 'sumyClothes',
  bindings: { instance: { top: 'vec4<f32>', bottom: 'vec4<f32>' } },
  gpu: { fragment: { material: clothesCode(true) } },
  gl: { fragment: { material: clothesCode(false) } },
};
