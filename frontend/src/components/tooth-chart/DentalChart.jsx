import React, { useState } from "react";

const COLORS = {
  primary: {
    blue: "#3B82F6",
    emerald: "#10B981",
    emeraldDark: "#059669",
    danger: "#EF4444",
  },
  neutral: {
    gray900: "#111827",
    gray700: "#374151",
    gray400: "#9CA3AF",
    gray300: "#D1D5DB",
    gray100: "#F3F4F6",
    white: "#FFFFFF",
  },
};

const getToothType = (toothNum) =>
  toothNum % 10 >= 1 && toothNum % 10 <= 3 ? "anterior" : "posterior";

const getQuadrantLabel = (toothNum) => {
  const labels = {
    1: "UR",
    2: "UL",
    3: "LL",
    4: "LR",
    5: "UR",
    6: "UL",
    7: "LL",
    8: "LR",
  };
  return labels[Math.floor(toothNum / 10)] + (toothNum % 10);
};

const AnteriorSurfaceDiagram = ({ selectedSurfaces, onSurfaceToggle }) => {
  const isSelected = (s) => selectedSurfaces.includes(s);
  return (
    <svg viewBox="0 0 320 280" style={{ width: 288, height: 256 }}>
      <path
        d="M60,40 L260,40 L300,80 L300,200 L260,240 L60,240 L20,200 L20,80 Z"
        fill={COLORS.neutral.gray100}
        stroke={COLORS.neutral.gray300}
        strokeWidth="2"
      />
      <text
        x="160"
        y="30"
        textAnchor="middle"
        fontSize="14"
        fill={
          isSelected("labial root")
            ? COLORS.primary.emeraldDark
            : COLORS.primary.danger
        }
        fontWeight="500"
        onClick={() => onSurfaceToggle("labial root")}
        style={{ cursor: "pointer" }}
      >
        Root
      </text>
      <text
        x="20"
        y="140"
        textAnchor="middle"
        fontSize="14"
        fill={
          isSelected("mesial root")
            ? COLORS.primary.emeraldDark
            : COLORS.primary.danger
        }
        fontWeight="500"
        onClick={() => onSurfaceToggle("mesial root")}
        transform="rotate(-90, 20, 140)"
        style={{ cursor: "pointer" }}
      >
        Root
      </text>
      <text
        x="300"
        y="140"
        textAnchor="middle"
        fontSize="14"
        fill={
          isSelected("distal root")
            ? COLORS.primary.emeraldDark
            : COLORS.primary.danger
        }
        fontWeight="500"
        onClick={() => onSurfaceToggle("distal root")}
        transform="rotate(90, 300, 140)"
        style={{ cursor: "pointer" }}
      >
        Root
      </text>
      <text
        x="160"
        y="258"
        textAnchor="middle"
        fontSize="14"
        fill={
          isSelected("lingual root")
            ? COLORS.primary.emeraldDark
            : COLORS.primary.danger
        }
        fontWeight="500"
        onClick={() => onSurfaceToggle("lingual root")}
        style={{ cursor: "pointer" }}
      >
        Root
      </text>
      <rect
        x="55"
        y="55"
        width="210"
        height="170"
        fill="none"
        stroke={COLORS.neutral.gray400}
        strokeWidth="1.5"
      />
      <rect
        x="55"
        y="55"
        width="210"
        height="40"
        fill={
          isSelected("labial") ? COLORS.primary.emerald : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray400}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("labial")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="160"
        y="82"
        textAnchor="middle"
        fontSize="18"
        fill={
          isSelected("labial") ? COLORS.neutral.white : COLORS.primary.danger
        }
        fontWeight="600"
        pointerEvents="none"
      >
        B
      </text>
      <rect
        x="55"
        y="185"
        width="210"
        height="40"
        fill={
          isSelected("lingual")
            ? COLORS.primary.emerald
            : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray400}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("lingual")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="160"
        y="212"
        textAnchor="middle"
        fontSize="18"
        fill={
          isSelected("lingual") ? COLORS.neutral.white : COLORS.primary.danger
        }
        fontWeight="600"
        pointerEvents="none"
      >
        L
      </text>
      <rect
        x="55"
        y="95"
        width="45"
        height="90"
        fill={
          isSelected("mesial") ? COLORS.primary.emerald : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray400}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("mesial")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="77"
        y="145"
        textAnchor="middle"
        fontSize="18"
        fill={
          isSelected("mesial") ? COLORS.neutral.white : COLORS.primary.danger
        }
        fontWeight="600"
        pointerEvents="none"
      >
        M
      </text>
      <rect
        x="220"
        y="95"
        width="45"
        height="90"
        fill={
          isSelected("distal") ? COLORS.primary.emerald : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray400}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("distal")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="242"
        y="145"
        textAnchor="middle"
        fontSize="18"
        fill={
          isSelected("distal") ? COLORS.neutral.white : COLORS.primary.danger
        }
        fontWeight="600"
        pointerEvents="none"
      >
        D
      </text>
      <rect
        x="100"
        y="95"
        width="40"
        height="90"
        fill={
          isSelected("mesial corner")
            ? COLORS.primary.emerald
            : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray400}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("mesial corner")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="120"
        y="135"
        textAnchor="middle"
        fontSize="11"
        fill={
          isSelected("mesial corner")
            ? COLORS.neutral.white
            : COLORS.primary.danger
        }
        fontWeight="500"
        transform="rotate(-90, 120, 140)"
        pointerEvents="none"
      >
        Corner
      </text>
      <rect
        x="140"
        y="95"
        width="40"
        height="90"
        fill={
          isSelected("incisal")
            ? COLORS.primary.emerald
            : COLORS.neutral.gray300
        }
        stroke={COLORS.neutral.gray400}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("incisal")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="160"
        y="145"
        textAnchor="middle"
        fontSize="18"
        fill={
          isSelected("incisal") ? COLORS.neutral.white : COLORS.primary.danger
        }
        fontWeight="600"
        pointerEvents="none"
      >
        I
      </text>
      <rect
        x="180"
        y="95"
        width="40"
        height="90"
        fill={
          isSelected("distal corner")
            ? COLORS.primary.emerald
            : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray400}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("distal corner")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="200"
        y="135"
        textAnchor="middle"
        fontSize="11"
        fill={
          isSelected("distal corner")
            ? COLORS.neutral.white
            : COLORS.primary.danger
        }
        fontWeight="500"
        transform="rotate(-90, 200, 140)"
        pointerEvents="none"
      >
        Corner
      </text>
    </svg>
  );
};

const PremolarSurfaceDiagram = ({ selectedSurfaces, onSurfaceToggle }) => {
  const isSelected = (s) => selectedSurfaces.includes(s);
  return (
    <svg viewBox="0 0 320 320" style={{ width: 288, height: 288 }}>
      <path
        d="M160,20 L280,80 L300,160 L280,240 L160,300 L40,240 L20,160 L40,80 Z"
        fill={COLORS.neutral.gray100}
        stroke={COLORS.neutral.gray700}
        strokeWidth="2"
      />
      <text
        x="160"
        y="45"
        textAnchor="middle"
        fontSize="14"
        fill={
          isSelected("buccal root")
            ? COLORS.primary.emeraldDark
            : COLORS.primary.danger
        }
        fontWeight="500"
        onClick={() => onSurfaceToggle("buccal root")}
        style={{ cursor: "pointer" }}
      >
        Root
      </text>
      <text
        x="45"
        y="165"
        textAnchor="middle"
        fontSize="14"
        fill={
          isSelected("mesial root")
            ? COLORS.primary.emeraldDark
            : COLORS.primary.danger
        }
        fontWeight="500"
        onClick={() => onSurfaceToggle("mesial root")}
        style={{ cursor: "pointer" }}
      >
        Root
      </text>
      <text
        x="275"
        y="165"
        textAnchor="middle"
        fontSize="14"
        fill={
          isSelected("distal root")
            ? COLORS.primary.emeraldDark
            : COLORS.primary.danger
        }
        fontWeight="500"
        onClick={() => onSurfaceToggle("distal root")}
        style={{ cursor: "pointer" }}
      >
        Root
      </text>
      <text
        x="160"
        y="290"
        textAnchor="middle"
        fontSize="14"
        fill={
          isSelected("lingual root")
            ? COLORS.primary.emeraldDark
            : COLORS.primary.danger
        }
        fontWeight="500"
        onClick={() => onSurfaceToggle("lingual root")}
        style={{ cursor: "pointer" }}
      >
        Root
      </text>
      <rect
        x="70"
        y="60"
        width="180"
        height="200"
        fill="none"
        stroke={COLORS.neutral.gray700}
        strokeWidth="2"
      />
      <rect
        x="70"
        y="60"
        width="180"
        height="35"
        fill={
          isSelected("buccal") ? COLORS.primary.emerald : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray700}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("buccal")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="160"
        y="84"
        textAnchor="middle"
        fontSize="18"
        fill={
          isSelected("buccal") ? COLORS.neutral.white : COLORS.primary.danger
        }
        fontWeight="600"
        pointerEvents="none"
      >
        B
      </text>
      <rect
        x="70"
        y="95"
        width="180"
        height="30"
        fill={
          isSelected("buccal cusp")
            ? COLORS.primary.emerald
            : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray700}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("buccal cusp")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="160"
        y="116"
        textAnchor="middle"
        fontSize="14"
        fill={
          isSelected("buccal cusp")
            ? COLORS.neutral.white
            : COLORS.primary.danger
        }
        fontWeight="500"
        pointerEvents="none"
      >
        Cusp
      </text>
      <rect
        x="70"
        y="125"
        width="50"
        height="70"
        fill={
          isSelected("mesial") ? COLORS.primary.emerald : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray700}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("mesial")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="95"
        y="165"
        textAnchor="middle"
        fontSize="18"
        fill={
          isSelected("mesial") ? COLORS.neutral.white : COLORS.primary.danger
        }
        fontWeight="600"
        pointerEvents="none"
      >
        M
      </text>
      <rect
        x="120"
        y="125"
        width="80"
        height="70"
        fill={
          isSelected("occlusal")
            ? COLORS.primary.emerald
            : COLORS.neutral.gray300
        }
        stroke={COLORS.neutral.gray700}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("occlusal")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="160"
        y="165"
        textAnchor="middle"
        fontSize="18"
        fill={
          isSelected("occlusal") ? COLORS.neutral.white : COLORS.primary.danger
        }
        fontWeight="600"
        pointerEvents="none"
      >
        O
      </text>
      <rect
        x="200"
        y="125"
        width="50"
        height="70"
        fill={
          isSelected("distal") ? COLORS.primary.emerald : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray700}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("distal")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="225"
        y="165"
        textAnchor="middle"
        fontSize="18"
        fill={
          isSelected("distal") ? COLORS.neutral.white : COLORS.primary.danger
        }
        fontWeight="600"
        pointerEvents="none"
      >
        D
      </text>
      <rect
        x="70"
        y="195"
        width="180"
        height="30"
        fill={
          isSelected("lingual cusp")
            ? COLORS.primary.emerald
            : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray700}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("lingual cusp")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="160"
        y="216"
        textAnchor="middle"
        fontSize="14"
        fill={
          isSelected("lingual cusp")
            ? COLORS.neutral.white
            : COLORS.primary.danger
        }
        fontWeight="500"
        pointerEvents="none"
      >
        Cusp
      </text>
      <rect
        x="70"
        y="225"
        width="180"
        height="35"
        fill={
          isSelected("lingual")
            ? COLORS.primary.emerald
            : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray700}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("lingual")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="160"
        y="249"
        textAnchor="middle"
        fontSize="18"
        fill={
          isSelected("lingual") ? COLORS.neutral.white : COLORS.primary.danger
        }
        fontWeight="600"
        pointerEvents="none"
      >
        L
      </text>
    </svg>
  );
};

const MolarSurfaceDiagram = ({ selectedSurfaces, onSurfaceToggle }) => {
  const isSelected = (s) => selectedSurfaces.includes(s);
  return (
    <svg viewBox="0 0 320 320" style={{ width: 288, height: 288 }}>
      <path
        d="M160,20 L280,80 L300,160 L280,240 L160,300 L40,240 L20,160 L40,80 Z"
        fill={COLORS.neutral.gray100}
        stroke={COLORS.neutral.gray700}
        strokeWidth="2"
      />
      <text
        x="160"
        y="45"
        textAnchor="middle"
        fontSize="14"
        fill={
          isSelected("buccal root")
            ? COLORS.primary.emeraldDark
            : COLORS.primary.danger
        }
        fontWeight="500"
        onClick={() => onSurfaceToggle("buccal root")}
        style={{ cursor: "pointer" }}
      >
        Root
      </text>
      <text
        x="45"
        y="165"
        textAnchor="middle"
        fontSize="14"
        fill={
          isSelected("mesial root")
            ? COLORS.primary.emeraldDark
            : COLORS.primary.danger
        }
        fontWeight="500"
        onClick={() => onSurfaceToggle("mesial root")}
        style={{ cursor: "pointer" }}
      >
        Root
      </text>
      <text
        x="275"
        y="165"
        textAnchor="middle"
        fontSize="14"
        fill={
          isSelected("distal root")
            ? COLORS.primary.emeraldDark
            : COLORS.primary.danger
        }
        fontWeight="500"
        onClick={() => onSurfaceToggle("distal root")}
        style={{ cursor: "pointer" }}
      >
        Root
      </text>
      <text
        x="160"
        y="290"
        textAnchor="middle"
        fontSize="14"
        fill={
          isSelected("lingual root")
            ? COLORS.primary.emeraldDark
            : COLORS.primary.danger
        }
        fontWeight="500"
        onClick={() => onSurfaceToggle("lingual root")}
        style={{ cursor: "pointer" }}
      >
        Root
      </text>
      <rect
        x="70"
        y="60"
        width="180"
        height="200"
        fill="none"
        stroke={COLORS.neutral.gray700}
        strokeWidth="2"
      />
      <rect
        x="70"
        y="60"
        width="180"
        height="30"
        fill={
          isSelected("buccal") ? COLORS.primary.emerald : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray700}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("buccal")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="160"
        y="81"
        textAnchor="middle"
        fontSize="16"
        fill={
          isSelected("buccal") ? COLORS.neutral.white : COLORS.primary.danger
        }
        fontWeight="600"
        pointerEvents="none"
      >
        B
      </text>
      <rect
        x="70"
        y="90"
        width="90"
        height="28"
        fill={
          isSelected("mesiobuccal cusp")
            ? COLORS.primary.emerald
            : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray700}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("mesiobuccal cusp")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="115"
        y="109"
        textAnchor="middle"
        fontSize="13"
        fill={
          isSelected("mesiobuccal cusp")
            ? COLORS.neutral.white
            : COLORS.primary.danger
        }
        fontWeight="500"
        pointerEvents="none"
      >
        Cusp
      </text>
      <rect
        x="160"
        y="90"
        width="90"
        height="28"
        fill={
          isSelected("distobuccal cusp")
            ? COLORS.primary.emerald
            : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray700}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("distobuccal cusp")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="205"
        y="109"
        textAnchor="middle"
        fontSize="13"
        fill={
          isSelected("distobuccal cusp")
            ? COLORS.neutral.white
            : COLORS.primary.danger
        }
        fontWeight="500"
        pointerEvents="none"
      >
        Cusp
      </text>
      <rect
        x="70"
        y="118"
        width="50"
        height="84"
        fill={
          isSelected("mesial") ? COLORS.primary.emerald : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray700}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("mesial")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="95"
        y="165"
        textAnchor="middle"
        fontSize="18"
        fill={
          isSelected("mesial") ? COLORS.neutral.white : COLORS.primary.danger
        }
        fontWeight="600"
        pointerEvents="none"
      >
        M
      </text>
      <rect
        x="120"
        y="118"
        width="80"
        height="84"
        fill={
          isSelected("occlusal")
            ? COLORS.primary.emerald
            : COLORS.neutral.gray300
        }
        stroke={COLORS.neutral.gray700}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("occlusal")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="160"
        y="165"
        textAnchor="middle"
        fontSize="18"
        fill={
          isSelected("occlusal") ? COLORS.neutral.white : COLORS.primary.danger
        }
        fontWeight="600"
        pointerEvents="none"
      >
        O
      </text>
      <rect
        x="200"
        y="118"
        width="50"
        height="84"
        fill={
          isSelected("distal") ? COLORS.primary.emerald : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray700}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("distal")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="225"
        y="165"
        textAnchor="middle"
        fontSize="18"
        fill={
          isSelected("distal") ? COLORS.neutral.white : COLORS.primary.danger
        }
        fontWeight="600"
        pointerEvents="none"
      >
        D
      </text>
      <rect
        x="70"
        y="202"
        width="90"
        height="28"
        fill={
          isSelected("mesiolingual cusp")
            ? COLORS.primary.emerald
            : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray700}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("mesiolingual cusp")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="115"
        y="221"
        textAnchor="middle"
        fontSize="13"
        fill={
          isSelected("mesiolingual cusp")
            ? COLORS.neutral.white
            : COLORS.primary.danger
        }
        fontWeight="500"
        pointerEvents="none"
      >
        Cusp
      </text>
      <rect
        x="160"
        y="202"
        width="90"
        height="28"
        fill={
          isSelected("distolingual cusp")
            ? COLORS.primary.emerald
            : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray700}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("distolingual cusp")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="205"
        y="221"
        textAnchor="middle"
        fontSize="13"
        fill={
          isSelected("distolingual cusp")
            ? COLORS.neutral.white
            : COLORS.primary.danger
        }
        fontWeight="500"
        pointerEvents="none"
      >
        Cusp
      </text>
      <rect
        x="70"
        y="230"
        width="180"
        height="30"
        fill={
          isSelected("lingual")
            ? COLORS.primary.emerald
            : COLORS.neutral.gray100
        }
        stroke={COLORS.neutral.gray700}
        strokeWidth="1.5"
        onClick={() => onSurfaceToggle("lingual")}
        style={{ cursor: "pointer" }}
      />
      <text
        x="160"
        y="251"
        textAnchor="middle"
        fontSize="16"
        fill={
          isSelected("lingual") ? COLORS.neutral.white : COLORS.primary.danger
        }
        fontWeight="600"
        pointerEvents="none"
      >
        L
      </text>
    </svg>
  );
};

const SurfaceDiagram = ({
  toothNum,
  selectedSurfaces,
  onSurfaceToggle,
  isAnterior,
}) => {
  const pos = toothNum % 10;
  if (isAnterior)
    return (
      <AnteriorSurfaceDiagram
        selectedSurfaces={selectedSurfaces}
        onSurfaceToggle={onSurfaceToggle}
      />
    );
  if (pos >= 4 && pos <= 5)
    return (
      <PremolarSurfaceDiagram
        selectedSurfaces={selectedSurfaces}
        onSurfaceToggle={onSurfaceToggle}
      />
    );
  return (
    <MolarSurfaceDiagram
      selectedSurfaces={selectedSurfaces}
      onSurfaceToggle={onSurfaceToggle}
    />
  );
};

const ToothButton = ({ number, isSelected, hasSurfaces, onClick }) => (
  <button
    onClick={onClick}
    style={{
      width: 40,
      height: 40,
      borderRadius: 20,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: 14,
      fontWeight: 500,
      backgroundColor:
        isSelected || hasSurfaces
          ? COLORS.primary.emerald
          : COLORS.neutral.gray100,
      border:
        "2px solid " +
        (isSelected || hasSurfaces
          ? COLORS.primary.emeraldDark
          : COLORS.neutral.gray300),
      color:
        isSelected || hasSurfaces
          ? COLORS.neutral.white
          : COLORS.neutral.gray700,
      cursor: "pointer",
    }}
  >
    {number}
  </button>
);

export default function DentalChart() {
  const [selectedTooth, setSelectedTooth] = useState(null);
  const [selections, setSelections] = useState({});

  const adultUpperRight = [18, 17, 16, 15, 14, 13, 12, 11];
  const adultUpperLeft = [21, 22, 23, 24, 25, 26, 27, 28];
  const adultLowerRight = [48, 47, 46, 45, 44, 43, 42, 41];
  const adultLowerLeft = [31, 32, 33, 34, 35, 36, 37, 38];
  const babyUpperRight = [55, 54, 53, 52, 51];
  const babyUpperLeft = [61, 62, 63, 64, 65];
  const babyLowerRight = [85, 84, 83, 82, 81];
  const babyLowerLeft = [71, 72, 73, 74, 75];

  const handleToothClick = (num) =>
    setSelectedTooth(num === selectedTooth ? null : num);

  const handleSurfaceToggle = (surface) => {
    if (!selectedTooth) return;
    setSelections((prev) => {
      const current = prev[selectedTooth] || [];
      let next;
      if (current.includes(surface)) {
        next = current.filter((s) => s !== surface);
      } else {
        next = [...current, surface];
        if (surface === "mesial corner") {
          ["mesial", "labial", "lingual"].forEach((s) => {
            if (!current.includes(s)) next.push(s);
          });
        }
        if (surface === "distal corner") {
          ["distal", "labial", "lingual"].forEach((s) => {
            if (!current.includes(s)) next.push(s);
          });
        }
        if (surface === "buccal cusp" || surface === "lingual cusp") {
          if (!current.includes("occlusal")) next.push("occlusal");
        }
        if (surface === "mesiobuccal cusp" || surface === "distobuccal cusp") {
          ["buccal", "occlusal"].forEach((s) => {
            if (!current.includes(s)) next.push(s);
          });
        }
        if (
          surface === "mesiolingual cusp" ||
          surface === "distolingual cusp"
        ) {
          ["lingual", "occlusal"].forEach((s) => {
            if (!current.includes(s)) next.push(s);
          });
        }
      }
      if (next.length === 0) {
        const rest = { ...prev };
        delete rest[selectedTooth];
        return rest;
      }
      return { ...prev, [selectedTooth]: next };
    });
  };

  const selectedCount = Object.keys(selections).length;

  return (
    <div
      style={{
        minHeight: "100vh",
        padding: 24,
        background:
          "linear-gradient(to bottom right, " +
          COLORS.neutral.gray100 +
          ", " +
          COLORS.neutral.white +
          ")",
      }}
    >
      <div style={{ maxWidth: 1280, margin: "0 auto" }}>
        <div style={{ marginBottom: 24 }}>
          <div
            style={{
              display: "inline-block",
              padding: "8px 16px",
              borderRadius: 8,
              backgroundColor: COLORS.primary.blue,
            }}
          >
            <h1
              style={{
                fontSize: 18,
                fontWeight: 600,
                color: COLORS.neutral.white,
                margin: 0,
              }}
            >
              Tooth Selector
            </h1>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "2fr 1fr",
            gap: 24,
          }}
        >
          <div
            style={{
              backgroundColor: COLORS.neutral.white,
              borderRadius: 12,
              padding: 24,
              border: "1px solid " + COLORS.neutral.gray300,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
              <div
                style={{ display: "flex", justifyContent: "center", gap: 4 }}
              >
                {adultUpperRight.map((n) => (
                  <ToothButton
                    key={n}
                    number={n}
                    isSelected={selectedTooth === n}
                    hasSurfaces={!!selections[n]}
                    onClick={() => handleToothClick(n)}
                  />
                ))}
                <div style={{ width: 8 }} />
                {adultUpperLeft.map((n) => (
                  <ToothButton
                    key={n}
                    number={n}
                    isSelected={selectedTooth === n}
                    hasSurfaces={!!selections[n]}
                    onClick={() => handleToothClick(n)}
                  />
                ))}
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 16,
                }}
              >
                <span
                  style={{
                    width: 96,
                    textAlign: "right",
                    fontSize: 14,
                    fontWeight: 600,
                    color: COLORS.primary.blue,
                  }}
                >
                  Upper Right
                </span>
                <div style={{ display: "flex", gap: 4 }}>
                  {babyUpperRight.map((n) => (
                    <ToothButton
                      key={n}
                      number={n}
                      isSelected={selectedTooth === n}
                      hasSurfaces={!!selections[n]}
                      onClick={() => handleToothClick(n)}
                    />
                  ))}
                </div>
                <div style={{ width: 8 }} />
                <div style={{ display: "flex", gap: 4 }}>
                  {babyUpperLeft.map((n) => (
                    <ToothButton
                      key={n}
                      number={n}
                      isSelected={selectedTooth === n}
                      hasSurfaces={!!selections[n]}
                      onClick={() => handleToothClick(n)}
                    />
                  ))}
                </div>
                <span
                  style={{
                    width: 96,
                    fontSize: 14,
                    fontWeight: 600,
                    color: COLORS.primary.blue,
                  }}
                >
                  Upper Left
                </span>
              </div>

              <div
                style={{ borderTop: "1px solid " + COLORS.neutral.gray300 }}
              />

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 16,
                }}
              >
                <span
                  style={{
                    width: 96,
                    textAlign: "right",
                    fontSize: 14,
                    fontWeight: 600,
                    color: COLORS.primary.blue,
                  }}
                >
                  Lower Right
                </span>
                <div style={{ display: "flex", gap: 4 }}>
                  {babyLowerRight.map((n) => (
                    <ToothButton
                      key={n}
                      number={n}
                      isSelected={selectedTooth === n}
                      hasSurfaces={!!selections[n]}
                      onClick={() => handleToothClick(n)}
                    />
                  ))}
                </div>
                <div style={{ width: 8 }} />
                <div style={{ display: "flex", gap: 4 }}>
                  {babyLowerLeft.map((n) => (
                    <ToothButton
                      key={n}
                      number={n}
                      isSelected={selectedTooth === n}
                      hasSurfaces={!!selections[n]}
                      onClick={() => handleToothClick(n)}
                    />
                  ))}
                </div>
                <span
                  style={{
                    width: 96,
                    fontSize: 14,
                    fontWeight: 600,
                    color: COLORS.primary.blue,
                  }}
                >
                  Lower Left
                </span>
              </div>

              <div
                style={{ display: "flex", justifyContent: "center", gap: 4 }}
              >
                {adultLowerRight.map((n) => (
                  <ToothButton
                    key={n}
                    number={n}
                    isSelected={selectedTooth === n}
                    hasSurfaces={!!selections[n]}
                    onClick={() => handleToothClick(n)}
                  />
                ))}
                <div style={{ width: 8 }} />
                {adultLowerLeft.map((n) => (
                  <ToothButton
                    key={n}
                    number={n}
                    isSelected={selectedTooth === n}
                    hasSurfaces={!!selections[n]}
                    onClick={() => handleToothClick(n)}
                  />
                ))}
              </div>
            </div>

            <div
              style={{
                marginTop: 24,
                padding: 16,
                borderRadius: 8,
                backgroundColor: COLORS.neutral.gray100,
                border: "1px solid " + COLORS.neutral.gray300,
              }}
            >
              <h3
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  marginBottom: 8,
                  color: COLORS.neutral.gray700,
                }}
              >
                Current Selection
              </h3>
              {selectedTooth ? (
                <p
                  style={{
                    fontSize: 14,
                    color: COLORS.neutral.gray700,
                    margin: 0,
                  }}
                >
                  Tooth
                  <span
                    style={{
                      fontWeight: 600,
                      color: COLORS.primary.emerald,
                      marginLeft: 4,
                    }}
                  >
                    {selectedTooth}
                  </span>{" "}
                  ({getQuadrantLabel(selectedTooth)})
                </p>
              ) : (
                <p
                  style={{
                    fontSize: 14,
                    fontStyle: "italic",
                    color: COLORS.neutral.gray400,
                    margin: 0,
                  }}
                >
                  No tooth selected yet.
                </p>
              )}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div
              style={{
                backgroundColor: COLORS.neutral.white,
                borderRadius: 12,
                padding: 24,
                border: "1px solid " + COLORS.neutral.gray300,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  marginBottom: 16,
                }}
              >
                <h3
                  style={{
                    fontSize: 18,
                    fontWeight: 600,
                    color: COLORS.neutral.gray700,
                    margin: 0,
                  }}
                >
                  Surface Selection
                </h3>
                {selectedTooth && (
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      padding: "4px 12px",
                      borderRadius: 999,
                      fontSize: 14,
                      fontWeight: 600,
                      backgroundColor: COLORS.primary.emerald,
                      color: COLORS.neutral.white,
                    }}
                  >
                    Tooth {getQuadrantLabel(selectedTooth)}
                  </span>
                )}
              </div>
              {selectedTooth ? (
                <div>
                  <SurfaceDiagram
                    toothNum={selectedTooth}
                    selectedSurfaces={selections[selectedTooth] || []}
                    onSurfaceToggle={handleSurfaceToggle}
                    isAnterior={getToothType(selectedTooth) === "anterior"}
                  />
                  {selections[selectedTooth] &&
                    selections[selectedTooth].length > 0 && (
                      <div
                        style={{
                          marginTop: 12,
                          paddingTop: 12,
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
                          Selected surfaces:
                        </p>
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: 4,
                          }}
                        >
                          {selections[selectedTooth].map((s) => (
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
              ) : (
                <div
                  style={{
                    textAlign: "center",
                    padding: "48px 0",
                    color: COLORS.neutral.gray400,
                  }}
                >
                  <p style={{ fontSize: 14 }}>
                    Click a tooth to select surfaces
                  </p>
                </div>
              )}
            </div>

            <div
              style={{
                backgroundColor: COLORS.neutral.white,
                borderRadius: 12,
                padding: 24,
                border: "1px solid " + COLORS.neutral.gray300,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 16,
                }}
              >
                <h3
                  style={{
                    fontSize: 18,
                    fontWeight: 600,
                    color: COLORS.neutral.gray700,
                    margin: 0,
                  }}
                >
                  Selection Summary
                </h3>
                <span
                  style={{
                    padding: "4px 8px",
                    fontSize: 12,
                    borderRadius: 999,
                    backgroundColor: COLORS.neutral.gray100,
                    color: COLORS.neutral.gray700,
                  }}
                >
                  {selectedCount} teeth
                </span>
              </div>
              {selectedCount > 0 ? (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                    maxHeight: 256,
                    overflowY: "auto",
                  }}
                >
                  {Object.entries(selections).map(([tooth, surfaces]) => (
                    <div
                      key={tooth}
                      style={{
                        padding: 12,
                        borderRadius: 8,
                        border:
                          "1px solid " +
                          (selectedTooth === parseInt(tooth, 10)
                            ? COLORS.primary.emerald
                            : COLORS.neutral.gray100),
                        backgroundColor:
                          selectedTooth === parseInt(tooth, 10)
                            ? "#ECFDF5"
                            : COLORS.neutral.gray100,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          marginBottom: 4,
                        }}
                      >
                        <span
                          style={{
                            fontWeight: 600,
                            color: COLORS.neutral.gray700,
                          }}
                        >
                          {getQuadrantLabel(parseInt(tooth, 10))}
                        </span>
                        <button
                          onClick={() => {
                            setSelections((p) => {
                              const r = { ...p };
                              delete r[tooth];
                              return r;
                            });
                            if (selectedTooth === parseInt(tooth, 10)) {
                              setSelectedTooth(null);
                            }
                          }}
                          style={{
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            color: COLORS.neutral.gray400,
                            fontSize: 16,
                          }}
                        >
                          x
                        </button>
                      </div>
                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          gap: 4,
                        }}
                      >
                        {surfaces.map((s) => (
                          <span
                            key={s}
                            style={{
                              padding: "2px 8px",
                              fontSize: 12,
                              borderRadius: 4,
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
                  ))}
                </div>
              ) : (
                <p
                  style={{
                    fontSize: 14,
                    textAlign: "center",
                    padding: "16px 0",
                    color: COLORS.neutral.gray400,
                  }}
                >
                  No teeth selected yet
                </p>
              )}
              <div
                style={{
                  display: "flex",
                  gap: 12,
                  marginTop: 16,
                  paddingTop: 16,
                  borderTop: "1px solid " + COLORS.neutral.gray100,
                }}
              >
                <button
                  onClick={() => {
                    setSelections({});
                    setSelectedTooth(null);
                  }}
                  disabled={selectedCount === 0}
                  style={{
                    flex: 1,
                    padding: "10px 16px",
                    borderRadius: 8,
                    border: "1px solid " + COLORS.neutral.gray300,
                    backgroundColor: COLORS.neutral.white,
                    color: COLORS.neutral.gray700,
                    cursor: selectedCount ? "pointer" : "not-allowed",
                    opacity: selectedCount ? 1 : 0.5,
                  }}
                >
                  Clear
                </button>
                <button
                  onClick={() => {
                    // For now, just log; integration with backend can be added later
                    console.log("Confirmed:", selections);
                    alert("Selections confirmed!");
                  }}
                  disabled={selectedCount === 0}
                  style={{
                    flex: 1,
                    padding: "10px 16px",
                    borderRadius: 8,
                    border: "none",
                    backgroundColor: COLORS.primary.emerald,
                    color: COLORS.neutral.white,
                    cursor: selectedCount ? "pointer" : "not-allowed",
                    opacity: selectedCount ? 1 : 0.5,
                  }}
                >
                  Confirm
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
