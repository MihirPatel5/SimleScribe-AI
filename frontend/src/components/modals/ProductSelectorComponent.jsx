import React, { useState, useEffect } from "react";
import api from "../../api";

const ProductSelectorComponent = ({
  placeholderName,
  placeholderType,
  workplaceId,
  optionKey,
  onProductSelect,
  currentValue,
  className = "",
  hasError = false,
}) => {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // List of non-product placeholders that should be treated as text inputs
  const nonProductPlaceholders = [
    "section",
    "section_name",
    "patient_name",
    "date",
    "time",
    "note_id",
    "workplace_name",
    "dentist_name",
    "clinic_name",
    "guardian",
    "guardian_name",
    "other",
    "comments",
    "details",
  ];

  useEffect(() => {
    if (placeholderName && workplaceId) {
      const lowerPlaceholder = placeholderName.toLowerCase();
      // Check if this is explicitly a text placeholder or matches known text fields
      if (
        placeholderType === "text" ||
        nonProductPlaceholders.some((p) => lowerPlaceholder.includes(p))
      ) {
        setError("text_input");
        return;
      }
      fetchProducts();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeholderName, placeholderType, workplaceId]);

  const fetchProducts = async () => {
    setLoading(true);
    setError(null);

    try {
      // Use the existing API instance which handles base URL and authentication automatically
      const response = await api.get(
        `/api/workplaces/${workplaceId}/term-mappings/${placeholderName}/`,
      );

      const data = response.data;

      // Handle your existing API response format
      if (data.products && data.products.length > 0) {
        setProducts(data.products);

        // Auto-select default product if no current value
        const defaultProduct = data.products.find((p) => p.is_default);
        if (!currentValue && defaultProduct) {
          onProductSelect(optionKey, defaultProduct.product_name);
        }
      } else {
        setProducts([]);
        setError("no_generic_term"); // Special error type for missing generic term
      }
    } catch (err) {
      console.error(
        `❌ Error fetching products for "${placeholderName}":`,
        err,
      );

      // Handle different types of errors
      if (err.response) {
        const status = err.response.status;
        const contentType = err.response.headers["content-type"];

        if (status === 404) {
          if (placeholderType && placeholderType !== "product") {
            setError("text_input");
          } else {
            setError("not_mapped");
          }
        } else if (contentType && contentType.includes("text/html")) {
          setError(
            `API endpoint not found (${status}). Please check your deployment configuration.`,
          );
        } else {
          setError(
            `Server error: ${status} - ${err.response.data?.detail || err.message}`,
          );
        }
      } else if (err.request) {
        // Network error
        setError(
          "Network error. Please check your internet connection and API server status.",
        );
      } else {
        // Other error
        setError(`Error loading products: ${err.message}`);
      }

      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  const radioGroupId = React.useId();

  const handleProductChange = (productName) => {
    onProductSelect(optionKey, productName);
  };

  if (loading) {
    return (
      <div className={`space-y-2 ${className}`}>
        <div className="text-sm font-medium text-gray-700 mb-2">
          Loading {placeholderType === "product" ? "products" : "info"} for{" "}
          {placeholderName?.replace("_", " ")}...
        </div>
        <div className="flex items-center justify-center p-4">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
        </div>
      </div>
    );
  }

  if (error) {
    // If no generic term exists, don't render anything
    if (error === "no_generic_term") {
      return null;
    }

    return (
      <div className={`space-y-2 ${className}`}>
        <div className="text-sm font-medium text-gray-700 mb-2">
          Select {placeholderName?.replace("_", " ").replace(" product", "")}:
        </div>
        {error === "not_mapped" ? (
          <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-md">
            <div className="text-sm text-yellow-800 mb-2">
              Set your product preference for [{placeholderName}] by clicking
              the 'Set Preference' button
            </div>
            <button
              onClick={() => (window.location.href = "/dashboard/preferences")}
              className="px-3 py-1 bg-blue-500 text-white rounded hover:bg-blue-600 text-xs"
            >
              Set Preferences
            </button>
          </div>
        ) : error === "text_input" ? (
          <div
            className={`p-3 rounded-lg border ${hasError ? "bg-red-50 border-red-300 shadow-sm" : "bg-blue-50/50 border-blue-200"}`}
          >
            <input
              type="text"
              placeholder={`Enter ${placeholderName?.replace("_", " ")}`}
              value={currentValue || ""}
              onChange={(e) => onProductSelect(optionKey, e.target.value)}
              className="w-full px-4 py-2 bg-white border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-400 focus:border-transparent transition-all outline-none"
            />
          </div>
        ) : (
          <div className="p-3 bg-red-50 border border-red-200 rounded-md">
            <div className="text-sm text-red-800">{error}</div>
            <button
              onClick={fetchProducts}
              className="mt-2 text-xs text-red-600 hover:text-red-800 underline"
            >
              Retry
            </button>
          </div>
        )}
      </div>
    );
  }

  if (products.length === 0) {
    return null;
  }

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="text-sm font-medium text-gray-700 mb-2">
        Select {placeholderName?.replace("_", " ").replace(" product", "")}:
      </div>
      <div
        className={`border rounded-md p-3 space-y-0.5 ${
          hasError ? "border-red-300 bg-red-50" : "border-gray-200"
        }`}
      >
        {products.map((product, index) => {
          const isCurrentlySelected =
            String(currentValue || "").trim() ===
            String(product.product_name || "").trim();

          return (
            <label
              key={`${radioGroupId}_${product.id}_${index}`}
              className={`flex items-start gap-3 cursor-pointer hover:bg-gray-50 p-3 rounded-lg border transition-all ${
                isCurrentlySelected
                  ? "bg-blue-50 border-blue-200 shadow-sm"
                  : "border-transparent"
              }`}
            >
              <input
                type="radio"
                name={radioGroupId}
                value={product.product_name}
                checked={isCurrentlySelected}
                onChange={(e) => {
                  if (e.target.checked) {
                    handleProductChange(product.product_name);
                  }
                }}
                className="w-4 h-4 text-blue-600 mt-1 flex-shrink-0 cursor-pointer"
              />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-gray-900 break-words leading-relaxed">
                  {product.product_name}
                </div>
                {product.description && (
                  <div className="text-xs text-gray-500 mt-1 break-words">
                    {product.description}
                  </div>
                )}
              </div>
              {product.is_default && (
                <span className="text-[10px] uppercase font-bold bg-blue-100 text-blue-700 px-2 py-0.5 rounded flex-shrink-0 self-start mt-0.5">
                  Default
                </span>
              )}
            </label>
          );
        })}
      </div>

      {/* Add Product Button - Show when products are available */}
      <div className="mt-3 pt-2 border-t border-gray-200">
        <button
          onClick={() => (window.location.href = "/dashboard/preferences")}
          className="w-full px-3 py-2 text-sm font-medium text-blue-600 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 hover:text-blue-700 transition-colors"
        >
          + Add More Preferences
        </button>
      </div>
    </div>
  );
};

export default ProductSelectorComponent;
