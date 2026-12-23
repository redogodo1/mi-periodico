// Two image filters from Paper Shaders (Apache-2.0, see shaders.LICENSE) on the cover photo only
import * as P from "./shaders.js";
import { NOTICIAS } from "./noticias.js";

const color = P.getShaderColorFromString;
// A phone has no use for the 8 million pixels the library draws by default
const MAX_PIXELES = 1_500_000;

// WebGL can only read photos whose site sends Access-Control-Allow-Origin
function cargar(url) {
  return new Promise((resolve, reject) => {
    const foto = new Image();
    foto.crossOrigin = "anonymous";
    foto.referrerPolicy = "no-referrer";
    foto.onload = () => resolve(foto);
    foto.onerror = () => reject(new Error("La web de esta foto no deja usarla en WebGL. Se queda la foto normal."));
    foto.src = url;
  });
}

async function filtrar(k, fragmento, uniforms, mipmaps) {
  const u_image = await cargar(NOTICIAS[0][3]);
  const u_noiseTexture = P.getShaderNoiseTexture();
  await u_noiseTexture.decode();
  const capa = document.createElement("div");
  capa.className = "filtro";
  k.querySelector(".cover > img").after(capa);
  const medidas = { ...P.defaultObjectSizing, fit: "cover", scale: 1 };
  const tamano = Object.fromEntries(Object.entries(medidas).map(([nombre, valor]) => [`u_${nombre}`, valor]));
  tamano.u_fit = P.ShaderFitOptions[medidas.fit];
  try {
    const montaje = new P.ShaderMount(capa, fragmento, { u_image, u_noiseTexture, ...tamano, ...uniforms }, undefined, 0, 0, 1, MAX_PIXELES, mipmaps);
    return () => {
      montaje.dispose();
      capa.remove();
    };
  } catch (error) {
    capa.remove();
    throw error;
  }
}

export const trama = (k) =>
  filtrar(k, P.halftoneCmykFragmentShader, {
    u_colorBack: color("#fbfaf5"),
    u_colorC: color("#00b4ff"),
    u_colorM: color("#fc519f"),
    u_colorY: color("#ffd800"),
    u_colorK: color("#231f20"),
    u_size: 0.2,
    u_contrast: 1.1,
    u_softness: 0.6,
    u_grainSize: 0.5,
    u_grainMixer: 0,
    u_grainOverlay: 0,
    u_gridNoise: 0.2,
    u_floodC: 0,
    u_floodM: 0,
    u_floodY: 0,
    u_floodK: 0,
    u_gainC: 0.2,
    u_gainM: 0.1,
    u_gainY: 0.2,
    u_gainK: 0,
    u_type: P.HalftoneCmykTypes.ink,
  });

export const poster = (k) =>
  filtrar(
    k,
    P.paperTextureFragmentShader,
    {
      u_isImage: true,
      u_colorBack: color("#ffffff"),
      u_colorPaper: color("#ffffff"),
      u_colorShadow: color("#8c8c8c"),
      u_blending: 1,
      u_distortion: 0.35,
      u_clip: false,
      u_angle: 300,
      u_seed: 4,
      u_roughness: 0.4,
      u_roughnessSize: 0.5,
      u_roughnessRows: 0,
      u_fiber: 0.4,
      u_fiberSize: 0.5,
      u_folds: 1,
      u_foldSizeX: 0.5,
      u_foldSizeY: 0.5,
      u_foldOffsetX: 0,
      u_foldOffsetY: 0,
      u_wrinkles: 0.6,
      u_wrinkleSize: 0.65,
      u_crumples: 0.3,
      u_crumpleCount: 6,
      u_drops: 0,
    },
    ["u_image"]
  );
