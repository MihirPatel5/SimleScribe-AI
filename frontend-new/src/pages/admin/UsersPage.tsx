import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApi, type AdminUser } from '@/lib/api/admin';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageTransition } from '@/components/shared/PageTransition';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
    Users,
    Search,
    UserCheck,
    UserX,
    UserPlus,
    Mail,
    Shield,
    Calendar,
    Loader2,
    AlertCircle
} from 'lucide-react';
import { toast } from 'react-toastify';
import { format } from 'date-fns';
import { cn } from '@/lib/utils/cn';

export function UsersPage() {
    const queryClient = useQueryClient();
    const [searchQuery, setSearchQuery] = useState('');
    const [page, setPage] = useState(1);

    const { data, isLoading, error } = useQuery({
        queryKey: ['admin-users', page, searchQuery],
        queryFn: () => adminApi.getUsers({ page, q: searchQuery }),
    });

    const disableMutation = useMutation({
        mutationFn: (id: number) => adminApi.disableUser(id),
        onSuccess: () => {
            toast.success('User disabled successfully');
            queryClient.invalidateQueries({ queryKey: ['admin-users'] });
        },
    });

    const enableMutation = useMutation({
        mutationFn: (id: number) => adminApi.enableUser(id),
        onSuccess: () => {
            toast.success('User enabled successfully');
            queryClient.invalidateQueries({ queryKey: ['admin-users'] });
        },
    });

    const getRoleBadgeColor = (role: string) => {
        switch (role) {
            case 'Super Admin': return 'bg-purple-100 text-purple-700 border-purple-200';
            case 'Tenant Admin': return 'bg-blue-100 text-blue-700 border-blue-200';
            case 'Support Staff': return 'bg-orange-100 text-orange-700 border-orange-200';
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
                                <Users className="w-8 h-8 text-orange-500" />
                                User Management
                            </h1>
                            <p className="text-slate-500 font-medium mt-1">Manage system access and roles</p>
                        </div>
                        <Button className="bg-orange-600 hover:bg-orange-700 text-white rounded-xl shadow-lg shadow-orange-200 font-bold px-6 gap-2">
                            <UserPlus className="w-4 h-4" />
                            Invite User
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
                                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-widest">User</th>
                                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-widest">Role</th>
                                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-widest">Status</th>
                                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-widest">Joined</th>
                                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-widest text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {isLoading ? (
                                        <tr>
                                            <td colSpan={5} className="px-6 py-12 text-center">
                                                <Loader2 className="w-8 h-8 animate-spin text-orange-500 mx-auto" />
                                                <p className="text-slate-500 font-medium mt-2">Loading users...</p>
                                            </td>
                                        </tr>
                                    ) : error ? (
                                        <tr>
                                            <td colSpan={5} className="px-6 py-12 text-center">
                                                <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
                                                <p className="text-red-600 font-bold mt-2">Failed to load users</p>
                                            </td>
                                        </tr>
                                    ) : data?.data.results.length === 0 ? (
                                        <tr>
                                            <td colSpan={5} className="px-6 py-12 text-center">
                                                <Users className="w-12 h-12 text-slate-200 mx-auto mb-4" />
                                                <p className="text-slate-500 font-bold">No users found</p>
                                            </td>
                                        </tr>
                                    ) : (
                                        data?.data.results.map((user: AdminUser) => (
                                            <tr key={user.id} className="hover:bg-slate-50/50 transition-colors group">
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-600 border border-slate-200">
                                                            {user.full_name?.charAt(0) || user.email.charAt(0).toUpperCase()}
                                                        </div>
                                                        <div>
                                                            <p className="font-bold text-slate-900">{user.full_name || 'No Name Set'}</p>
                                                            <div className="flex items-center gap-1.5 text-xs text-slate-500">
                                                                <Mail className="w-3 h-3" />
                                                                {user.email}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <Badge variant="outline" className={cn('text-[10px] font-black uppercase tracking-wider px-2 py-0.5', getRoleBadgeColor(user.role))}>
                                                        {user.role}
                                                    </Badge>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center gap-2">
                                                        <div className={cn('w-2 h-2 rounded-full', user.is_active ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.4)]' : 'bg-slate-300')} />
                                                        <span className={cn('text-sm font-bold', user.is_active ? 'text-green-700' : 'text-slate-500')}>
                                                            {user.is_active ? 'Active' : 'Inactive'}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center gap-1.5 text-sm text-slate-600 font-medium">
                                                        <Calendar className="w-4 h-4 text-slate-400" />
                                                        {format(new Date(user.date_joined), 'MMM d, yyyy')}
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 text-right">
                                                    <div className="flex items-center justify-end gap-2">
                                                        {user.is_active ? (
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                onClick={() => disableMutation.mutate(user.id)}
                                                                className="text-red-600 font-bold hover:bg-red-50 rounded-lg gap-2 h-8"
                                                            >
                                                                <UserX className="w-4 h-4" />
                                                                <span className="hidden lg:inline">Disable</span>
                                                            </Button>
                                                        ) : (
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                onClick={() => enableMutation.mutate(user.id)}
                                                                className="text-green-600 font-bold hover:bg-green-50 rounded-lg gap-2 h-8"
                                                            >
                                                                <UserCheck className="w-4 h-4" />
                                                                <span className="hidden lg:inline">Enable</span>
                                                            </Button>
                                                        )}
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100"
                                                            title="Edit Permissions"
                                                        >
                                                            <Shield className="w-4 h-4" />
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination Placeholder */}
                        {data?.data && data.data.count > 0 && (
                            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
                                <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">
                                    Showing {data.data.results.length} of {data.data.count} users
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
