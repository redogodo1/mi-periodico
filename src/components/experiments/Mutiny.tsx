"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowRight, DoorOpen, Megaphone } from "lucide-react";
import type { MutinyView } from "@/lib/experiments/mutiny";
import type { Article } from "@/lib/types";
import { scrollBehavior } from "@/lib/motion";
import { useCoverImage } from "../newspaper/useCoverImage";
import type { ClientExperiment, CoverProps, ExperimentProps } from "./types";
import { EmptyChair, MutinyCrowd, Portrait } from "./MutinyCrowd";
import css from "./Mutiny.module.css";

type Riot = NonNullable<MutinyView["mutiny"]>;
type Notice = MutinyView["notices"][number];

const day = (iso: string) =>
  new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));
const names = new Intl.ListFormat("es", { type: "conjunction" });
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The mutiny the reader walked out of. Kept between editions, but a reload brings the mutineers back. */
let walkedOut: string | null = null;

/** Two painted lines on a bed sheet, each one stretched to the full width like wood type. */
function Banner({ lines }: { lines: [string, string] }) {
  const filterId = useId();
  let y = 62;
  const rows = lines.map((text) => {
    const size = Math.min(236, 2000 / text.length);
    y += size * 0.74;
    const row = { text, size, y };
    y += 34;
    return row;
  });
  const bottom = y + 26;
  return (
    <svg viewBox={`0 0 1000 ${bottom + 14}`} className={css.sheet} aria-hidden="true">
      <defs>
        <filter id={filterId} x="-2%" y="-10%" width="104%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.022 0.03" numOctaves="2" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="12" />
        </filter>
      </defs>
      <path d="M0 0l44 34M1000 0l-44 34" stroke="currentColor" strokeWidth="5" />
      <path
        d={`M22 22Q260 44 500 34T978 20L988 ${bottom - 12}Q760 ${bottom + 12} 510 ${bottom - 2}T14 ${bottom + 4}Z`}
        fill="var(--bg-surface)"
      />
      <path
        d={`M180 38Q170 ${bottom / 2} 188 ${bottom}M520 34Q532 ${bottom / 2} 512 ${bottom}M824 30Q812 ${bottom / 2} 830 ${bottom}`}
        fill="none"
        stroke="var(--border-color)"
        strokeWidth="5"
      />
      <g filter={`url(#${filterId})`} fontWeight="900" fontFamily="var(--font-sans), sans-serif">
        {rows.map(({ text, size, y: baseline }, i) => (
          <text
            key={text}
            x="70"
            y={baseline}
            fontSize={size}
            textLength="860"
            lengthAdjust="spacingAndGlyphs"
            fill={i ? "var(--accent-text)" : "var(--text-primary)"}
          >
            {text}
          </text>
        ))}
      </g>
    </svg>
  );
}

function Proof({ riot }: { riot: Riot }) {
  const { evidence, section } = riot;
  const columns =
    evidence.kind === "bias"
      ? [
          {
            figure: String(evidence.favorite.marked),
            title: evidence.favorite.name,
            text: `noticias con premio: ${names.format(
              [
                evidence.favorite.high && plural(evidence.favorite.high, "nota alta", "notas altas"),
                evidence.favorite.likes && `${evidence.favorite.likes} me gusta`,
                evidence.favorite.saves && plural(evidence.favorite.saves, "guardada", "guardadas"),
              ].filter((part) => typeof part === "string")
            )}.`,
          },
          {
            figure: "0",
            title: section.name,
            text: `de ${evidence.published} publicadas. Ni una nota, ni un me gusta, ni una guardada.`,
          },
        ]
      : [
          { figure: "1.º", title: evidence.favorite.name, text: "abre esta edición." },
          {
            figure: `${evidence.position}.º`,
            title: section.name,
            text: `es el puesto de su primera noticia, de ${evidence.total} que trae la edición.`,
          },
        ];
  return (
    <div>
      <h3 className="text-xs font-bold uppercase tracking-wider">
        {evidence.kind === "bias" ? `La prueba · Últimos ${evidence.days} días` : "La prueba · Esta edición"}
      </h3>
      <dl className="mt-1 grid grid-cols-2 border-y-[3px]" style={{ borderColor: "var(--text-primary)" }}>
        {columns.map(({ figure, title, text }, i) => (
          <div key={title} className={`py-2 ${i ? "border-l-[3px] pl-3" : "pr-3"}`} style={{ borderColor: "var(--text-primary)" }}>
            <dt className="text-sm font-bold leading-tight">{title}</dt>
            <dd>
              <span
                className="font-editorial mt-2 block text-6xl font-bold leading-none tabular-nums tracking-tight sm:text-7xl"
                style={{ color: i ? "var(--accent-text)" : undefined }}
              >
                {figure}
              </span>
              <span className="mt-1 block text-[13px] leading-snug" style={{ color: "var(--text-secondary)" }}>{text}</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs" style={{ color: "var(--text-muted)" }}>
        {evidence.kind === "bias"
          ? "Qué noticias abres no lo sabemos: el periódico no lo apunta. Esto es solo lo que has marcado."
          : "Este motín lo has provocado tú desde Preferencias. Contra ti no tenemos nada, así que hemos contado lo que hay en la página."}
      </p>
    </div>
  );
}

function SeizedStory({ article, lead, onOpen }: { article: Article; lead: boolean; onOpen: () => void }) {
  const { src, imgProps } = useCoverImage(article);
  return (
    <article
      onClick={onOpen}
      className={`group cursor-pointer ${css.paper} ${lead && src ? "grid sm:grid-cols-2" : ""} ${lead ? "md:col-span-2" : ""}`}
    >
      {src && lead && (
        <img key={src} {...imgProps} alt="" referrerPolicy="no-referrer" className="aspect-[16/9] h-full w-full object-cover sm:aspect-auto sm:max-h-80" />
      )}
      <div className="p-4 sm:p-5">
        <h3 className={`font-editorial font-bold leading-tight ${lead ? "text-2xl sm:text-3xl" : "text-xl"}`}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen();
            }}
            className="cursor-pointer text-left group-hover:underline"
          >
            {article.title}
          </button>
        </h3>
        <p className="mt-2 line-clamp-3 text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          {article.subtitle}
        </p>
      </div>
    </article>
  );
}

function SeizedStories({ articles, onOpen }: { articles: Article[]; onOpen: (article: Article) => void }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {articles.map((article, i) => (
        // An odd one out at the end also takes the whole row
        <SeizedStory key={article.id} article={article} lead={i === 0 || (articles.length % 2 === 0 && i === articles.length - 1)} onOpen={() => onOpen(article)} />
      ))}
    </div>
  );
}

function Takeover({
  riot,
  days,
  rival,
  stories,
  openArticle,
  act,
  onLeave,
}: { riot: Riot; days: number; rival: string | undefined; stories: Article[]; onLeave: () => void } & Pick<CoverProps, "act" | "openArticle">) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const { section, signers } = riot;

  async function decide(choice: "pact" | "fired") {
    setBusy(true);
    setError(await act({ type: "decide", id: riot.id, choice }));
    setBusy(false);
  }

  return (
    <section aria-labelledby={titleId} className={css.takeover}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-bold uppercase leading-tight tracking-wider">
          Ficción
          <span className="block font-medium normal-case tracking-normal">Las noticias de abajo son de verdad.</span>
        </p>
        <button type="button" onClick={onLeave} className={css.exit}>
          <DoorOpen className="size-4 shrink-0" aria-hidden="true" /> <span className="max-sm:hidden">Ver la portada normal</span><span className="sm:hidden">Portada normal</span>
        </button>
      </div>

      <div className="mt-5 text-center">
        <p className="font-editorial relative inline-block text-2xl font-bold sm:text-4xl">
          <s className="no-underline">El Diario Personal</s>
          <svg viewBox="0 0 300 40" preserveAspectRatio="none" className="absolute inset-x-[-4%] top-0 h-full w-[108%]" aria-hidden="true">
            <path d="M4 24L292 13 18 30 296 20" fill="none" stroke="var(--bg-surface)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </p>
        <p className="-rotate-2 text-lg font-black uppercase tracking-tight sm:text-2xl">El diario de la redacción</p>
      </div>

      <div className="mt-4 grid items-start gap-x-8 gap-y-6 lg:grid-cols-[7fr_5fr]">
        <div>
          <h2 id={titleId} className="sr-only">Motín en la portada: {riot.banner.join(" ").toLowerCase()}</h2>
          <Banner lines={riot.banner} />
          <MutinyCrowd
            people={signers.map((s) => s.id)}
            pose="riot"
            turn={riot.banner[0].length}
            bobClass={css.bob}
            className="mx-auto mt-2 w-full max-w-md sm:max-w-none"
          />
          <h3 className="sr-only">Firman</h3>
          <ul className={`${css.paper} mx-auto grid max-w-md grid-cols-3 gap-2 px-2 py-3 text-center sm:max-w-none sm:px-4`}>
            {signers.map((s) => (
              <li key={s.id} className="min-w-0 leading-tight">
                <p className="font-editorial text-base font-bold italic leading-tight sm:text-xl">{s.name}</p>
                <p className="mt-1 text-xs" style={{ color: "var(--text-secondary)" }}>{s.job}</p>
                <p className="mt-1 text-xs font-bold" style={{ color: "var(--accent-text)" }}>{s.record}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className={`${css.paper} ${css.tape} ${css.manifesto} space-y-4 p-5 pt-7 sm:p-6 sm:pt-8`}>
          <div>
            <p className="font-editorial text-3xl font-bold leading-none">Manifiesto</p>
            <p className="font-editorial mt-3 text-lg leading-snug">{riot.manifesto}</p>
          </div>
          <Proof riot={riot} />
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider">Exigimos</h3>
            <ol className="font-editorial mt-1 list-decimal space-y-0.5 pl-5 text-base leading-snug">
              <li>Abrir portada {days} días con {riot.topic}.</li>
              {riot.demands.map((demand) => <li key={demand}>{demand}</li>)}
            </ol>
          </div>
          <p className="font-editorial text-base italic leading-snug" style={{ color: "var(--text-secondary)" }}>{riot.memory}</p>

          <p className="border-t pt-4 text-sm leading-snug" style={{ borderColor: "var(--border-color)" }}>
            <b>Lo que contestes va en serio{riot.provoked && ", aunque el motín lo hayas provocado tú"}:</b> cambia el orden de tus próximas ediciones, sin quitar ninguna noticia.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <button type="button" disabled={busy} onClick={() => decide("pact")} className={css.choice} style={{ backgroundColor: "var(--accent)", color: "var(--on-accent)" }}>
              <span className="text-lg font-black leading-tight">Tenéis razón</span>
              <span className="text-xs leading-snug">{section.name} abre las ediciones de los próximos {days} días{rival && `, en lugar de ${rival}`}.</span>
            </button>
            <button type="button" disabled={busy} onClick={() => decide("fired")} className={css.choice} style={{ backgroundColor: "var(--bg-surface)" }}>
              <span className="text-lg font-black leading-tight">A la calle</span>
              <span className="text-xs leading-snug">{section.name} va al final {days} días. Luego vuelven.</span>
            </button>
          </div>
          {error && <p role="alert" className="text-sm font-semibold" style={{ color: "var(--danger)" }}>{error}</p>}
        </div>
      </div>

      <div className="relative mt-10">
        <h3 className="mb-3 text-2xl font-black uppercase leading-none tracking-tight sm:text-3xl">
          En primera, por las malas: {section.name}
        </h3>
        <SeizedStories articles={stories} onOpen={openArticle} />
        <button type="button" onClick={onLeave} className={`${css.exit} mt-6`}>
          Ver la portada normal, con todo en su sitio <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

/** Right after the reader decides, on the edition where it happened. */
function Outcome({ riot, stories, openArticle }: { riot: Riot; stories: Article[]; openArticle: CoverProps["openArticle"] }) {
  const pact = riot.status === "pact";
  const until = riot.until ? day(riot.until) : "";
  return (
    <section className={`${css.paper} border-t-[6px]`} style={{ borderColor: "var(--accent)" }}>
      <div className="grid items-end gap-4 p-5 pb-0 sm:p-7 sm:pb-0 md:grid-cols-[1fr_minmax(0,22rem)]">
        <div className="space-y-3 md:pb-7">
          <p className={css.stamp}>{pact ? "Concedido" : "Despedidos"}</p>
          <h2 className="font-editorial text-3xl font-bold leading-tight sm:text-4xl">
            {pact ? "Habéis ganado. Devolved la portada." : "Tres sillas vacías y un silencio raro"}
          </h2>
          {pact ? (
            <p className="text-base leading-relaxed">
              {riot.over ? `El acuerdo para que ${riot.section.name} abriera las ediciones terminó el ${until}.` : `${riot.section.name} abrirá las próximas ediciones hasta el ${until}.`} Las otras dos peticiones quedan «en estudio»: {riot.demands
                .map((d) => d.charAt(0).toLowerCase() + d.slice(1).replace(/\.$/, ""))
                .join("; ")}.
            </p>
          ) : (
            <>
              <p className="text-base leading-relaxed">{riot.farewell}</p>
              <p className="text-base leading-relaxed">
                {riot.over
                  ? `Ya han vuelto, y ${riot.section.name} ha dejado de ir al final.`
                  : `${riot.section.name} irá al final de las próximas ediciones hasta el ${until}, sin perder ninguna noticia. Después volverán. Con qué cara, no lo sabemos.`}
              </p>
            </>
          )}
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>Ficción · El motín. El cambio de orden sí es de verdad{!riot.over && ", y se para apagando el experimento en Preferencias"}.</p>
        </div>
        <MutinyCrowd people={riot.signers.map((s) => s.id)} pose={pact ? "deal" : "fired"} className="mx-auto w-full max-w-xs md:max-w-none" />
      </div>
      {pact && stories.length > 0 && (
        <div className="border-t p-5 sm:p-7" style={{ borderColor: "var(--border-color)", backgroundColor: "var(--bg-subtle)" }}>
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider">Un adelanto del acuerdo: {riot.section.name} en primera</h3>
          <SeizedStories articles={stories} onOpen={openArticle} />
        </div>
      )}
    </section>
  );
}

function noticeText(n: Notice): string {
  if (n.kind === "pact") {
    return n.moved
      ? `Abre esta edición porque dijiste «tenéis razón». El acuerdo dura hasta el ${day(n.until)}.`
      : `Esta edición no traía ninguna noticia de ${n.target} que poner en primera. El acuerdo dura hasta el ${day(n.until)}.`;
  }
  if (n.kind === "empty") {
    return n.moved
      ? `Despediste a ${names.format(n.people.map((p) => p.name))}. Sus noticias están al final, completas; las graves no se mueven. Vuelven a partir del ${day(n.until)}.`
      : `Despediste a ${names.format(n.people.map((p) => p.name))}. Esta edición no traía nada suyo que mandar al final. Vuelven a partir del ${day(n.until)}.`;
  }
  if (!n.applied) return "Has adelantado su regreso, así que esta edición conserva el orden que tenía.";
  if (n.kind === "letter") {
    return n.moved ? `Se estrena abriendo esta edición con ${n.target} y ha devuelto ${n.takes}.` : `Ha devuelto ${n.takes}. Esta edición no la abre: la portada estaba prometida o no traía noticia de ${n.target} que poner en primera.`;
  }
  return n.moved
    ? `Por rencor ha mandado ${n.target} al final de esta edición. Están todas las noticias, y en la próxima se le pasa.`
    : "Quería desordenarte la portada, pero hoy no ha encontrado cómo.";
}

const NOTICE_TITLES: Record<Notice["kind"], (n: Notice) => string> = {
  pact: (n) => (n.moved ? `${n.section}, en primera por acuerdo` : `${n.section} tiene un acuerdo y nada que enseñar`),
  empty: (n) => `La mesa de ${n.section} está vacía`,
  letter: (n) => `${n.people[0].name} vuelve con carta de recomendación`,
  grudge: (n) => `${n.people[0].name} ha vuelto, y se acuerda de todo`,
};

function NoticeCard({ notice: n }: { notice: Notice }) {
  const back = n.kind === "letter" || n.kind === "grudge";
  return (
    <section className={`${css.paper} ${n.kind === "letter" ? css.airmail : "border-l-[6px]"} flex items-center gap-4 p-4 sm:gap-6 sm:p-5`} style={{ borderColor: "var(--accent)" }}>
      {n.kind === "empty" ? (
        <EmptyChair className="h-20 w-18 shrink-0 self-start sm:h-24" />
      ) : (
        <Portrait id={n.people[0].id} pose={n.kind === "grudge" ? "grudge" : "deal"} className={`w-16 shrink-0 self-start ${back ? "sm:w-28" : "sm:w-20"}`} />
      )}
      <div className="min-w-0 space-y-2">
        <h2 className={`font-editorial font-bold leading-tight ${back ? "text-2xl sm:text-3xl" : "text-xl"}`}>{NOTICE_TITLES[n.kind](n)}</h2>
        {n.text &&
          (n.from ? (
            <blockquote className="font-editorial text-lg italic leading-snug">
              «{n.text}»
              <footer className="mt-1 text-sm not-italic" style={{ color: "var(--text-secondary)" }}>La dirección de {n.from}, periódico inventado</footer>
            </blockquote>
          ) : (
            <p className="font-editorial text-lg leading-snug">{n.text}</p>
          ))}
        <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>{noticeText(n)}</p>
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>Ficción · El motín</p>
      </div>
    </section>
  );
}

function Cover({ data, act, articles, openArticle, children }: CoverProps) {
  const view = data as MutinyView | null;
  const [left, setLeft] = useState(walkedOut);
  const top = useRef<HTMLDivElement>(null);
  const riot = view?.mutiny ?? null;
  const scene = !riot ? "none" : riot.status !== "open" ? riot.status : left === riot.id ? "left" : "riot";
  const news = view && `${riot?.id} ${scene} ${view.notices.length}`;
  const shownNews = useRef(news);

  // The button that was pressed is gone, so focus and scroll go to what replaced it
  useEffect(() => {
    if (shownNews.current === news) return;
    const loading = shownNews.current === null;
    shownNews.current = news;
    // Nothing happened: the data of an edition the reader has just picked arrived, and they are still in the selector
    if (loading) return;
    // "Preferencias" keeps the focus while it is open
    if (!document.querySelector('[role="dialog"]')) top.current?.focus({ preventScroll: true });
    top.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
  }, [news]);

  // With a filter on, the reader is looking for something: this is not the front page
  if (!view || articles.length !== view.total) return children;

  const stories = articles.filter((a) => riot?.storyIds.includes(a.id));
  const leave = (id: string | null) => {
    walkedOut = id;
    setLeft(id);
  };

  return (
    <div ref={top} tabIndex={-1} className="scroll-mt-50 space-y-6 outline-none sm:scroll-mt-32">
      {riot && scene === "riot" ? (
        <Takeover riot={riot} days={view.days} rival={view.desk.pacts.find((p) => p.section !== riot.section.name)?.section} stories={stories} openArticle={openArticle} act={act} onLeave={() => leave(riot.id)} />
      ) : (
        <>
          {scene === "left" && (
            <button
              type="button"
              onClick={() => leave(null)}
              className="flex min-h-11 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left text-sm font-bold"
              style={{ backgroundColor: "var(--accent)", color: "var(--on-accent)" }}
            >
              <Megaphone className="size-5 shrink-0 -rotate-12" aria-hidden="true" />
              <span className="flex-1">Se oyen golpes detrás de la portada. La redacción espera respuesta.</span>
              <span className="shrink-0 underline">Volver al motín</span>
            </button>
          )}
          {riot && riot.status !== "open" && !view.notices.some((n) => n.mutinyId === riot.id) && <Outcome riot={riot} stories={stories} openArticle={openArticle} />}
          {view.notices.map((n) => <NoticeCard key={n.id} notice={n} />)}
          {children}
        </>
      )}
    </div>
  );
}

function Settings({ data, act }: ExperimentProps) {
  const view = data as MutinyView | null;
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const desk = view?.desk;

  async function run(type: "provoke" | "recall", done: string) {
    setBusy(true);
    setResult(null);
    const error = await act({ type });
    setResult(error ? { ok: false, text: error } : { ok: true, text: done });
    setBusy(false);
  }

  return (
    <div className="space-y-3 border-t pt-3 text-sm" style={{ borderColor: "var(--border-color)" }}>
      {desk && (
        <ul className="space-y-1.5 text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          {desk.fired.map((f) => (
            <li key={f.section + f.until}><b>En la calle:</b> {names.format(f.names)}. Vuelven en la primera edición a partir del {day(f.until)}.</li>
          ))}
          {desk.pacts.map((p) => (
            <li key={p.section + p.until}><b>Acuerdo:</b> {p.section} abre portada hasta el {day(p.until)}.</li>
          ))}
          <li>
            {desk.nextRealAt
              ? `El próximo motín espontáneo no llegará antes del ${day(desk.nextRealAt)}, y solo si les das motivos.`
              : "Se amotinan solos cuando premias mucho una sección y nunca marcas otra."}
          </li>
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => run("provoke", "Han tomado la portada. Cierra este panel para verla.")}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 px-4 text-sm font-bold disabled:opacity-60"
          style={{ backgroundColor: "var(--accent)", color: "var(--on-accent)" }}
        >
          <Megaphone className="size-4 -rotate-12" aria-hidden="true" /> Provocar un motín
        </button>
        {Boolean(desk?.fired.length) && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run("recall", "Ya están en la puerta. Cierra este panel para verlos.")}
            className="inline-flex min-h-11 cursor-pointer items-center border-2 px-4 text-sm font-bold disabled:opacity-60"
            style={{ borderColor: "var(--text-primary)" }}
          >
            Adelantar su regreso
          </button>
        )}
      </div>
      <p className="text-xs" style={{ color: "var(--text-muted)" }}>
        Lo provocas en la edición que tienes abierta y no gasta el turno del motín espontáneo. Lo que decidas sí cambia el orden de las próximas ediciones, salvo de las que abran con una noticia grave.
      </p>
      <p role="status" className="text-sm font-semibold empty:hidden" style={{ color: result && !result.ok ? "var(--danger)" : "var(--accent-text)" }}>
        {result?.text}
      </p>
    </div>
  );
}

export const mutiny: ClientExperiment = { Cover, Settings };
