// Helper to generate a deterministic signature for a rule
export const getRuleSignature = (rule) => {
  if (!rule) return "";
  const ids = Array.isArray(rule.optionIds) ? [...rule.optionIds].sort() : [];
  const match = rule.match || "any";
  // Convert controllerSectionIndex to String safely, treating null/undefined as empty
  const cSecId =
    rule.controllerSectionIndex !== null &&
    rule.controllerSectionIndex !== undefined
      ? String(rule.controllerSectionIndex)
      : "";
  return `${rule.action}_${match}_${cSecId}_${ids.join(",")}`;
};

// Helper to get options for a specific section (UI helper)
export const getOptionsForSection = (section, searchTerm = "") => {
  const list = [];
  if (section && Array.isArray(section.blocks)) {
    section.blocks.forEach((blk) => {
      if (
        ((blk && blk.type === "selectOne") || blk.type === "selectMultiple") &&
        Array.isArray(blk.options)
      ) {
        blk.options.forEach((opt) => {
          const id = (opt?.id || "").trim();
          if (id) list.push({ id, label: opt.keyword || id });
        });
      } else if (blk && blk.type === "option") {
        const id = (blk.id || "").trim();
        if (id) list.push({ id, label: blk.keyword || id });
      }
    });
  }
  return list.filter(
    (o) =>
      o.label.toLowerCase().includes(searchTerm.toLowerCase()) ||
      o.id.toLowerCase().includes(searchTerm.toLowerCase()),
  );
};

// Generate summary text for a single rule
export const generateRuleSummary = (rule, sections) => {
  const sectionsInvolved = new Map(); // sectionIndex -> optionIds[]
  if (Array.isArray(rule.optionIds)) {
    rule.optionIds.forEach((optId) => {
      sections.forEach((sec, secIdx) => {
        if (sec && Array.isArray(sec.blocks)) {
          sec.blocks.forEach((blk) => {
            let hasOption = false;
            if (blk && blk.type === "selectOne") {
              hasOption = (blk.options || []).some(
                (opt) => opt?.id?.trim() === optId,
              );
            } else if (blk && blk.type === "option") {
              hasOption = blk.id?.trim() === optId;
            }
            if (hasOption) {
              if (!sectionsInvolved.has(secIdx)) {
                sectionsInvolved.set(secIdx, []);
              }
              const arr = sectionsInvolved.get(secIdx);
              if (!arr.includes(optId)) {
                arr.push(optId);
              }
            }
          });
        }
      });
    });
  }

  if (sectionsInvolved.size === 1) {
    const secIdx = Array.from(sectionsInvolved.keys())[0];
    const sec = sections[secIdx];
    return ` from "${sec?.title || sec?.id || `#${secIdx}`}"`;
  } else if (sectionsInvolved.size > 1) {
    const sectionLabels = Array.from(sectionsInvolved.keys()).map((secIdx) => {
      const sec = sections[secIdx];
      return `"${sec?.title || sec?.id || `#${secIdx}`}"`;
    });
    return ` from ${sectionLabels.join(", ")}`;
  }
  return " (controller not found)";
};

// Generate detailed summary for grouped rules (e.g. for AND logic groups)
export const generateGroupSummary = (rule, sections) => {
  const sectionsInvolved = new Map(); // sectionIndex -> { title, optionLabels: [] }
  const optionIds = Array.isArray(rule.optionIds) ? rule.optionIds : [];

  optionIds.forEach((optId) => {
    sections.forEach((sec, secIdx) => {
      if (!sec || !Array.isArray(sec.blocks)) return;
      sec.blocks.forEach((blk) => {
        let hasOption = false;
        let label = optId;
        if (blk && blk.type === "selectOne") {
          const found = (blk.options || []).find(
            (opt) => opt?.id?.trim() === optId,
          );
          if (found) {
            hasOption = true;
            label = found.keyword || found.id || optId;
          }
        } else if (blk && blk.type === "option") {
          if (blk.id?.trim() === optId) {
            hasOption = true;
            label = blk.keyword || blk.id || optId;
          }
        }
        if (hasOption) {
          if (!sectionsInvolved.has(secIdx)) {
            sectionsInvolved.set(secIdx, {
              title: sec.title || sec.id || `#${secIdx}`,
              optionLabels: [],
            });
          }
          const entry = sectionsInvolved.get(secIdx);
          if (!entry.optionLabels.includes(label)) {
            entry.optionLabels.push(label);
          }
        }
      });
    });
  });

  if (sectionsInvolved.size === 0) {
    return " (controllers not found)";
  }

  const parts = Array.from(sectionsInvolved.values()).map((entry) => {
    if (entry.optionLabels.length === 0) {
      return ` from "${entry.title}"`;
    }
    return ` from "${entry.title}": [${entry.optionLabels.join(", ")}]`;
  });

  return parts.join("; ");
};
