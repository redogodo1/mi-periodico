import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { groupBySection, launchStatus } from "@/lib/experiments/shape-rules";
import { useCoverImage } from "../../newspaper/useCoverImage";
import { consoleFont } from "./fonts";
import { Headline, Marks, nth, type ShapeProps } from "./parts";
import css from "./launch.module.css";

const STATUS = {
  held: { label: "En espera", note: "El lanzamiento no ha salido cuando tocaba. Lo cuenta la noticia." },
  flown: { label: "En vuelo", note: "La misión ha avanzado. Lo cuenta la noticia." },
  none: { label: "En seguimiento", note: "La sala sigue la misión." },
};

// Points of the curve below, in percentages of the screen
const WAYPOINTS = [
  { x: 10.5, y: 57.0 },
  { x: 30.0, y: 37.6 },
  { x: 54.5, y: 25.3 },
  { x: 78.5, y: 15.6 },
];

const two = (n: number) => String(n).padStart(2, "0");

/** Real time since the edition closed. Empty until the browser takes over, so the server's clock never shows. */
function MissionClock({ since }: { since: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setInterval(() => setNow(Date.now()), calm ? 60_000 : 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = now === null ? null : Math.max(0, Math.floor((now - Date.parse(since)) / 1000));
  const text =
    seconds === null || !Number.isFinite(seconds)
      ? "--:--:--"
      : `${two(Math.floor(seconds / 3600))}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
  return (
    <div className={css.clock}>
      <p role="timer">T+{text}</p>
      <span>desde el cierre de la edición</span>
    </div>
  );
}

/** The edition as mission control: the climb on the main screen and one console per section. */
export function LaunchCover({ edition, hero, rest, open, marks }: ShapeProps) {
  const { src, imgProps } = useCoverImage(hero);
  const status = STATUS[launchStatus(hero) ?? "none"];
  const climbing = rest.slice(0, WAYPOINTS.length);
  const consoles = groupBySection(rest.slice(WAYPOINTS.length));

  return (
    <div className={`${css.room} ${consoleFont.className}`}>
      <div className={css.panel}>
        <MissionClock since={edition.createdAt} />
        <div className={css.status} data-status={launchStatus(hero) ?? "none"}>
          <i aria-hidden />
          <p>{status.label}</p>
          <span>{status.note}</span>
        </div>
      </div>

      <article className={css.screen}>
        {src && (
          <div className={css.feed}>
            <img key={src} {...imgProps} alt="" referrerPolicy="no-referrer" />
          </div>
        )}
        <div className={css.brief}>
          <h2><Headline article={hero} open={open} /></h2>
          <p>{hero.subtitle}</p>
          <Marks className={css.glassMarks}>{marks(hero)}</Marks>
        </div>
      </article>

      {climbing.length > 0 && (
        <section className={css.climb} aria-label="Las siguientes por importancia">
          <svg viewBox="0 0 1000 420" preserveAspectRatio="none" aria-hidden>
            <path className={css.ground} d="M0 408 H1000" />
            <path className={css.path} d="M0 408 C 40 300, 110 215, 180 190 S 480 118, 620 92 S 900 50, 1000 44" />
          </svg>
          <ol>
            {climbing.map((a, i) => (
              <li key={a.id} style={{ ...nth(i), "--x": `${WAYPOINTS[i].x}%`, "--y": `${WAYPOINTS[i].y}%` } as CSSProperties}>
                <span>{a.sectionName}</span>
                <h3><Headline article={a} open={open} /></h3>
                <Marks className={css.glassMarks}>{marks(a)}</Marks>
              </li>
            ))}
          </ol>
        </section>
      )}

      {consoles.length > 0 && (
        <section>
          <div className={css.pollHead}>
            <h2>Sondeo de la sala</h2>
            <p>Una consola dice «adelante» si todas sus noticias están contrastadas, y «con dudas» si lleva algún rumor.</p>
          </div>
          <div className={css.consoles}>
            {consoles.map((g, i) => {
              const doubtful = g.articles.some((a) => a.verificationStatus === "rumor");
              return (
                <section key={g.slug} className={css.console} style={nth(i)}>
                  <header>
                    <h3>{g.name}</h3>
                    <p data-doubtful={doubtful || undefined}>{doubtful ? "Con dudas" : "Adelante"}</p>
                  </header>
                  <ul>
                    {g.articles.map((a) => (
                      <li key={a.id}>
                        <Headline article={a} open={open} />
                        <Marks>{marks(a)}</Marks>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
