import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  getCategories,
  createProduct,
  bulkUploadProducts,
  updateProduct,
  searchProducts,
  deleteProduct,
} from "../../api";
import { useDropzone } from "react-dropzone";
import {
  X,
  Upload,
  Eye,
  Edit,
  Trash2,
  Search,
  Plus,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
} from "lucide-react";
import DisplayProductModal from "./DisplayProductModal";

// ProductList Component Definition
const ProductList = ({ onAdd, onEdit, onView, refreshKey, onDelete }) => {
  const [products, setProducts] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const fetchProducts = useCallback(async (query = "", page = 1) => {
    try {
      // Only show loading on the initial fetch, not on subsequent searches
      if (products.length === 0) {
        setLoading(false);
      }
      const res = await searchProducts(query, page);
      if (res.data) {
        setProducts(res.data.results || []);
        setTotalPages(Math.ceil(res.data.count / 10)); // Assuming page size is 10
      } else {
        setProducts([]);
        setTotalPages(1);
      }
      setCurrentPage(page);
      setError(null);
    } catch (err) {
      setError("Failed to fetch products.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  const isInitialMount = useRef(true);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 300); // 300ms delay

    return () => {
      clearTimeout(handler);
    };
  }, [searchTerm]);

  useEffect(() => {
    // Handles search term changes, always resets to page 1
    fetchProducts(debouncedSearchTerm, 1);
  }, [debouncedSearchTerm, fetchProducts]);

  useEffect(() => {
    // Handles refreshes, stays on the current page
    if (isInitialMount.current) {
      isInitialMount.current = false;
    } else {
      fetchProducts(searchTerm, currentPage);
    }
  }, [refreshKey, fetchProducts]);

  const handleSearch = (e) => {
    e.preventDefault();
    setDebouncedSearchTerm(searchTerm);
  };

  return (
    <div className="bg-white p-3 sm:p-8 rounded-lg shadow-md">
      <div className="flex flex-wrap gap-y-2 justify-between items-center mb-6">
        <form onSubmit={handleSearch} className="relative w-1/3">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search products..."
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
        </form>
        <button
          onClick={onAdd}
          className="inline-flex items-center gap-2 rounded-md bg-teal-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-700"
        >
          <span className="hidden sm:inline">Add Product</span>
          <span className="sm:hidden">
            <Plus className="h-4 w-4" />
          </span>
        </button>
      </div>

      {loading && <p>Loading products...</p>}
      {error && <p className="text-red-500">{error}</p>}

      {!loading && !error && (
        <>
          <div className="space-y-4">
            {products.length > 0 ? (
              products.map((product) => (
                <div
                  key={product.id}
                  className="p-4 border rounded-lg flex flex-wrap gap-y-2 justify-between items-center hover:bg-slate-50"
                >
                  <h3 className="font-bold text-slate-800">{product.name}</h3>
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => onView(product)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Eye size={18} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(product)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Edit size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(product)}
                      className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-center text-slate-500 py-8">
                No products found.
              </p>
            )}
          </div>
          {totalPages > 1 && (
            <div className="m-4 flex flex-wrap gap-y-2 justify-center items-center gap-x-4">
              <button
                onClick={() => fetchProducts(searchTerm, currentPage - 1)}
                disabled={currentPage === 1}
                className="inline-flex items-center gap-2 rounded-md px-3 py-1 text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-slate-300 disabled:opacity-50"
              >
                <ChevronLeft size={16} />
                Previous
              </button>
              <span className="text-sm text-slate-600">
                Page {currentPage} of {totalPages}
              </span>
              <button
                onClick={() => fetchProducts(searchTerm, currentPage + 1)}
                disabled={currentPage === totalPages}
                className="inline-flex items-center gap-2 rounded-md px-3 py-1 text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-slate-300 disabled:opacity-50"
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

const AddProductModal = ({
  isOpen,
  onClose,
  onProductAdded,
  productToEdit,
}) => {
  const [productName, setProductName] = useState("");
  const [categories, setCategories] = useState([]);
  const [manufacturer, setManufacturer] = useState("");
  const [categoryInput, setCategoryInput] = useState("");
  const [allCategories, setAllCategories] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [bulkFile, setBulkFile] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [alert, setAlert] = useState({ show: false, message: "", type: "" });

  useEffect(() => {
    if (productToEdit) {
      setProductName(productToEdit.name || "");
      setCategories(productToEdit.category || []);
      setManufacturer(productToEdit.manufacturer || "");
    } else {
      resetForm();
    }
  }, [productToEdit, isOpen]);

  useEffect(() => {
    if (isOpen) {
      getCategories()
        .then((res) => setAllCategories(res.data.map((c) => c.name)))
        .catch((error) => console.error("Error fetching categories:", error));
    }
  }, [isOpen]);

  const onDrop = useCallback((acceptedFiles) => {
    setBulkFile(acceptedFiles[0]);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "text/csv": [".csv"] },
    multiple: false,
  });

  const resetForm = () => {
    setProductName("");
    setCategories([]);
    setManufacturer("");
    setCategoryInput("");
    setBulkFile(null);
    setAlert({ show: false, message: "", type: "" });
    setIsProcessing(false);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();

    if (categories.length === 0) {
      setAlert({
        show: true,
        message: "Please add at least one category.",
        type: "error",
      });
      return;
    }
    setIsProcessing(true);
    try {
      const productData = {
        name: productName,
        category: categories,
        manufacturer,
      };
      if (productToEdit) {
        await updateProduct(productToEdit.id, productData);
        setAlert({
          show: true,
          message: "Product updated successfully!",
          type: "success",
        });
      } else {
        await createProduct(productData);
        setAlert({
          show: true,
          message: "Product added successfully!",
          type: "success",
        });
      }
      setTimeout(() => {
        onProductAdded();
        handleClose();
      }, 1500);
    } catch (error) {
      const errors = error.response?.data;
      let errorMsg = "An error occurred.";
      if (
        errors &&
        errors.non_field_errors &&
        errors.non_field_errors.length > 0
      ) {
        errorMsg = errors.non_field_errors[0];
      } else if (errors && errors.detail) {
        errorMsg = errors.detail;
      }
      setAlert({ show: true, message: errorMsg, type: "error" });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleBulkUpload = async () => {
    if (!bulkFile) return;
    const formData = new FormData();
    formData.append("file", bulkFile);
    setIsProcessing(true);
    try {
      const response = await bulkUploadProducts(formData);
      setAlert({ show: true, message: response.data.message, type: "success" });
      setTimeout(() => {
        onProductAdded();
        handleClose();
      }, 1500);
    } catch (error) {
      const errors = error.response?.data;
      let errorMessage = "Import failed.";

      if (errors && errors.errors && errors.errors.length > 0) {
        // Handle array of errors - join them with line breaks for better display
        errorMessage = errors.errors.join("\n");
      } else if (errors && errors.error) {
        errorMessage = errors.error;
      } else if (errors && errors.message) {
        errorMessage = errors.message;
      }

      setAlert({ show: true, message: errorMessage, type: "error" });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCategoryInputChange = (e) => {
    const value = e.target.value;
    setCategoryInput(value);
    if (value) {
      const filtered = allCategories.filter(
        (c) =>
          c.toLowerCase().includes(value.toLowerCase()) &&
          !categories.includes(c),
      );
      setSuggestions(filtered);
    } else {
      setSuggestions([]);
    }
  };

  const addCategory = (categoryToAdd) => {
    if (categoryToAdd && !categories.includes(categoryToAdd)) {
      setCategories([...categories, categoryToAdd]);
    }
    setCategoryInput("");
    setSuggestions([]);
  };

  const removeCategory = (categoryToRemove) => {
    setCategories(categories.filter((c) => c !== categoryToRemove));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center">
      <div className="bg-white rounded-lg shadow-xl p-8 w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-slate-800">
            {productToEdit ? "Edit Product" : "Add New Products"}
          </h2>
          <button
            onClick={handleClose}
            className="text-slate-500 hover:text-slate-800"
          >
            <X size={24} />
          </button>
        </div>

        {alert.show && (
          <div
            className={`p-4 mb-4 text-sm rounded-lg ${
              alert.type === "error"
                ? "bg-red-100 text-red-700"
                : "bg-green-100 text-green-700"
            }`}
          >
            {alert.message}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
          <div>
            <h3 className="text-xl font-semibold text-slate-800 mb-6">
              {productToEdit ? "Product Details" : "Add a Single Product"}
            </h3>
            <form
              id="product-form"
              onSubmit={handleFormSubmit}
              className="space-y-6"
            >
              <div>
                <label
                  htmlFor="productName"
                  className="block text-sm font-medium text-slate-700"
                >
                  Product Name
                </label>
                <input
                  type="text"
                  id="productName"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  required
                  className="mt-1 block w-full rounded-md border border-gray-300 p-2"
                />
              </div>
              <div>
                <label
                  htmlFor="category"
                  className="block text-sm font-medium text-slate-700"
                >
                  Categories
                </label>
                <div className="relative mt-1">
                  <div className="flex flex-wrap gap-2 p-2 border border-gray-300 rounded-md min-h-[42px]">
                    {categories.map((cat) => (
                      <span
                        key={cat}
                        className="flex items-center gap-1 bg-teal-100 text-teal-800 text-sm font-medium px-2 py-1 rounded-full"
                      >
                        {cat}
                        <button
                          type="button"
                          onClick={() => removeCategory(cat)}
                          className="text-teal-600"
                        >
                          <X size={14} />
                        </button>
                      </span>
                    ))}
                    <input
                      type="text"
                      value={categoryInput}
                      onChange={handleCategoryInputChange}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && categoryInput.trim()) {
                          e.preventDefault();
                          addCategory(categoryInput.trim());
                        }
                      }}
                      placeholder={
                        categories.length === 0
                          ? "Enter category and press Enter..."
                          : ""
                      }
                      className="flex-grow bg-transparent focus:outline-none"
                    />
                  </div>
                  {suggestions.length > 0 && (
                    <ul className="absolute z-10 w-full bg-white border rounded-md shadow-lg mt-1">
                      {suggestions.map((suggestion) => (
                        <li
                          key={suggestion}
                          onClick={() => addCategory(suggestion)}
                          className="px-4 py-2 cursor-pointer hover:bg-slate-100"
                        >
                          {suggestion}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              <div>
                <label
                  htmlFor="manufacturer"
                  className="block text-sm font-medium text-slate-700"
                >
                  Manufacturer
                </label>
                <input
                  type="text"
                  id="manufacturer"
                  value={manufacturer}
                  onChange={(e) => setManufacturer(e.target.value)}
                  required
                  className="mt-1 block w-full rounded-md border border-gray-300 p-2"
                />
              </div>
            </form>
          </div>

          {!productToEdit && (
            <div>
              <h3 className="text-xl font-semibold text-slate-800 mb-8">
                Or Upload a List
              </h3>
              <p className="text-sm text-slate-600 mb-4">
                Upload a `.csv` file. Each line should be:
                `ProductName,Category,Manufacturer`
              </p>
              <div
                {...getRootProps()}
                className={`p-7 border-2 border-dashed rounded-md text-center cursor-pointer ${isDragActive ? "border-teal-600" : "border-slate-300"}`}
              >
                <input {...getInputProps()} />
                <Upload className="mx-auto h-10 w-10 text-slate-400" />
                <p className="mt-2 text-sm text-slate-600">
                  {bulkFile ? bulkFile.name : "Upload or drag & drop"}
                </p>
              </div>
              <button
                onClick={handleBulkUpload}
                disabled={!bulkFile || isProcessing}
                className="mt-4 w-full py-2 px-4 text-white bg-teal-600 rounded-md disabled:bg-slate-400"
              >
                {isProcessing ? "Processing..." : "Upload and Create"}
              </button>
            </div>
          )}
        </div>

        <div className="mt-8 pt-6 border-t flex justify-end gap-3">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-md bg-white px-4 py-2 text-sm font-semibold text-slate-900 shadow-sm ring-1 ring-slate-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="product-form"
            disabled={isProcessing}
            className="rounded-md bg-teal-600 px-6 py-2 text-sm font-semibold text-white shadow-sm disabled:opacity-50"
          >
            {isProcessing
              ? "Saving..."
              : productToEdit
                ? "Save Changes"
                : "Add Product"}
          </button>
        </div>
      </div>
    </div>
  );
};

// Main AddProducts Component
const AddProducts = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDisplayModalOpen, setIsDisplayModalOpen] = useState(false);
  const [productToEdit, setProductToEdit] = useState(null);
  const [productToDisplay, setProductToDisplay] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [itemToDelete, setItemToDelete] = useState(null);

  const handleOpenModal = (product = null) => {
    setProductToEdit(product);
    setIsModalOpen(true);
  };

  const handleOpenDisplayModal = (product) => {
    setProductToDisplay(product);
    setIsDisplayModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setProductToEdit(null);
  };

  const handleCloseDisplayModal = () => {
    setIsDisplayModalOpen(false);
    setProductToDisplay(null);
  };

  const handleProductAdded = () => {
    setRefreshKey((prevKey) => prevKey + 1);
  };

  const confirmDelete = async () => {
    if (!itemToDelete) return;
    try {
      await deleteProduct(itemToDelete.id);
      handleProductAdded(); // Re-trigger refresh
    } catch (err) {
      console.error("Failed to delete product:", err);
    } finally {
      setShowDeleteConfirm(false);
      setItemToDelete(null);
    }
  };

  return (
    <div className="container mx-auto p-0 sm:p-6">
      <div className="mb-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Product Master List
        </h1>
        <p className="text-slate-400">Manage the global product database.</p>
      </div>

      <ProductList
        refreshKey={refreshKey}
        onAdd={() => handleOpenModal()}
        onEdit={handleOpenModal}
        onView={handleOpenDisplayModal}
        onDelete={(product) => {
          setItemToDelete(product);
          setShowDeleteConfirm(true);
        }}
      />

      {isModalOpen && (
        <AddProductModal
          isOpen={isModalOpen}
          onClose={handleCloseModal}
          productToEdit={productToEdit}
          onProductAdded={handleProductAdded}
          onProductUpdated={() => {}}
        />
      )}

      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">
          <div className="bg-white p-6 rounded-lg shadow-xl max-w-sm w-full">
            <div className="flex items-center">
              <AlertTriangle className="w-6 h-6 text-red-600 mr-3" />
              <h3 className="text-lg font-bold">Confirm Deletion</h3>
            </div>
            <p className="text-gray-600 my-4">
              Are you sure you want to delete the product "
              <strong>{itemToDelete?.name}</strong>"? This action cannot be
              undone.
            </p>
            <div className="flex justify-end gap-4">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="px-4 py-2 rounded-md text-gray-700 bg-gray-200 hover:bg-gray-300"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="px-4 py-2 rounded-md text-white bg-red-600 hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <DisplayProductModal
        isOpen={isDisplayModalOpen}
        onClose={handleCloseDisplayModal}
        product={productToDisplay}
      />
    </div>
  );
};

export default AddProducts;
