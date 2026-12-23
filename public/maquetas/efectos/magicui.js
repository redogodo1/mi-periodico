// Plain HTML ports of two Magic UI components (MIT, see magicui.LICENSE):
// noise-texture.tsx and marquee.tsx, https://github.com/magicuidesign/magicui
import { NOTICIAS } from "./noticias.js";

export function grano(k) {
  const capas = [...k.querySelectorAll(".cover, .leer, .in")].map((hoja) => {
    hoja.insertAdjacentHTML(
      "beforeend",
      `<svg class="grano" aria-hidden="true"><filter id="ruido"><feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="4" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="linear" slope="1.6" intercept="-.3"/><feFuncG type="linear" slope="1.6" intercept="-.3"/><feFuncB type="linear" slope="1.6" intercept="-.3"/></feComponentTransfer></filter><rect width="100%" height="100%" filter="url(#ruido)"/></svg>`
    );
    return hoja.lastElementChild;
  });
  return () => capas.forEach((capa) => capa.remove());
}

export function cinta(k) {
  const grupo = NOTICIAS.slice(1).map((n) => `<span><b>${n[0]}</b> ${n[1]}</span>`).join("");
  const tira = document.createElement("div");
  tira.className = "cinta";
  tira.tabIndex = 0;
  tira.setAttribute("role", "region");
  tira.setAttribute("aria-label", "Titulares de la edición");
  tira.innerHTML = `<div>${grupo}</div><div aria-hidden="true">${grupo}</div>`;
  k.prepend(tira);
  return () => tira.remove();
}
