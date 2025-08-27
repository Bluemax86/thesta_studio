
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useState, useEffect, useCallback } from "react";
import { addDoc, collection, getDocs, query, orderBy } from "firebase/firestore";
import { ref as storageRef, uploadBytes, getDownloadURL } from "firebase/storage";
import { db, storage } from "@/lib/firebase";
import type { Business, BusinessType, Place } from "@/lib/types";
import type { User as FirebaseUser } from "firebase/auth";
import { ImageUploadArea, type StagedImageItem } from "./ImageUploadArea";

import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogClose
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Check, ChevronsUpDown, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "../ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";


const formSchema = z.object({
  name: z.string().min(3, { message: "Business name must be at least 3 characters." }),
  description: z.string().min(10, { message: "Description must be at least 10 characters." }),
  place: z.string({ required_error: "Please select a place." }),
  types: z.array(z.string()).min(1, { message: "Please select at least one business type." }),
});

type AddBusinessFormValues = z.infer<typeof formSchema>;

interface AddBusinessDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onBusinessAdded: () => void;
  currentUser: FirebaseUser | null;
}

export function AddBusinessDialog({ isOpen, onOpenChange, onBusinessAdded, currentUser }: AddBusinessDialogProps) {
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  
  const [businessTypes, setBusinessTypes] = useState<BusinessType[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);

  const [imagesToUpload, setImagesToUpload] = useState<File[]>([]);
  const [imageUploadAreaKey, setImageUploadAreaKey] = useState(Date.now());
  const [popoverOpen, setPopoverOpen] = useState(false);

  const form = useForm<AddBusinessFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      description: "",
      place: "",
      types: [],
    },
  });

  useEffect(() => {
    async function fetchData() {
        if (isOpen) {
            try {
                // Fetch Business Types
                const typesQuery = query(collection(db, "businessTypes"), orderBy("id"));
                const typesSnapshot = await getDocs(typesQuery);
                const fetchedTypes = typesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as BusinessType));
                setBusinessTypes(fetchedTypes);

                // Fetch Places
                const placesQuery = query(collection(db, "places"), orderBy("place"));
                const placesSnapshot = await getDocs(placesQuery);
                const fetchedPlaces = placesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Place));
                setPlaces(fetchedPlaces);

            } catch (error) {
                console.error("Error fetching business data:", error);
                toast({ title: "Error", description: "Could not load business types or places.", variant: "destructive" });
            }
        }
    }
    fetchData();
  }, [isOpen, toast]);

  const handleImageSelectionChange = useCallback((primaryId: string | null, items: StagedImageItem[]) => {
     const files = items.map(item => item.file).filter((file): file is File => !!file);
     setImagesToUpload(files);
  }, []);

  const uploadFile = async (file: File, path: string): Promise<string> => {
    const fileRef = storageRef(storage, path);
    await uploadBytes(fileRef, file);
    return getDownloadURL(fileRef);
  };
  
  const resetForm = () => {
    form.reset();
    setImagesToUpload([]);
    setImageUploadAreaKey(Date.now());
  }

  const handleDialogClose = (open: boolean) => {
    if (!open) {
      resetForm();
    }
    onOpenChange(open);
  }

  async function onSubmit(values: AddBusinessFormValues) {
    if (!currentUser) {
      toast({ title: "Authentication Error", description: "You must be logged in.", variant: "destructive" });
      return;
    }
     if (imagesToUpload.length === 0) {
        toast({ title: "No Images", description: "Please upload at least one image for the business.", variant: "destructive" });
        return;
    }
    setIsSaving(true);
    const uploadedImageUrls: string[] = [];

    try {
        const ownerId = currentUser.uid;

        for (const file of imagesToUpload) {
            const timestamp = Date.now();
            const imagePath = `business_images/${ownerId}/${timestamp}_${file.name}`;
            const downloadURL = await uploadFile(file, imagePath);
            uploadedImageUrls.push(downloadURL);
        }

        const newBusinessData: Omit<Business, 'id'> = {
            ownerId,
            name: values.name,
            description: values.description,
            place: values.place,
            type: values.types,
            imageUrls: uploadedImageUrls,
        };

        await addDoc(collection(db, "businesses"), newBusinessData);

        toast({ title: "Business Created!", description: `${values.name} has been successfully created.` });
        resetForm();
        onBusinessAdded();

    } catch (error) {
      console.error("[AddBusinessDialog] Error creating business:", error);
      toast({ title: "Creation Error", description: `Failed to create business: ${error instanceof Error ? error.message : "Unknown error"}`, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleDialogClose}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Add New Business</DialogTitle>
          <DialogDescription>
            Fill in the details to create a new business listing.
          </DialogDescription>
        </DialogHeader>
        <div className="flex-grow overflow-y-auto pr-4">
            <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 py-4">
                
                <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Business Name</FormLabel>
                    <FormControl>
                        <Input placeholder="e.g., The Salty Siren Bar & Grill" {...field} disabled={isSaving} />
                    </FormControl>
                    <FormMessage />
                    </FormItem>
                )}
                />
                <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Business Description</FormLabel>
                    <FormControl>
                        <Textarea placeholder="Tell us about your business..." {...field} disabled={isSaving} rows={4}/>
                    </FormControl>
                    <FormMessage />
                    </FormItem>
                )}
                />

                <FormField
                    control={form.control}
                    name="place"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel>Place / Location</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value} disabled={isSaving}>
                            <FormControl>
                            <SelectTrigger>
                                <SelectValue placeholder="Select a place" />
                            </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                            {places.map((place) => (
                                <SelectItem key={place.id} value={place.place}>
                                {place.place}
                                </SelectItem>
                            ))}
                            </SelectContent>
                        </Select>
                        <FormMessage />
                        </FormItem>
                    )}
                />

                <FormField
                    control={form.control}
                    name="types"
                    render={({ field }) => (
                        <FormItem className="flex flex-col">
                            <FormLabel>Business Types</FormLabel>
                             <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
                                <PopoverTrigger asChild>
                                <Button
                                    variant="outline"
                                    role="combobox"
                                    className="w-full justify-between h-auto"
                                >
                                     <div className="flex gap-1 flex-wrap">
                                        {field.value.length > 0 ? (
                                            field.value.map((typeId) => {
                                                const type = businessTypes.find(bt => bt.id === typeId);
                                                return (
                                                    <Badge
                                                        key={typeId}
                                                        variant="secondary"
                                                        className="mr-1 mb-1"
                                                    >
                                                        {type ? type.id : '...'}
                                                    </Badge>
                                                );
                                            })
                                        ) : (
                                            <span className="font-normal text-muted-foreground">Select types...</span>
                                        )}
                                    </div>
                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                    <Command>
                                        <CommandInput placeholder="Search types..." />
                                        <CommandList>
                                            <CommandEmpty>No business type found.</CommandEmpty>
                                            <CommandGroup>
                                                {businessTypes.map((type) => (
                                                    <CommandItem
                                                        key={type.id}
                                                        onSelect={() => {
                                                            const currentTypes = field.value || [];
                                                            const newTypes = currentTypes.includes(type.id)
                                                                ? currentTypes.filter((t) => t !== type.id)
                                                                : [...currentTypes, type.id];
                                                            field.onChange(newTypes);
                                                        }}
                                                    >
                                                        <Check
                                                            className={cn(
                                                                "mr-2 h-4 w-4",
                                                                field.value.includes(type.id) ? "opacity-100" : "opacity-0"
                                                            )}
                                                        />
                                                        {type.id}
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup>
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                
                <ImageUploadArea
                    key={imageUploadAreaKey}
                    onSelectionChange={handleImageSelectionChange}
                    maxImages={10}
                />

                <DialogFooter className="pt-4">
                    <DialogClose asChild>
                        <Button type="button" variant="outline" disabled={isSaving}>Cancel</Button>
                    </DialogClose>
                    <Button type="submit" disabled={isSaving || !currentUser}>
                    {isSaving && <Loader2 className="animate-spin mr-2" />}
                    {isSaving ? "Creating..." : "Create Business"}
                    </Button>
                </DialogFooter>
            </form>
            </Form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
