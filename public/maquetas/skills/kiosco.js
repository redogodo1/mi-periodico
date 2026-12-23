import { ARTICULO, NOTICIAS } from "./noticias.js";

const COLORES = ["#e3001b", "#0073b7", "#e6007e", "#00853e", "#7a2a8c", "#d14900", "#0073b7"];

// The front page every variant starts from: the "Revista de kiosco" mockup plus one article to read
export function kiosco(el) {
  el.classList.add("k");
  el.innerHTML = `<div class="cover"><img src="${NOTICIAS[0][3]}" alt=""><h1>El Diario Personal</h1><div class="seal">0 €<small>y sin póster</small></div><div class="main"><h2>¡Killzone 2, nativo en PC!</h2><br><p>En 4K, sin emulación y sin límite de refresco</p></div><div class="lines"><div><b>365 millones</b>Doomsday arrasa en su estreno</div><div><b>Carmack contra Ferrari</b>Así acabó en la lista negra</div><div><b>Copa del Rey</b>Ya hay cruces en La Fonteta</div></div></div><article class="leer"><h2>${NOTICIAS[0][1]}</h2>${ARTICULO}<button type="button" aria-pressed="false">Me gusta</button></article><div class="in">${NOTICIAS.slice(1).map((n,i)=>`<article style="--h:${COLORES[i]}"><div class="im"><img src="${n[3]}" alt=""></div><span class="sc" title="Importancia">${n[4]}</span><span class="tag">${n[0]}</span><h3>${n[1]}</h3><p>${n[2]}</p></article>`).join("")}</div>`;
  el.querySelector(".leer button").onclick = (e) =>
    e.currentTarget.setAttribute("aria-pressed", String(e.currentTarget.getAttribute("aria-pressed") !== "true"));
}
