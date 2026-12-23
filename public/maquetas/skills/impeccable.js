import { ARTICULO, NOTICIAS } from "./noticias.js";

const [portada, ...resto] = NOTICIAS;
const pie = (n) => `<span class="sec">${n[0]}</span>`;
const NOTAS = ["Me sobra", "Regular", "Bien", "Muy bien", "Quiero más"];

document.getElementById("p").innerHTML = `
<header>
  <h1>El Diario Personal</h1>
  <p>Martes 22 de diciembre, edición de las 06:30</p>
  <nav aria-label="Secciones">${NOTICIAS.map((n, i) => `<a href="#n${i}">${n[0]}</a>`).join("")}</nav>
</header>
<section class="lead" id="n0">
  <div class="tele"><img src="${portada[3]}" alt=""></div>
  <div><h2><a href="#leer">${portada[1]}</a></h2><p>${portada[2]}</p>${pie(portada)}</div>
</section>
<section class="dos">${resto.slice(0, 2).map((n, i) => `<article id="n${i + 1}"><div class="tele"><img src="${n[3]}" alt="" loading="lazy"></div><h3>${n[1]}</h3><p>${n[2]}</p>${pie(n)}</article>`).join("")}</section>
<section class="hoja lista">${resto.slice(2).map((n, i) => `<article id="n${i + 3}"><div class="tele"><img src="${n[3]}" alt="" loading="lazy"></div><div><h3>${n[1]}</h3><p>${n[2]}</p>${pie(n)}</div></article>`).join("")}</section>
<article class="hoja leer" id="leer"><h2>${portada[1]}</h2>${ARTICULO}
  <fieldset><legend>¿Quieres más noticias como esta?</legend><div class="mandos">${NOTAS.map((t, i) => `<label><input type="radio" name="nota" value="${i + 1}"><span>${i + 1}</span>${t}</label>`).join("")}</div></fieldset>
</article>`;
