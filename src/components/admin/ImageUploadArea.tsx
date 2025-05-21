
"use client";

import { ChangeEvent, useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Plus, X, Image as ImageIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';

interface StagedFile {
  file: File;
  previewUrl: string;
  id: string; // Unique ID for keying and selection
}

interface ImageUploadAreaProps {
  onFilesChange: (thumbnailFile: File | null, additionalFiles: File[]) => void;
  maxImages?: number;
  maxFileSizeMB?: number;
}

const generateId = () => Math.random().toString(36).substr(2, 9);

export function ImageUploadArea({
  onFilesChange,
  maxImages = 15,
  maxFileSizeMB = 5,
}: ImageUploadAreaProps) {
  const { toast } = useToast();
  const [stagedFiles, setStagedFiles] = useState<StagedFile[]>([]);
  const [primaryImageId, setPrimaryImageId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Ref to hold the current staged files for cleanup on unmount
  const stagedFilesRef = useRef<StagedFile[]>(stagedFiles);
  useEffect(() => {
    stagedFilesRef.current = stagedFiles;
  }, [stagedFiles]);

  // Effect to inform parent about file changes
  useEffect(() => {
    const primaryFile = stagedFiles.find(sf => sf.id === primaryImageId)?.file || null;
    const additionalFiles = stagedFiles.filter(sf => sf.id !== primaryImageId).map(sf => sf.file);
    onFilesChange(primaryFile, additionalFiles);
  }, [stagedFiles, primaryImageId, onFilesChange]);

  // Effect for cleaning up ALL preview URLs on component unmount
  useEffect(() => {
    return () => {
      // Use the ref to get the latest stagedFiles on unmount
      stagedFilesRef.current.forEach(sf => {
        URL.revokeObjectURL(sf.previewUrl);
      });
    };
  }, []); // Empty dependency array ensures this runs only on unmount

  const handleFileSelect = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;

    const newFiles: StagedFile[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (stagedFiles.length + newFiles.length >= maxImages) {
        toast({ title: "Max Images Reached", description: `You can upload a maximum of ${maxImages} images.`, variant: "destructive" });
        break;
      }
      if (file.size > maxFileSizeMB * 1024 * 1024) {
        toast({ title: "File Too Large", description: `${file.name} is too large. Max size is ${maxFileSizeMB}MB.`, variant: "destructive" });
        continue;
      }
      if (!file.type.startsWith('image/')) {
        toast({ title: "Invalid File Type", description: `${file.name} is not a valid image type.`, variant: "destructive" });
        continue;
      }
      newFiles.push({
        file,
        previewUrl: URL.createObjectURL(file),
        id: generateId(),
      });
    }

    if (newFiles.length > 0) {
      setStagedFiles(prev => {
        const updatedFiles = [...prev, ...newFiles];
        // If no primary image is set yet, or if the list was previously empty, set the first new one as primary.
        if (!primaryImageId && updatedFiles.length > 0) {
           setPrimaryImageId(updatedFiles[0].id);
        } else if (prev.length === 0 && updatedFiles.length > 0) {
            setPrimaryImageId(updatedFiles[0].id);
        }
        return updatedFiles;
      });
    }
    // Reset file input to allow selecting the same file again
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleRemoveImage = (idToRemove: string) => {
    const fileToRemove = stagedFiles.find(sf => sf.id === idToRemove);
    if (fileToRemove) {
      URL.revokeObjectURL(fileToRemove.previewUrl); // Explicitly revoke URL of the removed file
    }

    setStagedFiles(prev => {
      const remainingFiles = prev.filter(sf => sf.id !== idToRemove);
      if (primaryImageId === idToRemove) {
        setPrimaryImageId(remainingFiles.length > 0 ? remainingFiles[0].id : null);
      }
      return remainingFiles;
    });
  };

  const handleSetPrimary = (idToSet: string) => {
    setPrimaryImageId(idToSet);
  };

  const primaryStagedFile = stagedFiles.find(sf => sf.id === primaryImageId);

  return (
    <div className="space-y-4">
      <FormLabel>Media</FormLabel>
      {/* Main Image Preview Area */}
      <div
        className={cn(
          "aspect-video w-full rounded-lg border-2 border-dashed border-muted-foreground/30 flex items-center justify-center bg-muted/10 relative cursor-pointer hover:border-primary transition-colors",
          primaryStagedFile ? "p-0 border-solid border-border" : "p-6"
        )}
        onClick={() => !primaryStagedFile && fileInputRef.current?.click()}
      >
        {primaryStagedFile ? (
          <Image
            key={primaryStagedFile.id} // Crucial: Add key here
            src={primaryStagedFile.previewUrl}
            alt="Primary image preview"
            fill
            style={{ objectFit: 'contain' }}
            className="rounded-md"
          />
        ) : (
          <div className="text-center">
            <ImageIcon className="mx-auto h-12 w-12 text-muted-foreground/70" />
            <p className="mt-2 text-sm text-muted-foreground">
              Click to upload primary image or select from below.
            </p>
            <p className="text-xs text-muted-foreground">
              (Max {maxImages} images, {maxFileSizeMB}MB per image)
            </p>
          </div>
        )}
      </div>

      {/* Thumbnail Strip and Add Button */}
      <div className="flex items-center gap-2">
        <ScrollArea className="flex-grow whitespace-nowrap rounded-md">
          <div className="flex gap-2 pb-2">
            {stagedFiles.map((sf) => (
              <div
                key={sf.id}
                className={cn(
                  "relative h-24 w-24 shrink-0 cursor-pointer rounded-md border overflow-hidden group transition-all",
                  primaryImageId === sf.id ? "ring-2 ring-primary ring-offset-2" : "hover:ring-1 hover:ring-primary/70"
                )}
                onClick={() => handleSetPrimary(sf.id)}
              >
                <Image
                  src={sf.previewUrl}
                  alt={`Preview ${sf.file.name}`}
                  fill
                  style={{ objectFit: 'cover' }}
                />
                <Button
                  variant="destructive"
                  size="icon"
                  className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity z-10"
                  onClick={(e) => {
                    e.stopPropagation(); // Prevent setting as primary
                    handleRemoveImage(sf.id);
                  }}
                  aria-label="Remove image"
                >
                  <X className="h-4 w-4" />
                </Button>
                {primaryImageId === sf.id && (
                   <div className="absolute bottom-0 left-0 right-0 bg-primary/80 text-primary-foreground text-xs text-center py-0.5">
                     Primary
                   </div>
                )}
              </div>
            ))}
             {stagedFiles.length < maxImages && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-24 w-24 shrink-0 rounded-md border-2 border-dashed border-muted-foreground/30 flex flex-col items-center justify-center text-muted-foreground hover:border-primary hover:text-primary transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                aria-label="Add new image"
              >
                <Plus className="h-8 w-8" />
                <span className="text-xs mt-1">Add Image</span>
              </button>
            )}
          </div>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*"
        onChange={handleFileSelect}
        className="hidden"
        aria-hidden="true"
      />
       {stagedFiles.length > 0 && (
        <p className="text-xs text-muted-foreground">
            Click on an image below to set it as the primary thumbnail. The primary image will be used as the main display image for the listing.
        </p>
      )}
       {stagedFiles.length === 0 && (
         <p className="text-xs text-muted-foreground text-center">
           No images selected. Click the "Add Image" button or the preview area above to upload.
         </p>
       )}
    </div>
  );
}

const FormLabel = ({ children, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) => (
  <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70" {...props}>
    {children}
  </label>
);
