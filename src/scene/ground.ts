/** Pasture colour as a function of world position; blades and soil both use it. */
export const PASTURE_GLSL = /* glsl */ `
vec3 pastureColor(vec2 p) {
  float broad = texture2D(tNoise, p * 0.017 + 0.21).r;
  float mid = texture2D(tNoise, p * 0.093 + 0.37).r;
  float fine = texture2D(tNoise, p * 0.41).g;
  vec3 deep = vec3(0.045, 0.092, 0.018);
  vec3 fresh = vec3(0.118, 0.205, 0.032);
  vec3 olive = vec3(0.185, 0.205, 0.05);
  vec3 straw = vec3(0.36, 0.3, 0.13);
  vec3 col = mix(deep, fresh, smoothstep(0.28, 0.66, mid));
  col = mix(col, olive, smoothstep(0.42, 0.7, broad) * 0.62);
  col = mix(col, straw, smoothstep(0.56, 0.86, fine) * smoothstep(0.35, 0.75, broad) * 0.5);
  return col;
}
`

/** Soil, ruts and pasture shading; expects `vZone` and `vPasture` in scope. */
export const GROUND_SURFACE = {
  fragmentColor: /* glsl */ `
    vec2 gp = vWPos.xz;
    float gd = length(vWPos - cameraPosition);
    float gMid = texture2D(tNoise, gp * 0.23).g;
    float gFine = texture2D(tNoise, gp * 1.35).g;
    float gGrit = texture2D(tNoise, gp * 5.3).g;
    vec3 earth = mix(vec3(0.155, 0.096, 0.055), vec3(0.262, 0.176, 0.106), gFine * 0.72 + gGrit * 0.28);
    earth *= 0.74 + 0.5 * gMid;
    vec3 tilled = mix(vec3(0.062, 0.037, 0.022), vec3(0.165, 0.102, 0.06), gGrit * 0.45 + gFine * 0.55);
    vec3 grassy = vPasture * mix(0.6 + 0.24 * gGrit, 0.96, smoothstep(12.0, 50.0, gd));
    // Far slopes: patchwork of plots, hedges and tree cover.
    if (gd > 46.0) {
      float plots = texture2D(tNoise, gp * vec2(0.0042, 0.0075)).b;
      float canopy = texture2D(tNoise, gp * 0.035).g;
      vec3 slopes = mix(vec3(0.03, 0.058, 0.016), vec3(0.1, 0.155, 0.035), smoothstep(0.3, 0.75, plots));
      slopes = mix(slopes, vec3(0.2, 0.19, 0.075), smoothstep(0.72, 0.9, plots) * 0.6);
      grassy = mix(grassy, slopes * (0.45 + 0.9 * canopy), smoothstep(46.0, 85.0, gd));
    }
    float edge = (gFine - 0.5) * 0.7 + (gMid - 0.5) * 0.5;
    float soilW = smoothstep(0.38, 0.62, vZone.x + edge * 0.4);
    float pathW = smoothstep(0.32, 0.72, vZone.y + edge * 0.75);
    float yardW = smoothstep(0.4, 0.8, vZone.z + edge * 0.9);
    vec3 ground = mix(grassy, earth * 1.08, yardW * 0.88);
    ground = mix(ground, earth, pathW);
    ground = mix(ground, tilled, soilW);
    diffuseColor.rgb = ground;
    float bare = max(max(soilW, pathW), yardW);
    surfaceAO = mix(mix(0.62, 0.95, smoothstep(14.0, 50.0, gd)), 0.9, bare);`,
  fragmentNormal: /* glsl */ `
    {
      float fade = 1.0 - smoothstep(14.0, 44.0, gd);
      if (fade > 0.0) {
        float hx = texture2D(tNoise, (gp + vec2(0.02, 0.0)) * 1.35).g;
        float hz = texture2D(tNoise, (gp + vec2(0.0, 0.02)) * 1.35).g;
        vec3 bump = vec3(gFine - hx, 0.0, gFine - hz) * mix(0.35, 1.5, max(soilW, pathW)) * fade;
        normal = normalize(normal + (viewMatrix * vec4(bump, 0.0)).xyz);
      }
    }`,
}
