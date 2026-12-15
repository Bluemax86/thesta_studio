
"use client";

import { ChangeEvent, useCallback, useRef, useState, useEffect } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Plus, X, Image as ImageIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from "@/hooks/use-toast";
import type { StagedImageItem } from "@/lib/types";

interface ImageUploadAreaProps {
  onSelectionChange: (primaryId: string | null, items: StagedImageItem[]) => void;
  initialThumbnailUrl?: string | null;
  initialImageUrls?: string[];
  maxImages?: number;
  maxFileSizeMB?: number;
}

const generateId = () => Math.random().toString(36).substr(2, 9);

export function ImageUploadArea({
  onSelectionChange,
  initialThumbnailUrl,
  initialImageUrls = [],
  maxImages = 15,
  maxFileSizeMB = 5,
}: ImageUploadAreaProps) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initializeState = () => {
    const initialItems: StagedImageItem[] = [];
    let newPrimaryId: string | null = null;

    // Ensure initialThumbnailUrl is first if it exists, to maintain order.
    const sortedInitialUrls = [...initialImageUrls].sort((a, b) => {
      if (a === initialThumbnailUrl) return -1;
      if (b === initialThumbnailUrl) return 1;
      return 0;
    });

    sortedInitialUrls.forEach(url => {
      if (url && !initialItems.some(item => item.originalUrl === url)) { // Avoid duplicates
        const id = generateId();
        initialItems.push({ id, previewUrl: url, originalUrl: url, isNew: false, file: undefined });
        if (url === initialThumbnailUrl && !newPrimaryId) {
          newPrimaryId = id;
        }
      }
    });

    if (!newPrimaryId && initialItems.length > 0) {
      newPrimaryId = initialItems[0].id;
    }

    return { initialItems, newPrimaryId };
  };

  const [stagedItems, setStagedItems] = useState<StagedImageItem[]>(() => initializeState().initialItems);
  const [primaryImageId, setPrimaryImageId] = useState<string | null>(() => initializeState().newPrimaryId);

  useEffect(() => {
    // This effect ensures that parent state is updated on initial render
    onSelectionChange(primaryImageId, stagedItems);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Run only once on mount

  const handleFileSelect = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;

    let currentItems = [...stagedItems];
    let newPrimaryId = primaryImageId;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (currentItems.length >= maxImages) {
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

      const newItem: StagedImageItem = {
        id: generateId(),
        previewUrl: URL.createObjectURL(file),
        file,
        isNew: true,
      };
      currentItems.push(newItem);
      if (!newPrimaryId) {
        newPrimaryId = newItem.id;
      }
    }

    setStagedItems(currentItems);
    setPrimaryImageId(newPrimaryId);
    onSelectionChange(newPrimaryId, currentItems);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleRemoveImage = (idToRemove: string) => {
    const itemToRemove = stagedItems.find(item => item.id === idToRemove);
    if (itemToRemove?.isNew) {
      URL.revokeObjectURL(itemToRemove.previewUrl);
    }

    const remainingItems = stagedItems.filter(item => item.id !== idToRemove);
    let newPrimaryId = primaryImageId;

    if (primaryImageId === idToRemove) {
      newPrimaryId = remainingItems.length > 0 ? remainingItems[0].id : null;
    }

    setStagedItems(remainingItems);
    setPrimaryImageId(newPrimaryId);
    onSelectionChange(newPrimaryId, remainingItems);
  };

  const handleSetPrimary = (id: string) => {
    setPrimaryImageId(id);
    onSelectionChange(id, stagedItems);
  }

  const primaryImage = stagedItems.find(item => item.id === primaryImageId);

  return (
    <div className="space-y-4">
      <div
        className={cn(
          "aspect-video w-full rounded-lg border-2 border-dashed border-muted-foreground/30 flex items-center justify-center bg-muted/10 relative cursor-pointer hover:border-primary transition-colors",
          primaryImage ? "p-0 border-solid border-border" : "p-6"
        )}
        onClick={() => !primaryImage && fileInputRef.current?.click()}
      >
        {primaryImage ? (
          <Image
            key={primaryImage.id}
            src={primaryImage.previewUrl}
            alt="Primary image preview"
            fill
            style={{ objectFit: 'contain' }}
            className="rounded-md"
            unoptimized={true}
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
            {stagedItems.map((item) => (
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
                  alt={`Preview`}
                  fill
                  style={{ objectFit: 'cover' }}
                  unoptimized={true}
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
            {stagedItems.length < maxImages && (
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
      {stagedItems.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Click on an image above to set it as the primary thumbnail.
        </p>
      )}
      {stagedItems.length === 0 && (
        <p className="text-xs text-muted-foreground text-center">
          No images selected. Click the "Add Image" button or the preview area above to upload.
        </p>
      )}
    </div>
  );
}
