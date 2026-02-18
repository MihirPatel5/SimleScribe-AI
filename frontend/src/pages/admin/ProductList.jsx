import React, { useState, useEffect } from "react";
import { searchProducts, deleteProduct } from "../../api";
import { Edit, Trash2, Search } from "lucide-react";

const ProductList = ({ onEdit }) => {
  const [products, setProducts] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchProducts = async (query = "") => {
    try {
      setLoading(true);
      const res = await searchProducts(query);
      setProducts(res.data);
      setError(null);
    } catch (err) {
      setError("Failed to fetch products.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    fetchProducts(searchTerm);
  };

  const handleDelete = async (productId) => {
    if (window.confirm("Are you sure you want to delete this product?")) {
      try {
        await deleteProduct(productId);
        fetchProducts(searchTerm); // Refresh the list
      } catch (err) {
        setError("Failed to delete product.");
        console.error(err);
      }
    }
  };

  return (
    <div className="bg-white p-8 rounded-lg shadow-md">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-semibold text-slate-800">
          Product Database
        </h2>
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
      </div>

      {loading && <p>Loading products...</p>}
      {error && <p className="text-red-500">{error}</p>}

      {!loading && !error && (
        <div className="space-y-4">
          {products.length > 0 ? (
            products.map((product) => (
              <div
                key={product.id}
                className="p-4 border rounded-lg flex justify-between items-center hover:bg-slate-50"
              >
                <div>
                  <h3 className="font-bold text-slate-800">{product.name}</h3>
                  <p className="text-sm text-slate-600">
                    {product.manufacturer}
                  </p>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {product.category.map((cat) => (
                      <span
                        key={cat}
                        className="bg-teal-100 text-teal-800 text-xs font-medium px-2 py-1 rounded-full"
                      >
                        {cat}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <button
                    onClick={() => onEdit(product)}
                    className="text-slate-500 hover:text-teal-600"
                  >
                    <Edit size={18} />
                  </button>
                  <button
                    onClick={() => handleDelete(product.id)}
                    className="text-slate-500 hover:text-red-600"
                  >
                    <Trash2 size={18} />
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
      )}
    </div>
  );
};

export default ProductList;
