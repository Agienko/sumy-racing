import type { ShaderBit } from '@pixi/3d';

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
  bindings: { material: { wetness: 'f32', puddleBias: 'f32', mirrorOn: 'f32', mirrorPlane: 'vec4<f32>' } },
  gpu: {
    fragment: {
      material: /* wgsl */ `
  let slopeN = normalize(input.vNormal);   // нахил дороги: на схилі вода стікає, калюж менше
  let puddle = smoothstep(0.50, 0.60, samplePuddles(input.vPosition.xz / 13.0).r * 0.75 + samplePuddles(input.vPosition.zx / 47.0).r * 0.25 + material.puddleBias - 0.16 * smoothstep(0.02, 0.08, length(slopeN.xz))) * material.wetness;
  normal = normalize(mix(normal, slopeN, puddle * 0.97));
  roughness = mix(0.42, 0.06, puddle);
  albedo *= mix(0.8, 0.45, puddle);
`,
      lobePostLighting: /* wgsl */ `{
    // відбитий промінь від справжнього схилу: беремо точку за 25 м на ньому й шукаємо, де вона в дзеркалі
    let hitP = input.vPosition + reflect(-viewDir, slopeN) * 25.0;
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
    finalColor += refl * fr * mix(0.42, 1.0, puddle) * material.mirrorOn;
  }`,
    },
  },
  gl: {
    fragment: {
      material: /* glsl */ `
  vec3 slopeN = normalize(vNormal);   // нахил дороги: на схилі вода стікає, калюж менше
  float puddle = smoothstep(0.50, 0.60, samplePuddles(vPosition.xz / 13.0).r * 0.75 + samplePuddles(vPosition.zx / 47.0).r * 0.25 + material.puddleBias - 0.16 * smoothstep(0.02, 0.08, length(slopeN.xz))) * material.wetness;
  normal = normalize(mix(normal, slopeN, puddle * 0.97));
  roughness = mix(0.42, 0.06, puddle);
  albedo *= mix(0.8, 0.45, puddle);
`,
      lobePostLighting: /* glsl */ `{
    vec3 hitP = vPosition + reflect(-viewDir, slopeN) * 25.0;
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
    finalColor += refl * fr * mix(0.42, 1.0, puddle) * material.mirrorOn;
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
  ${kind} above = ${v}vPosition.y - material.reliefBox.x - ${height}((${v}vPosition.xz - material.probeBox.xy) * material.probeBox.zw).r * material.reliefBox.y;
  ${kind} sunV = mix(material.sunVis, probeV.a, material.probeSun);
  ambient += probeV.rgb * probeV.rgb * albedo * material.probeScale * exp(-max(above - 3.0, 0.0) * 0.22);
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
