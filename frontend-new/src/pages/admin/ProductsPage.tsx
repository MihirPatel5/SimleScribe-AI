import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApi, type AdminProduct } from '@/lib/api/admin';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageTransition } from '@/components/shared/PageTransition';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
    Package,
    Search,
    Plus,
    Upload,
    Edit,
    Trash2,
    Loader2,
    AlertCircle,
    FileDown,
    Building2
} from 'lucide-react';
import { toast } from 'react-toastify';

export function ProductsPage() {
    const queryClient = useQueryClient();
    const [searchQuery, setSearchQuery] = useState('');
    const [page, setPage] = useState(1);

    const { data, isLoading, error } = useQuery({
        queryKey: ['admin-products', page, searchQuery],
        queryFn: () => adminApi.getProducts({ page, q: searchQuery }),
    });

    const deleteMutation = useMutation({
        mutationFn: (id: number) => adminApi.deleteProduct(id),
        onSuccess: () => {
            toast.success('Product deleted successfully');
            queryClient.invalidateQueries({ queryKey: ['admin-products'] });
        },
        onError: () => {
            toast.error('Failed to delete product');
        }
    });

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!file.name.endsWith('.csv')) {
            toast.error('Please upload a CSV file');
            return;
        }

        try {
            await adminApi.uploadProductsCsv(file);
            toast.success('Products uploaded successfully');
            queryClient.invalidateQueries({ queryKey: ['admin-products'] });
        } catch (err) {
            toast.error('Failed to upload products');
        }
    };

    return (
        <DashboardLayout>
            <PageTransition>
                <div className="space-y-6 max-w-7xl mx-auto">
                    {/* Header */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div>
                            <h1 className="text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3">
                                <Package className="w-8 h-8 text-blue-600" />
                                Product Catalog
                            </h1>
                            <p className="text-slate-500 font-medium mt-1">Master database of clinical products</p>
                        </div>
                        <div className="flex gap-2">
                            <div className="relative">
                                <Input
                                    type="file"
                                    accept=".csv"
                                    onChange={handleFileUpload}
                                    className="hidden"
                                    id="csv-upload"
                                />
                                <Button
                                    variant="outline"
                                    asChild
                                    className="rounded-xl border-slate-200 font-bold gap-2"
                                >
                                    <label htmlFor="csv-upload" className="cursor-pointer">
                                        <Upload className="w-4 h-4" />
                                        Bulk Upload
                                    </label>
                                </Button>
                            </div>
                            <Button className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-lg shadow-blue-200 font-bold px-6 gap-2">
                                <Plus className="w-4 h-4" />
                                Add Product
                            </Button>
                        </div>
                    </div>

                    {/* Search & Stats */}
                    <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                        <Card className="lg:col-span-3 p-4 border-slate-200 bg-white shadow-sm flex items-center gap-4">
                            <div className="relative flex-1">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <Input
                                    placeholder="Search products, manufacturers, or categories..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="pl-10 rounded-xl border-slate-200 h-11"
                                />
                            </div>
                        </Card>
                        <Card className="p-4 border-slate-200 bg-blue-600 text-white shadow-lg shadow-blue-100 flex items-center justify-between">
                            <div>
                                <p className="text-blue-100 text-xs font-bold uppercase tracking-wider">Total Products</p>
                                <p className="text-2xl font-black">{data?.data.count || 0}</p>
                            </div>
                            <FileDown className="w-8 h-8 text-blue-400 opacity-50" />
                        </Card>
                    </div>

                    {/* Products List */}
                    <Card className="border-slate-200 overflow-hidden bg-white shadow-sm">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-50 border-b border-slate-200">
                                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-widest">Product Name</th>
                                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-widest">Manufacturer</th>
                                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-widest">Categories</th>
                                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-widest text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {isLoading ? (
                                        <tr>
                                            <td colSpan={4} className="px-6 py-12 text-center">
                                                <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto" />
                                                <p className="text-slate-500 font-medium mt-2">Loading products catalog...</p>
                                            </td>
                                        </tr>
                                    ) : error ? (
                                        <tr>
                                            <td colSpan={4} className="px-6 py-12 text-center">
                                                <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
                                                <p className="text-red-600 font-bold mt-2">Failed to load catalogue</p>
                                            </td>
                                        </tr>
                                    ) : data?.data.results.length === 0 ? (
                                        <tr>
                                            <td colSpan={4} className="px-6 py-12 text-center">
                                                <Package className="w-12 h-12 text-slate-200 mx-auto mb-4" />
                                                <p className="text-slate-500 font-bold">No products found</p>
                                            </td>
                                        </tr>
                                    ) : (
                                        data?.data.results.map((product: AdminProduct) => (
                                            <tr key={product.id} className="hover:bg-slate-50/50 transition-colors group">
                                                <td className="px-6 py-4">
                                                    <p className="font-bold text-slate-900">{product.name}</p>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center gap-2 text-sm text-slate-600 font-medium">
                                                        <Building2 className="w-4 h-4 text-slate-400" />
                                                        {product.manufacturer?.name || 'Unknown'}
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div className="flex flex-wrap gap-1">
                                                        {product.category.map((cat) => (
                                                            <Badge key={cat.id} variant="secondary" className="bg-slate-100 text-slate-600 border-none text-[10px] font-bold">
                                                                {cat.name}
                                                            </Badge>
                                                        ))}
                                                        {product.category.length === 0 && (
                                                            <span className="text-xs text-slate-400 italic">Uncategorized</span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 text-right">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg group-hover:bg-white border-transparent hover:border-slate-200">
                                                            <Edit className="w-4 h-4 text-slate-500" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => {
                                                                if (window.confirm('Delete this product?')) deleteMutation.mutate(product.id);
                                                            }}
                                                            className="h-8 w-8 rounded-lg group-hover:bg-white border-transparent hover:border-red-100 text-slate-500 hover:text-red-600"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination */}
                        {data?.data && data.data.count > 0 && (
                            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
                                <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">
                                    Showing {data.data.results.length} of {data.data.count} products
                                </p>
                                <div className="flex items-center gap-2">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={page === 1}
                                        onClick={() => setPage(p => p - 1)}
                                        className="rounded-lg h-8 px-3 text-xs font-bold"
                                    >
                                        Previous
                                    </Button>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={data.data.results.length < 20}
                                        onClick={() => setPage(p => p + 1)}
                                        className="rounded-lg h-8 px-3 text-xs font-bold"
                                    >
                                        Next
                                    </Button>
                                </div>
                            </div>
                        )}
                    </Card>
                </div>
            </PageTransition>
        </DashboardLayout>
    );
}
