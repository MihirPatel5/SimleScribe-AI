/**
 * Utilities for Template Wizard DSL Serialization
 */

export const slugifyTitleToId = (title: string): string => {
    if (!title) return "section";
    return title
        .toString()
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-")
        .slice(0, 60);
};

export const ensureUniqueId = (baseId: string, existingIds: string[]): string => {
    let id = baseId || "section";
    let i = 1;
    const set = new Set(existingIds || []);
    while (set.has(id) || id.length === 0) {
        id = `${baseId || "section"}-${i++}`;
    }
    return id;
};

const serializeOptionAttributes = ({
    keyword,
    id,
    isDefault,
    isTooltipOnly,
}: {
    keyword: string;
    id?: string;
    isDefault?: boolean;
    isTooltipOnly?: boolean;
}) => {
    const parts = [];

    // 1. Required keyword (always first)
    const kw = (keyword || "").toString().replace(/"/g, '\\"');
    parts.push(`"${kw}"`);

    // 2. OPTION_ID
    if (id && id.trim().length > 0) {
        parts.push(`[OPTION_ID: "${id}"]`);
    }

    // 3. DEFAULT
    if (isDefault) {
        parts.push(`[DEFAULT]`);
    }

    // 4. TOOLTIP_ONLY
    if (isTooltipOnly) {
        parts.push(`[TOOLTIP_ONLY]`);
    }

    return parts.join(", ");
};

const serializeOptionBlock = (opt: any) => {
    const attrs = serializeOptionAttributes({
        keyword: opt.keyword,
        id: opt.id,
        isDefault: !!opt.default,
        isTooltipOnly: !!opt.isTooltipOnly,
    });

    const bodyRaw = (opt.body || "").toString().trim();
    let body = bodyRaw;
    if (body) {
        body = body
            .split("\n")
            .map((line: string) => line.trim())
            .filter((line: string) => line.length > 0)
            .join("\n");
    }

    const optionTag = `[OPTION_IF: ${attrs}]`;
    const parts = [optionTag];
    if (body.length > 0) {
        parts.push(body);
    }
    parts.push(`[/OPTION_IF]`);

    return parts.join("\n");
};

const serializeSelectBlock = (blk: any) => {
    const type = blk.type === "selectOne" ? "SELECT_ONE" : "SELECT_MULTIPLE";
    const label = blk.label ? `[LABEL: "${blk.label}"]` : "";
    const attrs = label ? `: ${label}` : "";

    const parts = [`[${type}${attrs}]`];
    if (Array.isArray(blk.options)) {
        blk.options.forEach((opt: any) => {
            parts.push(serializeOptionBlock(opt));
        });
    }
    parts.push(`[/${type}]`);

    return parts.join("\n");
};

const serializeSectionInner = (sec: any) => {
    const parts = [];

    if (sec.content) {
        parts.push(sec.content);
    }

    if (Array.isArray(sec.blocks)) {
        sec.blocks.forEach((blk: any) => {
            if (blk.type === "selectOne" || blk.type === "selectMultiple") {
                parts.push(serializeSelectBlock(blk));
            } else if (blk.type === "option") {
                parts.push(serializeOptionBlock(blk));
            }
        });
    }

    return parts.join("\n\n");
};

export const serializeSectionsToDSL = (sections: any[]): string => {
    if (!Array.isArray(sections)) return "";

    return sections
        .map((sec) => {
            const id = sec.id || slugifyTitleToId(sec.title);
            const isMandatory = !!sec.mandatory;
            const openTag = isMandatory ? "SECTION_MANDATORY" : "SECTION";
            const closeTag = isMandatory ? "[/SECTION_MANDATORY]" : "[/SECTION]";

            const sectionParts = [
                `[SECTION_NAME: "${id}"]`,
                `[${openTag}]`,
                serializeSectionInner(sec),
                closeTag,
                "[/SECTION_NAME]",
            ];

            return sectionParts.join("\n");
        })
        .join("\n\n");
};
