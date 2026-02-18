import { useCallback } from "react";

const useToothSurfaceSection = (
  sections,
  addSection,
  setShowToothSurfaceSectionModal,
) => {
  const handleCreateToothSurfaceSection = useCallback(
    ({ sectionId, title }) => {
      const requestedBaseId = (sectionId || "tooth-filling").toString().trim();
      const baseTitle = (title || "TOOTH FILLING").toString().trim();

      // Collect all existing OPTION_IDs to avoid collisions
      const existingOptionIds = new Set();
      sections.forEach((sec) => {
        (sec.blocks || []).forEach((blk) => {
          if (!blk) return;
          if (blk.type === "selectOne" && Array.isArray(blk.options)) {
            blk.options.forEach((opt) => {
              const id = (opt?.id || "").trim();
              if (id) existingOptionIds.add(id);
            });
          }
          if (blk.type === "option") {
            const id = (blk?.id || "").trim();
            if (id) existingOptionIds.add(id);
          }
        });
      });

      // Find next available FillingNN prefix
      let fillingIndex = 1;
      let fillingPrefix = "";
      const hasPrefixConflict = (prefix) => {
        for (const id of existingOptionIds) {
          if (id.startsWith(prefix)) return true;
        }
        return false;
      };

      do {
        fillingPrefix = `Filling${String(fillingIndex).padStart(2, "0")}`;
        fillingIndex += 1;
      } while (hasPrefixConflict(fillingPrefix));

      // Build blocks for surface-filling section
      const blocks = [
        {
          type: "selectOne",
          label: null,
          options: [
            {
              keyword: "Open Tooth Chart",
              id: `${fillingPrefix}SurfacesFilled`,
              prompts: "",
              body: "",
              default: true,
              isTooltipOnly: false,
            },
          ],
        },
      ];

      // Add surface options
      const surfaceOptions = [
        // Crown surfaces
        { keyword: "Labial", suffix: "Labial", groupLabel: "Crown Surfaces?" },
        {
          keyword: "Lingual",
          suffix: "Lingual",
          groupLabel: "Crown Surfaces?",
        },
        { keyword: "Mesial", suffix: "Mesial", groupLabel: "Crown Surfaces?" },
        { keyword: "Distal", suffix: "Distal", groupLabel: "Crown Surfaces?" },
        {
          keyword: "Occlusal",
          suffix: "Occlusal",
          groupLabel: "Crown Surfaces?",
        },
        {
          keyword: "Incisal",
          suffix: "Incisal",
          groupLabel: "Crown Surfaces?",
        },
        { keyword: "Buccal", suffix: "Buccal", groupLabel: "Crown Surfaces?" },

        // Incisal edges
        {
          keyword: "Mesial corner",
          suffix: "MesialCorner",
          groupLabel: "Incisal Edges?",
        },
        {
          keyword: "Distal corner",
          suffix: "DistalCorner",
          groupLabel: "Incisal Edges?",
        },

        // Cusp capping
        {
          keyword: "Buccal cusp",
          suffix: "BuccalCusp",
          groupLabel: "Cusp Capping?",
        },
        {
          keyword: "Lingual cusp",
          suffix: "LingualCusp",
          groupLabel: "Cusp Capping?",
        },
        {
          keyword: "Mesiobuccal cusp",
          suffix: "MesiobuccalCusp",
          groupLabel: "Cusp Capping?",
        },
        {
          keyword: "Distobuccal cusp",
          suffix: "DistobuccalCusp",
          groupLabel: "Cusp Capping?",
        },
        {
          keyword: "Mesiolingual cusp",
          suffix: "MesiolingualCusp",
          groupLabel: "Cusp Capping?",
        },
        {
          keyword: "Distolingual cusp",
          suffix: "DistolingualCusp",
          groupLabel: "Cusp Capping?",
        },

        // Root surfaces
        {
          keyword: "Labial root",
          suffix: "LabialRoot",
          groupLabel: "Root Surfaces?",
        },
        {
          keyword: "Lingual root",
          suffix: "LingualRoot",
          groupLabel: "Root Surfaces?",
        },
        {
          keyword: "Mesial root",
          suffix: "MesialRoot",
          groupLabel: "Root Surfaces?",
        },
        {
          keyword: "Distal root",
          suffix: "DistalRoot",
          groupLabel: "Root Surfaces?",
        },
        {
          keyword: "Buccal root",
          suffix: "BuccalRoot",
          groupLabel: "Root Surfaces?",
        },
      ];

      surfaceOptions.forEach((opt) => {
        blocks.push({
          type: "option",
          keyword: opt.keyword,
          id: `${fillingPrefix}${opt.suffix}`,
          prompts: "",
          body: `- ${opt.keyword}.`,
          default: false,
          isTooltipOnly: false,
          groupLabel: opt.groupLabel,
        });
      });

      const sectionIdWithIndex = `${requestedBaseId}-${fillingPrefix.toLowerCase()}`;

      addSection({
        id: sectionIdWithIndex,
        title: baseTitle,
        mandatory: false,
        content: "[TOOTH_SURFACES]",
        blocks,
      });

      setShowToothSurfaceSectionModal(false);
    },
    [sections, addSection, setShowToothSurfaceSectionModal],
  );

  return { handleCreateToothSurfaceSection };
};

export default useToothSurfaceSection;
