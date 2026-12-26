import * as m from "@shared/i18n/messages.generated";
import { type CSSProperties, type PointerEvent, useLayoutEffect, useRef, useState } from "react";
import appIcon from "../../../../../penny/assets/app-icon.svg";
import { nearest, SIDE, type Spot, spotOf, tieBetween } from "../../../../../penny/tree/layout";
import { pathTo } from "../../../../../penny/tree/model";
import type { IdeaTree } from "./useIdeaTree";

/** The painted ball alone, as PennyMark draws it. */
const BALL = `${appIcon}#svgView(viewBox(137,136,750,750))`;

/** The whole tree drawn, for the eye and the pointer alone: a screen reader reads the plain list beside it. */
export function TreePicture({ idea, focusRows }: { idea: IdeaTree; focusRows: () => void }) {
  const { layout, tree, lit, ties, growing, mode, asked } = idea;
  const picture = useRef<SVGSVGElement>(null);
  const names = useRef<HTMLDivElement>(null);
  useClearNames(names, layout);

  const litSpots = lit.flatMap((row) => spotOf(tree, layout, row.id) ?? []);
  const on = new Set(litSpots.flatMap((spot) => pathTo(tree, spot.row.id).map((row) => row.id)));
  const tied = ties.flatMap((row) => spotOf(tree, layout, row.id) ?? []);
  const tiedIds = new Set(tied.map((spot) => spot.row.id));
  const from = litSpots[0];
  const waits = asked && mode === "whole" ? spotOf(tree, layout, asked.row)?.row.id : undefined;

  const under = (event: PointerEvent): Spot | null => {
    const name = (event.target as Element).closest<HTMLElement>("[data-penny-name]");
    if (name) return layout.spots.find((spot) => spot.row.id === name.dataset.pennyName) ?? null;
    const box = picture.current?.getBoundingClientRect();
    if (!box) return null;
    const by = SIDE / box.width;
    return nearest(layout, (event.clientX - box.left) * by, (event.clientY - box.top) * by);
  };

  return (
    <div
      className="penny-tree-pic"
      data-dim={lit.length > 0 ? "" : undefined}
      data-grow={growing ? "" : undefined}
      onPointerMove={(event) => event.pointerType !== "touch" && idea.point(under(event))}
      onPointerLeave={() => idea.point(null)}
      onPointerUp={(event) => {
        if (event.button !== 0 || (event.target as Element).closest("[data-penny-idea]")) return;
        focusRows();
        const spot = under(event);
        if (spot) idea.press(spot);
      }}
    >
      <svg ref={picture} viewBox={`0 0 ${SIDE} ${SIDE}`} aria-hidden="true">
        {layout.twigs.map((twig) => (
          <path
            key={twig.id}
            className="penny-twig-line"
            d={twig.path}
            pathLength={1}
            strokeWidth={twig.width}
            data-on={on.has(twig.id) ? "" : undefined}
            style={{ "--depth": twig.depth } as CSSProperties}
          />
        ))}
        {from
          ? tied
              .filter((spot) => spot !== from)
              .map((spot) => (
                <path key={spot.row.id} className="penny-tie" d={tieBetween(from, spot)} />
              ))
          : null}
        {layout.spots.map((spot, index) =>
          spot.count > 0 || (spot.depth === 0 && index > 0) ? (
            <circle
              key={spot.row.id}
              className="penny-dot"
              cx={spot.x}
              cy={spot.y}
              r={spot.size || 4}
              data-on={on.has(spot.row.id) ? "" : undefined}
              data-tied={tiedIds.has(spot.row.id) ? "" : undefined}
              data-waits={spot.row.id === waits ? "" : undefined}
              {...(spot.count > 0
                ? {
                    "data-penny-leaf": spot.row.id,
                    "data-title": spot.row.title,
                    "data-count": spot.count,
                    "data-state":
                      spot.count > 1 && idea.builtUnder(spot.row.id) === spot.count
                        ? "built"
                        : spot.count > 1
                          ? "open"
                          : idea.stateOf(spot.row),
                  }
                : { "data-trunk": "" })}
              style={{ "--depth": spot.depth } as CSSProperties}
            />
          ) : null,
        )}
        {layout.spots
          .filter((spot) => spot.row.id === idea.sel)
          .map((spot) => (
            <circle
              key="ring"
              className="penny-ring"
              cx={spot.x}
              cy={spot.y}
              r={(spot.size || 4) + 5}
            />
          ))}
      </svg>
      <div ref={names} aria-hidden="true">
        {layout.names.map(({ row, x, y, out }) => (
          <span
            key={row.id}
            className="penny-name"
            data-penny-name={row.id}
            data-title={row.title}
            data-on={on.has(row.id) ? "" : undefined}
            style={
              {
                left: `${(x / SIDE) * 100}%`,
                top: `${(y / SIDE) * 100}%`,
                "--out-x": out.x,
                "--out-y": out.y,
              } as CSSProperties
            }
          >
            {row.title}
          </span>
        ))}
      </div>
      <button
        type="button"
        className="penny-seed"
        data-penny-idea=""
        aria-expanded={mode === "trees"}
        aria-keyshortcuts="P"
        aria-label={m.pennyTreeSwitchTree({
          name: idea.project?.name ?? tree.top?.title ?? m.pennyTreeNoProject(),
        })}
        onClick={() => idea.list("trees")}
      >
        <img src={BALL} alt="" draggable={false} />
        <span>{tree.top?.title}</span>
      </button>
    </div>
  );
}

/**
 * Hides each branch's name that would cover one before it or the words beside
 * the tree, measured as the font drew them: pointing at the branch still
 * shows it.
 */
function useClearNames(names: { current: HTMLDivElement | null }, drawn: unknown): void {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const picture = names.current?.parentElement;
    if (!picture) return;
    const watch = new ResizeObserver(() => setWidth(picture.clientWidth));
    watch.observe(picture);
    return () => watch.disconnect();
  }, [names]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: measured again for each drawing and each width
  useLayoutEffect(() => {
    const tree = names.current?.closest("[data-penny-tree]");
    const stage = tree?.getBoundingClientRect();
    const beside = tree?.querySelector(".penny-column")?.getBoundingClientRect();
    const kept: DOMRect[] = beside ? [beside] : [];
    for (const name of names.current?.querySelectorAll<HTMLElement>("[data-penny-name]") ?? []) {
      const box = name.getBoundingClientRect();
      const covered = kept.some(
        (other) =>
          box.left < other.right &&
          other.left < box.right &&
          box.top < other.bottom &&
          other.top < box.bottom,
      );
      const outside = stage !== undefined && (box.left < stage.left || box.top < stage.top);
      name.toggleAttribute("data-crowded", covered || outside);
      if (!covered && !outside) kept.push(box);
    }
  }, [drawn, width]);
}
