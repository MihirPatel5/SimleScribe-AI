import React, { useState, useEffect } from "react";
import { X, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { getNoteTemplates, getTemplate } from "../../../api";
import {
  formatTimestamp,
  formatTimestampDetailed,
} from "../../../utils/dateUtils";

const OpenTemplateModal = ({ isOpen, onClose, onLoadTemplate }) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [isSearching, setIsSearching] = useState(false);

  // Debounced search effect - handles both initial load and search
  useEffect(() => {
    if (!isOpen) return;

    // Show searching indicator for queries with 1 character
    if (searchQuery.length === 1) {
      setIsSearching(true);
    }

    const timeoutId = setTimeout(() => {
      // Only search if query has at least 2 characters or is empty (show all)
      if (searchQuery.length === 0 || searchQuery.length >= 2) {
        setCurrentPage(1);
        setIsSearching(false);
        fetchTemplates(searchQuery, 1);
      }
    }, 800); // 800ms debounce for smoother experience

    return () => clearTimeout(timeoutId);
  }, [searchQuery, isOpen]);

  if (!isOpen) return null;

  const fetchTemplates = async (query = "", page = 1) => {
    setLoading(true);
    setError(null);
    try {
      const response = await getNoteTemplates(page, 20, query);
      const data = response.data;

      // Handle paginated response
      setTemplates(data.results || []);
      setCurrentPage(page);
      setTotalCount(data.count || 0);
      setTotalPages(Math.ceil((data.count || 0) / 20));
    } catch (err) {
      console.error("Error fetching templates:", err);
      setError(
        "Failed to load templates from server. Please check your connection and try again.",
      );
      setTemplates([]);
      setTotalCount(0);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  };

  // Handle search
  const handleSearch = (e) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchTemplates(searchQuery, 1);
  };

  // Handle pagination
  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages) {
      fetchTemplates(searchQuery, newPage);
    }
  };

  const handleLoadTemplate = async () => {
    if (!selectedTemplate) return;
    try {
      // Always fetch the latest detail (includes template_content)
      const { data } = await getTemplate(selectedTemplate.id);
      const parsedTemplate = parseTemplateContent(data);
      onLoadTemplate(parsedTemplate);
      onClose();
      setSelectedTemplate(null);
      setSearchQuery("");
    } catch (e) {
      console.error("Failed to load template details", e);
      // Fallback to the currently selected object if detail fetch fails
      const parsedTemplate = parseTemplateContent(selectedTemplate);
      onLoadTemplate(parsedTemplate);
      onClose();
      setSelectedTemplate(null);
      setSearchQuery("");
    }
  };

  const parseTemplateContent = (template) => {
    const sections = [];
    const content = template?.template_content || "";
    // Pre-clean at file scope: normalize tag lines in case users typed leading/trailing symbols.
    // 1) Remove leading bullet/special characters before tags
    // 2) Remove trailing bullet/punctuation after tags
    // 3) Also handle our previous case of "- [TAG]"
    let cleanedContent = content.replace(
      /^[ \t]*[-–—•*+]+\s*(\[[A-Z_]+(?:_[A-Z]+)?[:/][^\]]*\])[ \t]*$/gm,
      "$1",
    );
    cleanedContent = cleanedContent.replace(
      /^[ \t]*(\[[A-Z_]+(?:_[A-Z]+)?[:/][^\]]*\])[ \t]*[-–—•*+.,;:]+[ \t]*$/gm,
      "$1",
    );
    cleanedContent = cleanedContent.replace(
      /^[ \t]*-\s*(\[[A-Z_]+(?:_[A-Z]+)?[:/][^\]]*\])/gm,
      "$1",
    );

    const tagCaseRegex =
      /\[(\/)?(section_name|section_mandatory|section|options|select_one|select_multiple|option_if|tooltip_only|show_options_if_(?:any|all|option)|hide_options_if_(?:any|all|option)|include_if_(?:any|all|option|section|group|condition)|exclude_if_(?:any|all|option|section|group|condition))(\s*[^\]]*)\]/gi;
    cleanedContent = cleanedContent.replace(
      tagCaseRegex,
      (m, slash, tag, rest) => {
        return `[${slash ? "/" : ""}${tag.toUpperCase()}${rest || ""}]`;
      },
    );

    if (cleanedContent) {
      // First, parse named sections
      const namedRegex =
        /\[SECTION_NAME:\s*"([^"]+)"\]([\s\S]*?)\[\/SECTION_NAME\]/g;
      const namedRanges = [];
      let match;
      while ((match = namedRegex.exec(cleanedContent)) !== null) {
        const sectionId = match[1];
        const sectionBody = match[2] || "";
        const section = parseSectionContent(
          sectionId,
          sectionBody.trim(),
          sections.length + 1,
          sections,
        );
        sections.push(section);
        namedRanges.push({
          start: match.index,
          end: match.index + match[0].length,
        });
      }

      // Then, also parse any standalone [SECTION]... blocks that are not inside a [SECTION_NAME]
      const unnamedRegex =
        /\[(SECTION_MANDATORY|SECTION)[^\]]*\]([\s\S]*?)\[\/(SECTION_MANDATORY|SECTION)\]/g;
      let uMatch;
      while ((uMatch = unnamedRegex.exec(cleanedContent)) !== null) {
        const blockStart = uMatch.index;
        const blockEnd = uMatch.index + uMatch[0].length;
        const insideNamed = namedRanges.some(
          (r) => blockStart >= r.start && blockEnd <= r.end,
        );
        if (insideNamed) continue;

        // Generate an ID based on the first non-tag line inside the block
        const inner = uMatch[2] || "";
        const lines = inner.split("\n");
        let title = "Imported Section";
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i].trim();
          if (line && !line.startsWith("[")) {
            title = line;
            break;
          }
        }
        const slugify = (t) =>
          (t || "section")
            .toString()
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9\s-]/g, "")
            .replace(/\s+/g, "-")
            .replace(/-+/g, "-")
            .slice(0, 60);
        const existingIds = new Set(sections.map((s) => s.id));
        let base = slugify(title) || "section";
        let genId = base;
        let i = 1;
        while (existingIds.has(genId)) genId = `${base}-${i++}`;

        const section = parseSectionContent(
          genId,
          uMatch[0],
          sections.length + 1,
          sections,
        );
        sections.push(section);
      }

      // After we have initial sections, reconstruct any section-level wrappers
      // like INCLUDE/EXCLUDE_IF_ANY/ALL/OPTION that wrap around the [SECTION_NAME]
      // NEW: Support multiple sequential [INCLUDE_IF_ALL] tags with single closing tag
      const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      sections.forEach((sec) => {
        try {
          const id = (sec?.id || "").toString();
          if (!id) return;

          // Pattern 1: Handle multiple sequential [INCLUDE_IF_ALL] tags with single closing tag
          // Example: [INCLUDE_IF_ALL: "A"] [INCLUDE_IF_ALL: "B", "C"] [SECTION_NAME: "id"] ... [/SECTION_NAME] [/INCLUDE_IF_ALL]
          const multipleAllPattern = new RegExp(
            `((?:\\[INCLUDE_IF_ALL:\\s*[^\\]]+\\]\\s*)+)` + // One or more opening tags
              `\\[SECTION_NAME:\\s*"${escapeRegExp(id)}"\\]` +
              `[\\s\\S]*?` +
              `\\[/SECTION_NAME\\]\\s*` +
              `\\[/INCLUDE_IF_ALL\\]`, // Single closing tag
            "m",
          );
          const multipleAllMatch = cleanedContent.match(multipleAllPattern);

          if (multipleAllMatch) {
            // Extract all opening [INCLUDE_IF_ALL] tags
            const openingTagsStr = multipleAllMatch[1];
            const allTagsRegex = /\[INCLUDE_IF_ALL:\s*([^\]]+)\]/g;
            const allGroups = [];
            let tagMatch;

            while ((tagMatch = allTagsRegex.exec(openingTagsStr)) !== null) {
              const conditionsStr = tagMatch[1] || "";
              const ids = [];
              // Extract multiple quoted conditions
              const idRe = /"([^"]+)"/g;
              let m2;
              while ((m2 = idRe.exec(conditionsStr)) !== null) {
                const v = (m2[1] || "").trim();
                if (v) ids.push(v);
              }

              if (ids.length > 0) {
                allGroups.push({
                  op: "AND",
                  rules: [
                    {
                      action: "include",
                      match: "all",
                      controllerSectionIndex: null,
                      optionIds: ids,
                    },
                  ],
                });
              }
            }

            if (allGroups.length > 0) {
              sec.depRulesGroups = allGroups;
            }
          } else {
            // Pattern 2: Single wrapper (backward compatibility)
            // Pattern: [INCLUDE_IF_ANY: ...] immediately followed by [SECTION_NAME: "id"]
            const wrapRe = new RegExp(
              `\\[(INCLUDE|EXCLUDE)_IF_(ANY|ALL|OPTION|SECTION|GROUP|CONDITION):\\s*([^\\]]+)\\]\\s*` +
                `\\[SECTION_NAME:\\s*"${escapeRegExp(id)}"\\]` +
                `[\\s\\S]*?` +
                `\\[/SECTION_NAME\\]\\s*` +
                `\\[\\/(INCLUDE|EXCLUDE)_IF_(?:ANY|ALL|OPTION|SECTION|GROUP|CONDITION)\\]`,
              "m",
            );
            const wm = cleanedContent.match(wrapRe);
            if (wm) {
              // Validate that opening and closing tags match
              const openingAction = wm[1].toLowerCase();
              const closingAction = wm[4].toLowerCase();

              if (openingAction === closingAction) {
                const action =
                  openingAction === "exclude" ? "exclude" : "include";
                const matchTypeRaw = (wm[2] || "any").toLowerCase();
                const matchType =
                  matchTypeRaw === "option"
                    ? "one"
                    : matchTypeRaw === "section"
                      ? "section"
                      : matchTypeRaw === "group"
                        ? "group"
                        : matchTypeRaw === "condition"
                          ? "condition"
                          : matchTypeRaw;
                const ids = [];
                const conditionsStr = wm[3] || "";

                // Parse conditions based on match type
                if (matchType === "section" || matchType === "group") {
                  // For SECTION and GROUP types, extract single quoted condition
                  const singleMatch = conditionsStr.match(/"([^"]+)"/);
                  if (singleMatch) {
                    ids.push(singleMatch[1]);
                  }
                } else if (matchType === "condition") {
                  // For CONDITION type, extract the entire condition string
                  ids.push(conditionsStr.trim());
                } else {
                  // For ANY/ALL/OPTION types, extract multiple quoted conditions
                  const idRe = /"([^"]+)"/g;
                  let m2;
                  while ((m2 = idRe.exec(conditionsStr)) !== null) {
                    const v = (m2[1] || "").trim();
                    if (v) ids.push(v);
                  }
                }
                if (ids.length) {
                  sec.depRulesGroups = [
                    {
                      op: "AND",
                      rules: [
                        {
                          action,
                          match: matchType,
                          controllerSectionIndex: null,
                          optionIds: ids,
                          // Add additional fields for new match types
                          ...(matchType === "section" && { sectionIds: ids }),
                          ...(matchType === "group" && { groupIds: ids }),
                          ...(matchType === "condition" && {
                            conditionStr: ids[0],
                          }),
                        },
                      ],
                    },
                  ];
                }
              }
            }
          }
        } catch {
          // Ignore errors when processing section wrappers
        }
      });

      // Fallback if no sections found
      if (sections.length === 0) {
        sections.push({
          id: "section-1",
          title: template.template_name || "Imported Section",
          content: cleanedContent,
          mandatory: false,
          blocks: [],
        });
      }
    }

    // --- Deduplicate and normalize blocks / options -----------------
    sections.forEach((sec) => {
      if (!Array.isArray(sec.blocks)) return;
      // 1. Remove duplicate blocks by id
      const seenBlockIds = new Set();
      sec.blocks = sec.blocks.filter((blk) => {
        if (!blk || !blk.id) return true;
        if (seenBlockIds.has(blk.id)) return false;
        seenBlockIds.add(blk.id);
        return true;
      });

      // 2. Normalization to help grouping in serializer
      // 2a. For each SELECT_ONE or SELECT_MULTIPLE block, dedup options and share identical depRulesGroups
      sec.blocks.forEach((blk) => {
        if (
          (blk.type !== "selectOne" && blk.type !== "selectMultiple") ||
          !Array.isArray(blk.options)
        )
          return;

        // Remove duplicate options (same option_id / id / option_key)
        const seenOpts = new Set();
        blk.options = blk.options.filter((opt) => {
          const oid = opt.option_id || opt.id || opt.option_key;
          if (!oid) return true;
          if (seenOpts.has(oid)) return false;
          seenOpts.add(oid);
          return true;
        });

        // Share identical rule groups so serializer can wrap once per group
        const sharedGroupMap = new Map();
        blk.options.forEach((opt) => {
          if (!Array.isArray(opt.depRulesGroups)) return;
          opt.depRulesGroups = opt.depRulesGroups.map((grp) => {
            if (!grp || !Array.isArray(grp.rules) || grp.rules.length === 0)
              return grp;
            const r = grp.rules[0] || {};
            const key = `${r.action}_${r.match}_${(r.optionIds || []).join("|")}_${r.controllerSectionIndex ?? ""}`;
            if (sharedGroupMap.has(key)) {
              return sharedGroupMap.get(key);
            }
            sharedGroupMap.set(key, grp);
            return grp;
          });
        });
      });

      // 2b. For standalone OPTION blocks (no SELECT_ONE), also share identical depRulesGroups
      // so that blocks with the same dependency rule can be grouped together by the serializer.
      const sharedStandaloneGroupMap = new Map();
      sec.blocks.forEach((blk) => {
        if (blk.type !== "option") return;
        if (!Array.isArray(blk.depRulesGroups)) return;

        // Create a signature based on ALL dependency groups (not just first rule)
        const groupSignature = blk.depRulesGroups
          .map((grp) => {
            if (!grp || !Array.isArray(grp.rules) || grp.rules.length === 0)
              return "";
            const r = grp.rules[0] || {};
            return `${r.action}_${r.match}_${(r.optionIds || []).join("|")}_${r.controllerSectionIndex ?? ""}`;
          })
          .filter(Boolean)
          .join("||");

        if (sharedStandaloneGroupMap.has(groupSignature)) {
          blk.depRulesGroups = sharedStandaloneGroupMap.get(groupSignature);
        } else {
          sharedStandaloneGroupMap.set(groupSignature, blk.depRulesGroups);
        }
      });
    });

    // ---------------------------------------------------------------
    return { ...template, sections };
  };

  // Normalize whitespace to prevent excessive blank lines in rendered content
  // - Collapse 3+ consecutive newlines to a single blank line
  // - Trim trailing spaces on each line
  // - Trim leading/trailing newlines
  const normalizeWhitespace = (text) => {
    if (!text) return "";
    // Normalize Windows line endings first
    let out = String(text).replace(/\r\n?/g, "\n");
    // Trim trailing spaces per line
    out = out.replace(/[ \t]+$/gm, "");
    // Remove empty lines directly before or after a tag line to avoid gaps
    // Example: blank lines around [OPTION_IF], [/OPTION_IF], [SELECT_ONE], [/SELECT_ONE]
    out = out
      .replace(/\n\s*\n(?=\s*\[)/g, "\n")
      .replace(/(\])\s*\n\s*\n/g, "$1\n");
    // Collapse any remaining 3+ newlines into a single blank line
    out = out.replace(/\n{3,}/g, "\n\n");
    return out.trim();
  };

  const parseSectionContent = (
    sectionName,
    sectionContent,
    index,
    allSections = [],
  ) => {
    const section = {
      id: sectionName,
      title: "",
      content: "",
      mandatory: false,
      blocks: [],
    };

    function extractAttributes(tagWithAttrs) {
      const result = { columns: null, flow: null, label: null };
      if (!tagWithAttrs) return result;

      // Extract COLUMNS
      const colMatch = tagWithAttrs.match(/COLUMNS="(\d+)"/i);
      if (colMatch) result.columns = parseInt(colMatch[1], 10);

      // Extract FLOW
      const flowMatch = tagWithAttrs.match(/FLOW="([^"]+)"/i);
      if (flowMatch) result.flow = flowMatch[1];

      // Extract Label (quoted string not preceded by =)
      const labelMatch = tagWithAttrs.match(/(?:^|[:,\s])"([^"]+)"/);
      if (labelMatch) result.label = labelMatch[1];

      return result;
    }

    // Find the inner content between [SECTION]...[/SECTION] (or [SECTION_MANDATORY])
    // IMPORTANT: Only match [TOOLTIP_ONLY] that appears immediately after the section tag,
    // NOT inside option blocks or elsewhere in the content
    const bodyMatch = sectionContent.match(
      /\[(SECTION_MANDATORY|SECTION)([^\]]*)\]([\s\S]*?)\[\/(SECTION_MANDATORY|SECTION)\]/,
    );

    // Declare inner variable before use
    let inner = sectionContent; // Default to full content

    // Extract Section attributes from the opening tag
    if (bodyMatch) {
      const sectionTag = bodyMatch[1]; // "SECTION_MANDATORY" or "SECTION"
      const sectionTagAttrs = bodyMatch[2] || ""; // Attributes in the tag itself
      const sectionInnerContent = bodyMatch[3] || ""; // Content between tags

      // Extract attributes from the section tag
      const tagMatch = sectionTagAttrs.match(/[^\]]*/);
      if (tagMatch && tagMatch[0]) {
        const attrs = extractAttributes(tagMatch[0]);
        if (attrs.columns) section.columns = attrs.columns;
        if (attrs.flow) section.flow = attrs.flow;
      }

      // Check if this is a mandatory section
      if (sectionTag === "SECTION_MANDATORY") {
        section.mandatory = true;
      }

      // Check if [TOOLTIP_ONLY] appears immediately after the section tag
      // Look for pattern: [SECTION] [TOOLTIP_ONLY] or [SECTION_MANDATORY] [TOOLTIP_ONLY]
      // This should be at the start of the inner content, not inside option blocks
      const tooltipOnlyPattern = /^(\s*\[TOOLTIP_ONLY\]\s*)/i;
      let cleanedInnerContent = sectionInnerContent;
      const tooltipMatch = cleanedInnerContent.match(tooltipOnlyPattern);

      if (tooltipMatch) {
        // [TOOLTIP_ONLY] is at section level (right after section tag)
        section.isTooltipOnly = true;
        // Remove the [TOOLTIP_ONLY] tag from inner content so it doesn't appear in the parsed content
        cleanedInnerContent = cleanedInnerContent.replace(
          tooltipOnlyPattern,
          "",
        );
      } else {
        section.isTooltipOnly = false;
      }

      // Use cleaned inner content
      inner = cleanedInnerContent;
    }
    // Pre-clean: if previous saves left tag lines bullet-prefixed, un-bullet them
    inner = inner.replace(/^[ \t]*-\s*(\[[A-Z_]+[:/])/gm, "$1");

    // Check if section starts with [TOOTH_SURFACES] tag and preserve it
    let toothSurfacesTag = "";
    const toothSurfacesMatch = inner.match(/^\s*\[TOOTH_SURFACES\]\s*/);
    if (toothSurfacesMatch) {
      toothSurfacesTag = "[TOOTH_SURFACES]";
      // Remove it temporarily so title extraction works correctly
      inner = inner.replace(/^\s*\[TOOTH_SURFACES\]\s*/, "");
    }

    // Extract the display title (first non-empty, non-tag line)
    const lines = inner.split("\n");
    let titleIndex = -1;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line && !line.startsWith("[")) {
        section.title = line;
        titleIndex = i;
        break;
      }
    }

    // Helper function to find the next standalone OPTION_IF block with proper nested bracket handling
    const findNextStandaloneOptionIf = (text, startPos) => {
      const start = text.indexOf("[OPTION_IF:", startPos);
      if (start === -1) return null;

      let cursor = start + "[OPTION_IF:".length;
      const n = text.length;

      // Skip whitespace
      while (cursor < n && /\s/.test(text[cursor])) cursor++;

      // Parse header with nested bracket support
      let depth = 0;
      while (cursor < n) {
        const ch = text[cursor];
        if (ch === "[") {
          depth++;
          cursor++;
          continue;
        }
        if (ch === "]") {
          if (depth > 0) {
            depth--;
            cursor++;
            continue;
          }
          cursor++;
          break;
        }
        cursor++;
      }

      // Find the closing tag
      const endTag = "[/OPTION_IF]";
      const endIdx = text.indexOf(endTag, cursor);
      if (endIdx === -1) return null;

      return {
        start,
        end: endIdx + endTag.length,
        fullMatch: text.slice(start, endIdx + endTag.length),
      };
    };

    const processContentInOriginalOrder = (content) => {
      const blocks = [];
      let remainingContent = content;
      let currentPosition = 0;

      // Process wrapped SELECT_ONE blocks, regular SELECT_ONE blocks, and OPTION_IF blocks in order
      const patterns = [
        {
          // Support multiple sequential SHOW/HIDE wrappers before a SELECT_ONE,
          // with a single closing tag after the SELECT_ONE block.
          // Example:
          // [SHOW_OPTIONS_IF_ALL: "A"] [SHOW_OPTIONS_IF_ALL: "B"] [SELECT_ONE] ... [/SELECT_ONE] [/SHOW_OPTIONS_IF_ALL]
          regex:
            /((?:\[(?:SHOW|HIDE)_OPTIONS_IF_(?:ANY|ALL|OPTION):[^\]]+\]\s*)+)\[SELECT_ONE([^\]]*)\]([\s\S]*?)\[\/SELECT_ONE\]\s*\[\/(?:SHOW|HIDE)_OPTIONS_IF_(?:ANY|ALL|OPTION)\]/g,
          type: "wrappedSelectOne",
        },
        {
          // Support multiple sequential SHOW/HIDE wrappers before an OPTIONS block,
          // with a single closing tag after the OPTIONS block.
          regex:
            /((?:\[(?:SHOW|HIDE)_OPTIONS_IF_(?:ANY|ALL|OPTION):[^\]]+\]\s*)+)\[OPTIONS([^\]]*)\]([\s\S]*?)\[\/OPTIONS\]\s*\[\/(?:SHOW|HIDE)_OPTIONS_IF_(?:ANY|ALL|OPTION)\]/g,
          type: "wrappedOptions",
        },
        {
          // Support multiple sequential SHOW/HIDE wrappers before a SELECT_MULTIPLE,
          // with a single closing tag after the SELECT_MULTIPLE block.
          // Example:
          // [SHOW_OPTIONS_IF_ALL: "A"] [SHOW_OPTIONS_IF_ALL: "B"] [SELECT_MULTIPLE] ... [/SELECT_MULTIPLE] [/SHOW_OPTIONS_IF_ALL]
          regex:
            /((?:\[(?:SHOW|HIDE)_OPTIONS_IF_(?:ANY|ALL|OPTION):[^\]]+\]\s*)+)\[SELECT_MULTIPLE([^\]]*)\]([\s\S]*?)\[\/SELECT_MULTIPLE\]\s*\[\/(?:SHOW|HIDE)_OPTIONS_IF_(?:ANY|ALL|OPTION)\]/g,
          type: "wrappedSelectMultiple",
        },
        {
          // Multiple sequential SHOW/HIDE wrappers around standalone OPTION blocks
          // Example: [SHOW_OPTIONS_IF_ALL: "A"] [SHOW_OPTIONS_IF_ALL: "B"] [OPTION_IF: ...] [OPTION_IF: ...] [/SHOW_OPTIONS_IF_ALL]
          regex:
            /((?:\[(?:SHOW|HIDE)_OPTIONS_IF_(?:ANY|ALL|OPTION):[^\]]+\]\s*)+)((?:\[\/?OPTION_IF[^\]]*\][\s\S]*?)+)\s*\[\/(?:SHOW|HIDE)_OPTIONS_IF_(?:ANY|ALL|OPTION)\]/g,
          type: "wrappedStandaloneOptions",
        },
        {
          regex: /\[SELECT_ONE([^\]]*)\]([\s\S]*?)\[\/SELECT_ONE\]/g,
          type: "selectOne",
        },
        {
          regex: /\[SELECT_MULTIPLE([^\]]*)\]([\s\S]*?)\[\/SELECT_MULTIPLE\]/g,
          type: "selectMultiple",
        },
        {
          regex: /\[OPTIONS([^\]]*)\]([\s\S]*?)\[\/OPTIONS\]/g,
          type: "options",
        },
        {
          regex:
            /\[(SHOW|HIDE)_OPTIONS_IF_(OPTION|ANY|ALL):\s*([^\]]+)\]([\s\S]*?)\[\/\1_OPTIONS_IF_\2\]/g,
          type: "showHideWrapper",
        },
        {
          regex: null, // Will be handled by custom parser
          type: "optionIf",
          customParser: true,
        },
      ];

      let foundMatch = true;

      while (foundMatch && currentPosition < remainingContent.length) {
        foundMatch = false;
        let earliestMatch = null;
        let earliestType = null;
        let earliestIndex = Infinity;

        // Find the earliest match among all patterns
        patterns.forEach(({ regex, type, customParser }) => {
          if (customParser && type === "optionIf") {
            // Use custom parser for standalone OPTION_IF blocks
            const optionIfMatch = findNextStandaloneOptionIf(
              remainingContent,
              currentPosition,
            );
            if (optionIfMatch && optionIfMatch.start < earliestIndex) {
              earliestIndex = optionIfMatch.start;
              earliestMatch = [optionIfMatch.fullMatch]; // Create array-like match object
              earliestType = type;
            }
          } else if (regex) {
            regex.lastIndex = currentPosition;
            const match = regex.exec(remainingContent);
            if (match && match.index < earliestIndex) {
              earliestIndex = match.index;
              earliestMatch = match;
              earliestType = type;
            }
          }
        });

        if (earliestMatch) {
          foundMatch = true;

          // Add text content before the match
          if (earliestIndex > currentPosition) {
            const textBefore = remainingContent.slice(
              currentPosition,
              earliestIndex,
            );
            if (textBefore.trim()) {
              blocks.push({ type: "text", content: textBefore });
            }
          }

          // Process the matched block based on type
          if (earliestType === "wrappedSelectOne") {
            const [, wrapperTags, selectOneAttrs, selectOneContent] =
              earliestMatch;
            const fullWrappedMatch = earliestMatch[0];

            const attrs = extractAttributes(selectOneAttrs);
            const wrappedSelectOneLabel = attrs.label;

            const blockOptions = parseOptionBlocks(selectOneContent);

            // Parse ALL wrapper tags (multiple sequential dependencies) and store as GROUPS
            const allWrapperGroups = [];
            const wrapperTagRegex =
              /\[(SHOW|HIDE)_OPTIONS_IF_(ANY|ALL|OPTION):\s*([^\]]+)\]/g;
            let wrapperMatch;

            while (
              (wrapperMatch = wrapperTagRegex.exec(wrapperTags)) !== null
            ) {
              const actionKW = wrapperMatch[1];
              const matchTypeKW = wrapperMatch[2];
              const conditionsStr = wrapperMatch[3] || "";

              const conditionIds = [];
              if (matchTypeKW === "OPTION") {
                const singleMatch = conditionsStr.match(/"([^"]+)"/);
                if (singleMatch) {
                  conditionIds.push(singleMatch[1]);
                }
              } else {
                const quotedMatches = conditionsStr.match(/"([^"]+)"/g);
                if (quotedMatches) {
                  quotedMatches.forEach((m) => {
                    const v = m.replace(/"/g, "");
                    if (v) conditionIds.push(v);
                  });
                }
              }

              if (conditionIds.length === 0) continue;

              // Find controller section index for this wrapper
              let controllerSectionIndex = null;
              for (
                let secIndex = 0;
                secIndex < allSections.length;
                secIndex++
              ) {
                const sec = allSections[secIndex];
                if (sec && Array.isArray(sec.blocks)) {
                  for (const blk of sec.blocks) {
                    if (
                      blk &&
                      (blk.type === "selectOne" ||
                        blk.type === "selectMultiple") &&
                      Array.isArray(blk.options)
                    ) {
                      const hasControllerOption = blk.options.some(
                        (opt) => opt.id && conditionIds.includes(opt.id),
                      );
                      if (hasControllerOption) {
                        controllerSectionIndex = secIndex;
                        break;
                      }
                    } else if (blk && blk.type === "option" && blk.id) {
                      if (conditionIds.includes(blk.id)) {
                        controllerSectionIndex = secIndex;
                        break;
                      }
                    }
                  }
                  if (controllerSectionIndex !== null) break;
                }
              }

              // Create a separate AND group for EACH wrapper (OR logic between groups)
              allWrapperGroups.push({
                op: "AND",
                rules: [
                  {
                    action: actionKW.toLowerCase() === "hide" ? "hide" : "show",
                    match:
                      matchTypeKW === "OPTION"
                        ? "one"
                        : matchTypeKW.toLowerCase(),
                    controllerSectionIndex,
                    optionIds: conditionIds,
                    targetOptionIds: blockOptions
                      .map((opt) => opt.id)
                      .filter((id) => id && id.trim().length > 0),
                  },
                ],
              });
            }

            const wrappedSelectOneBlock = {
              type: "selectOne",
              options: blockOptions,
              depRulesGroups: allWrapperGroups, // STORE AS GROUPS, not flat rules
              originalContent: fullWrappedMatch,
              columns: attrs.columns,
              flow: attrs.flow,
            };
            if (wrappedSelectOneLabel) {
              wrappedSelectOneBlock.label = wrappedSelectOneLabel;
            }
            blocks.push(wrappedSelectOneBlock);
          } else if (earliestType === "wrappedOptions") {
            const [, wrapperTags, optionsAttrs, optionsContent] = earliestMatch;
            const fullWrappedMatch = earliestMatch[0];

            const attrs = extractAttributes(optionsAttrs);
            const wrappedOptionsLabel = attrs.label;

            const blockOptions = parseOptionBlocks(optionsContent);

            // Parse ALL wrapper tags (multiple sequential dependencies) and store as GROUPS
            const allWrapperGroups = [];
            const wrapperTagRegex =
              /\[(SHOW|HIDE)_OPTIONS_IF_(ANY|ALL|OPTION):\s*([^\]]+)\]/g;
            let wrapperMatch;

            while (
              (wrapperMatch = wrapperTagRegex.exec(wrapperTags)) !== null
            ) {
              const actionKW = wrapperMatch[1];
              const matchTypeKW = wrapperMatch[2];
              const conditionsStr = wrapperMatch[3] || "";

              const conditionIds = [];
              if (matchTypeKW === "OPTION") {
                const singleMatch = conditionsStr.match(/"([^"]+)"/);
                if (singleMatch) {
                  conditionIds.push(singleMatch[1]);
                }
              } else {
                const quotedMatches = conditionsStr.match(/"([^"]+)"/g);
                if (quotedMatches) {
                  quotedMatches.forEach((m) => {
                    const v = m.replace(/"/g, "");
                    if (v) conditionIds.push(v);
                  });
                }
              }

              if (conditionIds.length === 0) continue;

              // Find controller section index for this wrapper
              let controllerSectionIndex = null;
              for (
                let secIndex = 0;
                secIndex < allSections.length;
                secIndex++
              ) {
                const sec = allSections[secIndex];
                if (sec && Array.isArray(sec.blocks)) {
                  for (const blk of sec.blocks) {
                    if (
                      blk &&
                      (blk.type === "selectOne" ||
                        blk.type === "selectMultiple" ||
                        blk.type === "optionsIf") &&
                      Array.isArray(blk.options)
                    ) {
                      const hasControllerOption = blk.options.some(
                        (opt) => opt.id && conditionIds.includes(opt.id),
                      );
                      if (hasControllerOption) {
                        controllerSectionIndex = secIndex;
                        break;
                      }
                    } else if (blk && blk.type === "option" && blk.id) {
                      if (conditionIds.includes(blk.id)) {
                        controllerSectionIndex = secIndex;
                        break;
                      }
                    }
                  }
                  if (controllerSectionIndex !== null) break;
                }
              }

              // Create a separate AND group for EACH wrapper (OR logic between groups)
              allWrapperGroups.push({
                op: "AND",
                rules: [
                  {
                    action: actionKW.toLowerCase() === "hide" ? "hide" : "show",
                    match:
                      matchTypeKW === "OPTION"
                        ? "one"
                        : matchTypeKW.toLowerCase(),
                    controllerSectionIndex,
                    optionIds: conditionIds,
                    targetOptionIds: blockOptions
                      .map((opt) => opt.id)
                      .filter((id) => id && id.trim().length > 0),
                  },
                ],
              });
            }

            const wrappedOptionsBlock = {
              type: "optionsIf",
              options: blockOptions,
              depRulesGroups: allWrapperGroups,
              originalContent: fullWrappedMatch,
              columns: attrs.columns,
              flow: attrs.flow,
            };
            if (wrappedOptionsLabel) {
              wrappedOptionsBlock.label = wrappedOptionsLabel;
            }
            blocks.push(wrappedOptionsBlock);
          } else if (earliestType === "wrappedSelectMultiple") {
            const [, wrapperTags, selectMultipleAttrs, selectMultipleContent] =
              earliestMatch;
            const fullWrappedMatch = earliestMatch[0];

            const attrs = extractAttributes(selectMultipleAttrs);
            const wrappedSelectMultipleLabel = attrs.label;

            const blockOptions = parseOptionBlocks(selectMultipleContent);

            // Parse ALL wrapper tags (multiple sequential dependencies) and store as GROUPS
            const allWrapperGroups = [];
            const wrapperTagRegex =
              /\[(SHOW|HIDE)_OPTIONS_IF_(ANY|ALL|OPTION):\s*([^\]]+)\]/g;
            let wrapperMatch;

            while (
              (wrapperMatch = wrapperTagRegex.exec(wrapperTags)) !== null
            ) {
              const actionKW = wrapperMatch[1];
              const matchTypeKW = wrapperMatch[2];
              const conditionsStr = wrapperMatch[3] || "";

              const conditionIds = [];
              if (matchTypeKW === "OPTION") {
                const singleMatch = conditionsStr.match(/"([^"]+)"/);
                if (singleMatch) {
                  conditionIds.push(singleMatch[1]);
                }
              } else {
                const quotedMatches = conditionsStr.match(/"([^"]+)"/g);
                if (quotedMatches) {
                  quotedMatches.forEach((m) => {
                    const v = m.replace(/"/g, "");
                    if (v) conditionIds.push(v);
                  });
                }
              }

              if (conditionIds.length === 0) continue;

              // Find controller section index for this wrapper
              let controllerSectionIndex = null;
              for (
                let secIndex = 0;
                secIndex < allSections.length;
                secIndex++
              ) {
                const sec = allSections[secIndex];
                if (sec && Array.isArray(sec.blocks)) {
                  for (const blk of sec.blocks) {
                    if (
                      blk &&
                      (blk.type === "selectOne" ||
                        blk.type === "selectMultiple") &&
                      Array.isArray(blk.options)
                    ) {
                      const hasControllerOption = blk.options.some(
                        (opt) => opt.id && conditionIds.includes(opt.id),
                      );
                      if (hasControllerOption) {
                        controllerSectionIndex = secIndex;
                        break;
                      }
                    } else if (blk && blk.type === "option" && blk.id) {
                      if (conditionIds.includes(blk.id)) {
                        controllerSectionIndex = secIndex;
                        break;
                      }
                    }
                  }
                  if (controllerSectionIndex !== null) break;
                }
              }

              // Create a separate AND group for EACH wrapper (OR logic between groups)
              allWrapperGroups.push({
                op: "AND",
                rules: [
                  {
                    action: actionKW.toLowerCase() === "hide" ? "hide" : "show",
                    match:
                      matchTypeKW === "OPTION"
                        ? "one"
                        : matchTypeKW.toLowerCase(),
                    controllerSectionIndex,
                    optionIds: conditionIds,
                    targetOptionIds: blockOptions
                      .map((opt) => opt.id)
                      .filter((id) => id && id.trim().length > 0),
                  },
                ],
              });
            }

            const wrappedSelectMultipleBlock = {
              type: "selectMultiple",
              options: blockOptions,
              depRulesGroups: allWrapperGroups, // STORE AS GROUPS, not flat rules
              originalContent: fullWrappedMatch,
              columns: attrs.columns,
              flow: attrs.flow,
            };
            if (wrappedSelectMultipleLabel) {
              wrappedSelectMultipleBlock.label = wrappedSelectMultipleLabel;
            }
            blocks.push(wrappedSelectMultipleBlock);
          } else if (earliestType === "wrappedStandaloneOptions") {
            const [, wrapperTags, optionsContent] = earliestMatch;

            // Parse all the individual OPTION_IF blocks inside the wrapper
            const optionBlocks = parseOptionBlocks(optionsContent);

            // Parse ALL wrapper tags (multiple sequential dependencies)
            const allWrapperGroups = [];
            const wrapperTagRegex =
              /\[(SHOW|HIDE)_OPTIONS_IF_(ANY|ALL|OPTION):\s*([^\]]+)\]/g;
            let wrapperMatch;

            while (
              (wrapperMatch = wrapperTagRegex.exec(wrapperTags)) !== null
            ) {
              const actionKW = wrapperMatch[1];
              const matchTypeKW = wrapperMatch[2];
              const conditionsStr = wrapperMatch[3] || "";

              const conditionIds = [];
              if (matchTypeKW === "OPTION") {
                const singleMatch = conditionsStr.match(/"([^"]+)"/);
                if (singleMatch) {
                  conditionIds.push(singleMatch[1]);
                }
              } else {
                const quotedMatches = conditionsStr.match(/"([^"]+)"/g);
                if (quotedMatches) {
                  quotedMatches.forEach((m) => {
                    const v = m.replace(/"/g, "");
                    if (v) conditionIds.push(v);
                  });
                }
              }

              if (conditionIds.length === 0) continue;

              // Find controller section index for this wrapper
              let controllerSectionIndex = null;
              for (
                let secIndex = 0;
                secIndex < allSections.length;
                secIndex++
              ) {
                const sec = allSections[secIndex];
                if (sec && Array.isArray(sec.blocks)) {
                  for (const blk of sec.blocks) {
                    if (
                      blk &&
                      (blk.type === "selectOne" ||
                        blk.type === "selectMultiple") &&
                      Array.isArray(blk.options)
                    ) {
                      const hasControllerOption = blk.options.some(
                        (opt) => opt.id && conditionIds.includes(opt.id),
                      );
                      if (hasControllerOption) {
                        controllerSectionIndex = secIndex;
                        break;
                      }
                    } else if (blk && blk.type === "option" && blk.id) {
                      if (conditionIds.includes(blk.id)) {
                        controllerSectionIndex = secIndex;
                        break;
                      }
                    }
                  }
                  if (controllerSectionIndex !== null) break;
                }
              }

              // Create a separate AND group for EACH wrapper (OR logic between groups)
              allWrapperGroups.push({
                op: "AND",
                rules: [
                  {
                    action: actionKW.toLowerCase() === "hide" ? "hide" : "show",
                    match:
                      matchTypeKW === "OPTION"
                        ? "one"
                        : matchTypeKW.toLowerCase(),
                    controllerSectionIndex,
                    optionIds: conditionIds,
                  },
                ],
              });
            }

            // Create individual OPTION blocks with the shared dependency groups
            optionBlocks.forEach((opt) => {
              blocks.push({
                type: "option",
                ...opt,
                depRulesGroups: allWrapperGroups, // SHARED dependency groups
              });
            });
          } else if (earliestType === "selectOne") {
            const selectOneContent = earliestMatch[2];
            const selectOneAttrs = earliestMatch[1];
            const fullSelectOneMatch = earliestMatch[0];
            const attrs = extractAttributes(selectOneAttrs);
            const selectOneLabel = attrs.label;

            const blockOptions = parseSelectOneOptions(
              selectOneContent,
              allSections,
            );

            const selectOneBlock = {
              type: "selectOne",
              options: blockOptions,
              originalContent: fullSelectOneMatch,
              columns: attrs.columns,
              flow: attrs.flow,
            };
            if (selectOneLabel) {
              selectOneBlock.label = selectOneLabel;
            }
            blocks.push(selectOneBlock);
          } else if (earliestType === "selectMultiple") {
            const selectMultipleContent = earliestMatch[2];
            const selectMultipleAttrs = earliestMatch[1];
            const fullSelectMultipleMatch = earliestMatch[0];
            const attrs = extractAttributes(selectMultipleAttrs);
            const selectMultipleLabel = attrs.label;

            const blockOptions = parseSelectOneOptions(
              selectMultipleContent,
              allSections,
            );

            const selectMultipleBlock = {
              type: "selectMultiple",
              options: blockOptions,
              originalContent: fullSelectMultipleMatch,
              columns: attrs.columns,
              flow: attrs.flow,
            };
            if (selectMultipleLabel) {
              selectMultipleBlock.label = selectMultipleLabel;
            }
            blocks.push(selectMultipleBlock);
          } else if (earliestType === "options") {
            const optionsContent = earliestMatch[2];
            const optionsAttrs = earliestMatch[1];
            const fullOptionsMatch = earliestMatch[0];
            const attrs = extractAttributes(optionsAttrs);
            const optionsLabel = attrs.label;

            const blockOptions = parseSelectOneOptions(
              optionsContent,
              allSections,
            );

            const optionsBlock = {
              type: "optionsIf",
              options: blockOptions,
              originalContent: fullOptionsMatch,
              columns: attrs.columns,
              flow: attrs.flow,
            };
            if (optionsLabel) {
              optionsBlock.label = optionsLabel;
            }
            blocks.push(optionsBlock);
          } else if (earliestType === "showHideWrapper") {
            const [, actionKW, matchTypeKW, conditionsStr, wrappedContent] =
              earliestMatch;
            const optionBlocks = parseOptionBlocks(wrappedContent);

            const conditionIds = [];
            if (matchTypeKW === "OPTION") {
              const singleMatch = conditionsStr.match(/"([^"]+)"/);
              if (singleMatch) {
                conditionIds.push(singleMatch[1]);
              }
            } else {
              const quotedMatches = conditionsStr.match(/"([^"]+)"/g);
              if (quotedMatches) {
                quotedMatches.forEach((match) => {
                  const condition = match.replace(/"/g, "");
                  if (condition) conditionIds.push(condition);
                });
              }
            }

            let controllerSectionIndex = null;
            if (conditionIds.length > 0) {
              for (
                let secIndex = 0;
                secIndex < allSections.length;
                secIndex++
              ) {
                const sec = allSections[secIndex];
                if (sec && Array.isArray(sec.blocks)) {
                  for (const blk of sec.blocks) {
                    if (
                      blk &&
                      (blk.type === "selectOne" ||
                        blk.type === "selectMultiple") &&
                      Array.isArray(blk.options)
                    ) {
                      const hasControllerOption = blk.options.some(
                        (opt) => opt.id && conditionIds.includes(opt.id),
                      );
                      if (hasControllerOption) {
                        controllerSectionIndex = secIndex;
                        break;
                      }
                    } else if (blk && blk.type === "option" && blk.id) {
                      if (conditionIds.includes(blk.id)) {
                        controllerSectionIndex = secIndex;
                        break;
                      }
                    }
                  }
                  if (controllerSectionIndex !== null) break;
                }
              }
            }

            optionBlocks.forEach((opt) => {
              blocks.push({
                type: "option",
                ...opt,
                depRulesGroups: [
                  {
                    op: "AND",
                    rules: [
                      {
                        action:
                          actionKW.toLowerCase() === "hide" ? "hide" : "show",
                        match:
                          matchTypeKW === "OPTION"
                            ? "one"
                            : matchTypeKW.toLowerCase(),
                        controllerSectionIndex: controllerSectionIndex,
                        optionIds: conditionIds,
                        targetOptionIds: [opt.id].filter(
                          (id) => id && id.trim().length > 0,
                        ),
                      },
                    ],
                  },
                ],
              });
            });
          } else if (earliestType === "optionIf") {
            const fullBlockText = earliestMatch[0];
            const optionBlock = parseOptionBlock(fullBlockText);
            if (optionBlock) {
              blocks.push({
                type: "option",
                ...optionBlock,
              });
            }
          }

          currentPosition = earliestIndex + earliestMatch[0].length;
        }
      }

      // Add any remaining content as text
      if (currentPosition < remainingContent.length) {
        const remainingText = remainingContent.slice(currentPosition);
        if (remainingText.trim()) {
          blocks.push({ type: "text", content: remainingText });
        }
      }

      return blocks;
    };

    // Helper function to parse OPTION_IF blocks
    const parseOptionBlocks = (text) => {
      const out = [];
      let i = 0;
      const n = text.length;
      while (i < n) {
        const start = text.indexOf("[OPTION_IF:", i);
        if (start === -1) break;
        let cursor = start + "[OPTION_IF:".length;
        while (cursor < n && /\s/.test(text[cursor])) cursor++;
        let depth = 0;
        let header = "";
        while (cursor < n) {
          const ch = text[cursor];
          if (ch === "[") {
            depth++;
            header += ch;
            cursor++;
            continue;
          }
          if (ch === "]") {
            if (depth > 0) {
              depth--;
              header += ch;
              cursor++;
              continue;
            }
            cursor++;
            break;
          }
          header += ch;
          cursor++;
        }
        const endTag = "[/OPTION_IF]";
        const endIdx = text.indexOf(endTag, cursor);
        if (endIdx === -1) break;
        let body = text
          .slice(cursor, endIdx)
          .split("\n")
          .filter((ln) => ln.trim() !== "]")
          .join("\n")
          .trim();
        body = normalizeWhitespace(body);

        const parsedOption = parseOptionHeader(header.trim(), body);
        out.push(parsedOption);
        i = endIdx + endTag.length;
      }
      return out;
    };

    const parseSelectOneOptions = (text, allSections = []) => {
      const out = [];
      let i = 0;
      const n = text.length;
      // Track wrapper ranges we have already processed so we don't double-handle them
      const processedRanges = [];

      // First, check for multiple sequential opening tags at the start
      const sequentialOpenTagsPattern =
        /^(\s*(?:\[(?:SHOW|HIDE)_OPTIONS_IF_(?:ANY|ALL|OPTION):[^\]]+\]\s*)+)([\s\S]*?)(\[\/(?:SHOW|HIDE)_OPTIONS_IF_(?:ANY|ALL|OPTION)\]\s*)/;
      const sequentialMatch = text.match(sequentialOpenTagsPattern);

      if (sequentialMatch) {
        // Handle multiple sequential opening tags
        const allOpenTags = sequentialMatch[1];
        const wrappedContent = sequentialMatch[2];

        // Parse all opening tags
        const allWrapperGroups = [];
        const wrapperTagRegex =
          /\[(SHOW|HIDE)_OPTIONS_IF_(ANY|ALL|OPTION):\s*([^\]]+)\]/g;
        let wrapperMatch;

        while ((wrapperMatch = wrapperTagRegex.exec(allOpenTags)) !== null) {
          const actionKW = wrapperMatch[1];
          const matchTypeKW = wrapperMatch[2];
          const conditionsStr = wrapperMatch[3] || "";

          const conditionIds = [];
          if (matchTypeKW === "OPTION") {
            const singleMatch = conditionsStr.match(/"([^"]+)"/);
            if (singleMatch) {
              conditionIds.push(singleMatch[1]);
            }
          } else {
            const quotedMatches = conditionsStr.match(/"([^"]+)"/g);
            if (quotedMatches) {
              quotedMatches.forEach((m) => {
                const v = m.replace(/"/g, "");
                if (v) conditionIds.push(v);
              });
            }
          }

          if (conditionIds.length > 0) {
            // Find controller section index
            let controllerSectionIndex = null;
            for (let secIndex = 0; secIndex < allSections.length; secIndex++) {
              const sec = allSections[secIndex];
              if (sec && Array.isArray(sec.blocks)) {
                for (const blk of sec.blocks) {
                  if (
                    blk &&
                    (blk.type === "selectOne" ||
                      blk.type === "selectMultiple") &&
                    Array.isArray(blk.options)
                  ) {
                    const hasControllerOption = blk.options.some(
                      (opt) => opt.id && conditionIds.includes(opt.id),
                    );
                    if (hasControllerOption) {
                      controllerSectionIndex = secIndex;
                      break;
                    }
                  } else if (blk && blk.type === "option" && blk.id) {
                    if (conditionIds.includes(blk.id)) {
                      controllerSectionIndex = secIndex;
                      break;
                    }
                  }
                }
                if (controllerSectionIndex !== null) break;
              }
            }

            allWrapperGroups.push({
              op: "AND",
              rules: [
                {
                  action: actionKW.toLowerCase() === "hide" ? "hide" : "show",
                  match:
                    matchTypeKW === "OPTION"
                      ? "one"
                      : matchTypeKW.toLowerCase(),
                  controllerSectionIndex,
                  optionIds: conditionIds,
                },
              ],
            });
          }
        }

        // Parse options inside the wrapped content (recursively to handle nested wrappers)
        const wrappedOptions = parseSelectOneOptions(
          wrappedContent,
          allSections,
        );

        // Apply all dependency groups to each option
        wrappedOptions.forEach((opt) => {
          const existingGroups = Array.isArray(opt.depRulesGroups)
            ? opt.depRulesGroups
            : [];
          out.push({
            ...opt,
            depRulesGroups: [...allWrapperGroups, ...existingGroups],
          });
        });

        // Handle remaining content after the closing tag
        const remainingContent = text.slice(
          sequentialMatch.index + sequentialMatch[0].length,
        );
        if (remainingContent.trim()) {
          const remainingOptions = parseSelectOneOptions(
            remainingContent,
            allSections,
          );
          out.push(...remainingOptions);
        }

        return out;
      }

      // Fallback: find individual nested wrappers
      const nestedWrapperPattern =
        /\[(SHOW|HIDE)_OPTIONS_IF_(ANY|ALL|OPTION):\s*([^\]]+)\]([\s\S]*?)\[\/(?:SHOW|HIDE)_OPTIONS_IF_(?:ANY|ALL|OPTION)\]/g;
      const nestedWrappers = [];
      let nestedMatch;

      // First, find all nested wrappers (including nested ones)
      while ((nestedMatch = nestedWrapperPattern.exec(text)) !== null) {
        const wrapperStart = nestedMatch.index;
        const wrapperEnd = nestedMatch.index + nestedMatch[0].length;
        const actionKW = nestedMatch[1];
        const matchTypeKW = nestedMatch[2];
        const conditionsStr = nestedMatch[3] || "";
        const wrappedContent = nestedMatch[4] || "";

        const conditionIds = [];
        if (matchTypeKW === "OPTION") {
          const singleMatch = conditionsStr.match(/"([^"]+)"/);
          if (singleMatch) {
            conditionIds.push(singleMatch[1]);
          }
        } else {
          const quotedMatches = conditionsStr.match(/"([^"]+)"/g);
          if (quotedMatches) {
            quotedMatches.forEach((m) => {
              const v = m.replace(/"/g, "");
              if (v) conditionIds.push(v);
            });
          }
        }

        if (conditionIds.length > 0) {
          // Find controller section index
          let controllerSectionIndex = null;
          for (let secIndex = 0; secIndex < allSections.length; secIndex++) {
            const sec = allSections[secIndex];
            if (sec && Array.isArray(sec.blocks)) {
              for (const blk of sec.blocks) {
                if (
                  blk &&
                  (blk.type === "selectOne" || blk.type === "selectMultiple") &&
                  Array.isArray(blk.options)
                ) {
                  const hasControllerOption = blk.options.some(
                    (opt) => opt.id && conditionIds.includes(opt.id),
                  );
                  if (hasControllerOption) {
                    controllerSectionIndex = secIndex;
                    break;
                  }
                } else if (blk && blk.type === "option" && blk.id) {
                  if (conditionIds.includes(blk.id)) {
                    controllerSectionIndex = secIndex;
                    break;
                  }
                }
              }
              if (controllerSectionIndex !== null) break;
            }
          }

          nestedWrappers.push({
            start: wrapperStart,
            end: wrapperEnd,
            action: actionKW.toLowerCase() === "hide" ? "hide" : "show",
            match: matchTypeKW === "OPTION" ? "one" : matchTypeKW.toLowerCase(),
            conditionIds,
            controllerSectionIndex,
            wrappedContent,
          });
          processedRanges.push({ start: wrapperStart, end: wrapperEnd });
        }
      }

      // If we found nested wrappers, process them
      if (nestedWrappers.length > 0) {
        // Sort by start position
        nestedWrappers.sort((a, b) => a.start - b.start);

        let currentPos = 0;
        nestedWrappers.forEach((wrapper) => {
          // Add any content before this wrapper
          if (wrapper.start > currentPos) {
            const beforeContent = text.slice(currentPos, wrapper.start);
            if (beforeContent.trim()) {
              // Parse options in the content before the wrapper
              const beforeOptions = parseSelectOneOptions(
                beforeContent,
                allSections,
              );
              out.push(...beforeOptions);
            }
          }

          // Parse options inside this wrapper
          const wrappedOptions = parseSelectOneOptions(
            wrapper.wrappedContent,
            allSections,
          );

          // Apply this wrapper's dependency to all options inside it
          const depRuleGroup = {
            op: "AND",
            rules: [
              {
                action: wrapper.action,
                match: wrapper.match,
                controllerSectionIndex: wrapper.controllerSectionIndex,
                optionIds: wrapper.conditionIds,
              },
            ],
          };

          wrappedOptions.forEach((opt) => {
            // Merge with existing depRulesGroups
            const existingGroups = Array.isArray(opt.depRulesGroups)
              ? opt.depRulesGroups
              : [];
            out.push({
              ...opt,
              depRulesGroups: [...existingGroups, depRuleGroup],
            });
          });

          currentPos = wrapper.end;
        });

        // Add any remaining content after the last wrapper
        if (currentPos < n) {
          const afterContent = text.slice(currentPos);
          if (afterContent.trim()) {
            const afterOptions = parseSelectOneOptions(
              afterContent,
              allSections,
            );
            out.push(...afterOptions);
          }
        }

        return out;
      }

      // Fallback to original logic for leading wrappers
      const leadingWrapperPattern =
        /^\s*((?:\[(?:SHOW|HIDE)_OPTIONS_IF_(?:ANY|ALL|OPTION):[^\]]+\]\s*)+)([\s\S]*?)\[\/(?:SHOW|HIDE)_OPTIONS_IF_(?:ANY|ALL|OPTION)\]\s*$/;
      const leadingMatch = text.match(leadingWrapperPattern);

      if (leadingMatch) {
        const wrapperTags = leadingMatch[1];
        const optionsContent = leadingMatch[2] || "";

        // Parse all OPTION_IF blocks inside the wrappers (no deps yet)
        const optionBlocks = parseOptionBlocks(optionsContent);

        // Parse ALL wrapper tags (multiple sequential dependencies)
        const allWrapperGroups = [];
        const wrapperTagRegex =
          /\[(SHOW|HIDE)_OPTIONS_IF_(ANY|ALL|OPTION):\s*([^\]]+)\]/g;
        let wrapperMatch;

        while ((wrapperMatch = wrapperTagRegex.exec(wrapperTags)) !== null) {
          const actionKW = wrapperMatch[1];
          const matchTypeKW = wrapperMatch[2];
          const conditionsStr = wrapperMatch[3] || "";

          const conditionIds = [];
          if (matchTypeKW === "OPTION") {
            const singleMatch = conditionsStr.match(/"([^"]+)"/);
            if (singleMatch) {
              conditionIds.push(singleMatch[1]);
            }
          } else {
            const quotedMatches = conditionsStr.match(/"([^"]+)"/g);
            if (quotedMatches) {
              quotedMatches.forEach((m) => {
                const v = m.replace(/"/g, "");
                if (v) conditionIds.push(v);
              });
            }
          }

          if (conditionIds.length === 0) continue;

          // Find controller section index for this wrapper
          let controllerSectionIndex = null;
          for (let secIndex = 0; secIndex < allSections.length; secIndex++) {
            const sec = allSections[secIndex];
            if (sec && Array.isArray(sec.blocks)) {
              for (const blk of sec.blocks) {
                if (
                  blk &&
                  (blk.type === "selectOne" || blk.type === "selectMultiple") &&
                  Array.isArray(blk.options)
                ) {
                  const hasControllerOption = blk.options.some(
                    (opt) => opt.id && conditionIds.includes(opt.id),
                  );
                  if (hasControllerOption) {
                    controllerSectionIndex = secIndex;
                    break;
                  }
                } else if (blk && blk.type === "option" && blk.id) {
                  if (conditionIds.includes(blk.id)) {
                    controllerSectionIndex = secIndex;
                    break;
                  }
                }
              }
              if (controllerSectionIndex !== null) break;
            }
          }

          // Create a separate AND group for EACH wrapper (OR logic between groups)
          allWrapperGroups.push({
            op: "AND",
            rules: [
              {
                action: actionKW.toLowerCase() === "hide" ? "hide" : "show",
                match:
                  matchTypeKW === "OPTION" ? "one" : matchTypeKW.toLowerCase(),
                controllerSectionIndex,
                optionIds: conditionIds,
              },
            ],
          });
        }

        // Apply shared dependency groups to each option
        optionBlocks.forEach((opt) => {
          out.push({
            ...opt,
            depRulesGroups: allWrapperGroups,
          });
        });

        return out;
      }

      // General case: wrappers may exist around individual options inside this SELECT_ONE
      const internalWrappers = [];
      const internalWrapperRe =
        /\[(SHOW|HIDE)_OPTIONS_IF_(ANY|ALL|OPTION):\s*([^\]]+)\]([\s\S]*?)\[\/(?:SHOW|HIDE)_OPTIONS_IF_(?:ANY|ALL|OPTION)\]/g;
      let iwMatch;
      while ((iwMatch = internalWrapperRe.exec(text)) !== null) {
        const full = iwMatch[0];
        const actionKW = iwMatch[1];
        const matchTypeKW = iwMatch[2];
        const conditionsStr = iwMatch[3];
        const wrapStart = iwMatch.index;
        const wrapEnd = iwMatch.index + full.length;

        const conditionIds = [];
        if (matchTypeKW === "OPTION") {
          const singleMatch = conditionsStr.match(/"([^"]+)"/);
          if (singleMatch) {
            conditionIds.push(singleMatch[1]);
          }
        } else {
          const quotedMatches = conditionsStr.match(/"([^"]+)"/g);
          if (quotedMatches) {
            quotedMatches.forEach((m) => {
              const v = m.replace(/"/g, "");
              if (v) conditionIds.push(v);
            });
          }
        }

        if (conditionIds.length > 0) {
          internalWrappers.push({
            wrapStart,
            wrapEnd,
            action: actionKW.toLowerCase() === "hide" ? "hide" : "show",
            match: matchTypeKW === "OPTION" ? "one" : matchTypeKW.toLowerCase(),
            conditionIds,
          });
        }
      }

      while (i < n) {
        const optionStart = text.indexOf("[OPTION_IF:", i);
        if (optionStart === -1) break;

        let cursor = optionStart + "[OPTION_IF:".length;
        while (cursor < n && /\s/.test(text[cursor])) cursor++;
        let depth = 0;
        let header = "";
        while (cursor < n) {
          const ch = text[cursor];
          if (ch === "[") {
            depth += 1;
            header += ch;
            cursor++;
            continue;
          }
          if (ch === "]") {
            if (depth > 0) {
              depth -= 1;
              header += ch;
              cursor++;
              continue;
            }
            cursor++;
            break;
          }
          header += ch;
          cursor++;
        }
        const endTag = "[/OPTION_IF]";
        const endIdx = text.indexOf(endTag, cursor);
        if (endIdx === -1) break;

        let body = text
          .slice(cursor, endIdx)
          .split("\n")
          .filter((ln) => ln.trim() !== "]")
          .join("\n")
          .trim();
        body = normalizeWhitespace(body);

        const parsedOption = parseOptionHeader(header.trim(), body);

        // NEW: Parse multiple dependency rules from the OPTION_IF header
        // Look for multiple SHOW/HIDE wrappers in the header
        const dependencyGroups = [];

        // Pattern to match multiple sequential dependency wrappers
        const multipleWrapperPattern =
          /((?:\[(?:SHOW|HIDE)_OPTIONS_IF_(?:ANY|ALL|OPTION):[^\]]+\])+)/g;
        const wrapperMatch = multipleWrapperPattern.exec(header);

        if (wrapperMatch) {
          const wrapperTags = wrapperMatch[1];
          const individualWrapperRegex =
            /\[(SHOW|HIDE)_OPTIONS_IF_(ANY|ALL|OPTION):\s*([^\]]+)\]/g;
          let individualMatch;

          while (
            (individualMatch = individualWrapperRegex.exec(wrapperTags)) !==
            null
          ) {
            const actionKW = individualMatch[1];
            const matchTypeKW = individualMatch[2];
            const conditionsStr = individualMatch[3];

            const conditionIds = [];
            if (matchTypeKW === "OPTION") {
              const singleMatch = conditionsStr.match(/"([^"]+)"/);
              if (singleMatch) {
                conditionIds.push(singleMatch[1]);
              }
            } else {
              const quotedMatches = conditionsStr.match(/"([^"]+)"/g);
              if (quotedMatches) {
                quotedMatches.forEach((m) => {
                  const v = m.replace(/"/g, "");
                  if (v) conditionIds.push(v);
                });
              }
            }

            if (conditionIds.length > 0) {
              // Find controller section index for this wrapper
              let controllerSectionIndex = null;
              for (
                let secIndex = 0;
                secIndex < allSections.length;
                secIndex++
              ) {
                const sec = allSections[secIndex];
                if (sec && Array.isArray(sec.blocks)) {
                  for (const blk of sec.blocks) {
                    if (
                      blk &&
                      (blk.type === "selectOne" ||
                        blk.type === "selectMultiple") &&
                      Array.isArray(blk.options)
                    ) {
                      const hasControllerOption = blk.options.some(
                        (opt) => opt.id && conditionIds.includes(opt.id),
                      );
                      if (hasControllerOption) {
                        controllerSectionIndex = secIndex;
                        break;
                      }
                    } else if (blk && blk.type === "option" && blk.id) {
                      if (conditionIds.includes(blk.id)) {
                        controllerSectionIndex = secIndex;
                        break;
                      }
                    }
                  }
                  if (controllerSectionIndex !== null) break;
                }
              }

              dependencyGroups.push({
                op: "AND",
                rules: [
                  {
                    action: actionKW.toLowerCase() === "hide" ? "hide" : "show",
                    match:
                      matchTypeKW === "OPTION"
                        ? "one"
                        : matchTypeKW.toLowerCase(),
                    controllerSectionIndex,
                    optionIds: conditionIds,
                  },
                ],
              });
            }
          }
        }

        // If we found multiple dependency groups, use them
        if (dependencyGroups.length > 0) {
          parsedOption.depRulesGroups = dependencyGroups;
        } else {
          // Fallback to internal wrapper logic for backward compatibility
          const nestedRules = [];
          internalWrappers.forEach((wrap) => {
            if (optionStart >= wrap.wrapStart && optionStart < wrap.wrapEnd) {
              nestedRules.push({
                action: wrap.action,
                match: wrap.match,
                optionIds: wrap.conditionIds,
              });
            }
          });

          if (nestedRules.length > 0) {
            parsedOption.depRulesGroups = [
              {
                op: "AND",
                rules: nestedRules,
              },
            ];
          }
        }

        out.push(parsedOption);
        i = endIdx + endTag.length;
      }
      return out;
    };

    // Helper function to parse individual OPTION_IF block with proper nested bracket handling
    const parseOptionBlock = (text) => {
      const start = text.indexOf("[OPTION_IF:");
      if (start === -1) return null;

      let cursor = start + "[OPTION_IF:".length;
      const n = text.length;

      // Skip whitespace
      while (cursor < n && /\s/.test(text[cursor])) cursor++;

      // Parse header with nested bracket support
      let depth = 0;
      let header = "";
      while (cursor < n) {
        const ch = text[cursor];
        if (ch === "[") {
          depth++;
          header += ch;
          cursor++;
          continue;
        }
        if (ch === "]") {
          if (depth > 0) {
            depth--;
            header += ch;
            cursor++;
            continue;
          }
          cursor++;
          break;
        }
        header += ch;
        cursor++;
      }

      // Find the closing tag
      const endTag = "[/OPTION_IF]";
      const endIdx = text.indexOf(endTag, cursor);
      if (endIdx === -1) return null;

      // Extract body
      let body = text
        .slice(cursor, endIdx)
        .split("\n")
        .filter((ln) => ln.trim() !== "]")
        .join("\n")
        .trim();
      body = normalizeWhitespace(body);

      return parseOptionHeader(header.trim(), body);
    };

    // Helper function to parse option header
    const parseOptionHeader = (header, body) => {
      const quoted = [];
      const attrItems = [];
      const attrRegex = /\[([^\]]+)\]/g;
      let am;
      while ((am = attrRegex.exec(header)) !== null)
        attrItems.push((am[1] || "").trim());

      const headerWithoutAttrs = header.replace(/\[[^\]]+\]/g, "");
      const qRegex = /"([^"]+)"/g;
      let qm;
      while ((qm = qRegex.exec(headerWithoutAttrs)) !== null) {
        const val = (qm[1] || "").trim();
        if (val) quoted.push(val);
      }
      const primaryKeyword = quoted.length ? quoted[0] : "Choice";
      const isDefault = attrItems.some((a) => /\bDEFAULT\b/.test(a));
      const isTooltipOnly = attrItems.some((a) => /\bTOOLTIP_ONLY\b/.test(a));
      let explicitId;
      for (const a of attrItems) {
        const m = a.match(/OPTION_ID:\s*"([^"]+)"/);
        if (m) {
          explicitId = m[1];
          break;
        }
      }

      // Extract GROUP_LABEL
      let extractedGroupLabel;
      const groupLabelMatch = header.match(/GROUP_LABEL:\s*"([^"]+)"/);
      if (groupLabelMatch) {
        extractedGroupLabel = groupLabelMatch[1];
      }

      const option = {
        keyword: primaryKeyword,
        id: explicitId,
        default: isDefault,
        isTooltipOnly,
        prompts: [],
        body,
      };

      if (extractedGroupLabel) {
        option.groupLabel = extractedGroupLabel;
      }

      const surfacesHeaderMatch = header.match(
        /\[SURFACES:\s*\[([^\]]*)\]\s*\]/,
      );
      if (surfacesHeaderMatch && surfacesHeaderMatch[1]) {
        const raw = surfacesHeaderMatch[1];
        const surfaces = raw
          .split(",")
          .map((s) => s.replace(/^[\s"]+|[\s"]+$/g, ""))
          .filter((s) => s.length > 0);
        if (surfaces.length > 0) {
          option.metadata = {
            ...(option.metadata || {}),
            surfaces,
          };
        }
      }

      return option;
    };

    // Process all content in original order
    const processedBlocks = processContentInOriginalOrder(inner);

    // Separate blocks from text content
    let textContent = "";
    processedBlocks.forEach((block) => {
      if (block.type === "text") {
        textContent += (textContent ? "\n" : "") + block.content;
      } else {
        section.blocks.push(block);
      }
    });

    // Remove title line from content if it was extracted
    if (titleIndex >= 0) {
      const titleLine = lines[titleIndex];
      textContent = textContent.replace(titleLine, "").trim();
    }

    // Restore [TOOTH_SURFACES] tag if it was present
    if (toothSurfacesTag) {
      textContent = toothSurfacesTag + (textContent ? "\n" + textContent : "");
    }

    section.content = normalizeWhitespace(textContent);

    return section;
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg">
        <div className="px-5 py-4 border-b flex items-center justify-between">
          <h3 className="text-xl font-semibold text-gray-800">Open Template</h3>
          <button
            onClick={() => {
              onClose();
              setSelectedTemplate(null);
              setSearchQuery("");
            }}
            className="text-gray-500 hover:text-gray-800"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-5">
          {/* Search Form */}
          <form onSubmit={handleSearch} className="relative mb-4">
            <Search
              size={18}
              className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              placeholder="Search by name, procedure type, keywords, or content..."
              className="w-full pl-10 pr-4 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </form>

          {/* Results Count */}
          {!loading && !error && (
            <div className="mb-3 text-sm text-gray-600">
              {isSearching ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-teal-600 border-t-transparent rounded-full animate-spin"></div>
                  <span>Searching templates...</span>
                </div>
              ) : totalCount > 0 ? (
                <>
                  Showing {templates.length} of {totalCount} templates
                  {searchQuery && ` matching "${searchQuery}"`}
                </>
              ) : (
                <>No templates found{searchQuery && ` for "${searchQuery}"`}</>
              )}
            </div>
          )}

          {/* Template List */}
          <div className="max-h-80 overflow-y-auto border rounded-md">
            {loading ? (
              <div className="p-8 text-center">
                <div className="inline-block w-6 h-6 border-2 border-teal-600 border-t-transparent rounded-full animate-spin mb-2"></div>
                <div className="text-gray-500">Loading templates...</div>
              </div>
            ) : error ? (
              <div className="p-4 text-center">
                <div className="text-red-600 mb-2">{error}</div>
                <button
                  onClick={() => fetchTemplates(searchQuery, currentPage)}
                  className="text-teal-600 hover:text-teal-700 text-sm"
                >
                  Try again
                </button>
              </div>
            ) : templates.length === 0 ? (
              <div className="p-4 text-center text-gray-500">
                {searchQuery
                  ? "No templates found matching your search."
                  : "No templates available."}
              </div>
            ) : (
              templates.map((template) => (
                <div
                  key={template.id}
                  className={`p-4 border-b last:border-b-0 cursor-pointer transition-colors ${
                    selectedTemplate?.id === template.id
                      ? "bg-teal-50 border-teal-200"
                      : "hover:bg-gray-50"
                  }`}
                  onClick={() => setSelectedTemplate(template)}
                >
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <h4 className="font-medium text-gray-900">
                        {template.template_name || template.name}
                      </h4>
                      <p className="text-xs text-gray-500 mt-2">
                        Item: {template.id} • Last modified:{" "}
                        <span
                          title={formatTimestampDetailed(template.updated_at)}
                        >
                          {formatTimestamp(template.updated_at)}
                        </span>
                      </p>
                      {template.Template_Category && (
                        <p className="text-xs text-blue-600 mt-1">
                          Template Category: {template.Template_Category}
                        </p>
                      )}
                    </div>
                    {selectedTemplate?.id === template.id && (
                      <div className="ml-3">
                        <div className="w-2 h-2 bg-teal-500 rounded-full"></div>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Pagination Controls */}
          {!loading && !error && totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between">
              <div className="text-sm text-gray-600">
                Page {currentPage} of {totalPages}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage <= 1}
                  className="p-2 text-gray-500 hover:text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="text-sm text-gray-600">
                  {currentPage} / {totalPages}
                </span>
                <button
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage >= totalPages}
                  className="p-2 text-gray-500 hover:text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-4 bg-gray-50 border-t flex justify-end gap-3">
          <button
            onClick={() => {
              onClose();
              setSelectedTemplate(null);
              setSearchQuery("");
            }}
            className="px-4 py-2 text-gray-700 bg-white border rounded-md hover:bg-gray-100"
          >
            Cancel
          </button>
          <button
            onClick={handleLoadTemplate}
            disabled={!selectedTemplate}
            className="px-4 py-2 text-white bg-teal-600 rounded-md hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Load Template
          </button>
        </div>
      </div>
    </div>
  );
};

export default OpenTemplateModal;
