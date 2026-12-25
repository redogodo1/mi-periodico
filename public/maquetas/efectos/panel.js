// Our own split-flap board for the date and slot, written from scratch
const LETRAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:";
const EDICIONES = ["MAR 22 DIC 06:30", "LUN 21 DIC 18:40"];

export function panel(k) {
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");
  let actual = 0;
  const caja = document.createElement("div");
  caja.className = "panel";
  caja.innerHTML = `<p><span class="solo-voz" aria-live="polite"></span><span class="fichas" aria-hidden="true">${EDICIONES[0]
    .split(" ")
    .map((palabra) => `<span>${"<i></i>".repeat(palabra.length)}</span>`)
    .join("")}</span></p><button type="button">Cambiar de edición</button>`;
  k.querySelector(".cover").after(caja);
  const fichas = [...caja.querySelectorAll("i")];

  function mostrar() {
    const letras = [...EDICIONES[actual].replaceAll(" ", "")];
    caja.querySelector(".solo-voz").textContent = EDICIONES[actual];
    fichas.forEach((ficha, i) => {
      clearInterval(ficha.reloj);
      if (quieto.matches || ficha.textContent === letras[i]) {
        ficha.textContent = letras[i];
        return;
      }
      let vueltas = 4 + i;
      ficha.reloj = setInterval(() => {
        vueltas -= 1;
        ficha.textContent = vueltas ? LETRAS[Math.floor(Math.random() * LETRAS.length)] : letras[i];
        ficha.animate([{ transform: "rotateX(80deg)" }, { transform: "none" }], { duration: 60, easing: "ease-out" });
        if (!vueltas) clearInterval(ficha.reloj);
      }, 65);
    });
  }
  caja.querySelector("button").onclick = () => {
    actual = (actual + 1) % EDICIONES.length;
    mostrar();
  };
  mostrar();
  return () => {
    fichas.forEach((ficha) => clearInterval(ficha.reloj));
    caja.remove();
  };
}
