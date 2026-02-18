import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Building2, Mail, Plus, Trash2, Upload, ShieldCheck } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from '@/components/ui/form';
import { Switch } from '@/components/ui/switch';
import { toast } from 'react-toastify';
import type { Workplace, WorkplaceCreatePayload } from '@/lib/api/workplace';

const workplaceSchema = z.object({
  name: z.string().min(2, 'Clinic name is required'),
  notification_email: z.string().email('Invalid email address').optional().or(z.literal('')),
  send_confirmation: z.boolean(),
  assistant_names: z
    .array(z.string().min(1, 'Assistant name cannot be empty'))
    .min(1, 'At least one assistant is required'),
});

type WorkplaceFormValues = z.infer<typeof workplaceSchema>;

interface WorkplaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (data: WorkplaceCreatePayload) => Promise<void>;
  workplace?: Workplace | null;
  mode: 'add' | 'edit';
}

export function WorkplaceModal({
  isOpen,
  onClose,
  onSuccess,
  workplace,
  mode,
}: WorkplaceModalProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [patientDatabaseFile, setPatientDatabaseFile] = useState<File | null>(null);

  const form = useForm<WorkplaceFormValues>({
    resolver: zodResolver(workplaceSchema),
    defaultValues: {
      name: '',
      notification_email: '',
      send_confirmation: false,
      assistant_names: [''],
    },
  });

  useEffect(() => {
    if (mode === 'edit' && workplace) {
      form.reset({
        name: workplace.name,
        notification_email: workplace.notification_email || '',
        send_confirmation: workplace.send_confirmation,
        assistant_names: workplace.assistants.map((a) => a.name),
      });
    } else {
      form.reset({
        name: '',
        notification_email: '',
        send_confirmation: false,
        assistant_names: [''],
      });
      setPatientDatabaseFile(null);
    }
  }, [mode, workplace, form, isOpen]);

  const onSubmit = async (data: WorkplaceFormValues) => {
    setIsLoading(true);
    try {
      const payload: WorkplaceCreatePayload = {
        ...data,
        patient_database: patientDatabaseFile || undefined,
      };
      await onSuccess(payload);
      onClose();
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'Failed to save clinic details');
    } finally {
      setIsLoading(false);
    }
  };

  const addAssistant = () => {
    const current = form.getValues('assistant_names');
    form.setValue('assistant_names', [...current, '']);
  };

  const removeAssistant = (index: number) => {
    const current = form.getValues('assistant_names');
    if (current.length > 1) {
      form.setValue(
        'assistant_names',
        current.filter((_, i) => i !== index)
      );
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[600px] glass border-white/40 dark:border-white/5 rounded-[2.5rem] p-0 overflow-hidden">
        <DialogHeader className="p-8 pb-0">
          <div className="flex items-center gap-4 mb-2">
            <div className="p-3 bg-blue-50 dark:bg-blue-900/30 rounded-2xl">
              <Building2 className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <DialogTitle className="text-2xl font-bold">
                {mode === 'add' ? 'Add New Clinic' : 'Edit Clinic Details'}
              </DialogTitle>
              <DialogDescription>
                {mode === 'add'
                  ? 'Enter the details of your new clinical workplace.'
                  : 'Modify the settings for this clinic.'}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="p-8 pt-6 space-y-6 max-h-[60vh] overflow-y-auto">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Clinic Name</FormLabel>
                    <FormControl>
                      <div className="relative group">
                        <Building2 className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                        <Input
                          className="pl-12 h-12 rounded-xl"
                          placeholder="Bright Smiles Dental"
                          {...field}
                        />
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="notification_email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Notification Email (Optional)</FormLabel>
                    <FormControl>
                      <div className="relative group">
                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                        <Input
                          className="pl-12 h-12 rounded-xl"
                          placeholder="clinic@example.com"
                          {...field}
                        />
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="send_confirmation"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 p-4 bg-slate-50/50 dark:bg-slate-900/50">
                    <div className="space-y-0.5">
                      <FormLabel className="text-sm font-bold">Confirmation Emails</FormLabel>
                      <p className="text-xs text-slate-500">
                        Send note summaries to the notification address
                      </p>
                    </div>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                  </FormItem>
                )}
              />

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <FormLabel className="text-sm font-bold">Dental Assistants</FormLabel>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={addAssistant}
                    className="text-blue-600 hover:text-blue-700 font-bold"
                  >
                    <Plus className="w-4 h-4 mr-1" />
                    Add
                  </Button>
                </div>
                <div className="space-y-3">
                  {form.watch('assistant_names').map((_, index) => (
                    <FormField
                      key={index}
                      control={form.control}
                      name={`assistant_names.${index}`}
                      render={({ field }) => (
                        <FormItem>
                          <div className="flex gap-2">
                            <FormControl>
                              <Input
                                className="h-10 rounded-xl"
                                placeholder="Assistant Name"
                                {...field}
                              />
                            </FormControl>
                            {index > 0 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => removeAssistant(index)}
                                className="text-slate-400 hover:text-red-500"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            )}
                          </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  ))}
                </div>
              </div>

              {mode === 'add' && (
                <div className="space-y-3">
                  <FormLabel className="text-sm font-bold">Patient Database (Optional)</FormLabel>
                  <div className="relative">
                    <input
                      type="file"
                      id="database-upload"
                      className="hidden"
                      accept=".csv"
                      onChange={(e) => setPatientDatabaseFile(e.target.files?.[0] || null)}
                    />
                    <label
                      htmlFor="database-upload"
                      className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors"
                    >
                      {patientDatabaseFile ? (
                        <div className="flex flex-col items-center">
                          <ShieldCheck className="w-8 h-8 text-emerald-500 mb-2" />
                          <span className="text-sm font-bold text-emerald-600 truncate max-w-[200px]">
                            {patientDatabaseFile.name}
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center">
                          <Upload className="w-8 h-8 text-slate-400 mb-2" />
                          <span className="text-sm font-bold text-slate-500">
                            Upload Patient CSV
                          </span>
                          <span className="text-xs text-slate-400 mt-1">Name, Email, DOB, ID</span>
                        </div>
                      )}
                    </label>
                  </div>
                </div>
              )}
            </div>

            <DialogFooter className="p-8 pt-4 bg-slate-50/50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800">
              <Button
                type="button"
                variant="ghost"
                onClick={onClose}
                className="font-bold rounded-xl"
                disabled={isLoading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isLoading}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold h-12 px-8 rounded-xl shadow-lg transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                {isLoading ? (
                  <div className="flex items-center">
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin mr-2" />
                    Saving...
                  </div>
                ) : mode === 'add' ? (
                  'Create Clinic'
                ) : (
                  'Save Changes'
                )}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
