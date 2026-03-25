import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '@/lib/api/admin';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageTransition } from '@/components/shared/PageTransition';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
    Shield,
    Search,
    UserPlus,
    Mail,
    Edit,
    Trash2,
    Loader2,
    AlertCircle,
    Lock
} from 'lucide-react';
import { toast } from 'react-toastify';
import { cn } from '@/lib/utils/cn';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const ADMIN_ROLES = [
    'Super Admin',
    'Support Staff',
    'Content Manager',
    'Billing Manager'
];

export function AdminManagementPage() {
    const queryClient = useQueryClient();
    const [searchQuery, setSearchQuery] = useState('');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingAdmin, setEditingAdmin] = useState<any>(null);
    const [formData, setFormData] = useState({
        full_name: '',
        email: '',
        role: 'Support Staff',
        password: '',
    });

    const { data: admins, isLoading, error } = useQuery({
        queryKey: ['admin-management-list'],
        queryFn: () => adminApi.getAdmins(),
    });

    const createMutation = useMutation({
        mutationFn: (data: any) => adminApi.createAdmin(data),
        onSuccess: () => {
            toast.success('Admin user created');
            queryClient.invalidateQueries({ queryKey: ['admin-management-list'] });
            setIsModalOpen(false);
            setFormData({ full_name: '', email: '', role: 'Support Staff', password: '' });
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.detail || 'Failed to create admin');
        }
    });

    const updateMutation = useMutation({
        mutationFn: ({ id, data }: { id: number; data: any }) => adminApi.updateAdmin(id, data),
        onSuccess: () => {
            toast.success('Admin updated successfully');
            queryClient.invalidateQueries({ queryKey: ['admin-management-list'] });
            setIsModalOpen(false);
            setEditingAdmin(null);
        },
    });

    const deleteMutation = useMutation({
        mutationFn: (id: number) => adminApi.deleteAdmin(id),
        onSuccess: () => {
            toast.success('Admin deleted');
            queryClient.invalidateQueries({ queryKey: ['admin-management-list'] });
        },
    });

    const handleOpenModal = (admin: any = null) => {
        if (admin) {
            setEditingAdmin(admin);
            setFormData({
                full_name: admin.full_name || '',
                email: admin.email,
                role: admin.role,
                password: '',
            });
        } else {
            setEditingAdmin(null);
            setFormData({
                full_name: '',
                email: '',
                role: 'Support Staff',
                password: '',
            });
        }
        setIsModalOpen(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (editingAdmin) {
            // Filter out password if empty during update
            const { password, ...updateData } = formData;
            updateMutation.mutate({
                id: editingAdmin.id,
                data: password ? { ...updateData, password } : updateData
            });
        } else {
            createMutation.mutate(formData);
        }
    };

    const filteredAdmins = admins?.data.filter(admin =>
        admin.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        admin.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        admin.role.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const getRoleBadgeColor = (role: string) => {
        switch (role) {
            case 'Super Admin': return 'bg-purple-100 text-purple-700 border-purple-200';
            case 'Support Staff': return 'bg-orange-100 text-orange-700 border-orange-200';
            case 'Content Manager': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
            case 'Billing Manager': return 'bg-blue-100 text-blue-700 border-blue-200';
            default: return 'bg-slate-100 text-slate-700 border-slate-200';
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
                                <Shield className="w-8 h-8 text-purple-600" />
                                Admin Management
                            </h1>
                            <p className="text-slate-500 font-medium mt-1">Manage system-wide administrative accounts</p>
                        </div>
                        <Button
                            onClick={() => handleOpenModal()}
                            className="bg-purple-600 hover:bg-purple-700 text-white rounded-xl shadow-lg shadow-purple-200 font-bold px-6 gap-2"
                        >
                            <UserPlus className="w-4 h-4" />
                            Add Admin
                        </Button>
                    </div>

                    {/* Filters */}
                    <Card className="p-4 border-slate-200 bg-white shadow-sm">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                            <Input
                                placeholder="Search by name, email, or role..."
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
                                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-widest">Administrator</th>
                                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-widest">Access Role</th>
                                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-widest">Status</th>
                                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-widest text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {isLoading ? (
                                        <tr>
                                            <td colSpan={4} className="px-6 py-12 text-center">
                                                <Loader2 className="w-8 h-8 animate-spin text-purple-500 mx-auto" />
                                                <p className="text-slate-500 font-medium mt-2">Loading administrators...</p>
                                            </td>
                                        </tr>
                                    ) : error ? (
                                        <tr>
                                            <td colSpan={4} className="px-6 py-12 text-center">
                                                <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
                                                <p className="text-red-600 font-bold mt-2">Failed to load admin users</p>
                                            </td>
                                        </tr>
                                    ) : filteredAdmins?.length === 0 ? (
                                        <tr>
                                            <td colSpan={4} className="px-6 py-12 text-center">
                                                <Shield className="w-12 h-12 text-slate-200 mx-auto mb-4" />
                                                <p className="text-slate-500 font-bold">No admin users found</p>
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredAdmins?.map((admin: any) => (
                                            <tr key={admin.id} className="hover:bg-slate-50/50 transition-colors group">
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-600 border border-slate-200">
                                                            {admin.full_name?.charAt(0) || admin.email.charAt(0).toUpperCase()}
                                                        </div>
                                                        <div>
                                                            <p className="font-bold text-slate-900">{admin.full_name || 'No Name Set'}</p>
                                                            <div className="flex items-center gap-1.5 text-xs text-slate-500">
                                                                <Mail className="w-3 h-3" />
                                                                {admin.email}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <Badge variant="outline" className={cn('text-[10px] font-black uppercase tracking-wider px-2 py-0.5', getRoleBadgeColor(admin.role))}>
                                                        {admin.role}
                                                    </Badge>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center gap-2">
                                                        <div className={cn('w-2 h-2 rounded-full', admin.is_active ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.4)]' : 'bg-slate-300')} />
                                                        <span className={cn('text-sm font-bold', admin.is_active ? 'text-green-700' : 'text-slate-500')}>
                                                            {admin.is_active ? 'Active' : 'Blocked'}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 text-right">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => handleOpenModal(admin)}
                                                            className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-purple-600"
                                                        >
                                                            <Edit className="w-4 h-4" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => {
                                                                if (window.confirm('Are you sure you want to delete this admin account?')) {
                                                                    deleteMutation.mutate(admin.id);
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
                </div>
            </PageTransition>

            {/* Modal */}
            <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
                <DialogContent className="sm:max-w-[425px] rounded-[2rem]">
                    <DialogHeader>
                        <DialogTitle className="text-2xl font-black text-slate-900 tracking-tight">
                            {editingAdmin ? 'Edit Admin' : 'New Admin'}
                        </DialogTitle>
                        <DialogDescription className="text-slate-500 font-medium">
                            {editingAdmin
                                ? 'Update the administrator details below.'
                                : 'Create a new administrative user with specific access levels.'}
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleSubmit} className="space-y-4 pt-4">
                        <div className="space-y-2">
                            <Label htmlFor="full_name" className="text-sm font-bold text-slate-700">Full Name</Label>
                            <Input
                                id="full_name"
                                value={formData.full_name}
                                onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                                className="rounded-xl border-slate-200 h-11"
                                placeholder="John Doe"
                                required
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="email" className="text-sm font-bold text-slate-700">Email Address</Label>
                            <Input
                                id="email"
                                type="email"
                                value={formData.email}
                                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                className="rounded-xl border-slate-200 h-11"
                                placeholder="john@smilescribe.ai"
                                required
                                disabled={!!editingAdmin}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="role" className="text-sm font-bold text-slate-700">Access Role</Label>
                            <Select
                                value={formData.role}
                                onValueChange={(val) => setFormData({ ...formData, role: val })}
                            >
                                <SelectTrigger className="rounded-xl border-slate-200 h-11">
                                    <SelectValue placeholder="Select a role" />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl border-slate-200">
                                    {ADMIN_ROLES.map(role => (
                                        <SelectItem key={role} value={role}>{role}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="password" className="text-sm font-bold text-slate-700">
                                {editingAdmin ? 'New Password (Optional)' : 'Initial Password'}
                            </Label>
                            <div className="relative">
                                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <Input
                                    id="password"
                                    type="password"
                                    value={formData.password}
                                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                                    className="pl-10 rounded-xl border-slate-200 h-11"
                                    placeholder="••••••••"
                                    required={!editingAdmin}
                                />
                            </div>
                        </div>
                        <DialogFooter className="pt-6">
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
                                className="bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold px-8 shadow-lg shadow-purple-200"
                            >
                                {(createMutation.isPending || updateMutation.isPending) ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    editingAdmin ? 'Save Changes' : 'Create Admin'
                                )}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </DashboardLayout>
    );
}
