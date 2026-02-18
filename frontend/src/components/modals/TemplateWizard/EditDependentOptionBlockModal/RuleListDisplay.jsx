import React from "react";
import RuleListItem from "./RuleListItem";

const RuleListDisplay = ({
  rules, // flat rules
  depRulesGroups, // grouped rules
  selectedRuleIndex,
  selectedGroupIndex,
  ruleSource, // "depRules", "depRulesGroups", or "option"
  sections,
  onLoadRule,
  onLoadGroup,
  onDeleteRule,
  onDeleteGroup,
}) => {
  if (rules.length === 0 && depRulesGroups.length === 0) {
    return (
      <div className="text-xs text-gray-500">
        No rules found for this block.
      </div>
    );
  }

  return (
    <>
      {/* Display depRules (flat structure) */}
      {rules.map((r, i) => {
        const isSelected =
          selectedRuleIndex === i &&
          (ruleSource === "depRules" || ruleSource === "option");
        return (
          <RuleListItem
            key={`rule-${i}`}
            rule={r}
            type="flat"
            isSelected={isSelected}
            onLoad={() => onLoadRule(i)}
            onDelete={() => onDeleteRule(i)}
            sections={sections}
          />
        );
      })}

      {/* Display depRulesGroups (grouped structure) */}
      {depRulesGroups.map((group, groupIndex) => {
        if (!Array.isArray(group.rules) || group.rules.length === 0)
          return null;
        const isSelected =
          selectedGroupIndex === groupIndex &&
          (ruleSource === "depRulesGroups" || ruleSource === "option");
        return (
          <RuleListItem
            key={`group-${groupIndex}`}
            rule={group}
            type="grouped"
            isSelected={isSelected}
            onLoad={() => onLoadGroup(groupIndex)}
            onDelete={() => onDeleteGroup(groupIndex)}
            sections={sections}
          />
        );
      })}
    </>
  );
};

export default RuleListDisplay;
