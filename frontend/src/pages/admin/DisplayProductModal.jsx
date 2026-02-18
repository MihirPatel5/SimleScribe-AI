import React from "react";
import { X } from "lucide-react";

const DisplayProductModal = ({ isOpen, onClose, product }) => {
  if (!isOpen || !product) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center">
      <div className="bg-white rounded-lg shadow-xl p-8 w-full max-w-lg">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-slate-800">Product Details</h2>
          <button
            onClick={onClose}
            className="text-slate-500 hover:text-slate-800"
          >
            <X size={24} />
          </button>
        </div>
        <div className="space-y-4">
          <div>
            <h3 className="font-semibold text-slate-700">Product Name</h3>
            <p className="text-slate-900">{product.name}</p>
          </div>
          <div>
            <h3 className="font-semibold text-slate-700">Manufacturer</h3>
            <p className="text-slate-900">{product.manufacturer}</p>
          </div>
          <div>
            <h3 className="font-semibold text-slate-700">Categories</h3>
            <div className="flex flex-wrap gap-2 mt-1">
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
        </div>
        <div className="mt-8 pt-6 border-t flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-white px-4 py-2 text-sm font-semibold text-slate-900 shadow-sm ring-1 ring-slate-300"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default DisplayProductModal;
