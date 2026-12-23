import { kiosco } from "./kiosco.js";
import { cinta, grano } from "./magicui.js";
import { panel } from "./panel.js";
import { poster, trama } from "./papel.js";

const EFECTOS = [
  { id: "grano", nombre: "Grano de papel", origen: "magicui", poner: grano },
  { id: "cinta", nombre: "Cinta de titulares", origen: "magicui", poner: cinta },
  { id: "trama", nombre: "Trama de imprenta", origen: "paper-design", poner: trama, foto: true },
  { id: "poster", nombre: "Póster doblado", origen: "paper-design", poner: poster, foto: true },
  { id: "panel", nombre: "Panel de aeropuerto", origen: "propio", poner: panel },
];

const portada = document.getElementById("p");
const aviso = document.getElementById("aviso");
const mandos = document.getElementById("mandos");
kiosco(portada);

mandos.innerHTML = EFECTOS.map(
  (e) => `<label><input type="checkbox" value="${e.id}"><span>${e.nombre}<small>${e.origen}</small></span></label>`
).join("");
const casilla = (id) => mandos.querySelector(`[value=${id}]`);

async function aplicar(efecto) {
  const quiere = casilla(efecto.id).checked;
  if (!quiere) {
    efecto.quitar?.();
    efecto.quitar = null;
    return;
  }
  if (efecto.quitar || efecto.cargando) return;
  efecto.cargando = true;
  try {
    efecto.quitar = await efecto.poner(portada);
  } catch (error) {
    aviso.textContent = error.message;
    casilla(efecto.id).checked = false;
  }
  efecto.cargando = false;
  // Switched off while the photo was loading
  if (!casilla(efecto.id).checked) await aplicar(efecto);
}

async function cambiar(efecto) {
  aviso.textContent = "";
  // Both shaders repaint the same photo, so only one can be on
  if (efecto.foto && casilla(efecto.id).checked) {
    for (const otro of EFECTOS.filter((e) => e.foto && e !== efecto)) {
      casilla(otro.id).checked = false;
      await aplicar(otro);
    }
  }
  await aplicar(efecto);
  const activos = EFECTOS.filter((e) => casilla(e.id).checked).map((e) => e.id);
  history.replaceState(null, "", `#${activos.join(",")}`);
}

for (const efecto of EFECTOS) casilla(efecto.id).onchange = () => cambiar(efecto);
const pedidos = location.hash.slice(1).split(",");
for (const efecto of EFECTOS.filter((e) => pedidos.includes(e.id))) {
  casilla(efecto.id).checked = true;
  await cambiar(efecto);
}
