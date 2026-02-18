import { useState, useRef } from 'react';
import { Upload, FileText, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { toast } from 'react-toastify';
import { patientApi } from '@/lib/api/patient';
import { cn } from '@/lib/utils/cn';

interface BulkUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  workplaceId: number;
}

export function BulkUploadModal({ isOpen, onClose, onSuccess, workplaceId }: BulkUploadModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<{
    success: number;
    failed: number;
    total: number;
    errors?: any[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setUploadResult(null);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setFile(e.dataTransfer.files[0]);
      setUploadResult(null);
    }
  };

  const handleUpload = async () => {
    if (!file) return;
    setIsUploading(true);
    try {
      const res = await patientApi.bulkUpload(workplaceId, file);
      setUploadResult({
        success: res.data.successful,
        failed: res.data.failed,
        total: res.data.total_rows,
        errors: res.data.errors,
      });
      if (res.data.failed === 0) {
        toast.success('All patients uploaded successfully!');
        setTimeout(() => {
          onSuccess();
          onClose();
        }, 2000);
      } else {
        toast.warning(`Uploaded ${res.data.successful} patients, but ${res.data.failed} failed.`);
      }
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'Failed to upload patients');
    } finally {
      setIsUploading(false);
    }
  };

  const resetState = () => {
    setFile(null);
    setUploadResult(null);
    setIsUploading(false);
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          resetState();
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-md glass border-white/40 dark:border-white/5 rounded-[2.5rem] p-0 overflow-hidden">
        <DialogHeader className="p-8 pb-0">
          <DialogTitle className="text-2xl font-bold">Bulk Patient Import</DialogTitle>
          <DialogDescription>
            Upload a CSV or Excel file to import multiple patients at once.
          </DialogDescription>
        </DialogHeader>

        <div className="p-8 space-y-6">
          {!uploadResult ? (
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={cn(
                'relative group cursor-pointer border-2 border-dashed rounded-[2rem] p-12 text-center transition-all',
                isDragging
                  ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                  : 'border-slate-200 dark:border-white/5 hover:border-slate-300 dark:hover:border-white/10',
                file && 'border-emerald-500/50 bg-emerald-50/50 dark:bg-emerald-900/10'
              )}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                className="hidden"
                accept=".csv,.xlsx,.xls"
              />

              <div className="flex flex-col items-center">
                {file ? (
                  <>
                    <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-900/30 rounded-2xl flex items-center justify-center mb-4 text-emerald-600">
                      <FileText className="w-8 h-8" />
                    </div>
                    <p className="font-bold text-slate-900 dark:text-white truncate max-w-[200px]">
                      {file.name}
                    </p>
                    <p className="text-xs text-slate-500">{(file.size / 1024).toFixed(1)} KB</p>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-4 text-red-500 hover:text-red-600 hover:bg-red-50"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFile(null);
                      }}
                    >
                      Remove
                    </Button>
                  </>
                ) : (
                  <>
                    <div className="w-16 h-16 bg-blue-100 dark:bg-blue-900/30 rounded-2xl flex items-center justify-center mb-4 text-blue-600 group-hover:scale-110 transition-transform">
                      <Upload className="w-8 h-8" />
                    </div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      Click to upload or drag and drop
                    </p>
                    <p className="text-xs text-slate-500">CSV or Excel (max. 10MB)</p>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-emerald-50 dark:bg-emerald-900/20 rounded-2xl border border-emerald-100 dark:border-emerald-500/10 text-center">
                  <div className="text-2xl font-bold text-emerald-600">{uploadResult.success}</div>
                  <div className="text-xs font-bold text-emerald-700/70 uppercase">Successful</div>
                </div>
                <div className="p-4 bg-red-50 dark:bg-red-900/20 rounded-2xl border border-red-100 dark:border-red-500/10 text-center">
                  <div className="text-2xl font-bold text-red-600">{uploadResult.failed}</div>
                  <div className="text-xs font-bold text-red-700/70 uppercase">Failed</div>
                </div>
              </div>

              {uploadResult.errors && uploadResult.errors.length > 0 && (
                <div className="max-h-[200px] overflow-y-auto space-y-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-white/5">
                  {uploadResult.errors.map((error, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-2 text-xs p-2 rounded-lg bg-white dark:bg-slate-900 shadow-sm"
                    >
                      <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                      <div>
                        <span className="font-bold">Row {error.row}:</span>{' '}
                        {error.errors.join(', ')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center gap-2 p-4 bg-blue-50/50 dark:bg-blue-900/10 rounded-2xl border border-blue-100 dark:border-blue-500/10">
            <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
            <p className="text-xs text-blue-700 dark:text-blue-400">
              Download our <button className="font-bold underline">CSV Template</button> to ensure
              your data is formatted correctly.
            </p>
          </div>
        </div>

        <DialogFooter className="p-8 pt-4 bg-slate-50/50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800">
          <Button
            variant="ghost"
            onClick={onClose}
            className="font-bold rounded-xl"
            disabled={isUploading}
          >
            Cancel
          </Button>
          {!uploadResult ? (
            <Button
              disabled={!file || isUploading}
              onClick={handleUpload}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold h-12 px-8 rounded-xl shadow-lg shadow-blue-500/20 active:scale-95 transition-all"
            >
              {isUploading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Uploading...
                </>
              ) : (
                'Start Import'
              )}
            </Button>
          ) : (
            <Button
              onClick={resetState}
              className="bg-slate-900 text-white font-bold h-12 px-8 rounded-xl"
            >
              Try Again
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
