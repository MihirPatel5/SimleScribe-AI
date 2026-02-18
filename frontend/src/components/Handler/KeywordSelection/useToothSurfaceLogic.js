import React from "react";

// Encapsulates tooth-surface selection and exclusion logic used by
// KeywordSelectionModalComponent.

export function useToothSurfaceLogic({ parsedSyntax, setKeywordSelections }) {
  const [surfaceFlowContext, setSurfaceFlowContext] = React.useState(null);
  const [excludedSurfaceOptionsBySection, setExcludedSurfaceOptionsBySection] =
    React.useState({});

  // Tooth number sets (FDI) for posterior/ premolar / anterior behaviour
  const MOLAR_TEETH = React.useMemo(
    () => new Set([16, 17, 18, 26, 27, 28, 36, 37, 38, 46, 47, 48]),
    [],
  );

  const PREMOLAR_TEETH = React.useMemo(
    () => new Set([14, 15, 24, 25, 34, 35, 44, 45]),
    [],
  );

  const ANTERIOR_TEETH = React.useMemo(
    () => new Set([11, 12, 13, 21, 22, 23, 31, 32, 33, 41, 42, 43]),
    [],
  );

  const handleToothSurfaceComplete = React.useCallback(
    ({ toothNumber, surfaces }) => {
      if (!surfaceFlowContext || !surfaceFlowContext.sectionKey) {
        setSurfaceFlowContext(null);
        return;
      }

      const { sectionKey } = surfaceFlowContext;

      let effectiveSurfaces = Array.isArray(surfaces) ? surfaces : [];

      if (!Array.isArray(effectiveSurfaces) || effectiveSurfaces.length === 0) {
        setSurfaceFlowContext(null);
        return;
      }

      // Build a label -> option_key map for this section so we can
      // tick the matching surface options automatically.
      const section = Array.isArray(parsedSyntax)
        ? parsedSyntax.find((sec) => sec.section_key === sectionKey)
        : null;

      if (!section || !Array.isArray(section.options)) {
        setSurfaceFlowContext(null);
        return;
      }

      const labelToOptionKey = {};
      section.options.forEach((opt) => {
        if (!opt || !opt.option_key) return;
        const rawLabel = opt.display_text || opt.option_key;
        if (!rawLabel) return;
        labelToOptionKey[rawLabel.toString().toLowerCase()] = opt.option_key;
      });

      // Determine which option labels should be hidden for this tooth
      const labelsToHide = new Set();

      if (toothNumber && MOLAR_TEETH.has(toothNumber)) {
        [
          "mesial corner",
          "distal corner",
          "incisal",
          "buccal cusp",
          "lingual cusp",
        ].forEach((l) => labelsToHide.add(l));
      } else if (toothNumber && PREMOLAR_TEETH.has(toothNumber)) {
        ["mesial corner", "distal corner", "incisal"].forEach((l) =>
          labelsToHide.add(l),
        );
      } else if (toothNumber && ANTERIOR_TEETH.has(toothNumber)) {
        [
          "buccal cusp",
          "lingual cusp",
          "mesiobuccal cusp",
          "distobuccal cusp",
          "mesiolingual cusp",
          "distolingual cusp",
        ].forEach((l) => labelsToHide.add(l));
      }

      if (labelsToHide.size > 0) {
        const lowerToHide = new Set(
          Array.from(labelsToHide).map((l) => l.toLowerCase()),
        );

        const excludedKeysForSection = Array.from(lowerToHide)
          .map((lbl) => labelToOptionKey[lbl])
          .filter(Boolean);

        if (excludedKeysForSection.length > 0) {
          setExcludedSurfaceOptionsBySection((prev) => {
            const existing = prev[sectionKey] || [];
            const merged = Array.from(
              new Set([...existing, ...excludedKeysForSection]),
            );
            return {
              ...prev,
              [sectionKey]: merged,
            };
          });
        }
      }

      const surfaceOptionKeys = effectiveSurfaces
        .map(
          (label) => labelToOptionKey[label && label.toString().toLowerCase()],
        )
        .filter(Boolean);

      if (surfaceOptionKeys.length === 0) {
        setSurfaceFlowContext(null);
        return;
      }

      // Get all surface options in this section (excluding "Select one" and trigger options)
      const allSurfaceOptions = section.options.filter((opt) => {
        if (!opt || !opt.option_key) return false;
        const rawLabel = (opt.display_text || opt.option_key)
          .toString()
          .toLowerCase();
        // Exclude the "Select one" trigger option and "SurfacesFilled" options
        if (
          rawLabel === "select one" ||
          rawLabel === "open tooth chart" ||
          opt.option_key.startsWith("SurfacesFilled")
        ) {
          return false;
        }
        // Include only actual surface options (those that have a label mapping)
        return labelToOptionKey[rawLabel] !== undefined;
      });

      // Identify unselected surface options to hide
      const unselectedSurfaceOptionKeys = allSurfaceOptions
        .map((opt) => {
          const rawLabel = (opt.display_text || opt.option_key)
            .toString()
            .toLowerCase();
          return labelToOptionKey[rawLabel];
        })
        .filter((key) => key && !surfaceOptionKeys.includes(key));

      // Add unselected surface options to exclusion list
      if (unselectedSurfaceOptionKeys.length > 0) {
        setExcludedSurfaceOptionsBySection((prev) => {
          const existing = prev[sectionKey] || [];
          const merged = Array.from(
            new Set([...existing, ...unselectedSurfaceOptionKeys]),
          );
          return {
            ...prev,
            [sectionKey]: merged,
          };
        });
      }

      setKeywordSelections((prev) => {
        const next = { ...prev };

        // First, clear any previous surface selections for this section
        // (since we only allow single tooth selection)
        allSurfaceOptions.forEach((opt) => {
          const rawLabel = (opt.display_text || opt.option_key)
            .toString()
            .toLowerCase();
          const optKey = labelToOptionKey[rawLabel];
          if (optKey) {
            delete next[optKey];
          }
        });

        // Now set only the selected surfaces
        surfaceOptionKeys.forEach((key) => {
          next[key] = true;
        });

        const metaKey = `_tooth_surfaces_${sectionKey}`;
        // Store only the current tooth selection (replace previous)
        next[metaKey] = {
          [toothNumber]: effectiveSurfaces,
        };

        try {
          const storedRaw = window.localStorage.getItem(metaKey);
          const stored = storedRaw ? JSON.parse(storedRaw) : {};
          const updated = {
            [toothNumber]: effectiveSurfaces,
          };
          window.localStorage.setItem(metaKey, JSON.stringify(updated));
        } catch (e) {
          console.error("Failed to persist tooth surfaces to localStorage", e);
        }

        return next;
      });

      setSurfaceFlowContext(null);
    },
    [
      parsedSyntax,
      setKeywordSelections,
      surfaceFlowContext,
      MOLAR_TEETH,
      PREMOLAR_TEETH,
      ANTERIOR_TEETH,
    ],
  );

  return {
    surfaceFlowContext,
    setSurfaceFlowContext,
    excludedSurfaceOptionsBySection,
    setExcludedSurfaceOptionsBySection,
    handleToothSurfaceComplete,
  };
}
