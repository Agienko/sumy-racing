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
  // blobs: xz машини, sin/cos повороту. М'яка пляма під машиною, бо запечене світло про неї не знає.
  bindings: { material: { bakedScale: 'f32', carSpot: 'vec4<f32>' } },
  gpu: {
    fragment: {
      lobePreLighting: /* wgsl */ `
  let bakedSunV = sampleBakedSun(bakedSunUV).r;
  let spotD = input.vPosition.xz - material.carSpot.xy;
  let spotL = vec2<f32>(spotD.x * material.carSpot.w - spotD.y * material.carSpot.z, spotD.x * material.carSpot.z + spotD.y * material.carSpot.w);
  let spotQ = max(abs(spotL) - vec2<f32>(0.55, 1.7), vec2<f32>(0.0));
  let spot = 1.0 - 0.82 * (1.0 - smoothstep(0.0, 0.75, length(spotQ))) * (1.0 - smoothstep(0.1, 1.0, input.vPosition.y));
  ambient = sampleBakedLight(bakedLightUV).rgb * material.bakedScale * albedo * spot;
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
  float spot = 1.0 - 0.82 * (1.0 - smoothstep(0.0, 0.75, length(spotQ))) * (1.0 - smoothstep(0.1, 1.0, vPosition.y));
  ambient = sampleBakedLight(bakedLightUV).rgb * material.bakedScale * albedo * spot;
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
  bindings: { material: { wetness: 'f32', mirrorOn: 'f32' } },
  gpu: {
    fragment: {
      material: /* wgsl */ `
  let puddle = smoothstep(0.50, 0.60, samplePuddles(input.vPosition.xz / 13.0).r * 0.75 + samplePuddles(input.vPosition.zx / 47.0).r * 0.25) * material.wetness;
  normal = normalize(mix(normal, vec3<f32>(0.0, 1.0, 0.0), puddle * 0.97));
  roughness = mix(0.42, 0.06, puddle);
  albedo *= mix(0.8, 0.45, puddle);
`,
      lobePostLighting: /* wgsl */ `{
    let mc = camera.uViewProjectionMatrix * vec4<f32>(input.vPosition, 1.0);
    let muv = mc.xy / mc.w * 0.5 + 0.5 + normal.xz * vec2<f32>(0.05, 0.10) * (1.0 - puddle * 0.7);
    let blur = mix(0.055, 0.0025, puddle);
    var refl = sampleMirrorDirect(muv).rgb * 0.28;
    refl += (sampleMirrorDirect(muv + vec2<f32>(0.0, blur)).rgb + sampleMirrorDirect(muv - vec2<f32>(0.0, blur)).rgb) * 0.22;
    refl += (sampleMirrorDirect(muv + vec2<f32>(blur * 0.12, blur * 2.0)).rgb + sampleMirrorDirect(muv - vec2<f32>(blur * 0.12, blur * 2.0)).rgb) * 0.14;
    let fr = 0.03 + 0.97 * pow(1.0 - max(dot(normal, viewDir), 0.0), 5.0);
    finalColor += refl * fr * mix(0.42, 1.0, puddle) * material.mirrorOn;
  }`,
    },
  },
  gl: {
    fragment: {
      material: /* glsl */ `
  float puddle = smoothstep(0.50, 0.60, samplePuddles(vPosition.xz / 13.0).r * 0.75 + samplePuddles(vPosition.zx / 47.0).r * 0.25) * material.wetness;
  normal = normalize(mix(normal, vec3(0.0, 1.0, 0.0), puddle * 0.97));
  roughness = mix(0.42, 0.06, puddle);
  albedo *= mix(0.8, 0.45, puddle);
`,
      lobePostLighting: /* glsl */ `{
    vec4 mc = uViewProjectionMatrix * vec4(vPosition, 1.0);
    vec2 muv = mc.xy / mc.w * 0.5 + 0.5 + normal.xz * vec2(0.05, 0.10) * (1.0 - puddle * 0.7);
    float blur = mix(0.055, 0.0025, puddle);
    vec3 refl = sampleMirrorDirect(muv).rgb * 0.28;
    refl += (sampleMirrorDirect(muv + vec2(0.0, blur)).rgb + sampleMirrorDirect(muv - vec2(0.0, blur)).rgb) * 0.22;
    refl += (sampleMirrorDirect(muv + vec2(blur * 0.12, blur * 2.0)).rgb + sampleMirrorDirect(muv - vec2(blur * 0.12, blur * 2.0)).rgb) * 0.14;
    float fr = 0.03 + 0.97 * pow(1.0 - max(dot(normal, viewDir), 0.0), 5.0);
    finalColor += refl * fr * mix(0.42, 1.0, puddle) * material.mirrorOn;
  }`,
    },
  },
};

const sunGpu = 'if (light.kind == LIGHT_DIRECTIONAL) { directLight -= (diffuseWeight * albedoOverPI + specular) * radiance * nDotL * shadow * (1.0 - material.sunVis); }';
/** Рухомі об'єкти: сонце зникає, коли його закриває будинок (видимість рахує фізика променем) */
export const sunVisBit: ShaderBit = {
  name: 'sumySunVis',
  bindings: { material: { sunVis: 'f32' } },
  gpu: { fragment: { lobePerLight: sunGpu } },
  gl: { fragment: { lobePerLight: sunGpu.replace('light.kind', 'light.type') } },
};

/** Одяг пішохода: зона записана в uv.x (шкіра, верх, штани, волосся і взуття) */
export const outfitBit: ShaderBit = {
  name: 'sumyOutfit',
  bindings: { material: { skin: 'vec4<f32>', shirt: 'vec4<f32>', pants: 'vec4<f32>', hair: 'vec4<f32>' } },
  gpu: { fragment: { material: /* wgsl */ `{
    let zone = input.vUV.x * 4.0;
    albedo = select(select(select(material.hair.rgb, material.pants.rgb, zone < 3.0), material.shirt.rgb, zone < 2.0), material.skin.rgb, zone < 1.0);
  }` } },
  gl: { fragment: { material: /* glsl */ `{
    float zone = vUV.x * 4.0;
    albedo = zone < 1.0 ? material.skin.rgb : zone < 2.0 ? material.shirt.rgb : zone < 3.0 ? material.pants.rgb : material.hair.rgb;
  }` } },
};
