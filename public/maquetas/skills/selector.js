const PAGINAS = [
  ["original", "Original"],
  ["impeccable", "impeccable"],
  ["tipografia", "better-typography"],
  ["movimiento", "animate"],
];

const nav = document.createElement("nav");
nav.setAttribute("aria-label", "Variantes");
nav.style.cssText =
  "position:fixed;inset:auto 0 0;z-index:9;display:flex;gap:6px;padding:10px;background:#fff;border-top:1px solid #bbb;overflow-x:auto";
nav.innerHTML = PAGINAS.map(([id, nombre], i) => {
  const actual = location.pathname.endsWith(`/${id}.html`);
  return `<a href="${id}.html"${actual ? ' aria-current="page"' : ""} style="font:600 14px/44px system-ui;padding:0 14px;border:1px solid #999;border-radius:8px;white-space:nowrap;text-decoration:none;${i ? "" : "margin-left:auto;"}${i === PAGINAS.length - 1 ? "margin-right:auto;" : ""}${actual ? "background:#111;color:#fff" : "background:#fff;color:#111"}">${nombre}</a>`;
}).join("");
document.body.append(nav);
nav.querySelector("[aria-current]")?.scrollIntoView({ inline: "center", block: "nearest" });
