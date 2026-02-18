import React, { useMemo, useRef, useState } from "react";

const List = ({
  title,
  items,
  getLabel,
  selectedIndex,
  onSelect,
  onReorder,
  droppableKey,
}) => {
  const dragItem = useRef(null);
  const dragOverItem = useRef(null);

  const handleDragStart = (index) => {
    dragItem.current = index;
  };
  const handleDragEnter = (index) => {
    dragOverItem.current = index;
  };
  const handleDragOver = (e) => {
    e.preventDefault(); // Required to allow drop
  };
  const handleDragEnd = () => {
    const from = dragItem.current;
    const to = dragOverItem.current;
    dragItem.current = null;
    dragOverItem.current = null;
    if (from === null || to === null || from === to) return;
    onReorder(from, to, droppableKey);
  };

  return (
    <div className="flex-1">
      <div className="text-sm font-semibold text-gray-700 mb-2">{title}</div>
      <div className="bg-gray-50 rounded p-2 min-h-[260px] max-h-[60vh] overflow-y-auto">
        {(items || []).map((it, idx) => (
          <div
            key={idx}
            className={
              "px-3 py-2 mb-2 rounded border flex items-center justify-between cursor-move " +
              (selectedIndex === idx
                ? "bg-blue-600 text-white"
                : "bg-white hover:bg-gray-50")
            }
            draggable
            onClick={() => onSelect?.(idx)}
            onDragStart={() => handleDragStart(idx)}
            onDragEnter={() => handleDragEnter(idx)}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
          >
            <span className="flex-1 overflow-x-auto whitespace-nowrap">
              {getLabel(it, idx)}
            </span>
            <span className="text-gray-400">⋮⋮</span>
          </div>
        ))}
      </div>
    </div>
  );
};

const ReorderModal = ({ isOpen, sections, onClose, setSections }) => {
  // Work on a local copy until Save Re-Order is clicked
  const [localSections, setLocalSections] = useState(() =>
    JSON.parse(JSON.stringify(sections)),
  );
  const [selSection, setSelSection] = useState(0);
  const [selBlock, setSelBlock] = useState(0);

  // CRITICAL FIX: Sync local state when sections prop changes or modal opens
  React.useEffect(() => {
    if (isOpen) {
      setLocalSections(JSON.parse(JSON.stringify(sections)));
      setSelSection(0);
      setSelBlock(0);
    }
  }, [sections, isOpen]);

  const selectedBlocks = useMemo(
    () => localSections[selSection]?.blocks || [],
    [localSections, selSection],
  );
  const selectedBlock = selectedBlocks[selBlock];
  const optionItems = useMemo(() => {
    if (
      selectedBlock?.type === "selectOne" ||
      selectedBlock?.type === "selectMultiple"
    )
      return selectedBlock.options || [];
    return [];
  }, [selectedBlock]);

  const reorder = (arr, from, to) => {
    const next = [...arr];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    return next;
  };

  const onReorder = (from, to, key) => {
    setLocalSections((prev) => {
      const next = JSON.parse(JSON.stringify(prev));
      if (key === "sections") {
        const reordered = reorder(next, from, to);
        return reordered;
      }
      if (key === "blocks") {
        const blocks = next[selSection]?.blocks || [];
        next[selSection].blocks = reorder(blocks, from, to);
        return next;
      }
      if (
        key === "options" &&
        (selectedBlock?.type === "selectOne" ||
          selectedBlock?.type === "selectMultiple")
      ) {
        const opts = next[selSection]?.blocks?.[selBlock]?.options || [];
        next[selSection].blocks[selBlock].options = reorder(opts, from, to);
        return next;
      }
      return next;
    });
  };

  const hasChanges = useMemo(
    () => JSON.stringify(sections) !== JSON.stringify(localSections),
    [sections, localSections],
  );

  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-6xl max-h-[90vh] flex flex-col">
        <h3 className="text-2xl font-bold mb-4">Re-Order</h3>
        <div className="flex-1 min-h-0 flex gap-4 overflow-x-auto overflow-y-auto max-w">
          <List
            title="Re-Order Section"
            items={localSections}
            selectedIndex={selSection}
            onSelect={(i) => {
              setSelSection(i);
              setSelBlock(0);
            }}
            onReorder={(from, to) => onReorder(from, to, "sections")}
            droppableKey="sections"
            getLabel={(s) => {
              const base = s.title || "Untitled";
              // Use explicit id if present; otherwise fall back to section_key from backend
              const sid = s.id || s.section_key;
              const id = sid ? `(${sid})` : "";
              return `${base} ${id}`.trim();
            }}
          />
          <List
            title="Re-Order Option Block"
            items={selectedBlocks}
            selectedIndex={selBlock}
            onSelect={(i) => setSelBlock(i)}
            onReorder={(from, to) => onReorder(from, to, "blocks")}
            droppableKey="blocks"
            getLabel={(b, idx) => {
              if (!b) return `Block #${idx + 1}`;
              if (b.type === "selectOne" || b.type === "selectMultiple") {
                const first = (b.options || [])[0];
                const prefix =
                  b.type === "selectMultiple"
                    ? "SELECT_MULTIPLE"
                    : "SELECT_ONE";
                return b.label || first?.keyword || `${prefix} #${idx + 1}`;
              }
              return b.keyword || b.id || `OPTION BLOCK #${idx + 1}`;
            }}
          />
          <List
            title="Re-Order Option"
            items={optionItems}
            selectedIndex={-1}
            onSelect={() => {}}
            onReorder={(from, to) => onReorder(from, to, "options")}
            droppableKey="options"
            getLabel={(o, idx) => o?.keyword || o?.id || `Option #${idx + 1}`}
          />
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button
            className="px-4 py-2 rounded-md bg-white border"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            className="px-4 py-2 rounded-md bg-teal-600 text-white disabled:opacity-50"
            disabled={!hasChanges}
            onClick={() => {
              setSections(localSections);
              onClose();
            }}
          >
            Save Re-Order
          </button>
        </div>
      </div>
    </div>
  );
};

export default ReorderModal;
