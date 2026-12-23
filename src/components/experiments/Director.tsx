"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Caveat } from "next/font/google";
import type { DirectorView, Election, FallenView, Persona, Scene } from "@/lib/experiments/director-state";
import { scrollBehavior } from "@/lib/motion";
import { DirectorPortrait, WALL } from "./DirectorPortrait";
import type { ArticleExtraProps, ClientExperiment, CoverProps, ExperimentProps } from "./types";
import css from "./director.module.css";

// Only fetched when something written by hand is on screen
const hand = Caveat({ subsets: ["latin"], weight: ["500", "700"], display: "swap", preload: false });

type Of<K extends Scene["kind"]> = Extract<Scene, { kind: K }>;
type Act = ExperimentProps["act"];
type Open = (articleId: string) => void;

const lower = (post: string) => post.toLowerCase();
const theDirector = (post: string) => (post === "Directora" ? "la directora" : "el director");
const listed = (items: string[]) => new Intl.ListFormat("es").format(items);

/** Runs an action and keeps its error and whether it is on its way. */
function useAction(act: Act) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(action: unknown) {
    setBusy(true);
    const problem = await act(action);
    setError(problem);
    setBusy(false);
    return problem === null;
  }
  return { busy, error, run };
}

const Problem = ({ text }: { text: string | null }) =>
  text && <p role="alert" className={`alert-error ${css.problem}`}>{text}</p>;

function Signature({ name }: { name: string }) {
  return (
    <div className={`${hand.className} ${css.signature}`}>
      {name}
      <svg viewBox="0 0 220 26" aria-hidden="true" preserveAspectRatio="none">
        <path pathLength={1} d="M4 14 C60 2 140 4 206 8 C214 10 196 16 150 15 C110 14 70 18 92 22 C104 24 122 20 130 16" />
      </svg>
    </div>
  );
}

function Rehearsal({ act }: { act: Act }) {
  const { busy, error, run } = useAction(act);
  return (
    <div className={css.rehearsal}>
      <p><strong>Ensayo general.</strong> Nada de esto ha pasado. Al deshacerlo, cada cual vuelve a su silla.</p>
      <button type="button" disabled={busy} onClick={() => run({ type: "undo" })}>Deshacer el ensayo</button>
      <Problem text={error} />
    </div>
  );
}

function OpenArticle({ id, open, children }: { id: string; open: Open; children: ReactNode }) {
  return <button type="button" className={css.link} onClick={() => open(id)}>{children}</button>;
}

function EditorialLine({ scene, open }: { scene: Of<"editorial">; open: Open }) {
  const { director, moved, opening } = scene;
  const count = (list: string[]) => `${list.length} ${list.length === 1 ? "noticia" : "noticias"}`;
  return (
    <dl className={css.lineage}>
      <div>
        <dt>Da más peso a</dt>
        <dd>{listed(director.up)}</dd>
      </div>
      <div>
        <dt>Da menos peso a</dt>
        <dd>{listed(director.down)}</dd>
      </div>
      <div>
        <dt>{moved ? "En esta portada" : "Si hubiera ordenado esta portada"}</dt>
        <dd>
          {moved
            ? `Ha dado más peso a ${count(moved.up)} y menos a ${count(moved.down)}.${moved.up[0] ? ` Entre las que ganan, «${moved.up[0]}».` : ""}`
            : opening && (opening.same ? "Abriría con la misma noticia." : <>Abriría con <OpenArticle id={opening.articleId} open={open}>«{opening.title}»</OpenArticle>.</>)}
        </dd>
      </div>
      <div>
        <dt>Manías</dt>
        <dd>{director.manias.join(". ")}.</dd>
      </div>
    </dl>
  );
}

/** Only drawn on narrow screens, where the news would end up too far down. */
const Unfold = ({ unfolded, setUnfolded }: { unfolded: boolean; setUnfolded(value: boolean): void }) => (
  <button type="button" className={css.unfold} aria-expanded={unfolded} onClick={() => setUnfolded(!unfolded)}>
    {unfolded ? "Recoger" : "Seguir leyendo"}
  </button>
);

function Editorial({ scene, act, open, headingRef }: { scene: Of<"editorial">; act: Act; open: Open; headingRef: React.Ref<HTMLHeadingElement> }) {
  const { director, piece, notes, arrival, omen } = scene;
  const [unfolded, setUnfolded] = useState(false);
  const { busy, error, run } = useAction(act);
  const time = !scene.ruling
    ? "Ya no está entre nosotros"
    : scene.editions
      ? `Desde el ${scene.since} · ${scene.editions} ${scene.editions === 1 ? "edición" : "ediciones"}`
      : `Desde el ${scene.since} · Recién llegad${director.post === "Directora" ? "a" : "o"}`;

  return (
    <section className={`${css.editorial} ${arrival ? css.arriving : ""}`} aria-labelledby="director-title">
      <header className={css.strip}>
        <span className={css.stripName}>{arrival ? "Toma de posesión" : "Editorial"}</span>
        <span>Opinión de un personaje inventado</span>
      </header>

      {arrival && (
        <p className={css.verdict}>
          {arrival.by === "reader"
            ? <><b>{director.name}</b> gana con el 100 % de los votos. Era uno, y era el tuyo.</>
            : <>Nadie votó, así que la redacción lo ha echado a pajitas. Sale <b>{director.name}</b>.</>}
          {arrival.legacy && <> En la mesa sigue {arrival.legacy}, de {arrival.predecessor}. Nadie lo ha querido mover.</>}
        </p>
      )}

      <div className={css.sheet}>
        <div className={css.who}>
          <div className={css.frame}><DirectorPortrait id={director.id} alt={`Retrato de ${director.name}`} mourning={!scene.ruling} /></div>
          <div className={css.plate}>
            <strong>{director.name}</strong>
            <span>{director.post}</span>
            <small>{time}</small>
          </div>
        </div>

        <div className={css.text}>
          <h2 id="director-title" ref={headingRef} tabIndex={-1} className="font-editorial">{piece.title}</h2>
          <div className={`font-editorial ${css.prose} ${unfolded ? css.unfolded : ""}`}>
            {piece.body.map((paragraph, i) => <p key={i}>{paragraph}</p>)}
          </div>
          <Unfold unfolded={unfolded} setUnfolded={setUnfolded} />
          <div className={unfolded ? undefined : css.folded}>
            <Signature name={director.name} />
            {scene.canAsk && (
              <div className={css.drawer}>
                <p>Este editorial es del cajón, para los días sin inspiración.</p>
                <button type="button" disabled={busy} onClick={() => run({ type: "write" })}>
                  {busy ? "Está escribiendo. No le hables…" : "Pídele uno sobre esta edición"}
                </button>
              </div>
            )}
            <Problem text={error} />
          </div>
        </div>

        <aside className={`${hand.className} ${css.margin} ${unfolded ? css.unfolded : ""}`} aria-label={`Notas al margen de ${director.name}`}>
          {omen && (
            <div className={css.omen}>
              <b>Tablón de la redacción</b>
              <p>{omen}</p>
            </div>
          )}
          {notes.map((note) => (
            <button key={note.articleId} type="button" className={css.note} onClick={() => open(note.articleId)}>
              <span>{note.text}</span>
              <small>{note.title}</small>
            </button>
          ))}
          {!notes.length && !omen && <p className={css.noNotes}>Hoy, el margen en blanco.</p>}
        </aside>
      </div>

      <details className={css.more}>
        <summary>Su línea y sus manías</summary>
        <EditorialLine scene={scene} open={open} />
      </details>
    </section>
  );
}

function Will({ clauses, deceased }: { clauses: string[]; deceased: FallenView }) {
  const [broken, setBroken] = useState(false);
  const paper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (broken) paper.current?.focus({ preventScroll: true });
  }, [broken]);
  if (!broken) {
    return (
      <button type="button" className={css.envelope} onClick={() => setBroken(true)}>
        <span className={css.seal} aria-hidden="true">{deceased.name[0]}</span>
        <span>
          <b className="font-editorial">Testamento de {deceased.name}</b>
          <small>Para abrir después de que me vaya. Romper el lacre.</small>
        </span>
      </button>
    );
  }
  return (
    <div ref={paper} tabIndex={-1} className={css.testament} aria-label={`Testamento de ${deceased.name}`} role="group">
      <h3 className="font-editorial">Testamento</h3>
      <ol className={hand.className}>
        {clauses.map((clause) => <li key={clause}>{clause}</li>)}
      </ol>
      <Signature name={deceased.name} />
    </div>
  );
}

function Ballot({ election, act, open, onElected }: { election: Election; act: Act; open: Open; onElected(): void }) {
  const [choice, setChoice] = useState<Persona["id"] | null>(null);
  const [dropping, setDropping] = useState(false);
  const { busy, error, run } = useAction(act);
  const chosen = election.candidates.find((c) => c.id === choice);

  async function vote() {
    setDropping(true);
    // Long enough to see the ballot fall
    const [ok] = await Promise.all([run({ type: "vote", candidate: choice }), new Promise((done) => setTimeout(done, 900))]);
    setDropping(false);
    if (ok) onElected();
  }

  return (
    <div className={css.election}>
      <h3 className="font-editorial">El sillón está vacío. Todavía templado.</h3>
      <p className={css.electionLead}>
        Tres candidatos y un solo elector: tú. Quien gane ordenará las próximas portadas.
        Si no votas, manda el ficus de la entrada, y dentro de {election.remaining === 1 ? "una edición programada" : `${election.remaining} ediciones programadas`} elige la redacción.
      </p>
      <details className={css.booth}>
        <summary>
          <span className={css.faces} aria-hidden="true">
            {election.candidates.map((c) => <span key={c.id} style={{ background: WALL[c.id] }}><DirectorPortrait id={c.id} alt="" /></span>)}
          </span>
          <span>Ver candidatos y votar</span>
        </summary>
        <fieldset className={css.posters} disabled={busy || dropping}>
          <legend className="sr-only">Candidatos a dirigir el periódico</legend>
          {election.candidates.map((c) => (
            <div key={c.id} className={css.poster} style={{ "--wall": WALL[c.id] } as CSSProperties}>
              <label>
                <input type="radio" name="director-candidate" value={c.id} checked={choice === c.id} onChange={() => setChoice(c.id)} />
                <span className={css.posterFace}><DirectorPortrait id={c.id} alt="" /></span>
                <span className={css.posterText}>
                  <span className={`font-editorial ${css.slogan}`}>{c.slogan}</span>
                  <b>{c.name}</b>
                  <small>{c.past}</small>
                </span>
                <span className={css.box} aria-hidden="true"><svg viewBox="0 0 40 40"><path pathLength={1} d="M7 8 L33 33" /><path pathLength={1} d="M33 6 L8 34" /></svg></span>
              </label>
              <ul>
                {c.promises.map((promise) => <li key={promise}>{promise}.</li>)}
                <li>Subirá {listed(c.up)}. Bajará {listed(c.down)}.</li>
              </ul>
              {c.opening && (
                <p className={css.effect}>
                  {c.opening.same
                    ? `Hoy abriría con la misma noticia y cambiaría el peso de ${c.opening.moves}.`
                    : <>Hoy abriría con <OpenArticle id={c.opening.articleId} open={open}>«{c.opening.title}»</OpenArticle></>}
                </p>
              )}
            </div>
          ))}
        </fieldset>
        <div className={css.urn}>
          <svg viewBox="0 0 140 130" aria-hidden="true">
            <g className={dropping ? css.falling : css.waiting} data-ready={chosen ? "" : undefined}>
              <rect x="46" y="2" width="48" height="34" rx="2" /><path d="M54 14 h32 M54 22 h22" />
            </g>
            <path className={css.urnBox} d="M12 46 H128 V122 H12 Z" /><path className={css.urnLid} d="M6 38 H134 V50 H6 Z" /><path className={css.urnSlot} d="M40 43 H100" />
            <text x="70" y="93" textAnchor="middle">URNA</text>
          </svg>
          <button type="button" className={css.primary} disabled={!chosen || busy || dropping} onClick={vote}>
            {dropping ? "Recontando un voto…" : chosen ? `Votar a ${chosen.name}` : "Elige una papeleta"}
          </button>
        </div>
        <Problem text={error} />
      </details>
    </div>
  );
}

function Death({ scene, act, open, onElected }: { scene: Of<"death">; act: Act; open: Open; onElected(): void }) {
  const { deceased } = scene;
  const [unfolded, setUnfolded] = useState(false);
  return (
    <section className={css.mourning} aria-labelledby="director-title">
      <div className={css.obituary}>
        <div className={css.wake}>
          <div className={css.frame}><DirectorPortrait id={deceased.id} alt={`Retrato de ${deceased.name}, con crespón negro`} mourning /></div>
          <blockquote className="font-editorial">{deceased.epitaph}</blockquote>
        </div>
        <div>
          <p className={css.kicker}>Edición de luto · Personaje inventado, cifras reales</p>
          <h2 id="director-title" className="font-editorial">Ha muerto {theDirector(deceased.post)}</h2>
          <p className={`font-editorial ${css.deceased}`}>{deceased.name}<small>{deceased.dates}</small></p>
          <div className={`font-editorial ${css.eulogy} ${unfolded ? css.unfolded : ""}`}>
            {deceased.obituary.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          </div>
          <Unfold unfolded={unfolded} setUnfolded={setUnfolded} />
          <dl className={css.figures}>
            <div><dd>{deceased.editions}</dd><dt>{deceased.editions === 1 ? "edición firmada" : "ediciones firmadas"}</dt></div>
            <div><dd>{deceased.articles}</dd><dt>{deceased.articles === 1 ? "noticia publicada" : "noticias publicadas"}</dt></div>
            <div><dd>{deceased.votes}</dd><dt>{deceased.votes === 1 ? "reacción tuya" : "reacciones tuyas"}</dt></div>
          </dl>
        </div>
      </div>
      <Will clauses={scene.will} deceased={deceased} />
      {scene.election && <Ballot election={scene.election} act={act} open={open} onElected={onElected} />}
    </section>
  );
}

function Interim({ scene, act, open, onElected }: { scene: Of<"interim">; act: Act; open: Open; onElected(): void }) {
  return (
    <section className={css.editorial} aria-labelledby="director-title">
      <header className={css.strip}>
        <span className={css.stripName}>Dirección en funciones</span>
        <span>Ficción de la redacción</span>
      </header>
      <div className={css.regent}>
        <div className={css.frame}><DirectorPortrait id="ficus" alt="Retrato del ficus de la entrada, con pajarita" /></div>
        <div className="font-editorial">
          <h2 id="director-title">Dirige {scene.name.toLowerCase()}</h2>
          {scene.body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          <small>Desde que falta {scene.deceased.name}, {lower(scene.deceased.post)} de esta casa.</small>
        </div>
      </div>
      {scene.election && <Ballot election={scene.election} act={act} open={open} onElected={onElected} />}
    </section>
  );
}

function Gallery({ fallen, current }: { fallen: FallenView[]; current: string | null }) {
  const [shown, setShown] = useState<number | null>(null);
  const selected = shown === null ? null : fallen[shown];
  return (
    <details className={css.gallery}>
      <summary>Galería de retratos de la redacción ({fallen.length})</summary>
      <ul>
        {fallen.map((f, i) => (
          <li key={f.name}>
            <button type="button" aria-expanded={shown === i} onClick={() => setShown(shown === i ? null : i)}>
              <span className={css.frame}><DirectorPortrait id={f.id} alt="" mourning /></span>
              <b>{f.name}</b>
              <small>{f.dates}</small>
            </button>
          </li>
        ))}
        {current && (
          <li className={css.reserved}>
            <span className={css.frame}><span>Reservado</span></span>
            <b>{current}</b>
            <small>Pasa por delante deprisa</small>
          </li>
        )}
      </ul>
      {selected && (
        <div className={`font-editorial ${css.memory}`} aria-live="polite">
          <h3>{selected.name}: «{selected.epitaph}»</h3>
          {selected.obituary.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        </div>
      )}
    </details>
  );
}

function Cover({ data, act, articles, openArticle, children }: CoverProps) {
  const view = data as DirectorView | null;
  const heading = useRef<HTMLHeadingElement>(null);
  const [elected, setElected] = useState(0);
  useEffect(() => {
    if (!elected) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest("section")?.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
  }, [elected]);

  // Somebody who filters by section is looking for news, not for the director
  if (!view?.scene || articles.length < view.total) return children;
  const { scene } = view;
  const open: Open = (id) => {
    const article = articles.find((a) => a.id === id);
    if (article) openArticle(article);
  };
  const common = { act, open, onElected: () => setElected((count) => count + 1) };

  return (
    <>
      <div className={css.desk}>
        {view.rehearsal && <Rehearsal act={act} />}
        {scene.kind === "editorial" && <Editorial key={`${scene.director.name}${scene.fresh}`} scene={scene} act={act} open={open} headingRef={heading} />}
        {scene.kind === "death" && <Death scene={scene} {...common} />}
        {scene.kind === "interim" && <Interim scene={scene} {...common} />}
        {view.gallery.length > 0 && <Gallery fallen={view.gallery} current={view.current} />}
      </div>
      {children}
    </>
  );
}

function ArticleExtra({ article, data }: ArticleExtraProps) {
  const scene = (data as DirectorView | null)?.scene;
  const note = scene?.kind === "editorial" && scene.notes.find((n) => n.articleId === article.id);
  if (!note) return null;
  return (
    <aside className={css.aside}>
      <DirectorPortrait id={scene.director.id} alt="" mourning={!scene.ruling} />
      <div>
        <p className={hand.className}>{note.text}</p>
        <small>Nota al margen de {scene.director.name}, {lower(scene.director.post)}. Opinión de un personaje inventado.</small>
      </div>
    </aside>
  );
}

function Settings({ data, act }: ExperimentProps) {
  const view = data as DirectorView | null;
  const { busy, error, run } = useAction(act);
  const [done, setDone] = useState<string | null>(null);
  if (!view) return null;

  const button = (label: string, action: unknown, result: string) => (
    <button type="button" disabled={busy} onClick={async () => setDone((await run(action)) ? result : null)}>{label}</button>
  );
  return (
    <div className={css.settings}>
      <p>{view.vacant ? "El sillón está vacío. La urna espera en la portada." : `Dirige ${view.current}. De salud, dice que bien.`}</p>
      <div className={css.trial}>
        <b>Ensayo, para probar sin esperar semanas</b>
        <p>Trabaja con una copia. El director de verdad y las próximas ediciones no se enteran.</p>
        <div>
          {!view.vacant && button("Adelantar su muerte", { type: "rehearse", step: "death" }, "Ha ocurrido. Cierra Preferencias y mira la portada.")}
          {!view.vacant && button("Ver un presagio", { type: "rehearse", step: "omen" }, "Hay algo nuevo en el tablón, junto al editorial.")}
          {view.vacant && button("Que no vote nadie", { type: "rehearse", step: "interim" }, "El ficus ha tomado asiento en la portada.")}
          {view.rehearsal && button("Deshacer el ensayo", { type: "undo" }, "Todo como estaba. Aquí no ha pasado nada.")}
        </div>
        {done && !error && <p role="status">{done}</p>}
        <Problem text={error} />
      </div>
    </div>
  );
}

export const director: ClientExperiment = { Cover, ArticleExtra, Settings };
