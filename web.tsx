import { IconButton } from "@earendil-works/elanor-react";
import { defineFacet, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ArchiveIcon, createPortal, useAction, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections, type RailModel } from "@earendil-works/pi-roam/v1/web/coding";
import { useEffect, useRef, useState } from "react";
import { quickArchive } from "./plugin.ts";

export default defineFacet((_host, self) => {
  self.contribute(CodingRailSections, [{
    slot: "header", part: quickArchive.id("hover"), order: 99, component: HoverArchive,
  }]);
});

type Target = { link: HTMLElement; id: WorkspaceId; controls: HTMLElement };

// The rail has menu contributions but no inline action slot. Use its desktop
// reveal group without replacing the row, its link or its native menu.
function locate(node: EventTarget | null, rail: Element): Target | null {
  if (!(node instanceof Element) || !rail.contains(node)) return null;
  const line = node.closest(":has(> [data-coding-row])");
  const link = line?.querySelector<HTMLElement>(":scope > [data-coding-row]");
  const controls = line?.querySelector<HTMLElement>("[data-coding-more]")?.parentElement;
  const id = link?.dataset.codingRow;
  if (!link || !id || !controls || !line?.querySelector("[data-coding-status]")) return null;
  return { link, id: id as WorkspaceId, controls };
}

function HoverArchive({ model }: { model: RailModel }) {
  const marker = useRef<HTMLSpanElement>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const action = useAction();
  useEffect(() => {
    const rail = marker.current?.closest("[data-coding-rail]");
    if (!rail) return;
    const desktop = window.matchMedia("(hover: hover) and (width >= 48rem)");
    function track(event: Event) {
      if (!(event instanceof PointerEvent) || event.pointerType !== "mouse" || !desktop.matches) return;
      const next = locate(event.target, rail!);
      setTarget(old => old?.controls === next?.controls && old?.id === next?.id ? old : next);
    }
    const clear = () => setTarget(null);
    rail.addEventListener("pointerover", track);
    rail.addEventListener("pointerleave", clear);
    desktop.addEventListener("change", clear);
    return () => {
      rail.removeEventListener("pointerover", track);
      rail.removeEventListener("pointerleave", clear);
      desktop.removeEventListener("change", clear);
    };
  }, []);
  return <>
    <span hidden ref={marker} />
    {action.error && <span role="alert">{action.error}</span>}
    {target && <ButtonFor key={target.id} target={target} model={model} action={action} />}
  </>;
}

const INFO = ["info"] as const;

function ButtonFor({ target, model, action }: {
  target: Target; model: RailModel; action: ReturnType<typeof useAction>;
}) {
  const { id, controls, link } = target;
  const hold = useWorkspace(id, INFO);
  const info = hold.kind === "ready" ? hold.held.data.info : undefined;
  const above = info?.kind === SessionWorkspace.name ? info.parent ?? undefined : undefined;
  const own = model.source.useFacts(id);
  const parent = model.source.useFacts(above);
  const sessions = model.source.useLevel(above, above === undefined ? [] : [above]);
  if (sessions.kind !== "ready" || !controls.isConnected) return null;
  const row = model.level(sessions.value).sessions.find(r => r.workspace === id);
  if (!row) return null;
  const menu = model.menus.menu(row, { own, parent, sessions });
  if (menu.kind !== "ready") return null;
  const archive = menu.end.find(item => item.id === "pi.coding.archive");
  if (archive?.kind !== "run") return null;
  const label = "Archive " + row.name;
  return createPortal(
    <IconButton aria-label={label} title={label} density="compact" hierarchy="tertiary"
      style={{ order: -1 }} disabled={action.pending} data-quick-archive=""
      onClick={event => {
        event.stopPropagation();
        if (link.isConnected && link.dataset.codingRow === id && event.detail < 2)
          void action.run(archive.run);
      }}>
      <ArchiveIcon />
    </IconButton>, controls);
}
