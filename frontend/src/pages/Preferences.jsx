import React, { useState, useMemo, useEffect } from "react";
import { useOutletContext } from "react-router-dom";

import CustomDropdown from "../components/common/CustomDropdown";

import {
  getAllGenericTerms,
  getAllProducts,
  getWorkplacePreferences,
  updateWorkplacePreferences,
  getWorkplaceTermMappings,
  createWorkplaceTermMapping,
  deleteWorkplaceTermMapping,
} from "../api";
import { toast } from "react-toastify";
import { X } from "lucide-react";

// DebouncedInput Component for reducing search requests
const DebouncedInput = ({
  value: initialValue,
  onChange,
  debounce = 500,
  ...props
}) => {
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    setValue(initialValue);
  }, [initialValue]);

  useEffect(() => {
    const timeout = setTimeout(() => {
      onChange(value);
    }, debounce);

    return () => clearTimeout(timeout);
  }, [value, onChange, debounce]);

  return (
    <input
      {...props}
      value={value}
      onChange={(e) => setValue(e.target.value)}
    />
  );
};

const Preferences = () => {
  const { currentWorkplace: workplace } = useOutletContext();

  // Component State
  const [allGenericTerms, setAllGenericTerms] = useState([]);
  const [productCategories, setProductCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [mappings, setMappings] = useState([]);
  const [workplacePrefs, setWorkplacePrefs] = useState(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);

  const [addTerm, setAddTerm] = useState("");
  const [addCategory, setAddCategory] = useState("");
  const [addCategoryName, setAddCategoryName] = useState("");
  const [addProduct, setAddProduct] = useState("");
  const [addProductName, setAddProductName] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [isTermInputFocused, setIsTermInputFocused] = useState(false);
  const [isCategoryInputFocused, setIsCategoryInputFocused] = useState(false);
  const [isProductInputFocused, setIsProductInputFocused] = useState(false);

  const [expandedTerms, setExpandedTerms] = useState({});

  // Default product selection per term (UI only for now)
  const [defaultProductByTerm, setDefaultProductByTerm] = useState({});
  // Per-term select dropdown state for adding a product
  const [addProductSelectForTerm, setAddProductSelectForTerm] = useState({});
  // Workplace preferences state
  const [preferences, setPreferences] = useState(null);
  // Guard to avoid overwriting defaults loaded from backend with auto-fallbacks
  const [defaultsLoaded, setDefaultsLoaded] = useState(false);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(5);

  const [isAdding, setIsAdding] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // --- DATA FETCHING using useEffect ---
  const fetchData = async () => {
    if (!workplace) return;
    setIsLoading(true);
    setIsError(false);
    try {
      const [termsRes, productsRes, mappingsRes, prefsRes] = await Promise.all([
        getAllGenericTerms(),
        getAllProducts(),
        getWorkplaceTermMappings(workplace.id),
        getWorkplacePreferences(workplace.id),
      ]);
      setAllGenericTerms(termsRes.data);
      setProducts(productsRes.data);
      setMappings(mappingsRes.data);
      setWorkplacePrefs(prefsRes.data);
      setPreferences(prefsRes.data);

      // Extract unique categories from products
      const categories = new Set();
      productsRes.data.forEach((product) => {
        if (product.category && Array.isArray(product.category)) {
          product.category.forEach((cat) => categories.add(cat));
        }
      });
      setProductCategories(Array.from(categories).sort());
    } catch (error) {
      console.error("Failed to fetch preferences data", error);
      setIsError(true);
      toast.error("Could not load preferences data.");
    } finally {
      setIsLoading(false);
    }
  };

  const toggleExpandTerm = (term) => {
    setExpandedTerms((prev) => ({
      ...prev,
      [term]: !prev[term],
    }));
  };

  useEffect(() => {
    // Reset guard so we can load defaults for the newly selected workplace
    setDefaultsLoaded(false);
    fetchData();
  }, [workplace]);

  // Load saved default products from preferences
  // NOTE: Do NOT depend on mappedTerms here to avoid referencing it before initialization
  useEffect(() => {
    const extractDefaults = (prefs) => {
      if (!prefs || typeof prefs !== "object") return null;
      // Try multiple potential keys for compatibility
      return (
        prefs.default_products ||
        prefs.defaultProductByTerm ||
        prefs.default_product_by_term ||
        null
      );
    };

    const defaults = extractDefaults(preferences);

    if (defaults && Object.keys(defaults).length > 0) {
      if (!defaultsLoaded) {
        setDefaultProductByTerm(defaults);
        setDefaultsLoaded(true);
      }
      return;
    }

    // Fallback: if no saved defaults, auto-select first product per term from mappings
    if (defaultsLoaded) return; // do not override after we've loaded real defaults
    if (!preferences) return; // wait for preferences to be loaded from backend
    if (!mappings || !Array.isArray(mappings) || mappings.length === 0) return;

    const autoDefaults = {};
    mappings.forEach((termGroup) => {
      const termName = termGroup.term?.name;
      if (!termName || !termGroup.products || termGroup.products.length === 0)
        return;

      // Find default product or use first one
      const defaultProduct =
        termGroup.products.find((p) => p.is_default) || termGroup.products[0];
      autoDefaults[termName] = defaultProduct.product_id;
    });
    setDefaultProductByTerm(autoDefaults);
  }, [preferences, mappings, defaultsLoaded]);

  // --- DERIVED STATE ---
  const mappedTerms = useMemo(() => {
    const termMap = {};
    if (!mappings || !Array.isArray(mappings)) return termMap;

    // Handle new grouped API response structure
    mappings.forEach((termGroup) => {
      const termName = termGroup.term?.name;
      if (!termName || !termGroup.products) return;

      termMap[termName] = termGroup.products.map((product) => ({
        id: product.product_id,
        name: product.product_name,
        mappingId: product.id,
        isDefault: product.is_default,
        placeholderName: product.placeholder_name,
      }));
    });
    return termMap;
  }, [mappings]);

  const unmappedTerms = useMemo(() => {
    if (!allGenericTerms || !mappedTerms) return [];
    const mappedTermNames = new Set(Object.keys(mappedTerms));
    return allGenericTerms.filter((term) => !mappedTermNames.has(term.name));
  }, [allGenericTerms, mappedTerms]);

  const filteredMappedTerms = useMemo(() => {
    if (!searchTerm) return mappedTerms;
    return Object.entries(mappedTerms)
      .filter(([termName]) =>
        termName.toLowerCase().includes(searchTerm.toLowerCase()),
      )
      .reduce((acc, [term, prods]) => {
        acc[term] = prods;
        return acc;
      }, {});
  }, [searchTerm, mappedTerms]);

  // Paginated terms
  const paginatedTerms = useMemo(() => {
    const entries = Object.entries(filteredMappedTerms);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    return entries.slice(startIndex, endIndex).reduce((acc, [term, prods]) => {
      acc[term] = prods;
      return acc;
    }, {});
  }, [filteredMappedTerms, currentPage, itemsPerPage]);

  const totalPages = Math.ceil(
    Object.keys(filteredMappedTerms).length / itemsPerPage,
  );

  // --- EVENT HANDLERS & MUTATIONS ---
  const handleAddPreference = async () => {
    if (!addTerm || !addProduct) {
      toast.error("Please select both a term and a product.");
      return;
    }

    if (!workplace) {
      toast.error(
        "No active workplace selected. Please select a workplace first.",
      );
      return;
    }

    setIsAdding(true);
    const newMapping = { term_name: addTerm, product: addProduct };

    try {
      const response = await createWorkplaceTermMapping(
        workplace.id,
        newMapping,
      );

      // Find the product details
      const product = products.find((p) => p.id === parseInt(addProduct));
      if (product) {
        // Update mappings state with grouped structure
        setMappings((prevMappings) => {
          const existingTermIndex = prevMappings.findIndex(
            (group) => group.term.name === addTerm,
          );

          if (existingTermIndex >= 0) {
            // Term exists, add product to existing group
            const updatedMappings = [...prevMappings];
            updatedMappings[existingTermIndex] = {
              ...updatedMappings[existingTermIndex],
              products: [
                ...updatedMappings[existingTermIndex].products,
                {
                  id: response.data?.id || Date.now(),
                  product_id: product.id,
                  product_name: product.name,
                  is_default:
                    updatedMappings[existingTermIndex].products.length === 0,
                  placeholder_name: response.data?.placeholder_name || null,
                },
              ],
            };
            return updatedMappings;
          } else {
            // New term, create new group
            return [
              ...prevMappings,
              {
                term: {
                  id: response.data?.term?.id || Date.now(),
                  name: addTerm,
                },
                products: [
                  {
                    id: response.data?.id || Date.now(),
                    product_id: product.id,
                    product_name: product.name,
                    is_default: true,
                    placeholder_name: response.data?.placeholder_name || null,
                  },
                ],
              },
            ];
          }
        });

        // Set the new product as default for this new term and save to backend
        const updatedDefaults = {
          ...defaultProductByTerm,
          [addTerm]: product.id,
        };
        setDefaultProductByTerm(updatedDefaults);

        // Save default to preferences
        const updatedPrefs = {
          ...preferences,
          default_products: updatedDefaults,
          defaultProductByTerm: {
            ...(preferences?.defaultProductByTerm || {}),
            [addTerm]: product.id,
          },
        };
        setPreferences(updatedPrefs);
        // Note: We don't await this to avoid slowing down the UI
        updateWorkplacePreferences(workplace.id, updatedPrefs).catch(
          console.error,
        );
      }

      toast.success(`Mapping for '${addTerm}' added successfully!`);

      // Reset inputs
      setAddTerm("");
      setAddCategory("");
      setAddCategoryName("");
      setAddProduct("");
      setAddProductName("");

      // Reset to first page after adding new preference
      setCurrentPage(1);
    } catch (error) {
      console.error("Failed to add mapping:", error.response?.data);
      const errorMessage =
        error.response?.data?.detail || "An unexpected error occurred.";
      toast.error(errorMessage);
    } finally {
      setIsAdding(false);
    }
  };

  const handleAddProductToExistingTerm = async (term, productId) => {
    if (!productId) {
      toast.warn("Please select a product to add.");
      return;
    }
    try {
      const response = await createWorkplaceTermMapping(workplace.id, {
        term_name: term,
        product: productId,
      });

      // Find the product details
      const product = products.find((p) => p.id === parseInt(productId));
      if (product) {
        // Update mappings state with grouped structure
        setMappings((prevMappings) => {
          const existingTermIndex = prevMappings.findIndex(
            (group) => group.term.name === term,
          );

          if (existingTermIndex >= 0) {
            // Term exists, add product to existing group
            const updatedMappings = [...prevMappings];
            updatedMappings[existingTermIndex] = {
              ...updatedMappings[existingTermIndex],
              products: [
                ...updatedMappings[existingTermIndex].products,
                {
                  id: response.data?.id || Date.now(),
                  product_id: product.id,
                  product_name: product.name,
                  is_default: false,
                  placeholder_name: response.data?.placeholder_name || null,
                },
              ],
            };
            return updatedMappings;
          }
          return prevMappings;
        });

        // Set the new product as default if it's the first one for this term
        const currentTermProducts = mappedTerms[term] || [];
        if (currentTermProducts.length === 0) {
          const updatedDefaults = {
            ...defaultProductByTerm,
            [term]: product.id,
          };
          setDefaultProductByTerm(updatedDefaults);

          // Save default to preferences
          const updatedPrefs = {
            ...preferences,
            default_products: updatedDefaults,
            defaultProductByTerm: {
              ...(preferences?.defaultProductByTerm || {}),
              [term]: product.id,
            },
          };
          setPreferences(updatedPrefs);
          // Note: We don't await this to avoid slowing down the UI
          updateWorkplacePreferences(workplace.id, updatedPrefs).catch(
            console.error,
          );
        }
      }

      toast.success(`Product added to '${term}'.`);
      // Reset dropdown without page reload
      setAddProductSelectForTerm((prev) => ({ ...prev, [term]: "" }));
    } catch (error) {
      toast.error(
        `Error: ${error.response?.data?.detail || "Could not add product."}`,
      );
    }
  };

  // Handle default product selection change
  const handleDefaultProductChange = async (term, productId) => {
    try {
      // Update local state immediately for responsive UI
      setDefaultProductByTerm((prev) => ({ ...prev, [term]: productId }));

      // Get current preferences
      const currentPrefs = preferences || {};

      // Update the default products in preferences
      const updatedPrefs = {
        ...currentPrefs,
        default_products: {
          ...currentPrefs.default_products,
          [term]: productId,
        },
        // Also write camelCase for compatibility if backend expects it
        defaultProductByTerm: {
          ...(currentPrefs.defaultProductByTerm || {}),
          [term]: productId,
        },
      };

      // Save to backend
      await updateWorkplacePreferences(workplace.id, updatedPrefs);

      // Update local preferences state
      setPreferences(updatedPrefs);

      toast.success(`Default product updated for '${term}'.`);
    } catch (error) {
      // Revert local state on error
      setDefaultProductByTerm((prev) => {
        const newState = { ...prev };
        delete newState[term];
        return newState;
      });

      toast.error(
        `Error updating default: ${error.response?.data?.detail || "Could not update default product."}`,
      );
    }
  };

  const handleDeleteMapping = async (mappingId) => {
    try {
      // Find mapping details before delete from grouped structure
      let mappingToDelete = null;
      let termName = null;

      for (const termGroup of mappings) {
        const product = termGroup.products.find((p) => p.id === mappingId);
        if (product) {
          mappingToDelete = product;
          termName = termGroup.term.name;
          break;
        }
      }

      await deleteWorkplaceTermMapping(workplace.id, mappingId);

      // Update mappings state with grouped structure
      setMappings((prevMappings) => {
        return prevMappings
          .map((termGroup) => ({
            ...termGroup,
            products: termGroup.products.filter((p) => p.id !== mappingId),
          }))
          .filter((termGroup) => termGroup.products.length > 0); // Remove empty groups
      });

      // If the deleted mapping was the default for its term, set a new default (if any)
      if (mappingToDelete && termName) {
        const productId = mappingToDelete.product_id;
        if (defaultProductByTerm[termName] === productId) {
          // Find remaining products for this term
          const termGroup = mappings.find(
            (group) => group.term.name === termName,
          );
          const remaining =
            termGroup?.products
              .filter((p) => p.id !== mappingId)
              .map((p) => p.product_id) || [];

          const updatedDefaults = { ...defaultProductByTerm };
          if (remaining.length > 0) {
            // Pick the first remaining as new default
            updatedDefaults[termName] = remaining[0];
          } else {
            // No products left for this term; remove default key
            delete updatedDefaults[termName];
          }

          setDefaultProductByTerm(updatedDefaults);
          const updatedPrefs = {
            ...preferences,
            default_products: updatedDefaults,
          };
          setPreferences(updatedPrefs);
          // Persist to backend (non-blocking)
          updateWorkplacePreferences(workplace.id, updatedPrefs).catch(
            console.error,
          );
        }
      }

      toast.info("Preference removed.");
    } catch (error) {
      console.error("Delete mapping error:", error);
      toast.error(
        `Could not remove preference: ${error.response?.data?.detail || error.message || "Unknown error"}`,
      );
    }
  };

  const handleSavePreferences = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    const formData = new FormData(e.target);
    const prefs = {
      tooth_numbering_system: formData.get("tooth_numbering_system"),
      email_post_op_instructions:
        formData.get("email_post_op_instructions") === "on",
      email_dental_note: formData.get("email_dental_note") === "on",
    };
    try {
      await updateWorkplacePreferences(workplace.id, prefs);
      toast.success("Preferences saved!");
    } catch {
      toast.error("Could not save preferences.");
    } finally {
      setIsSaving(false);
    }
  };

  // --- RENDER LOGIC ---
  if (!workplace) {
    return (
      <div className="p-8 text-center text-gray-500">
        <p>Please select a workplace to view its preferences.</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="p-8 text-center text-gray-500">
        <p>Loading preferences...</p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-8 text-center text-red-500">
        <p>Could not load workplace preferences. Please try again later.</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 p-4 md:p-8 max-w-6xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold text-gray-800">
          Terms and Product Preferences
        </h1>
        <p className="text-gray-500 mt-1">
          For{" "}
          <span className="font-semibold text-gray-700">{workplace.name}</span>.
          Map generic terms from your note templates to the specific products
          and terms you use. This will automatically substitute them in your
          final notes.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-green-50 border border-green-200 p-6 rounded-lg text-center">
          <div className="text-4xl font-bold text-green-800">
            {Object.keys(mappedTerms).length}
          </div>
          <div className="text-green-700 font-medium">Mapped Generic Terms</div>
        </div>
        <div className="bg-orange-50 border border-orange-200 p-6 rounded-lg text-center">
          <div className="text-4xl font-bold text-orange-800">
            {unmappedTerms.length}
          </div>
          <div className="text-orange-700 font-medium">
            Un-Mapped Generic Terms
          </div>
        </div>
      </div>

      {/* Add Material Preference Section */}
      <div className="bg-white p-6 rounded-lg shadow-md border">
        <h2 className="text-xl font-bold text-gray-800">
          Add Material Preference
        </h2>
        <p className="text-gray-500 mt-1">
          Customise your dental notes by specifying the products used at this
          practice.
        </p>
        <div className="grid lg:grid-cols-3 gap-2 mt-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Select Generic Terms in Note Templates
            </label>
            <div className="relative">
              <input
                type="text"
                value={addTerm}
                onChange={(e) => setAddTerm(e.target.value)}
                onFocus={() => setIsTermInputFocused(true)}
                onBlur={() =>
                  setTimeout(() => setIsTermInputFocused(false), 150)
                } // Delay to allow click
                placeholder="e.g., Bonding Agent"
                className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-teal-500 focus:border-teal-500"
                autoComplete="off"
              />
              {isTermInputFocused && unmappedTerms.length > 0 && (
                <ul className="absolute z-20 w-full bg-white rounded-md mt-1 max-h-60 overflow-y-auto shadow-lg border border-gray-300 top-full">
                  {unmappedTerms
                    .filter((term) =>
                      term.name.toLowerCase().includes(addTerm.toLowerCase()),
                    )
                    .map((term) => (
                      <div
                        key={term.name} // Use term.name as the key
                        onMouseDown={() => {
                          setAddTerm(term.name);
                          setIsTermInputFocused(false);
                        }}
                        className="p-2 hover:bg-teal-100 cursor-pointer"
                      >
                        {term.name
                          .replace(/_/g, " ")
                          .replace(/\b\w/g, (l) => l.toUpperCase())}
                      </div>
                    ))}
                </ul>
              )}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Select Product Category
            </label>
            <div className="relative">
              <input
                type="text"
                value={addCategoryName}
                onChange={(e) => setAddCategoryName(e.target.value)}
                onFocus={() => setIsCategoryInputFocused(true)}
                onBlur={() =>
                  setTimeout(() => setIsCategoryInputFocused(false), 150)
                }
                placeholder="e.g., Composite Resin"
                className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-teal-500 focus:border-teal-500"
                autoComplete="off"
              />
              {isCategoryInputFocused && productCategories.length > 0 && (
                <ul className="absolute z-20 w-full bg-white rounded-md mt-1 max-h-60 overflow-y-auto shadow-lg border border-gray-300 top-full">
                  {productCategories
                    .filter((category) =>
                      category
                        .toLowerCase()
                        .includes(addCategoryName.toLowerCase()),
                    )
                    .map((category) => (
                      <div
                        key={category}
                        onMouseDown={() => {
                          setAddCategoryName(category);
                          setAddCategory(category);
                          setIsCategoryInputFocused(false);
                          // Clear product selection when category changes
                          setAddProduct("");
                          setAddProductName("");
                        }}
                        className="p-2 hover:bg-teal-100 cursor-pointer"
                      >
                        {category}
                      </div>
                    ))}
                </ul>
              )}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Select Proprietary Products
            </label>
            <div className="relative">
              <input
                type="text"
                value={addProductName}
                onChange={(e) => setAddProductName(e.target.value)}
                onFocus={() => setIsProductInputFocused(true)}
                onBlur={() =>
                  setTimeout(() => setIsProductInputFocused(false), 150)
                } // Delay to allow click
                placeholder="e.g., 3M Filtek Supreme"
                className="mt-1 block w-full px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-teal-500 focus:border-teal-500"
                autoComplete="off"
                required
              />
              {isProductInputFocused && products.length > 0 && (
                <ul className="absolute z-20 w-full bg-white rounded-md mt-1 max-h-60 overflow-y-auto shadow-lg border border-gray-300 top-full">
                  {products
                    .filter((product) => {
                      // Filter by selected category if one is selected
                      if (
                        addCategory &&
                        product.category &&
                        Array.isArray(product.category)
                      ) {
                        if (!product.category.includes(addCategory)) {
                          return false;
                        }
                      }
                      // Filter by product name search
                      return product.name
                        .toLowerCase()
                        .includes(addProductName.toLowerCase());
                    })
                    .map((product) => (
                      <div
                        key={product.id}
                        onMouseDown={() => {
                          setAddProductName(product.name);
                          setAddProduct(product.id);
                          setIsProductInputFocused(false);
                        }}
                        className="p-2 hover:bg-teal-100 cursor-pointer"
                      >
                        {product.name}
                      </div>
                    ))}
                  {products.filter((product) => {
                    // Filter by selected category if one is selected
                    if (
                      addCategory &&
                      product.category &&
                      Array.isArray(product.category)
                    ) {
                      if (!product.category.includes(addCategory)) {
                        return false;
                      }
                    }
                    // Filter by product name search
                    return product.name
                      .toLowerCase()
                      .includes(addProductName.toLowerCase());
                  }).length === 0 && (
                    <div className="p-3 text-gray-500 text-sm text-center">
                      {addCategory
                        ? `No ${addCategory} products found matching "${addProductName}"`
                        : `No products found matching "${addProductName}"`}
                    </div>
                  )}
                </ul>
              )}
            </div>
          </div>
        </div>
        <div className="mt-4 text-left">
          <button
            type="button"
            onClick={handleAddPreference}
            disabled={isAdding}
            className="bg-gray-800 text-white font-bold py-2 px-4 rounded-lg hover:bg-gray-900 transition duration-300 disabled:bg-gray-400"
          >
            {isAdding ? "Adding..." : "Add Preference"}
          </button>
        </div>
      </div>

      {/* Your Mapped Preferences Section */}
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-800">
            Your Mapped Preferences
          </h2>
          <div className="mt-4 bg-white p-6 rounded-lg shadow-md border">
            <label
              htmlFor="search-prefs"
              className="block text-sm font-medium text-gray-700"
            >
              Search Your Material Preferences
            </label>
            <DebouncedInput
              id="search-prefs"
              value={searchTerm}
              onChange={(value) => setSearchTerm(value)}
              placeholder="Search by Generic Term, e.g., Composite Resin"
              className="mt-1 block w-full md:w-1/2 px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-teal-500 focus:border-teal-500"
            />
          </div>
        </div>

        <div className="space-y-4">
          {Object.entries(paginatedTerms).map(([term, prods]) => (
            <div
              key={term}
              className="bg-white p-6 rounded-lg shadow-md border grid grid-cols-1 lg:grid-cols-5 gap-6 items-start"
            >
              <div className="lg:col-span-1">
                <p className="text-sm font-medium text-gray-500">
                  Generic Term
                </p>
                <p className="text-xl font-semibold text-gray-800 mt-1 break-words">
                  {term
                    .replace(/_/g, " ")
                    .replace(/\b\w/g, (l) => l.toUpperCase())}
                </p>
              </div>
              <div className="hidden lg:flex lg:col-span-1 justify-center items-center text-gray-400 text-2xl">
                →
              </div>
              <div className="lg:col-span-3">
                <label className="block text-sm font-medium text-gray-500">
                  Your Specific Product(s)
                </label>
                <div className="tag-container mt-2 space-y-2">
                  {prods.length === 0 && (
                    <span className="text-gray-400 text-sm p-1">
                      No products selected
                    </span>
                  )}
                  {prods
                    .slice(0, expandedTerms[term] ? prods.length : 3)
                    .map((p) => (
                      <label
                        key={p.id}
                        className="flex items-center gap-2 cursor-pointer p-2 rounded-md hover:bg-gray-100"
                      >
                        <input
                          type="radio"
                          name={`default-${term}`}
                          value={p.id}
                          className="default-product-radio"
                          checked={(() => {
                            const isChecked =
                              defaultProductByTerm[term] === p.id;
                            return isChecked;
                          })()}
                          onChange={() =>
                            handleDefaultProductChange(term, p.id)
                          }
                        />
                        <div className="selected-product-tag flex items-center justify-between bg-teal-100 text-teal-800 text-sm font-medium px-4 py-2 rounded-lg w-full">
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold text-teal-900 mb-1">
                              {p.name}
                            </div>
                            {p.description && (
                              <div className="text-teal-700 text-xs leading-relaxed">
                                {p.description}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            className="remove-tag-btn ml-3 text-teal-600 hover:text-teal-800 flex-shrink-0 w-6 h-6 flex items-center justify-center rounded-full hover:bg-teal-200 transition-colors"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteMapping(p.mappingId);
                            }}
                          >
                            ×
                          </button>
                        </div>
                      </label>
                    ))}
                  {prods.length > 3 && (
                    <button
                      type="button"
                      onClick={() => toggleExpandTerm(term)}
                      className="text-sm text-blue-600 hover:text-blue-800 font-medium py-1 px-2 rounded transition-colors"
                    >
                      {expandedTerms[term]
                        ? "Show less"
                        : `+${prods.length - 3} more`}
                    </button>
                  )}
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <CustomDropdown
                    className="add-product-select w-full"
                    value={addProductSelectForTerm[term] || ""}
                    onChange={(newValue) =>
                      setAddProductSelectForTerm((prev) => ({
                        ...prev,
                        [term]: newValue,
                      }))
                    }
                    placeholder="Add a product..."
                    showSearch
                    options={products
                      .filter((prod) => !prods.find((mp) => mp.id === prod.id))
                      .filter((prod) => {
                        // If there are existing products for this term, only show products from the same category
                        if (prods.length > 0) {
                          const firstMappedProduct = products.find(
                            (p) => p.id === prods[0].id,
                          );
                          if (
                            firstMappedProduct &&
                            firstMappedProduct.category &&
                            Array.isArray(firstMappedProduct.category)
                          ) {
                            // Check if the current product has any common categories with the first mapped product
                            if (prod.category && Array.isArray(prod.category)) {
                              return prod.category.some((cat) =>
                                firstMappedProduct.category.includes(cat),
                              );
                            }
                            return false;
                          }
                        }
                        // If no existing products, show all available products
                        return true;
                      })
                      .map((prod) => ({
                        value: prod.id,
                        label: prod.name,
                      }))}
                  />
                  <button
                    type="button"
                    className="add-product-btn bg-gray-200 hover:bg-gray-300 text-gray-800 font-semibold py-2 px-4 rounded-lg"
                    onClick={() => {
                      const pid = addProductSelectForTerm[term];
                      if (pid) {
                        handleAddProductToExistingTerm(term, pid);
                        setAddProductSelectForTerm((prev) => ({
                          ...prev,
                          [term]: "",
                        }));
                      } else {
                        toast.warn("Please select a product to add.");
                      }
                    }}
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>
          ))}
          {Object.keys(filteredMappedTerms).length === 0 && (
            <div className="bg-white p-6 rounded-lg shadow-md border text-center text-gray-500">
              <p>No preferences found for your search.</p>
            </div>
          )}
        </div>

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="flex justify-center items-center space-x-4 mt-6">
            <button
              onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              className="px-4 py-2 text-sm font-medium text-gray-500 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Previous
            </button>

            <div className="flex space-x-2">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                (page) => (
                  <button
                    key={page}
                    onClick={() => setCurrentPage(page)}
                    className={`px-3 py-2 text-sm font-medium rounded-md ${
                      currentPage === page
                        ? "bg-teal-600 text-white"
                        : "text-gray-500 bg-white border border-gray-300 hover:bg-gray-50"
                    }`}
                  >
                    {page}
                  </button>
                ),
              )}
            </div>

            <button
              onClick={() =>
                setCurrentPage((prev) => Math.min(prev + 1, totalPages))
              }
              disabled={currentPage === totalPages}
              className="px-4 py-2 text-sm font-medium text-gray-500 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* General Preferences Form */}
      <form onSubmit={handleSavePreferences} className="space-y-8">
        <div className="bg-white p-6 rounded-lg shadow-md border">
          <h2 className="text-xl font-bold text-gray-800">
            Tooth Numbering Preference
          </h2>
          <p className="text-gray-500 mt-1">
            Select the default tooth numbering system for your generated notes.
          </p>
          <div className="mt-4">
            <select
              name="tooth_numbering_system"
              defaultValue={workplacePrefs?.tooth_numbering_system || "FDI"}
              className="mt-1 block w-full md:w-1/2 px-3 py-2 bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-teal-500 focus:border-teal-500"
            >
              <option value="FDI">FDI World Dental Federation Notation</option>
              <option value="UNS">Universal Numbering System (1-32)</option>
              <option value="PALMER">Palmer Notation System</option>
            </select>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow-md border">
          <h2 className="text-xl font-bold text-gray-800">
            Notification Preferences
          </h2>
          <p className="text-gray-500 mt-1">
            Set the default email notification settings for when you finalise a
            note.
          </p>
          <div className="mt-4 space-y-3">
            <div className="flex items-center">
              <input
                id="email-post-op"
                name="email_post_op_instructions"
                type="checkbox"
                defaultChecked={workplacePrefs?.email_post_op_instructions}
                className="h-4 w-4 text-teal-600 border-gray-300 rounded focus:ring-teal-500"
              />
              <label
                htmlFor="email-post-op"
                className="ml-3 block text-sm text-gray-900"
              >
                Email post-operative instructions to patient.
              </label>
            </div>
            <div className="flex items-center">
              <input
                id="email-dental-note"
                name="email_dental_note"
                type="checkbox"
                defaultChecked={workplacePrefs?.email_dental_note}
                className="h-4 w-4 text-teal-600 border-gray-300 rounded focus:ring-teal-500"
              />
              <label
                htmlFor="email-dental-note"
                className="ml-3 block text-sm text-gray-900"
              >
                Email dental note to patient.
              </label>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-4">
          <button
            type="submit"
            disabled={isSaving}
            className="bg-teal-600 text-white font-bold py-2 px-6 rounded-lg hover:bg-teal-700 transition duration-300 disabled:bg-teal-400 shadow-sm"
          >
            {isSaving ? "Saving..." : "Save Preferences"}
          </button>
        </div>
      </form>
    </div>
  );
};

export default Preferences;
