import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Code,
  Settings,
  Layers,
  GitBranch,
  Eye,
  EyeOff,
  AlertTriangle,
  CheckCircle,
  Info,
} from "lucide-react";
import { useProfile } from "../../context/ProfileContext";

const TemplateWizardHelp = () => {
  const navigate = useNavigate();
  const { profile } = useProfile();
  const userRole = profile?.role;

  // Redirect Tenant Admin - they don't have access to Template Wizard Help
  useEffect(() => {
    if (userRole === "Tenant Admin") {
      navigate("/admin", { replace: true });
    }
  }, [userRole, navigate]);
  const [expandedSections, setExpandedSections] = useState({
    overview: true,
    gettingStarted: false,
    sections: false,
    options: false,
    dependencies: false,
    dsl: false,
    troubleshooting: false,
    copyPaste: false,
    examples: false,
  });

  const toggleSection = (section) => {
    setExpandedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const CollapsibleSection = ({ id, title, icon: Icon, children }) => (
    <div className="border border-gray-200 rounded-lg mb-4">
      <button
        onClick={() => toggleSection(id)}
        className="w-full px-4 py-3 flex items-center justify-between bg-gray-50 hover:bg-gray-100 rounded-t-lg"
      >
        <div className="flex items-center gap-2">
          <Icon size={20} className="text-teal-600" />
          <h2 className="text-lg font-semibold text-gray-800">{title}</h2>
        </div>
        {expandedSections[id] ? (
          <ChevronDown size={20} />
        ) : (
          <ChevronRight size={20} />
        )}
      </button>
      {expandedSections[id] && (
        <div className="p-4 bg-white rounded-b-lg">{children}</div>
      )}
    </div>
  );

  const CodeBlock = ({ children, title }) => (
    <div className="bg-gray-900 text-gray-100 rounded-lg p-4 my-3">
      {title && <div className="text-sm text-gray-400 mb-2">{title}</div>}
      <div className="text-sm overflow-x-auto">
        <code>{children}</code>
      </div>
    </div>
  );

  const AlertBox = ({ type = "info", children }) => {
    const styles = {
      info: "bg-blue-50 border-blue-200 text-blue-800",
      warning: "bg-yellow-50 border-yellow-200 text-yellow-800",
      success: "bg-green-50 border-green-200 text-green-800",
      error: "bg-red-50 border-red-200 text-red-800",
    };

    const icons = {
      info: Info,
      warning: AlertTriangle,
      success: CheckCircle,
      error: AlertTriangle,
    };

    const Icon = icons[type];

    return (
      <div className={`border rounded-lg p-3 my-3 ${styles[type]}`}>
        <div className="flex items-start gap-2">
          <Icon size={16} className="mt-0.5 flex-shrink-0" />
          <div className="text-sm">{children}</div>
        </div>
      </div>
    );
  };

  // Don't render if Tenant Admin (will be redirected)
  if (userRole === "Tenant Admin") {
    return (
      <div className="p-8 bg-gray-50 min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-600 mb-4">Redirecting...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-8 bg-gray-50 min-h-screen">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <BookOpen size={32} className="text-teal-600" />
            <div>
              <h1 className="text-3xl font-bold text-gray-800">
                Template Wizard Help
              </h1>
              <p className="text-gray-600">
                Complete guide to creating and managing dental note templates
              </p>
            </div>
          </div>
        </div>

        <CollapsibleSection id="overview" title="Overview" icon={Info}>
          <div className="space-y-4">
            <p className="text-gray-700">
              The Template Wizard is a visual editor for creating dental note
              templates using a Domain Specific Language (DSL). It allows you to
              build complex, conditional templates without writing code
              manually.
            </p>

            <div className="grid md:grid-cols-2 gap-4">
              <div className="bg-teal-50 p-4 rounded-lg">
                <h3 className="font-semibold text-teal-800 mb-2">
                  Key Features
                </h3>
                <ul className="text-sm text-teal-700 space-y-1">
                  <li>• Visual template builder</li>
                  <li>• Real-time DSL generation</li>
                  <li>• Conditional logic support</li>
                  <li>• Template validation</li>
                  <li>• Drag-and-drop reordering</li>
                </ul>
              </div>
              <div className="bg-blue-50 p-4 rounded-lg">
                <h3 className="font-semibold text-blue-800 mb-2">
                  Template Components
                </h3>
                <ul className="text-sm text-blue-700 space-y-1">
                  <li>• Sections (mandatory/optional)</li>
                  <li>• Options (single/multiple choice)</li>
                  <li>• Dependencies (show/hide logic)</li>
                  <li>• Prompts and tooltips</li>
                </ul>
              </div>
            </div>
          </div>
        </CollapsibleSection>

        <CollapsibleSection
          id="gettingStarted"
          title="Getting Started"
          icon={Settings}
        >
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-gray-800">
              Step-by-Step Workflow
            </h3>

            <div className="space-y-3">
              <div className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
                <div className="bg-teal-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold">
                  1
                </div>
                <div>
                  <h4 className="font-medium">Open or Create Template</h4>
                  <p className="text-sm text-gray-600">
                    Click "Open Template" to load existing template or start
                    fresh
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
                <div className="bg-teal-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold">
                  2
                </div>
                <div>
                  <h4 className="font-medium">Add Sections</h4>
                  <p className="text-sm text-gray-600">
                    Use "Add New Section" to create template sections with
                    titles and content
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
                <div className="bg-teal-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold">
                  3
                </div>
                <div>
                  <h4 className="font-medium">Add Options</h4>
                  <p className="text-sm text-gray-600">
                    Create choice options using "Add Options / SELECT_ONE"
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
                <div className="bg-teal-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold">
                  4
                </div>
                <div>
                  <h4 className="font-medium">Set Dependencies</h4>
                  <p className="text-sm text-gray-600">
                    Configure conditional logic using dependency tools
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
                <div className="bg-teal-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold">
                  5
                </div>
                <div>
                  <h4 className="font-medium">Validate & Save</h4>
                  <p className="text-sm text-gray-600">
                    Use "Validate" to check for errors, then "Save" to persist
                    changes
                  </p>
                </div>
              </div>
            </div>

            <AlertBox type="info">
              <strong>Pro Tip:</strong> Always validate your template before
              saving to catch syntax errors early.
            </AlertBox>
          </div>
        </CollapsibleSection>

        <CollapsibleSection
          id="sections"
          title="Working with Sections"
          icon={Layers}
        >
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-gray-800">
              Section Types
            </h3>

            <div className="grid md:grid-cols-2 gap-4">
              <div className="border border-gray-200 rounded-lg p-4">
                <h4 className="font-semibold text-gray-800 mb-2">
                  Regular Section
                </h4>
                <p className="text-sm text-gray-600 mb-2">
                  Appears only if it contains selected options
                </p>
                <CodeBlock title="Generated DSL">
                  {`[SECTION_NAME: "history-review"]
[SECTION]
HISTORY REVIEW
- Patient reports no allergies
[/SECTION]
[/SECTION_NAME]`}
                </CodeBlock>
              </div>

              <div className="border border-gray-200 rounded-lg p-4">
                <h4 className="font-semibold text-gray-800 mb-2">
                  Mandatory Section
                </h4>
                <p className="text-sm text-gray-600 mb-2">
                  Always appears in generated notes
                </p>
                <CodeBlock title="Generated DSL">
                  {`[SECTION_NAME: "vital-signs"]
[SECTION_MANDATORY]
VITAL SIGNS
- BP: 120/80 mmHg
[/SECTION_MANDATORY]
[/SECTION_NAME]`}
                </CodeBlock>
              </div>
            </div>

            <h3 className="text-lg font-semibold text-gray-800 mt-6">
              Section Properties
            </h3>
            <div className="bg-gray-50 p-4 rounded-lg">
              <ul className="space-y-2 text-sm">
                <li>
                  <strong>Section Name:</strong> Machine-readable ID (e.g.,
                  "history-review")
                </li>
                <li>
                  <strong>Display Text:</strong> Human-readable title
                  (automatically converted to UPPERCASE)
                </li>
                <li>
                  <strong>Initial Content:</strong> Optional body text for the
                  section
                </li>
                <li>
                  <strong>Mandatory:</strong> Whether section always appears in
                  notes
                </li>
              </ul>
            </div>

            <AlertBox type="warning">
              Section IDs must be unique within a template. The system will
              auto-generate unique IDs if conflicts occur.
            </AlertBox>
          </div>
        </CollapsibleSection>

        <CollapsibleSection
          id="options"
          title="Options and Choices"
          icon={GitBranch}
        >
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-gray-800">
              Option Types
            </h3>

            <div className="space-y-4">
              <div className="border border-gray-200 rounded-lg p-4">
                <h4 className="font-semibold text-gray-800 mb-2">
                  SELECT_ONE (Exclusive Choice)
                </h4>
                <p className="text-sm text-gray-600 mb-2">
                  User can select only one option from the group
                </p>
                <CodeBlock title="Generated DSL">
                  {`[SELECT_ONE]
[OPTION_IF: "Local" [OPTION_ID: "opt-local"] [DEFAULT]]
- 2% Lidocaine with 1:100k epi
[/OPTION_IF]
[OPTION_IF: "General" [OPTION_ID: "opt-general"]]
- Propofol induction
[/OPTION_IF]
[/SELECT_ONE]`}
                </CodeBlock>
              </div>

              <div className="border border-gray-200 rounded-lg p-4">
                <h4 className="font-semibold text-gray-800 mb-2">
                  Standalone Options
                </h4>
                <p className="text-sm text-gray-600 mb-2">
                  Independent options that can be selected individually
                </p>
                <CodeBlock title="Generated DSL">
                  {`[OPTION_IF: "Antibiotic" [OPTION_ID: "opt-antibiotic"]]
- Amoxicillin 500mg TID x 7d
[/OPTION_IF]
[OPTION_IF: "Pain Relief" [OPTION_ID: "opt-pain"]]
- Ibuprofen 600mg q6h PRN
[/OPTION_IF]`}
                </CodeBlock>
              </div>
            </div>

            <h3 className="text-lg font-semibold text-gray-800 mt-6">
              Option Attributes
            </h3>
            <div className="bg-gray-50 p-4 rounded-lg">
              <ul className="space-y-2 text-sm">
                <li>
                  <strong>Keyword:</strong> The main label shown to users
                </li>
                <li>
                  <strong>OPTION_ID:</strong> Unique identifier for dependencies
                  (auto-generated if not provided)
                </li>
                <li>
                  <strong>DEFAULT:</strong> Pre-selected option in SELECT_ONE
                  groups (only one per group)
                </li>
                <li>
                  <strong>PROMPT:</strong> Additional guidance text for users
                </li>
                <li>
                  <strong>Body:</strong> Content that appears when option is
                  selected
                </li>
              </ul>
            </div>

            <AlertBox type="success">
              <strong>Best Practice:</strong> Use descriptive keywords and
              always provide meaningful body content for each option.
            </AlertBox>
          </div>
        </CollapsibleSection>

        <CollapsibleSection
          id="dependencies"
          title="Conditional Logic"
          icon={Eye}
        >
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-gray-800">
              Dependency Types
            </h3>

            <div className="grid md:grid-cols-2 gap-4">
              <div className="border border-gray-200 rounded-lg p-4">
                <h4 className="font-semibold text-gray-800 mb-2">
                  Section Dependencies
                </h4>
                <p className="text-sm text-gray-600 mb-2">
                  Control when entire sections appear
                </p>
                <ul className="text-xs space-y-1">
                  <li>
                    • <code>INCLUDE_IF_ANY</code> - Show if any listed option
                    selected
                  </li>
                  <li>
                    • <code>INCLUDE_IF_ALL</code> - Show if all listed options
                    selected
                  </li>
                  <li>
                    • <code>EXCLUDE_IF_ANY</code> - Hide if any listed option
                    selected
                  </li>
                </ul>
              </div>

              <div className="border border-gray-200 rounded-lg p-4">
                <h4 className="font-semibold text-gray-800 mb-2">
                  Option Block Dependencies
                </h4>
                <p className="text-sm text-gray-600 mb-2">
                  Control when option groups appear
                </p>
                <ul className="text-xs space-y-1">
                  <li>
                    • <code>SHOW_OPTIONS_IF_ANY</code> - Show options
                    conditionally
                  </li>
                  <li>
                    • <code>HIDE_OPTIONS_IF_ANY</code> - Hide options
                    conditionally
                  </li>
                  <li>
                    • <code>SHOW_OPTIONS_IF_ALL</code> - Show if all conditions
                    met
                  </li>
                </ul>
              </div>
            </div>

            <h3 className="text-lg font-semibold text-gray-800 mt-6">
              Match Types
            </h3>
            <div className="bg-gray-50 p-4 rounded-lg">
              <ul className="space-y-2 text-sm">
                <li>
                  <strong>ANY:</strong> Condition is true if any of the listed
                  options are selected
                </li>
                <li>
                  <strong>ALL:</strong> Condition is true only if all listed
                  options are selected
                </li>
                <li>
                  <strong>OPTION:</strong> Condition is true if specific option
                  is selected
                </li>
              </ul>
            </div>

            <div className="border border-gray-200 rounded-lg p-4">
              <h4 className="font-semibold text-gray-800 mb-2">
                Example: Conditional Section
              </h4>
              <CodeBlock title="Generated DSL">
                {`[INCLUDE_IF_ANY: "opt-extraction", "opt-surgery"]
[SECTION_NAME: "postop-care"]
[SECTION]
POST-OPERATIVE CARE
- Apply ice packs for 20 minutes
[/SECTION]
[/SECTION_NAME]
[/INCLUDE_IF_ANY]`}
              </CodeBlock>
              <p className="text-sm text-gray-600 mt-2">
                This section only appears if either "extraction" or "surgery"
                options are selected.
              </p>
            </div>

            <AlertBox type="info">
              Dependencies reference OPTION_IDs, so make sure your options have
              unique, descriptive IDs.
            </AlertBox>
          </div>
        </CollapsibleSection>

        <CollapsibleSection
          id="troubleshooting"
          title="Troubleshooting"
          icon={AlertTriangle}
        >
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-gray-800">
              Common Issues
            </h3>

            <div className="space-y-4">
              <div className="border-l-4 border-red-400 pl-4">
                <h4 className="font-semibold text-red-800">
                  Validation Errors
                </h4>
                <p className="text-sm text-gray-600 mb-2">
                  Template fails validation with syntax errors
                </p>
                <ul className="text-sm text-gray-700 space-y-1">
                  <li>• Check that all sections have unique IDs</li>
                  <li>• Ensure OPTION_IDs are unique across the template</li>
                  <li>
                    • Verify dependency references point to existing OPTION_IDs
                  </li>
                  <li>
                    • Make sure SELECT_ONE groups have at least one option
                  </li>
                </ul>
              </div>

              <div className="border-l-4 border-yellow-400 pl-4">
                <h4 className="font-semibold text-yellow-800">
                  Dependencies Not Working
                </h4>
                <p className="text-sm text-gray-600 mb-2">
                  Conditional sections/options not showing/hiding correctly
                </p>
                <ul className="text-sm text-gray-700 space-y-1">
                  <li>• Verify OPTION_IDs match exactly (case-sensitive)</li>
                  <li>• Check that referenced options exist in the template</li>
                  <li>
                    • Ensure dependency logic (ANY/ALL) matches your intent
                  </li>
                  <li>
                    • Test with simple dependencies first, then add complexity
                  </li>
                </ul>
              </div>

              <div className="border-l-4 border-blue-400 pl-4">
                <h4 className="font-semibold text-blue-800">Save Issues</h4>
                <p className="text-sm text-gray-600 mb-2">
                  Cannot save template changes
                </p>
                <ul className="text-sm text-gray-700 space-y-1">
                  <li>• Ensure you have selected a template to save to</li>
                  <li>• Check that template content is not empty</li>
                  <li>• Validate template before saving</li>
                  <li>• Verify you have proper permissions</li>
                </ul>
              </div>
            </div>

            <h3 className="text-lg font-semibold text-gray-800 mt-6">
              Debug Tips
            </h3>
            <div className="bg-gray-50 p-4 rounded-lg">
              <ul className="space-y-2 text-sm">
                <li>
                  • Use the "Validate" button frequently to catch errors early
                </li>
                <li>
                  • Check the Generated DSL panel to see the actual output
                </li>
                <li>
                  • Start with simple templates and add complexity gradually
                </li>
                <li>
                  • Use descriptive OPTION_IDs to make dependencies clearer
                </li>
                <li>• Test your template with different option combinations</li>
              </ul>
            </div>
          </div>
        </CollapsibleSection>

        <CollapsibleSection
          id="copyPaste"
          title="Copy-Paste vs Template Wizard"
          icon={Code}
        >
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-gray-800">
              Template Wizard vs Manual DSL Editing
            </h3>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <h4 className="font-semibold text-green-800 mb-3 flex items-center gap-2">
                  <CheckCircle size={18} />
                  Using Template Wizard (Recommended)
                </h4>
                <div className="space-y-2 text-sm text-green-700">
                  <div className="font-medium">✅ Pros:</div>
                  <ul className="space-y-1 ml-4">
                    <li>• Auto-generates correct DSL syntax</li>
                    <li>• Prevents syntax errors automatically</li>
                    <li>• Validates dependencies in real-time</li>
                    <li>• Ensures unique OPTION_IDs</li>
                    <li>• Visual interface - no coding required</li>
                    <li>• Built-in error prevention</li>
                    <li>• Consistent formatting</li>
                    <li>• Easy dependency management</li>
                  </ul>
                </div>
              </div>

              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <h4 className="font-semibold text-red-800 mb-3 flex items-center gap-2">
                  <AlertTriangle size={18} />
                  Manual Copy-Paste DSL (Not Recommended)
                </h4>
                <div className="space-y-2 text-sm text-red-700">
                  <div className="font-medium">❌ Cons:</div>
                  <ul className="space-y-1 ml-4">
                    <li>• High risk of syntax errors</li>
                    <li>• Manual OPTION_ID management</li>
                    <li>• No real-time validation</li>
                    <li>• Easy to break dependencies</li>
                    <li>• Requires DSL knowledge</li>
                    <li>• Time-consuming debugging</li>
                    <li>• Inconsistent formatting</li>
                    <li>• Prone to human error</li>
                  </ul>
                </div>
              </div>
            </div>

            <AlertBox type="warning">
              <strong>Important:</strong> While you can manually edit DSL
              content, we strongly recommend using the Template Wizard to avoid
              syntax errors and ensure proper template structure.
            </AlertBox>

            <h3 className="text-lg font-semibold text-gray-800 mt-6">
              Common Copy-Paste Syntax Errors
            </h3>

            <div className="space-y-4">
              <div className="border border-gray-200 rounded-lg p-4">
                <h4 className="font-semibold text-red-800 mb-2">
                  ❌ Missing Closing Tags
                </h4>
                <CodeBlock title="Incorrect - Missing [/SECTION]">
                  {`[SECTION_NAME: "examination"]
[SECTION]
CLINICAL EXAMINATION
- Patient examination complete
[/SECTION_NAME]  ← Missing [/SECTION] tag!`}
                </CodeBlock>
                <CodeBlock title="Correct - Proper Tag Structure">
                  {`[SECTION_NAME: "examination"]
[SECTION]
CLINICAL EXAMINATION
- Patient examination complete
[/SECTION]
[/SECTION_NAME]`}
                </CodeBlock>
              </div>

              <div className="border border-gray-200 rounded-lg p-4">
                <h4 className="font-semibold text-red-800 mb-2">
                  ❌ Duplicate OPTION_IDs
                </h4>
                <CodeBlock title="Incorrect - Same ID Used Twice">
                  {`[OPTION_IF: "Normal" [OPTION_ID: "exam-result"]]
- No abnormalities found
[/OPTION_IF]
[OPTION_IF: "Abnormal" [OPTION_ID: "exam-result"]]  ← Duplicate ID!
- Abnormalities detected
[/OPTION_IF]`}
                </CodeBlock>
                <CodeBlock title="Correct - Unique IDs">
                  {`[OPTION_IF: "Normal" [OPTION_ID: "exam-normal"]]
- No abnormalities found
[/OPTION_IF]
[OPTION_IF: "Abnormal" [OPTION_ID: "exam-abnormal"]]
- Abnormalities detected
[/OPTION_IF]`}
                </CodeBlock>
              </div>

              <div className="border border-gray-200 rounded-lg p-4">
                <h4 className="font-semibold text-red-800 mb-2">
                  ❌ Broken Dependency References
                </h4>
                <CodeBlock title="Incorrect - Non-existent OPTION_ID">
                  {`[INCLUDE_IF_ANY: "treatment-needed", "follow-up-required"]
[SECTION_NAME: "treatment-plan"]
...
[/SECTION_NAME]
[/INCLUDE_IF_ANY]

<!-- But these OPTION_IDs don't exist in the template! -->`}
                </CodeBlock>
                <CodeBlock title="Correct - Valid References">
                  {`<!-- First define the options -->
[OPTION_IF: "Treatment" [OPTION_ID: "treatment-needed"]]
- Treatment required
[/OPTION_IF]

<!-- Then reference them in dependencies -->
[INCLUDE_IF_ANY: "treatment-needed"]
[SECTION_NAME: "treatment-plan"]
...
[/SECTION_NAME]
[/INCLUDE_IF_ANY]`}
                </CodeBlock>
              </div>

              <div className="border border-gray-200 rounded-lg p-4">
                <h4 className="font-semibold text-red-800 mb-2">
                  ❌ Malformed Tag Syntax
                </h4>
                <CodeBlock title="Incorrect - Various Syntax Errors">
                  {`[section_name: examination]  ← Lowercase, missing quotes
[SECTION]
[option_if: "Normal"]  ← Lowercase tag
- Normal findings
[/OPTION_IF]  ← Mismatched case
[/section]  ← Lowercase
[/SECTION_NAME]`}
                </CodeBlock>
                <CodeBlock title="Correct - Proper Syntax">
                  {`[SECTION_NAME: "examination"]
[SECTION]
[OPTION_IF: "Normal" [OPTION_ID: "exam-normal"]]
- Normal findings
[/OPTION_IF]
[/SECTION]
[/SECTION_NAME]`}
                </CodeBlock>
              </div>
            </div>

            <h3 className="text-lg font-semibold text-gray-800 mt-6">
              Best Practices
            </h3>
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <ul className="space-y-2 text-sm text-blue-800">
                <li>
                  <strong>1. Always use the Template Wizard</strong> - It
                  prevents 99% of syntax errors
                </li>
                <li>
                  <strong>2. If you must copy-paste:</strong> Use the "Validate"
                  button immediately
                </li>
                <li>
                  <strong>3. Check OPTION_IDs:</strong> Ensure all IDs are
                  unique and properly referenced
                </li>
                <li>
                  <strong>4. Verify tag structure:</strong> Every opening tag
                  must have a matching closing tag
                </li>
                <li>
                  <strong>5. Test dependencies:</strong> Make sure all
                  referenced OPTION_IDs exist
                </li>
                <li>
                  <strong>6. Use consistent formatting:</strong> Follow the
                  examples in this documentation
                </li>
                <li>
                  <strong>7. Start simple:</strong> Build complex templates
                  incrementally
                </li>
              </ul>
            </div>

            <AlertBox type="error">
              <strong>Critical Warning:</strong> Copying DSL sections from other
              templates without understanding the dependency structure can break
              your template. Always validate after any manual edits!
            </AlertBox>

            <div className="bg-gray-50 border border-gray-300 rounded-lg p-4 mt-4">
              <h4 className="font-semibold text-gray-800 mb-2">
                💡 Pro Tip: Template Wizard Auto-Normalization
              </h4>
              <p className="text-sm text-gray-700">
                The Template Wizard includes auto-normalization that fixes many
                common syntax errors automatically:
              </p>
              <ul className="text-sm text-gray-700 mt-2 space-y-1">
                <li>• Converts tags to proper uppercase format</li>
                <li>• Adds missing closing brackets and tags</li>
                <li>• Generates missing OPTION_IDs automatically</li>
                <li>• Fixes conditional tag syntax</li>
                <li>• Validates dependency references</li>
              </ul>
            </div>
          </div>
        </CollapsibleSection>

        <CollapsibleSection id="examples" title="Template Examples" icon={Code}>
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-gray-800">
              Complete Template Example
            </h3>

            <div className="border border-gray-200 rounded-lg p-4">
              <h4 className="font-semibold text-gray-800 mb-2">
                Dental Examination Template
              </h4>
              <CodeBlock title="Complete DSL Output">
                {`[SECTION_NAME: "chief-complaint"]
[SECTION_MANDATORY]
CHIEF COMPLAINT
- Patient presents with dental concerns
[/SECTION_MANDATORY]
[/SECTION_NAME]

[SECTION_NAME: "examination"]
[SECTION]
CLINICAL EXAMINATION
[SELECT_ONE]
[OPTION_IF: "Normal" [OPTION_ID: "exam-normal"] [DEFAULT]]
- No abnormalities detected
[/OPTION_IF]
[OPTION_IF: "Caries" [OPTION_ID: "exam-caries"]]
- Dental caries present
[/OPTION_IF]
[OPTION_IF: "Periodontal" [OPTION_ID: "exam-perio"]]
- Periodontal disease noted
[/OPTION_IF]
[/SELECT_ONE]
[/SECTION]
[/SECTION_NAME]

[INCLUDE_IF_ANY: "exam-caries", "exam-perio"]
[SECTION_NAME: "treatment-plan"]
[SECTION]
TREATMENT PLAN
[SHOW_OPTIONS_IF_ANY: "exam-caries"]
[OPTION_IF: "Filling" [OPTION_ID: "tx-filling"]]
- Composite restoration planned
[/OPTION_IF]
[/SHOW_OPTIONS_IF_ANY]
[SHOW_OPTIONS_IF_ANY: "exam-perio"]
[OPTION_IF: "Scaling" [OPTION_ID: "tx-scaling"]]
- Scaling and root planing
[/OPTION_IF]
[/SHOW_OPTIONS_IF_ANY]
[/SECTION]
[/SECTION_NAME]
[/INCLUDE_IF_ANY]`}
              </CodeBlock>

              <div className="mt-4 p-3 bg-blue-50 rounded-lg">
                <h5 className="font-semibold text-blue-800 mb-2">
                  How This Template Works:
                </h5>
                <ul className="text-sm text-blue-700 space-y-1">
                  <li>1. Chief Complaint section always appears (mandatory)</li>
                  <li>2. Examination section with three exclusive options</li>
                  <li>
                    3. Treatment Plan section only appears if caries or
                    periodontal disease selected
                  </li>
                  <li>
                    4. Treatment options show conditionally based on examination
                    findings
                  </li>
                </ul>
              </div>
            </div>

            <AlertBox type="success">
              <strong>Template Best Practices:</strong> Use meaningful section
              names, provide clear option labels, and structure dependencies
              logically to create intuitive user experiences.
            </AlertBox>
          </div>
        </CollapsibleSection>

        <div className="bg-white rounded-lg shadow p-6 mt-6">
          <div className="text-center">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">
              Need More Help?
            </h3>
            <p className="text-gray-600 mb-4">
              This documentation covers the core features of the Template
              Wizard. For advanced use cases or technical support, please
              contact your system administrator.
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <button className="px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700">
                Contact Support
              </button>
              <button className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50">
                View Video Tutorials
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TemplateWizardHelp;
