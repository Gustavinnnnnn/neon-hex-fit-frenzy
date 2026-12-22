import { memo, useId } from "react";
import { position, SIZE, pieceBounds, type Color, type Hex, type Piece } from "@/lib/hexa-engine";

export function hexPath(radius: number) {
  const points = Array.from({ length: 6 }, (_, i) => ({
    x: Math.cos(((i * 60 - 30) * Math.PI) / 180) * radius,
    y: Math.sin(((i * 60 - 30) * Math.PI) / 180) * radius,
  }));
  const corners = points.map((p, i) => {
    const prev = points[(i + 5) % 6]!,
      next = points[(i + 1) % 6]!;
    return {
      a: { x: p.x + (prev.x - p.x) * 0.12, y: p.y + (prev.y - p.y) * 0.12 },
      p,
      b: { x: p.x + (next.x - p.x) * 0.12, y: p.y + (next.y - p.y) * 0.12 },
    };
  });
  return (
    corners
      .map((c, i) => `${i === 0 ? "M" : "L"}${c.a.x},${c.a.y} Q${c.p.x},${c.p.y} ${c.b.x},${c.b.y}`)
      .join(" ") + " Z"
  );
}
const FACE_PATH = hexPath(SIZE - 1);
const SHINE_PATH = hexPath(SIZE - 4);
export const HexDefs = memo(function HexDefs({ id }: { id: string }) {
  const colors: Color[] = ["cyan", "blue", "purple", "pink", "lime", "orange", "yellow"];
  return (
    <defs>
      {colors.map((c) => (
        <linearGradient id={`${id}-${c}`} key={c} x1="0" y1="0" x2=".65" y2="1">
          <stop offset="0" stopColor={`var(--${c}-light)`} />
          <stop offset=".45" stopColor={`var(--${c})`} />
          <stop offset="1" stopColor={`var(--${c}-dark)`} />
        </linearGradient>
      ))}
      <linearGradient id={`${id}-shine`} x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="var(--foreground)" stopOpacity=".55" />
        <stop offset="1" stopColor="var(--foreground)" stopOpacity="0" />
      </linearGradient>
    </defs>
  );
});
export const Gem = memo(function Gem({
  cell,
  color,
  id,
  className = "",
  opacity = 1,
}: {
  cell: Hex;
  color?: Color;
  id: string;
  className?: string;
  opacity?: number;
}) {
  const { x, y } = position(cell);
  return (
    <g
      transform={`translate(${x} ${y})`}
      className={`${color ? "gem filled" : "gem empty"} ${className}`}
      style={
        {
          "--gem-color": color ? `var(--${color})` : "var(--border)",
          opacity,
        } as React.CSSProperties
      }
    >
      <path className="gem-base" d={FACE_PATH} transform="translate(0 2.5)" />
      <path
        className="gem-face"
        d={FACE_PATH}
        fill={color ? `url(#${id}-${color})` : "var(--cell)"}
      />
      {color && (
        <>
          <path d={SHINE_PATH} fill="none" stroke={`url(#${id}-shine)`} strokeWidth=".8" />
          <path
            d="M-15,-9 L-1,-17 Q0,-18 2,-17 L15,-9"
            fill="none"
            stroke="var(--foreground)"
            strokeOpacity=".55"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </>
      )}
    </g>
  );
});
/** Outline drawn over a cell to show where a dragged piece would land. */
export const GemRing = memo(function GemRing({ cell, className }: { cell: Hex; className: string }) {
  const { x, y } = position(cell);
  return <path d={FACE_PATH} transform={`translate(${x} ${y})`} className={className} />;
});
export const PieceArt = memo(function PieceArt({ piece, angle = 0 }: { piece: Piece; angle?: number }) {
  const id = useId().replaceAll(":", "");
  const radians = (angle * Math.PI) / 180;
  const points = piece.cells.map(position).map((p) => ({
    x: 215 + (p.x - 215) * Math.cos(radians) - (p.y - 215) * Math.sin(radians),
    y: 215 + (p.x - 215) * Math.sin(radians) + (p.y - 215) * Math.cos(radians),
  }));
  const minX = Math.min(...points.map((p) => p.x)) - SIZE - 7,
    minY = Math.min(...points.map((p) => p.y)) - SIZE - 7;
  const width = Math.max(...points.map((p) => p.x)) + SIZE + 7 - minX,
    height = Math.max(...points.map((p) => p.y)) + SIZE + 7 - minY;
  return (
    <svg
      viewBox={`${minX} ${minY} ${width} ${height}`}
      className="piece-art"
      style={
        {
          "--piece-width": `${width}px`,
          aspectRatio: `${width} / ${height}`,
        } as React.CSSProperties
      }
      aria-hidden="true"
    >
      <HexDefs id={id} />
      <g transform={`rotate(${angle} 215 215)`}>
        {piece.cells.map((c, i) => (
          <Gem key={i} cell={c} color={piece.color} id={id} />
        ))}
      </g>
    </svg>
  );
});
export function Brand({ large = false }: { large?: boolean }) {
  return (
    <div className={`brand ${large ? "brand-large" : ""}`} aria-label="HEXA WIN">
      <svg className="brand-mark" viewBox="0 0 44 44" aria-hidden="true">
        <path d="M22 2 40 12.5v19L22 42 4 31.5v-19Z" fill="none" stroke="#39f51b" strokeWidth="3" strokeLinejoin="round" />
        <path d="M14 13v18m16-18v18M14 22h16" fill="none" stroke="#f4f8ff" strokeWidth="4.2" strokeLinecap="square" />
      </svg>
      <div className="brand-name">
        HEXA<span>WIN</span>
      </div>
    </div>
  );
}
