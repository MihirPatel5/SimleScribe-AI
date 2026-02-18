import React from "react";
import {
  generateRuleSummary,
  generateGroupSummary,
} from "../../../Handler/TemplateWizard/ruleUtils";

const RuleListItem = ({
  rule,
  type, // "flat" or "grouped"
  isSelected,
  onLoad,
  onDelete,
  sections,
}) => {
  const isFromOption = rule._source === "option" || rule._source === "option"; // check both sources
  const action = rule.action || (rule.rules && rule.rules[0]?.action) || "show";
  const match = rule.match || (rule.rules && rule.rules[0]?.match) || "any";

  const displayText =
    type === "flat"
      ? generateRuleSummary(rule, sections)
      : generateGroupSummary(rule.rules?.[0] || {}, sections);

  return (
    <div
      className={`flex items-center justify-between px-2 py-1 rounded mb-1 ${
        isSelected ? "bg-teal-50 border-2 border-teal-300" : "hover:bg-gray-50"
      }`}
    >
      <button
        type="button"
        className="text-left text-sm flex-1"
        onClick={onLoad}
      >
        <span
          className={`font-medium ${
            action === "hide" ? "text-red-600" : "text-teal-600"
          }`}
        >
          {action === "show" ? "SHOW" : "HIDE"}_OPTIONS_IF_
          {match.toUpperCase()}
        </span>
        {isFromOption && (
          <span className="text-xs text-gray-500 ml-1">
            (from option-level)
          </span>
        )}
        <span className="text-xs text-gray-600 ml-1">{displayText}</span>
        {type === "grouped" && rule.rules?.length > 1 && (
          <span className="text-xs text-gray-500 ml-1">
            ({rule.rules.length} AND groups)
          </span>
        )}
      </button>
      <button
        type="button"
        className="ml-2 text-red-600 text-xs hover:text-red-800"
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
      >
        Delete
      </button>
    </div>
  );
};

export default RuleListItem;
