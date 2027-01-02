import * as T from 'three'

// A library owns its textures and materials. Use a separate library per unloadable zone.
export async function openLibrary({ root = new URL('../', import.meta.url), size = 1024 } = {}) {
  const base = new URL(root, document.baseURI)
  const res = await fetch(new URL('catalog.json', base))
  if (!res.ok) throw Error('Catalog unavailable: ' + res.status)
  const catalog = await res.json(),
    cache = new Map(),
    materials = new Set(),
    loader = new T.TextureLoader()
  function load(id, key, tier) {
    const path = 'maps/' + tier + '/' + id + '/' + key + '.jpg'
    if (!cache.has(path))
      cache.set(
        path,
        loader
          .loadAsync(new URL(path, base).href)
          .then((t) => {
            t.wrapS = t.wrapT = T.RepeatWrapping
            t.colorSpace = key === 'base' ? T.SRGBColorSpace : T.NoColorSpace
            t.anisotropy = 4
            return t
          })
          .catch((e) => {
            cache.delete(path)
            throw e
          }),
      )
    return cache.get(path)
  }
  async function material(
    id,
    {
      projection = 'world',
      tier = size,
      tile,
      repeat = [1, 1],
      wet = 0,
      strength = 1,
      lightPatch = null,
    } = {},
  ) {
    const spec = catalog.find((c) => c.id === id)
    if (!spec || ![256, 1024].includes(tier)) throw Error('Unknown material or tier: ' + id + ' ' + tier)
    const [map, n, orm] = await Promise.all(['base', 'normal', 'orm'].map((k) => load(id, k, tier)))
    const m = new T.MeshStandardMaterial({
      map,
      roughnessMap: orm,
      metalnessMap: orm,
      aoMap: orm,
      metalness: 1,
    })
    m.name = id
    if (projection === 'uv') {
      m.normalMap = n
      m.normalScale.setScalar(strength)
      if (repeat.some((v) => v !== 1)) {
        const copy = (t) => {
          const c = t.clone()
          c.repeat.set(...repeat)
          c.needsUpdate = true
          return c
        }
        m.map = copy(map)
        m.normalMap = copy(n)
        m.aoMap = m.metalnessMap = m.roughnessMap = copy(orm)
        m.addEventListener('dispose', () => [m.map, m.normalMap, m.aoMap].forEach((t) => t.dispose()))
      }
      m.roughness = 1 - 0.79 * wet
      m.color.setScalar(1 - 0.36 * wet)
    } else {
      project(m, n, tile ?? spec.tileMeters, wet, strength, lightPatch)
    }
    materials.add(m)
    return m
  }
  return {
    catalog,
    material,
    dispose() {
      for (const m of materials) m.dispose()
      for (const t of cache.values())
        t.then(
          (tex) => tex.dispose(),
          () => {},
        )
      materials.clear()
      cache.clear()
    },
  }
}

// World-aligned triplanar detail for stationary meshes. Blend tangent slopes, not RGB normals.
function project(m, n, tile, wet, strength, patch) {
  const uniforms = {
    caveNormal: { value: n },
    tileM: { value: tile },
    wetness: { value: wet },
    detail: { value: strength },
    growth: { value: new T.Vector4(...(patch ?? [0, 0, 0, -1])) },
  }
  m.userData.cave = uniforms
  m.customProgramCacheKey = () => 'grotto-tri-180'
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader =
      'varying vec3 caveP;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `
    #include <project_vertex>
    vec4 cp = vec4(transformed,1.);
    #ifdef USE_INSTANCING
      cp = instanceMatrix * cp;
    #endif
    caveP = (modelMatrix * cp).xyz;`,
      )
    s.fragmentShader =
      `
   varying vec3 caveP;
   uniform sampler2D caveNormal;
   uniform float tileM,wetness,detail;
   uniform vec4 growth;
   vec3 triRead(sampler2D tex,vec3 p,vec3 w){
    return texture2D(tex,p.zy).rgb*w.x+texture2D(tex,p.xz).rgb*w.y+texture2D(tex,p.xy).rgb*w.z;
   }
   vec2 slope(vec2 uv){
    vec3 v=texture2D(caveNormal,uv).xyz*2.-1.;
    return v.xy/max(.38,v.z);
   }
  ` +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
   vec3 P=caveP/tileM;
   vec3 N=inverseTransformDirection(normalize(vNormal),viewMatrix);
   #ifdef DOUBLE_SIDED
    N*=gl_FrontFacing?1.:-1.;
   #endif
   vec3 W=pow(abs(N),vec3(4.));W/=dot(W,vec3(1.));
   vec3 packedCave=triRead(roughnessMap,P,W);
   vec3 stone=triRead(map,P,W);
   float breakup=sin(caveP.x*2.4+caveP.z)*sin(caveP.y*3.1+caveP.z*1.4);
   diffuseColor.rgb*=stone*(1.+.095*breakup)*(1.-.36*wetness);
   if(growth.w>0.){
    float d=distance(caveP,growth.xyz)/growth.w+.18*breakup+.42*stone.r;
    float moss=1.-smoothstep(.45,1.,d);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.58,.085)*(.08+stone.g),moss*.91);
   }
  `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
   float roughnessFactor=mix(roughness*packedCave.g,.09+.06*packedCave.g,wetness);
  `,
        )
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*packedCave.b;')
        .replace(
          '#include <normal_fragment_maps>',
          `
   vec2 sx=slope(P.zy), sy=slope(P.xz), sz=slope(P.xy);
   vec3 D=W.x*vec3(0.,sx.y,sx.x)+W.y*vec3(sy.x,0.,sy.y)+W.z*vec3(sz,0.);
   normal=normalize(mat3(viewMatrix)*(N+detail*(D-dot(D,N)*N)));
  `,
        )
        .replace(
          '#include <aomap_fragment>',
          T.ShaderChunk.aomap_fragment.replace('texture2D( aoMap, vAoMapUv ).r', 'packedCave.r'),
        )
  }
}
