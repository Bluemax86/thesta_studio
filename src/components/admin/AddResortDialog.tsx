
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useState } from "react";
import Image from "next/image";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { ref as storageRef, uploadBytes, getDownloadURL } from "firebase/storage";
import { db, storage } from "@/lib/firebase";
import type { Resort } from "@/lib/types";
import type { User as FirebaseUser } from "firebase/auth";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogClose,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Loader2, ImageUp } from "lucide-react";

const formSchema = z.object({
  name: z.string().min(3, { message: "Resort name must be at least 3 characters." }),
  tagline: z.string().optional(),
  numberOfUnits: z.coerce.number().int().min(1, { message: "Number of units must be at least 1." }),
});

type AddResortFormValues = z.infer<typeof formSchema>;

interface AddResortDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onResortAdded: () => void;
  currentUser: FirebaseUser | null;
}

export function AddResortDialog({ isOpen, onOpenChange, onResortAdded, currentUser }: AddResortDialogProps) {
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  
  const [logoFileToUpload, setLogoFileToUpload] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);

  const [bannerFileToUpload, setBannerFileToUpload] = useState<File | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);

  const form = useForm<AddResortFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      tagline: "",
      numberOfUnits: 1,
    },
  });

  const handleImageFileChange = (
    event: React.ChangeEvent<HTMLInputElement>,
    type: 'logo' | 'banner'
  ) => {
    const file = event.target.files?.[0];
    if (file) {
      if (file.size > (type === 'logo' ? 2 : 5) * 1024 * 1024) {
        toast({ title: "File Too Large", description: `${type === 'logo' ? 'Logo' : 'Banner'} must be < ${type === 'logo' ? 2 : 5}MB.`, variant: "destructive" });
        return;
      }
      if (!file.type.startsWith('image/')) {
        toast({ title: "Invalid File Type", description: "Please select an image.", variant: "destructive" });
        return;
      }

      const previewUrl = URL.createObjectURL(file);
      if (type === 'logo') {
        setLogoFileToUpload(file);
        setLogoPreview(previewUrl);
      } else {
        setBannerFileToUpload(file);
        setBannerPreview(previewUrl);
      }
    }
  };
  
  const resetForm = () => {
    form.reset();
    if(logoPreview) URL.revokeObjectURL(logoPreview);
    if(bannerPreview) URL.revokeObjectURL(bannerPreview);
    setLogoFileToUpload(null);
    setLogoPreview(null);
    setBannerFileToUpload(null);
    setBannerPreview(null);
  }

  const handleDialogClose = (open: boolean) => {
    if (!open) {
      resetForm();
    }
    onOpenChange(open);
  }

  async function onSubmit(values: AddResortFormValues) {
    if (!currentUser) {
      toast({ title: "Authentication Error", description: "You must be logged in.", variant: "destructive" });
      return;
    }
    setIsSaving(true);
    let logoUrl = "";
    let bannerImageUrl = "";

    try {
        const resortsCollectionRef = collection(db, "resorts");
        const newResortRef = await addDoc(resortsCollectionRef, {
            ...values,
            ownerId: currentUser.uid,
            logoUrl: "",
            bannerImageUrl: "",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        } as Omit<Resort, 'id'>);

        const newResortId = newResortRef.id;

        if (logoFileToUpload) {
            const logoPath = `resort_logos/${newResortId}/logo.${logoFileToUpload.name.split('.').pop()}`;
            const logoUploadRef = storageRef(storage, logoPath);
            await uploadBytes(logoUploadRef, logoFileToUpload);
            logoUrl = await getDownloadURL(logoUploadRef);
        }

        if (bannerFileToUpload) {
            const bannerPath = `resort_banners/${newResortId}/banner.${bannerFileToUpload.name.split('.').pop()}`;
            const bannerUploadRef = storageRef(storage, bannerPath);
            await uploadBytes(bannerUploadRef, bannerFileToUpload);
            bannerImageUrl = await getDownloadURL(bannerUploadRef);
        }

        await setDoc(newResortRef, {
             logoUrl, bannerImageUrl
        }, { merge: true });

        toast({ title: "Resort Created!", description: `${values.name} has been successfully created.` });
        resetForm();
        onResortAdded();
    } catch (error) {
      console.error("[AddResortDialog] Error creating resort:", error);
      toast({ title: "Creation Error", description: `Failed to create resort: ${error instanceof Error ? error.message : "Unknown error"}`, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleDialogClose}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Add New Resort</DialogTitle>
          <DialogDescription>
            Fill in the details to create a new resort listing.
          </DialogDescription>
        </DialogHeader>
        <div className="flex-grow overflow-y-auto pr-4">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 py-4">
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                <FormItem>
                  <FormLabel>Resort Logo</FormLabel>
                  <FormControl>
                    <Input type="file" accept="image/*" onChange={(e) => handleImageFileChange(e, 'logo')} disabled={isSaving}/>
                  </FormControl>
                  {logoPreview ? (
                    <div className="mt-2 relative w-32 h-16 rounded border p-1 bg-muted/20">
                      <Image src={logoPreview} alt="Logo preview" fill style={{ objectFit: 'contain' }} />
                    </div>
                  ) : (
                     <div className="mt-2 p-4 border-2 border-dashed rounded-md flex flex-col items-center justify-center h-20 text-muted-foreground">
                        <ImageUp size={24} className="mb-1"/>
                        <span className="text-xs">Upload Logo</span>
                     </div>
                  )}
                  <FormMessage />
                </FormItem>

                <FormItem>
                  <FormLabel>Resort Banner</FormLabel>
                  <FormControl>
                    <Input type="file" accept="image/*" onChange={(e) => handleImageFileChange(e, 'banner')} disabled={isSaving}/>
                  </FormControl>
                  {bannerPreview ? (
                    <div className="mt-2 relative aspect-video w-full max-w-sm rounded border p-1 bg-muted/20">
                      <Image src={bannerPreview} alt="Banner preview" fill style={{ objectFit: 'contain' }} />
                    </div>
                  ) : (
                    <div className="mt-2 p-4 border-2 border-dashed rounded-md flex flex-col items-center justify-center aspect-video max-w-sm text-muted-foreground">
                        <ImageUp size={32} className="mb-2"/>
                        <span className="text-sm">Upload Banner</span>
                    </div>
                  )}
                  <FormMessage />
                </FormItem>
            </div>

            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Resort Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., Thesta Coastal Retreat" {...field} disabled={isSaving} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="tagline"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Resort Tagline (Optional)</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., Where luxury meets the ocean." {...field} value={field.value ?? ""} disabled={isSaving} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="numberOfUnits"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Number of Units</FormLabel>
                  <FormControl>
                    <Input type="number" placeholder="25" {...field} disabled={isSaving} onChange={(e) => field.onChange(parseInt(e.target.value,10) || 0)} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            
            <DialogFooter className="pt-4">
                <DialogClose asChild>
                    <Button type="button" variant="outline" disabled={isSaving}>Cancel</Button>
                </DialogClose>
                <Button type="submit" disabled={isSaving || !currentUser}>
                  {isSaving && <Loader2 className="animate-spin mr-2" />}
                  {isSaving ? "Creating..." : "Create Resort"}
                </Button>
            </DialogFooter>
          </form>
        </Form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
