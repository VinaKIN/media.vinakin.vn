import { ArrowUpRight, Warehouse, Store } from "lucide-react";
import type { MouseEvent } from "react";
import { emptyNetwork, selectedSite, visibleSites } from "../logic/network";
import type { Context } from "../Center";
import { NetworkTools } from "./NetworkEditor";

// Sơ đồ mạng lưới theo thành phố. Các điểm không đại diện cho tọa độ chấm công.
export const silhouette =
  "M9 19 15 10 23 17 30 15 35 21 41 18 45 22 52 16 54 10 60 11 64 4 73 7 79 16 85 15 91 9 99 15 98 23 105 31 120 37 115 42 102 43 97 49 90 49 88 56 82 57 78 68 72 74 74 79 81 85 83 92 94 99 101 108 112 113 113 117 120 123 126 139 127 150 131 157 126 168 120 173 108 178 101 179 96 185 89 186 86 193 74 198 69 207 63 206 65 192 58 186 52 185 54 180 64 178 70 173 78 174 84 169 82 160 93 157 97 150 94 139 99 133 99 122 95 114 90 110 86 102 78 100 74 94 60 87 55 80 45 77 56 69 64 69 61 62 50 57 49 51 39 49 33 53 25 47 31 41 27 34 21 34 15 25Z";
export function NetworkMap({
  selected,
  onReselect,
  ctx,
}: {
  selected?: string;
  onReselect?: () => void;
  ctx?: Context;
}) {
  const sites = visibleSites(ctx?.book.network);
  const showLabels = sites.length===3 && emptyNetwork().sites.every(s=>sites.some(x=>x.id===s.id&&x.x===s.x&&x.y===s.y&&x.name.length<=11));
  const chosen = selectedSite(ctx?.book.network, selected);
  function link(id: string) {
    return {
      href: "#org/" + id,
      onClick(event: MouseEvent) {
        if (
          selected === id && onReselect && event.button === 0 &&
          !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey
        ) {
          event.preventDefault();
          onReselect();
        }
      },
    };
  }
  return (
    <article className="sc-network">
      <div className="sc-heading">
        <h2>Mạng lưới vận hành</h2>
        {ctx && <NetworkTools ctx={ctx} selected={selected} shape={silhouette}/>}
        <a {...link(chosen.id)} aria-label="Mở sơ đồ tổ chức">
          <ArrowUpRight size={18} />
        </a>
      </div>
      <div className="sc-geography">
        <div className="sc-atlas">
          <svg viewBox="0 0 174 212" role="group" aria-label="Chọn thành phố trên sơ đồ">
            <path className="sc-land" d={silhouette} />
            <g className="sc-contours">
              <path d="m31 41 16-5 6-14m11-18 6 24 7 13 20 8M50 57 72 48 88 56M55 80 74 79M95 114l17-1M98 132l26 3M96 150l31 1M82 161l42 8M70 173l19 13M65 192l14-8" />
              <path d="M111 48l5-3M119 46l3-1M55 194l-2-4M146 99l3-2m-2 6 2-1m4-5 2 2m-9 85 2-2m5 8 3-1m-7 8 2-2" />
            </g>
            <path
              className="sc-route"
              d={sites.filter(s=>s.showroom).map((s,i)=> (i===0?"M":i===1?"Q129 63 ":"Q146 156 ")+s.x+" "+s.y).join(" ")}
            />
            {sites.map(({ id, name, x:cx, y:cy }) => {
              return (
                <a
                  key={id}
                  {...link(id)}
                  className={chosen.id === id ? "sc-pin is-active" : "sc-pin"}
                  aria-label={"Xem cơ cấu tại " + name}
                  aria-current={selected === id ? "location" : undefined}
                >
                  <title>{name + " · Xem đội phụ trách"}</title>
                  <circle cx={cx} cy={cy} r="12" opacity=".2" />
                  <circle cx={cx} cy={cy} r="6" stroke="white" strokeWidth="2" />
                  <circle
                    cx={cx}
                    cy={cy}
                    r="6"
                    fill="transparent"
                    stroke="transparent"
                    strokeWidth="38"
                    vectorEffect="non-scaling-stroke"
                  />
                </a>
              );
            })}
          </svg>
          {showLabels && sites.map((s) => (
            <a
              className={"sc-point point-" + s.id}
              key={s.id}
              {...link(s.id)}
              aria-label={"Mở đội " + s.name}
            >
              {s.name}
            </a>
          ))}
        </div>
        <div className="sc-sites" data-many={sites.length>3||undefined}>
          {sites.map((s) => (
            <a
              key={s.id}
              {...link(s.id)}
              aria-current={selected === s.id ? "location" : undefined}
            >
              <b>{s.name}</b>
              <small>
                <span>
                  <Store size={14} /> {s.showroom?"Showroom":"Điểm phối hợp"}
                </span>
                {s.warehouse && (
                  <span>
                    <Warehouse size={14} /> Kho
                  </span>
                )}
              </small>
            </a>
          ))}
        </div>
      </div>
      <small className="sc-caption">
        Chọn chấm tròn hoặc tên thành phố để xem đội
      </small>
    </article>
  );
}
