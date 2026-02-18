import React from "react";

const COLORS = {
  primary: { emerald: "#10B981", emeraldDark: "#059669", danger: "#EF4444" },
  neutral: {
    gray700: "#374151",
    gray400: "#9CA3AF",
    gray300: "#D1D5DB",
    gray100: "#F3F4F6",
    white: "#FFFFFF",
  },
};

export default function AnteriorSurfaceSelector({ value, onChange }) {
  const selectedSurfaces = value || [];
  const isSelected = (surface) => selectedSurfaces.includes(surface);

  const handleSurfaceToggle = (surface) => {
    const prev = selectedSurfaces;
    let next;

    if (prev.includes(surface)) {
      next = prev.filter((s) => s !== surface);
    } else {
      next = [...prev, surface];
      if (surface === "mesial corner") {
        ["mesial", "labial", "lingual"].forEach((s) => {
          if (!prev.includes(s)) next.push(s);
        });
      } else if (surface === "distal corner") {
        ["distal", "labial", "lingual"].forEach((s) => {
          if (!prev.includes(s)) next.push(s);
        });
      }
    }

    if (onChange) {
      onChange(next);
    }
  };

  const Surface = ({ x, y, w, h, name, label }) => (
    <g onClick={() => handleSurfaceToggle(name)} style={{ cursor: "pointer" }}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        fill={
          isSelected(name) ? COLORS.primary.emerald : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray400}
        strokeWidth="1.5"
      />
      <text
        x={x + w / 2}
        y={y + h / 2 + 6}
        textAnchor="middle"
        fontSize="16"
        fill={isSelected(name) ? COLORS.neutral.white : COLORS.primary.danger}
        fontWeight="600"
        pointerEvents="none"
      >
        {label}
      </text>
    </g>
  );

  const RootLabel = ({ x, y, name, rotate }) => (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      fontSize="14"
      fill={
        isSelected(name) ? COLORS.primary.emeraldDark : COLORS.primary.danger
      }
      fontWeight="500"
      onClick={() => handleSurfaceToggle(name)}
      style={{ cursor: "pointer" }}
      transform={rotate ? `rotate(${rotate}, ${x}, ${y})` : undefined}
    >
      Root
    </text>
  );

  return (
    <div
      style={{
        padding: 24,
        backgroundColor: COLORS.neutral.white,
        borderRadius: 12,
        border: "1px solid " + COLORS.neutral.gray300,
      }}
    >
      <h3
        style={{
          fontSize: 18,
          fontWeight: 600,
          color: COLORS.neutral.gray700,
          marginBottom: 16,
        }}
      >
        Anterior Surface Selection (Incisors and Canines)
      </h3>
      <svg
        viewBox="0 0 320 280"
        style={{ width: 320, height: 280, display: "block", margin: "0 auto" }}
      >
        <path
          d="M60,40 L260,40 L300,80 L300,200 L260,240 L60,240 L20,200 L20,80 Z"
          fill={COLORS.neutral.gray100}
          stroke={COLORS.neutral.gray300}
          strokeWidth="2"
        />
        <RootLabel x={160} y={30} name="labial root" />
        <RootLabel x={12} y={140} name="mesial root" rotate={-90} />
        <RootLabel x={308} y={140} name="distal root" rotate={90} />
        <RootLabel x={160} y={258} name="lingual root" />
        <rect
          x="55"
          y="55"
          width="210"
          height="170"
          fill="none"
          stroke={COLORS.neutral.gray400}
          strokeWidth="1.5"
        />
        <Surface x={55} y={55} w={210} h={40} name="labial" label="B" />
        <Surface x={55} y={185} w={210} h={40} name="lingual" label="L" />
        <Surface x={55} y={95} w={45} h={90} name="mesial" label="M" />
        <Surface x={220} y={95} w={90 - 45} h={90} name="distal" label="D" />
        <g
          onClick={() => handleSurfaceToggle("mesial corner")}
          style={{ cursor: "pointer" }}
        >
          <rect
            x={100}
            y={95}
            width={40}
            height={90}
            fill={
              isSelected("mesial corner")
                ? COLORS.primary.emerald
                : COLORS.neutral.gray100
            }
            stroke={COLORS.neutral.gray400}
            strokeWidth="1.5"
          />
          <text
            x={120}
            y={145}
            textAnchor="middle"
            fontSize="10"
            fill={
              isSelected("mesial corner")
                ? COLORS.neutral.white
                : COLORS.primary.danger
            }
            fontWeight="500"
            pointerEvents="none"
            transform="rotate(-90, 120, 140)"
          >
            Corner
          </text>
        </g>
        <Surface x={140} y={95} w={40} h={90} name="incisal" label="I" />
        <g
          onClick={() => handleSurfaceToggle("distal corner")}
          style={{ cursor: "pointer" }}
        >
          <rect
            x={180}
            y={95}
            width={40}
            height={90}
            fill={
              isSelected("distal corner")
                ? COLORS.primary.emerald
                : COLORS.neutral.gray100
            }
            stroke={COLORS.neutral.gray400}
            strokeWidth="1.5"
          />
          <text
            x={200}
            y={145}
            textAnchor="middle"
            fontSize="10"
            fill={
              isSelected("distal corner")
                ? COLORS.neutral.white
                : COLORS.primary.danger
            }
            fontWeight="500"
            pointerEvents="none"
            transform="rotate(-90, 200, 140)"
          >
            Corner
          </text>
        </g>
      </svg>
      {selectedSurfaces.length > 0 && (
        <div
          style={{
            marginTop: 16,
            paddingTop: 16,
            borderTop: "1px solid " + COLORS.neutral.gray100,
          }}
        >
          <p
            style={{
              fontSize: 12,
              marginBottom: 8,
              color: COLORS.neutral.gray400,
            }}
          >
            Selected:
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {selectedSurfaces.map((s) => (
              <span
                key={s}
                style={{
                  padding: "4px 8px",
                  fontSize: 12,
                  borderRadius: 999,
                  backgroundColor: COLORS.primary.emerald,
                  color: COLORS.neutral.white,
                  textTransform: "capitalize",
                }}
              >
                {s}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
