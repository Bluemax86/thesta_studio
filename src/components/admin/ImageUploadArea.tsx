
"use client";

import { ChangeEvent, useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Plus, X, Image as ImageIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';

export interface StagedImageItem {
  id: string;
  previewUrl: string;
  file?: File;
  isNew: boolean;
  originalUrl?: string; // URL from Firestore, if it's an existing image
}

interface ImageUploadAreaProps {
  onSelectionChange: (primaryId: string | null, items: StagedImageItem[]) => void;
  maxImages?: number;
  maxFileSizeMB?: number;
  initialThumbnailUrl?: string;
  initialImageUrls?: string[];
  key?: string; // Allow parent to force re-render by changing key if needed
}

const generateId = () => Math.random().toString(36).substr(2, 9);

export function ImageUploadArea({
  onSelectionChange,
  maxImages = 15,
  maxFileSizeMB = 5,
  initialThumbnailUrl,
  initialImageUrls,
}: ImageUploadAreaProps) {
  const { toast } = useToast();
  const [stagedImageItems, setStagedImageItems] = useState<StagedImageItem[]>([]);
  const [primaryImageId, setPrimaryImageId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Ref to hold the current staged items for cleanup on unmount
  const stagedItemsRef = useRef<StagedImageItem[]>(stagedImageItems);
  useEffect(() => {
    stagedItemsRef.current = stagedImageItems;
  }, [stagedImageItems]);

  // Effect to initialize with existing images
  useEffect(() => {
    const initialItems: StagedImageItem[] = [];
    let newPrimaryId: string | null = null;

    if (initialImageUrls && initialImageUrls.length > 0) {
      initialImageUrls.forEach(url => {
        if (url) { // Ensure URL is not null or empty
            const id = generateId();
            initialItems.push({
            id,
            previewUrl: url,
            originalUrl: url,
            isNew: false,
            });
            if (url === initialThumbnailUrl && !newPrimaryId) {
            newPrimaryId = id;
            }
        }
      });
    } else if (initialThumbnailUrl) { // Handle case where only thumbnail exists (e.g. from older data or placeholder)
        const id = generateId();
        initialItems.push({
            id,
            previewUrl: initialThumbnailUrl,
            originalUrl: initialThumbnailUrl,
            isNew: false,
        });
        newPrimaryId = id;
    }


    // If no initial thumbnail was matched but there are initial images, pick the first as primary
    if (!newPrimaryId && initialItems.length > 0) {
      newPrimaryId = initialItems[0].id;
    }
    
    setStagedImageItems(initialItems);
    setPrimaryImageId(newPrimaryId);

    // Clean up blob URLs from previous instances if component is re-keyed/re-initialized
    return () => {
        stagedItemsRef.current.forEach(item => {
            if (item.isNew && item.previewUrl.startsWith('blob:')) {
                URL.revokeObjectURL(item.previewUrl);
            }
        });
    };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialThumbnailUrl, JSON.stringify(initialImageUrls)]); // Use JSON.stringify for array dependency


  // Effect to inform parent about selection changes
  useEffect(() => {
    onSelectionChange(primaryImageId, stagedImageItems);
  }, [stagedImageItems, primaryImageId, onSelectionChange]);

  // Effect for cleaning up ALL preview URLs of NEWLY ADDED files on component unmount
  useEffect(() => {
    return () => {
      stagedItemsRef.current.forEach(item => {
        if (item.isNew && item.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
    };
  }, []);

  const handleFileSelect = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;

    const newItems: StagedImageItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (stagedImageItems.length + newItems.length >= maxImages) {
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
      newItems.push({
        id: generateId(),
        previewUrl: URL.createObjectURL(file),
        file,
        isNew: true,
      });
    }

    if (newItems.length > 0) {
      setStagedImageItems(prev => {
        const updatedItems = [...prev, ...newItems];
        if (!primaryImageId && updatedItems.length > 0) {
           setPrimaryImageId(updatedItems[0].id);
        } else if (prev.length === 0 && updatedItems.length > 0) {
            setPrimaryImageId(updatedItems[0].id);
        }
        return updatedItems;
      });
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleRemoveImage = (idToRemove: string) => {
    const itemToRemove = stagedImageItems.find(item => item.id === idToRemove);
    if (itemToRemove && itemToRemove.isNew && itemToRemove.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(itemToRemove.previewUrl);
    }

    setStagedImageItems(prev => {
      const remainingItems = prev.filter(item => item.id !== idToRemove);
      if (primaryImageId === idToRemove) {
        setPrimaryImageId(remainingItems.length > 0 ? remainingItems[0].id : null);
      }
      return remainingItems;
    });
  };

  const handleSetPrimary = (idToSet: string) => {
    setPrimaryImageId(idToSet);
  };

  const primaryStagedItem = stagedImageItems.find(item => item.id === primaryImageId);

  return (
    <div className="space-y-4">
      <FormLabel>Media</FormLabel>
      <div
        className={cn(
          "aspect-video w-full rounded-lg border-2 border-dashed border-muted-foreground/30 flex items-center justify-center bg-muted/10 relative cursor-pointer hover:border-primary transition-colors",
          primaryStagedItem ? "p-0 border-solid border-border" : "p-6"
        )}
        onClick={() => !primaryStagedItem && fileInputRef.current?.click()}
      >
        {primaryStagedItem ? (
          <Image
            key={primaryStagedItem.id}
            src={primaryStagedItem.previewUrl} // This will be a blob: URL for new files, or existing URL
            alt="Primary image preview"
            fill
            style={{ objectFit: 'contain' }}
            className="rounded-md"
            unoptimized={primaryStagedItem.previewUrl.startsWith('blob:')} // Only unoptimize blob URLs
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

      <div className="flex items-center gap-2">
        <ScrollArea className="flex-grow whitespace-nowrap rounded-md">
          <div className="flex gap-2 pb-2">
            {stagedImageItems.map((item) => (
              <div
                key={item.id}
                className={cn(
                  "relative h-24 w-24 shrink-0 cursor-pointer rounded-md border overflow-hidden group transition-all",
                  primaryImageId === item.id ? "ring-2 ring-primary ring-offset-2" : "hover:ring-1 hover:ring-primary/70"
                )}
                onClick={() => handleSetPrimary(item.id)}
              >
                <Image
                  src={item.previewUrl}
                  alt={`Preview ${item.file?.name || item.originalUrl}`}
                  fill
                  style={{ objectFit: 'cover' }}
                  unoptimized={item.previewUrl.startsWith('blob:')}
                />
                <Button
                  variant="destructive"
                  size="icon"
                  className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity z-10"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveImage(item.id);
                  }}
                  aria-label="Remove image"
                >
                  <X className="h-4 w-4" />
                </Button>
                {primaryImageId === item.id && (
                   <div className="absolute bottom-0 left-0 right-0 bg-primary/80 text-primary-foreground text-xs text-center py-0.5">
                     Primary
                   </div>
                )}
              </div>
            ))}
             {stagedImageItems.length < maxImages && (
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
       {stagedImageItems.length > 0 && (
        <p className="text-xs text-muted-foreground">
            Click on an image below to set it as the primary thumbnail. Uploading new images adds them to the list. Removing an image queues it for removal on save.
        </p>
      )}
       {stagedImageItems.length === 0 && (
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
