import React, { useState, useEffect } from "react";
import { AlertTriangle, CheckCircle, FileText, Copy } from "lucide-react";
import { validateTemplate } from "../../api";

const TemplateValidator = () => {
  const [templateContent, setTemplateContent] = useState("");
  const [isValidating, setIsValidating] = useState(false);
  const [validationResult, setValidationResult] = useState(null);
  const [hasValidated, setHasValidated] = useState(false);

  // Load saved template content on component mount
  useEffect(() => {
    const savedContent = localStorage.getItem("templateValidator_content");
    const savedResult = localStorage.getItem("templateValidator_result");
    const savedValidated = localStorage.getItem(
      "templateValidator_hasValidated",
    );

    if (savedContent) {
      setTemplateContent(savedContent);
    }
    if (savedResult) {
      try {
        setValidationResult(JSON.parse(savedResult));
      } catch (error) {
        console.warn("Failed to parse saved validation result:", error);
      }
    }
    if (savedValidated === "true") {
      setHasValidated(true);
    }
  }, []);

  // Save template content whenever it changes
  useEffect(() => {
    if (templateContent) {
      localStorage.setItem("templateValidator_content", templateContent);
    } else {
      localStorage.removeItem("templateValidator_content");
    }
  }, [templateContent]);

  // Save validation result whenever it changes
  useEffect(() => {
    if (validationResult) {
      localStorage.setItem(
        "templateValidator_result",
        JSON.stringify(validationResult),
      );
    } else {
      localStorage.removeItem("templateValidator_result");
    }
  }, [validationResult]);

  // Save hasValidated state
  useEffect(() => {
    localStorage.setItem(
      "templateValidator_hasValidated",
      hasValidated.toString(),
    );
  }, [hasValidated]);

  const handleValidate = async () => {
    if (!templateContent.trim()) {
      alert("Please enter template content to validate");
      return;
    }

    setIsValidating(true);
    setHasValidated(false);

    try {
      const response = await validateTemplate(templateContent);
      const { valid, errors, summary } = response.data;

      setValidationResult({
        valid,
        errors: errors || [],
        summary,
      });
      setHasValidated(true);
    } catch (error) {
      console.error("Template validation failed:", error);
      setValidationResult({
        valid: false,
        errors: [
          {
            line_number: 0,
            line_content: "",
            error_message:
              "Validation service is currently unavailable. Please try again later.",
            error_type: "SERVICE_ERROR",
          },
        ],
        summary: {
          valid: false,
          error_count: 1,
          errors_by_type: { SERVICE_ERROR: 1 },
          message: "Validation failed",
        },
      });
      setHasValidated(true);
    } finally {
      setIsValidating(false);
    }
  };

  const handleClear = () => {
    setTemplateContent("");
    setValidationResult(null);
    setHasValidated(false);
    // Clear localStorage as well
    localStorage.removeItem("templateValidator_content");
    localStorage.removeItem("templateValidator_result");
    localStorage.removeItem("templateValidator_hasValidated");
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(templateContent);
  };

  const groupErrorsByLine = (errors) => {
    return errors.reduce((acc, error) => {
      const line = error.line_number;
      if (!acc[line]) acc[line] = [];
      acc[line].push(error);
      return acc;
    }, {});
  };

  return (
    <div className="p-3 sm:p-8 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-800 mb-2">
          Template Syntax Validator
        </h1>
        <p className="text-gray-600 mb-8">
          Validate your template syntax and get detailed error reports with
          line-by-line analysis.
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Template Editor Section */}
          <div className="bg-white rounded-lg shadow-md">
            <div className="border-b border-gray-200 px-6 py-4">
              <div className="flex flex-wrap gap-y-2 items-center justify-between">
                <h2 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
                  <FileText size={20} />
                  Template Editor
                </h2>
                <div className="flex gap-2">
                  <button
                    onClick={copyToClipboard}
                    className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200 flex items-center gap-1"
                  >
                    <Copy size={14} />
                    Copy
                  </button>
                  <button
                    onClick={handleClear}
                    className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200"
                  >
                    Clear
                  </button>
                </div>
              </div>
            </div>

            <div className="p-6">
              <div className="relative border border-gray-300 rounded-lg overflow-hidden">
                {/* Textarea */}
                <textarea
                  value={templateContent}
                  onChange={(e) => setTemplateContent(e.target.value)}
                  placeholder="Paste your template content here..."
                  className="w-full h-96 px-4 py-3 font-mono text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-transparent"
                  style={{ lineHeight: "21px" }}
                />
              </div>

              <div className="mt-4 flex flex-wrap justify-between items-center">
                <span className="text-sm text-gray-500">
                  {templateContent.length} characters,{" "}
                  {templateContent.split("\n").length} lines
                </span>
                <button
                  onClick={handleValidate}
                  disabled={isValidating || !templateContent.trim()}
                  className="px-6 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {isValidating ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
                      Validating...
                    </>
                  ) : (
                    "Validate Syntax"
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Error Report Section */}
          <div className="bg-white rounded-lg shadow-md">
            <div className="border-b border-gray-200 px-6 py-4">
              <h2 className="text-xl font-semibold text-gray-800">
                Error Report
              </h2>
            </div>

            <div className="p-6">
              {!hasValidated ? (
                <div className="text-center py-12">
                  <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <FileText className="text-gray-400" size={24} />
                  </div>
                  <p className="text-gray-500">
                    Enter template content and click "Validate Syntax" to see
                    results
                  </p>
                </div>
              ) : isValidating ? (
                <div className="text-center py-12">
                  <div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-500 border-t-transparent mx-auto mb-4" />
                  <p className="text-blue-600">Analyzing template syntax...</p>
                </div>
              ) : validationResult ? (
                <div>
                  {/* Validation Status */}
                  <div
                    className={`flex items-center gap-3 p-4 rounded-lg mb-6 ${
                      validationResult.valid
                        ? "bg-green-50 border border-green-200"
                        : "bg-red-50 border border-red-200"
                    }`}
                  >
                    {validationResult.valid ? (
                      <CheckCircle className="text-green-500" size={24} />
                    ) : (
                      <AlertTriangle className="text-red-500" size={24} />
                    )}
                    <div>
                      <h3
                        className={`font-semibold ${
                          validationResult.valid
                            ? "text-green-800"
                            : "text-red-800"
                        }`}
                      >
                        {validationResult.valid
                          ? "No Issues Found"
                          : "Syntax Errors Detected"}
                      </h3>
                      <p
                        className={`text-sm ${
                          validationResult.valid
                            ? "text-green-700"
                            : "text-red-700"
                        }`}
                      >
                        {validationResult.summary?.message ||
                          "Template validation completed"}
                      </p>
                    </div>
                  </div>

                  {/* Error Details */}
                  {!validationResult.valid &&
                    validationResult.errors.length > 0 && (
                      <div>
                        <h4 className="font-semibold text-gray-800 mb-4">
                          Error Details ({validationResult.errors.length} issues
                          found)
                        </h4>

                        <div className="space-y-4 max-h-96 overflow-y-auto">
                          {Object.entries(
                            groupErrorsByLine(validationResult.errors),
                          )
                            .sort(([a], [b]) => parseInt(a) - parseInt(b))
                            .map(([lineNumber, errors]) => (
                              <div
                                key={lineNumber}
                                className="border border-red-200 rounded-lg p-4 bg-red-50"
                              >
                                <div className="flex items-center gap-2 mb-2">
                                  <span className="px-2 py-1 bg-red-600 text-white text-xs rounded font-mono">
                                    Line {lineNumber}
                                  </span>
                                  <span className="text-sm text-red-700 font-medium">
                                    {errors.length} error
                                    {errors.length !== 1 ? "s" : ""}
                                  </span>
                                </div>

                                {errors[0].line_content && (
                                  <div className="mb-3 p-2 bg-white border border-red-200 rounded font-mono text-sm">
                                    {errors[0].line_content.replace(
                                      /^\s*\d+\s*→?\s*/,
                                      "",
                                    )}
                                  </div>
                                )}

                                <ul className="space-y-1">
                                  {errors.map((error, index) => (
                                    <li
                                      key={index}
                                      className="flex items-start gap-2"
                                    >
                                      <span className="text-red-500 mt-1">
                                        •
                                      </span>
                                      <div>
                                        <span className="text-red-800 text-sm">
                                          {error.error_message}
                                        </span>
                                        <span className="ml-2 px-1.5 py-0.5 bg-red-200 text-red-700 text-xs rounded">
                                          {error.error_type}
                                        </span>
                                      </div>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ))}
                        </div>
                      </div>
                    )}

                  {/* Summary Statistics */}
                  {validationResult.summary && (
                    <div className="mt-6 p-4 bg-gray-50 rounded-lg">
                      <h4 className="font-semibold text-gray-800 mb-2">
                        Validation Summary
                      </h4>
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <span className="text-gray-600">Total Errors:</span>
                          <span className="ml-2 font-semibold">
                            {validationResult.summary.error_count || 0}
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-600">Status:</span>
                          <span
                            className={`ml-2 font-semibold ${
                              validationResult.valid
                                ? "text-green-600"
                                : "text-red-600"
                            }`}
                          >
                            {validationResult.valid ? "Valid" : "Invalid"}
                          </span>
                        </div>
                      </div>

                      {validationResult.summary.errors_by_type &&
                        Object.keys(validationResult.summary.errors_by_type)
                          .length > 0 && (
                          <div className="mt-3">
                            <span className="text-gray-600 text-sm">
                              Error Types:
                            </span>
                            <div className="flex flex-wrap gap-2 mt-1">
                              {Object.entries(
                                validationResult.summary.errors_by_type,
                              ).map(([type, count]) => (
                                <span
                                  key={type}
                                  className="px-2 py-1 bg-gray-200 text-gray-700 text-xs rounded"
                                >
                                  {type}: {count}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TemplateValidator;
