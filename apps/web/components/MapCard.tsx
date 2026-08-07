/* Static map card built from raw OSM tiles — no iframe, no API key.
   A 3×3 tile grid is shifted so the exact lat/lng sits under the pin. */

const TILE = 256;
const ZOOM = 16;

function tileCoords(lat: number, lng: number) {
  const n = 2 ** ZOOM;
  const xf = ((lng + 180) / 360) * n;
  const rad = (lat * Math.PI) / 180;
  const yf = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
  return { xf, yf };
}

export function MapCard({ lat, lng, name }: { lat: number; lng: number; name: string }) {
  const { xf, yf } = tileCoords(lat, lng);
  const x0 = Math.floor(xf) - 1;
  const y0 = Math.floor(yf) - 1;
  const tiles = [];
  for (let dy = 0; dy < 3; dy++) {
    for (let dx = 0; dx < 3; dx++) {
      tiles.push({ x: x0 + dx, y: y0 + dy, dx, dy });
    }
  }
  // place grid origin at container center, then pull the target point under the pin
  const shiftX = -((xf - x0) * TILE);
  const shiftY = -((yf - y0) * TILE);

  return (
    <a
      href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`}
      target="_blank"
      rel="noreferrer"
      className="img-zoom group relative block h-full min-h-52 overflow-hidden rounded-xl border border-line bg-surface"
      aria-label={`Map showing ${name} — open in OpenStreetMap`}
    >
      <div
        className="absolute left-1/2 top-1/2"
        style={{ transform: `translate(${shiftX}px, ${shiftY}px)` }}
      >
        {tiles.map((t) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`${t.x}-${t.y}`}
            src={`https://tile.openstreetmap.org/${ZOOM}/${t.x}/${t.y}.png`}
            alt=""
            loading="lazy"
            width={TILE}
            height={TILE}
            className="absolute max-w-none"
            style={{ left: t.dx * TILE, top: t.dy * TILE }}
          />
        ))}
      </div>
      {/* pin */}
      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full">
        <span className="block h-6 w-6 rotate-45 rounded-full rounded-br-none border-2 border-white bg-accent shadow-lg" />
      </span>
      <span className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/60 to-transparent px-3 pb-1.5 pt-6 text-[11px] text-white/90">
        <span className="font-medium opacity-0 transition-opacity duration-300 group-hover:opacity-100">
          Open in OpenStreetMap ↗
        </span>
        <span className="opacity-80">© OpenStreetMap</span>
      </span>
    </a>
  );
}
