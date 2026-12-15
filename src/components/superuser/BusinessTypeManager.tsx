
"use client";

import { useState, useEffect, useCallback, useMemo } from 'react';
import { doc, getDoc, setDoc, collection, query, onSnapshot } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { db } from '@/lib/firebase';
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, PlusCircle, Edit, Trash2, MapPin } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EditBusinessTypeDialog } from './EditBusinessTypeDialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from '../ui/badge';
import type { Business } from '@/lib/types';


export interface BusinessType {
  name: string;
  synonyms: string[];
  pinColor: string;
}

interface BusinessTypeWithCount extends BusinessType {
    count: number;
}


export function BusinessTypeManager() {
  const { toast } = useToast();
  const [businessTypes, setBusinessTypes] = useState<BusinessType[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingType, setEditingType] = useState<BusinessType | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  const [isAlertOpen, setIsAlertOpen] = useState(false);
  const [deletingIndex, setDeletingIndex] = useState<number | null>(null);

  useEffect(() => {
    setIsLoading(true);

    const typeDocRef = doc(db, 'systemVariables', 'businessType');
    const unsubTypes = onSnapshot(typeDocRef, (docSnap) => {
        if (docSnap.exists()) {
            const data = docSnap.data();
            const types = Array.isArray(data.type) ? data.type.map((t: any) => ({
                name: t.name || '',
                synonyms: Array.isArray(t.synonyms) ? t.synonyms : [],
                pinColor: t.pinColor || '#FF0000',
            })) : [];
            setBusinessTypes(types);
        }
    }, (error) => {
        console.error("Error fetching business types:", error);
        toast({ title: "Error", description: "Could not fetch business types.", variant: "destructive" });
    });
    
    const businessQuery = query(collection(db, 'businesses'));
    const unsubBusinesses = onSnapshot(businessQuery, (snapshot) => {
        setBusinesses(snapshot.docs.map(doc => doc.data() as Business));
        setIsLoading(false); // Set loading to false after businesses are loaded
    }, (error) => {
        console.error("Error fetching businesses:", error);
        toast({ title: "Error", description: "Could not load business data for counts.", variant: "destructive" });
        setIsLoading(false);
    });

    return () => {
        unsubTypes();
        unsubBusinesses();
    };
  }, [toast]);
  
  const sortedAndCountedTypes = useMemo<BusinessTypeWithCount[]>(() => {
    const counts = new Map<string, number>();
    businesses.forEach(business => {
        business.type.forEach(typeName => {
            const lowerTypeName = typeName.toLowerCase();
            counts.set(lowerTypeName, (counts.get(lowerTypeName) || 0) + 1);
        });
    });
    
    return businessTypes
      .map(type => ({
        ...type,
        count: counts.get(type.name.toLowerCase()) || 0,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

  }, [businessTypes, businesses]);


  const handleOpenAddDialog = () => {
    setEditingType(null);
    setEditingIndex(null);
    setIsDialogOpen(true);
  };

  const handleOpenEditDialog = (type: BusinessType, index: number) => {
    // Find the original index from the unsorted array to pass to onSave
    const originalIndex = businessTypes.findIndex(bt => bt.name === type.name);
    setEditingType(type);
    setEditingIndex(originalIndex);
    setIsDialogOpen(true);
  };

  const handleOpenDeleteAlert = (index: number) => {
    const typeToDelete = sortedAndCountedTypes[index];
    const originalIndex = businessTypes.findIndex(bt => bt.name === typeToDelete.name);
    setDeletingIndex(originalIndex);
    setIsAlertOpen(true);
  };

  const handleSaveType = async (type: BusinessType, index: number | null) => {
    setIsSaving(true);
    let newTypes = [...businessTypes];
    
    // Check for name change during an edit operation
    if (index !== null) {
      const oldType = businessTypes[index];
      const nameHasChanged = oldType.name.toLowerCase() !== type.name.toLowerCase();

      if (nameHasChanged) {
        // Prevent creating a duplicate name
        if (businessTypes.some((t, i) => i !== index && t.name.toLowerCase() === type.name.toLowerCase())) {
          toast({ title: "Duplicate Type", description: "A business type with this name already exists.", variant: "destructive" });
          setIsSaving(false);
          return;
        }

        try {
            toast({ title: "Updating Businesses...", description: `Renaming '${oldType.name}' to '${type.name}' in all associated businesses. This may take a moment.`});
            const functions = getFunctions();
            const updateTypeFunc = httpsCallable(functions, 'updateBusinessTypeInBusinesses');
            await updateTypeFunc({ oldTypeName: oldType.name, newTypeName: type.name });
            toast({ title: "Update Complete", description: `All businesses of type '${oldType.name}' have been updated.`, variant: "default" });
        } catch (error) {
            console.error("Error updating business types in businesses:", error);
            toast({ title: "Cascading Update Failed", description: "Could not update the type name in existing businesses. Aborting.", variant: "destructive" });
            setIsSaving(false);
            return;
        }
      }
      newTypes[index] = type;
    } else {
      // Logic for adding a new type
      if (newTypes.some(t => t.name.toLowerCase() === type.name.toLowerCase())) {
        toast({ title: "Duplicate Type", description: "A business type with this name already exists.", variant: "destructive" });
        setIsSaving(false);
        return;
      }
      newTypes.push(type);
    }
    
    await handleSaveChanges(newTypes);
    setIsSaving(false);
    setIsDialogOpen(false);
  };

  const handleConfirmDelete = async () => {
    if (deletingIndex !== null) {
      const newTypes = businessTypes.filter((_, i) => i !== deletingIndex);
      await handleSaveChanges(newTypes);
      setDeletingIndex(null);
    }
  };

  const handleSaveChanges = async (updatedTypes: BusinessType[]) => {
    setIsSaving(true);
    try {
      const docRef = doc(db, 'systemVariables', 'businessType');
      await setDoc(docRef, { type: updatedTypes });
      toast({ title: "Success", description: "Business types have been updated." });
    } catch (error) {
      toast({ title: "Error", description: "Could not save business types.", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Business Type Management</CardTitle>
            <CardDescription>
              Add, edit, or remove business types and their related synonyms and colors.
            </CardDescription>
          </div>
          <Button onClick={handleOpenAddDialog} variant="custom">
            <PlusCircle className="mr-2 h-4 w-4" />
            Add New Type
          </Button>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center items-center h-48"><Loader2 className="h-8 w-8 animate-spin" /></div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Type Name</TableHead>
                  <TableHead>Synonyms</TableHead>
                  <TableHead>Pin Color</TableHead>
                  <TableHead>Usage Count</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedAndCountedTypes.length > 0 ? (
                  sortedAndCountedTypes.map((type, index) => (
                    <TableRow key={index}>
                      <TableCell className="font-medium capitalize">{type.name}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1 max-w-sm">
                          {type.synonyms.map(s => s && <Badge key={s} variant="secondary">{s}</Badge>)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                           <MapPin className="h-5 w-5" style={{ color: type.pinColor, fill: type.pinColor }} />
                           <span>{type.pinColor}</span>
                        </div>
                      </TableCell>
                      <TableCell className="font-medium">{type.count}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" onClick={() => handleOpenEditDialog(type, index)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleOpenDeleteAlert(index)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={5} className="h-24 text-center">No business types found.</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {isDialogOpen && (
        <EditBusinessTypeDialog
            isOpen={isDialogOpen}
            onOpenChange={setIsDialogOpen}
            onSave={handleSaveType}
            businessType={editingType}
            businessTypeIndex={editingIndex}
            isSaving={isSaving}
        />
      )}

      <AlertDialog open={isAlertOpen} onOpenChange={setIsAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the 
              "{deletingIndex !== null && businessTypes[deletingIndex]?.name}" business type.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
