import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '@/lib/api/admin';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageTransition } from '@/components/shared/PageTransition';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    FileText,
    Search,
    Plus,
    Edit,
    Trash2,
    Loader2,
    AlertCircle,
    Info
} from 'lucide-react';
import { toast } from 'react-toastify';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

export function PlaceholdersPage() {
    const queryClient = useQueryClient();
    const [searchQuery, setSearchQuery] = useState('');
    const [page] = useState(1);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingPlaceholder, setEditingPlaceholder] = useState<any>(null);
    const [formData, setFormData] = useState({ name: '', example: '' });

    const { data, isLoading, error } = useQuery({
        queryKey: ['admin-placeholders', page, searchQuery],
        queryFn: () => adminApi.getPlaceholders({ page, ordering: 'name' }),
    });

    const createMutation = useMutation({
        mutationFn: (data: any) => adminApi.createPlaceholder(data),
        onSuccess: () => {
            toast.success('Placeholder created successfully');
            queryClient.invalidateQueries({ queryKey: ['admin-placeholders'] });
            setIsModalOpen(false);
            setFormData({ name: '', example: '' });
        },
    });

    const updateMutation = useMutation({
        mutationFn: ({ id, data }: { id: number; data: any }) => adminApi.updatePlaceholder(id, data),
        onSuccess: () => {
            toast.success('Placeholder updated successfully');
            queryClient.invalidateQueries({ queryKey: ['admin-placeholders'] });
            setIsModalOpen(false);
            setEditingPlaceholder(null);
            setFormData({ name: '', example: '' });
        },
    });

    const deleteMutation = useMutation({
        mutationFn: (id: number) => adminApi.deletePlaceholder(id),
        onSuccess: () => {
            toast.success('Placeholder deleted successfully');
            queryClient.invalidateQueries({ queryKey: ['admin-placeholders'] });
        },
    });

    const handleOpenModal = (placeholder: any = null) => {
        if (placeholder) {
            setEditingPlaceholder(placeholder);
            setFormData({ name: placeholder.name, example: placeholder.example || '' });
        } else {
            setEditingPlaceholder(null);
            setFormData({ name: '', example: '' });
        }
        setIsModalOpen(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (editingPlaceholder) {
            updateMutation.mutate({ id: editingPlaceholder.id, data: formData });
        } else {
            createMutation.mutate(formData);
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
                                <FileText className="w-8 h-8 text-blue-500" />
                                Global Placeholders
                            </h1>
                            <p className="text-slate-500 font-medium mt-1">Manage reusable variables for clinical templates</p>
                        </div>
                        <Button
                            onClick={() => handleOpenModal()}
                            className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-lg shadow-blue-200 font-bold px-6 gap-2"
                        >
                            <Plus className="w-4 h-4" />
                            Add Placeholder
                        </Button>
                    </div>

                    {/* Filters */}
                    <Card className="p-4 border-slate-200 bg-white shadow-sm">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                            <Input
                                placeholder="Search placeholders..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pl-10 rounded-xl border-slate-200 h-11"
                            />
                        </div>
                    </Card>

                    {/* Content */}
                    <Card className="border-slate-200 overflow-hidden bg-white shadow-sm">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-50 border-b border-slate-200">
                                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-widest">Placeholder Name</th>
                                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-widest">Example / Description</th>
                                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-widest text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {isLoading ? (
                                        <tr>
                                            <td colSpan={3} className="px-6 py-12 text-center">
                                                <Loader2 className="w-8 h-8 animate-spin text-blue-500 mx-auto" />
                                                <p className="text-slate-500 font-medium mt-2">Loading placeholders...</p>
                                            </td>
                                        </tr>
                                    ) : error ? (
                                        <tr>
                                            <td colSpan={3} className="px-6 py-12 text-center">
                                                <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
                                                <p className="text-red-600 font-bold mt-2">Failed to load placeholders</p>
                                            </td>
                                        </tr>
                                    ) : data?.data.results.length === 0 ? (
                                        <tr>
                                            <td colSpan={3} className="px-6 py-12 text-center">
                                                <FileText className="w-12 h-12 text-slate-200 mx-auto mb-4" />
                                                <p className="text-slate-500 font-bold">No placeholders found</p>
                                            </td>
                                        </tr>
                                    ) : (
                                        data?.data.results.map((placeholder: any) => (
                                            <tr key={placeholder.id} className="hover:bg-slate-50/50 transition-colors group">
                                                <td className="px-6 py-4">
                                                    <code className="bg-blue-50 text-blue-700 px-2 py-1 rounded-md font-mono text-sm border border-blue-100">
                                                        {`{{${placeholder.name}}}`}
                                                    </code>
                                                </td>
                                                <td className="px-6 py-4 text-sm text-slate-600 font-medium">
                                                    {placeholder.example || <span className="text-slate-300 italic">No example provided</span>}
                                                </td>
                                                <td className="px-6 py-4 text-right">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => handleOpenModal(placeholder)}
                                                            className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                                                        >
                                                            <Edit className="w-4 h-4" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => {
                                                                if (window.confirm('Are you sure you want to delete this placeholder?')) {
                                                                    deleteMutation.mutate(placeholder.id);
                                                                }
                                                            }}
                                                            className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-red-600"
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
                    </Card>

                    {/* Info Alert */}
                    <div className="flex items-start gap-4 p-4 bg-blue-50/50 border border-blue-100 rounded-2xl">
                        <Info className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
                        <div className="text-sm text-blue-700 font-medium leading-relaxed">
                            <p className="font-bold mb-1">How to use placeholders:</p>
                            Placeholders allow you to insert dynamic content into your templates.
                            When writing a template, use the syntax <code>{`{{NAME}}`}</code> to reference a placeholder.
                            The system will automatically recognize these and prompt the user for input during clinical note generation.
                        </div>
                    </div>
                </div>
            </PageTransition>

            {/* Modal */}
            <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
                <DialogContent className="sm:max-w-[425px] rounded-[2rem]">
                    <DialogHeader>
                        <DialogTitle className="text-2xl font-black text-slate-900 tracking-tight">
                            {editingPlaceholder ? 'Edit Placeholder' : 'New Placeholder'}
                        </DialogTitle>
                        <DialogDescription className="text-slate-500 font-medium">
                            {editingPlaceholder
                                ? 'Update the placeholder details below.'
                                : 'Create a new global placeholder for templates.'}
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleSubmit} className="space-y-6 pt-4">
                        <div className="space-y-2">
                            <Label htmlFor="name" className="text-sm font-bold text-slate-700">
                                Placeholder Name
                            </Label>
                            <Input
                                id="name"
                                placeholder="e.g. Tooth Number"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                className="rounded-xl border-slate-200 h-11"
                                required
                            />
                            <p className="text-[10px] text-slate-400 font-medium italic">
                                Note: This will be used as {`{{${formData.name || 'NAME'}}}`}
                            </p>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="example" className="text-sm font-bold text-slate-700">
                                Example / Description
                            </Label>
                            <Input
                                id="example"
                                placeholder="e.g. 18, 24, 32"
                                value={formData.example}
                                onChange={(e) => setFormData({ ...formData, example: e.target.value })}
                                className="rounded-xl border-slate-200 h-11"
                            />
                        </div>
                        <DialogFooter className="pt-4">
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => setIsModalOpen(false)}
                                className="rounded-xl font-bold"
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                disabled={createMutation.isPending || updateMutation.isPending}
                                className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold px-8 shadow-lg shadow-blue-200"
                            >
                                {(createMutation.isPending || updateMutation.isPending) ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    editingPlaceholder ? 'Save Changes' : 'Create Placeholder'
                                )}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </DashboardLayout>
    );
}
