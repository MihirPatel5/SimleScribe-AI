import React, { useState, useEffect } from "react";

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

export default function MolarSurfaceSelector({ value, onChange }) {
  const [selectedSurfaces, setSelectedSurfaces] = useState(value || []);

  // Keep local state in sync with parent when value prop changes
  useEffect(() => {
    if (!value) {
      setSelectedSurfaces([]);
    } else if (JSON.stringify(value) !== JSON.stringify(selectedSurfaces)) {
      setSelectedSurfaces(value);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const isSelected = (surface) => selectedSurfaces.includes(surface);

  const handleSurfaceToggle = (surface) => {
    setSelectedSurfaces((prev) => {
      let next;

      if (prev.includes(surface)) {
        next = prev.filter((s) => s !== surface);
      } else {
        next = [...prev, surface];
        if (surface === "mesiobuccal cusp" || surface === "distobuccal cusp") {
          if (!prev.includes("buccal")) next.push("buccal");
          if (!prev.includes("occlusal")) next.push("occlusal");
        } else if (
          surface === "mesiolingual cusp" ||
          surface === "distolingual cusp"
        ) {
          if (!prev.includes("lingual")) next.push("lingual");
          if (!prev.includes("occlusal")) next.push("occlusal");
        }
      }

      if (onChange) {
        onChange(next);
      }

      return next;
    });
  };

  const Surface = ({ x, y, w, h, name, label, fontSize = 16 }) => (
    <g onClick={() => handleSurfaceToggle(name)} style={{ cursor: "pointer" }}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        fill={
          isSelected(name) ? COLORS.primary.emerald : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray700}
        strokeWidth="1.5"
      />
      <text
        x={x + w / 2}
        y={y + h / 2 + 5}
        textAnchor="middle"
        fontSize={fontSize}
        fill={isSelected(name) ? COLORS.neutral.white : COLORS.primary.danger}
        fontWeight="600"
        pointerEvents="none"
      >
        {label}
      </text>
    </g>
  );

  const RootLabel = ({ x, y, name }) => (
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
        Molar Surface Selection
      </h3>
      <svg
        viewBox="0 0 320 320"
        style={{ width: 320, height: 320, display: "block", margin: "0 auto" }}
      >
        <path
          d="M160,20 L280,80 L300,160 L280,240 L160,300 L40,240 L20,160 L40,80 Z"
          fill={COLORS.neutral.gray100}
          stroke={COLORS.neutral.gray700}
          strokeWidth="2"
        />
        <RootLabel x={160} y={45} name="buccal root" />
        <RootLabel x={45} y={165} name="mesial root" />
        <RootLabel x={275} y={165} name="distal root" />
        <RootLabel x={160} y={290} name="lingual root" />
        <rect
          x="70"
          y="60"
          width="180"
          height="200"
          fill="none"
          stroke={COLORS.neutral.gray700}
          strokeWidth="2"
        />
        <Surface x={70} y={60} w={180} h={30} name="buccal" label="B" />
        <Surface
          x={70}
          y={90}
          w={90}
          h={28}
          name="mesiobuccal cusp"
          label="Cusp"
          fontSize={13}
        />
        <Surface
          x={160}
          y={90}
          w={90}
          h={28}
          name="distobuccal cusp"
          label="Cusp"
          fontSize={13}
        />
        <Surface x={70} y={118} w={50} h={84} name="mesial" label="M" />
        <Surface x={120} y={118} w={80} h={84} name="occlusal" label="O" />
        <Surface x={200} y={118} w={50} h={84} name="distal" label="D" />
        <Surface
          x={70}
          y={202}
          w={90}
          h={28}
          name="mesiolingual cusp"
          label="Cusp"
          fontSize={13}
        />
        <Surface
          x={160}
          y={202}
          w={90}
          h={28}
          name="distolingual cusp"
          label="Cusp"
          fontSize={13}
        />
        <Surface x={70} y={230} w={180} h={30} name="lingual" label="L" />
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
